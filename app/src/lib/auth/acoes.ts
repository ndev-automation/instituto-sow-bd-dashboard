"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { hash, verify } from "@node-rs/argon2";
import { z } from "zod";
import { sql } from "@/lib/db";
import { COOKIE, gravarCookie, hashToken, novoToken } from "./sessao";
import { PAINEL, type Perfil } from "./perfis";
import { COOKIE_2FA, totp } from "./totp";
import { urlPonte } from "./ponte";

const SEM_DEMO = "O ambiente de demonstração desta conta está fora do ar. Fale com o responsável pelo sistema.";

/** Conta marcada para a demonstração: devolve o endereço de entrada lá (ou null se a conta for normal). */
async function destinoDemo(usuarioId: string, login: string): Promise<{ url: string | null } | null> {
  const [d] = await sql`select auth_usuario_demo(${usuarioId}) as demo`;
  return d?.demo ? { url: urlPonte(login) } : null;
}

export type Retorno = { erro?: string } | undefined;

// Freio simples contra tentativa em massa de senha (por login e por IP), em memória.
const tentativas = new Map<string, { n: number; ate: number }>();
function bloqueado(chave: string) {
  const t = tentativas.get(chave);
  return !!t && t.n >= 5 && t.ate > Date.now();
}
function registrarFalha(chave: string) {
  const t = tentativas.get(chave);
  const agora = Date.now();
  // Limpa registros vencidos para a lista não crescer sem fim.
  if (tentativas.size > 5000) for (const [k, v] of tentativas) if (v.ate < agora) tentativas.delete(k);
  if (!t || t.ate < agora) tentativas.set(chave, { n: 1, ate: agora + 15 * 60_000 });
  else t.n++;
}

// Quando o e-mail não existe, a senha é conferida contra um hash qualquer: assim a resposta demora o mesmo
// tempo e não revela quais e-mails têm conta.
let hashFalso: Promise<string> | undefined;
const obterHashFalso = () => (hashFalso ??= hash("conta-inexistente-" + Math.random()));

const Entrar = z.object({ login: z.string().trim().min(3).max(120), senha: z.string().min(1).max(200) });

export async function entrar(_: Retorno, form: FormData): Promise<Retorno> {
  // No ambiente de demonstração a entrada é só pelo passe do sistema principal.
  if (process.env.SOW_DEMO === "1") return { erro: "Entre pelo sistema principal." };
  const dados = Entrar.safeParse({ login: form.get("login"), senha: form.get("senha") });
  if (!dados.success) return { erro: "Informe o e-mail e a senha." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const chaves = [`l:${dados.data.login.toLowerCase()}`, `i:${ip}`];
  if (chaves.some(bloqueado)) return { erro: "Muitas tentativas. Aguarde 15 minutos e tente de novo." };

  const [u] = await sql`select usuario_id, senha_hash, exige_2fa from auth_login_buscar(${dados.data.login})`;
  let confere = false;
  try {
    confere = await verify(u?.senha_hash ?? (await obterHashFalso()), dados.data.senha);
  } catch {
    confere = false;
  }
  if (!u) confere = false;
  if (!confere) {
    chaves.forEach(registrarFalha);
    return { erro: "E-mail ou senha incorretos." };
  }
  chaves.forEach((c) => tentativas.delete(c));

  // Masters (e quem já cadastrou o app) precisam da segunda etapa: o código do app autenticador.
  if (u.exige_2fa) {
    const desafio = novoToken();
    await sql`select auth_2fa_criar(${u.usuario_id}, ${hashToken(desafio)}, ${new Date(Date.now() + 10 * 60_000)})`;
    (await cookies()).set(COOKIE_2FA, desafio, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/entrar", maxAge: 600,
    });
    redirect("/entrar/codigo");
  }

  // Conta de demonstração: não abre sessão aqui, segue para o ambiente com dados fictícios.
  const demo = await destinoDemo(u.usuario_id, dados.data.login);
  if (demo) {
    if (!demo.url) return { erro: SEM_DEMO };
    redirect(demo.url);
  }

  const token = novoToken();
  const HORAS = 12;
  await sql`select auth_sessao_criar(${u.usuario_id}, ${hashToken(token)}, ${new Date(Date.now() + HORAS * 3600_000)})`;
  await gravarCookie(token, HORAS);
  const [s] = await sql`select perfil from auth_sessao_ler(${hashToken(token)})`;
  redirect(PAINEL[(s?.perfil as Perfil) ?? "equipe"]);
}

export async function sair() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await sql`select auth_sessao_encerrar(${hashToken(token)})`;
  jar.delete(COOKIE);
  redirect("/entrar");
}

const Confirmar = z.object({ token: z.string().min(20).max(200), digitos: z.string().regex(/^\d{4}$/) });

export async function confirmarLink(_: Retorno, form: FormData): Promise<Retorno> {
  const dados = Confirmar.safeParse({ token: form.get("token"), digitos: form.get("digitos") });
  if (!dados.success) return { erro: "Digite os 4 últimos números do seu celular." };
  const sessao = novoToken();
  const HORAS = 8;
  const [r] = await sql`select auth_acesso_confirmar(${hashToken(dados.data.token)}, ${dados.data.digitos},
      ${hashToken(sessao)}, ${new Date(Date.now() + HORAS * 3600_000)}) as ok`;
  if (!r?.ok) return { erro: "Os números não conferem com o celular cadastrado. Depois de 5 erros o link é bloqueado." };
  await gravarCookie(sessao, HORAS);
  redirect(PAINEL.lider);
}

// ---------- Segunda etapa (código do app autenticador) ----------
export async function confirmarCodigo(_: Retorno, form: FormData): Promise<Retorno> {
  const jar = await cookies();
  const desafio = jar.get(COOKIE_2FA)?.value;
  if (!desafio) return { erro: "O tempo para digitar o código acabou. Entre de novo com e-mail e senha." };
  const codigo = String(form.get("codigo") ?? "").replace(/\D/g, "");
  if (!/^\d{6}$/.test(codigo)) return { erro: "Digite os 6 números que aparecem no aplicativo." };

  const h = hashToken(desafio);
  const [d] = await sql`select usuario_id, login, totp_segredo, segredo_novo from auth_2fa_ler(${h})`;
  const segredo: string | null = d?.totp_segredo ?? d?.segredo_novo ?? null;
  if (!d || !segredo) {
    jar.delete({ name: COOKIE_2FA, path: "/entrar" });
    return { erro: "O tempo para digitar o código acabou. Entre de novo com e-mail e senha." };
  }
  const delta = totp(segredo, d.login).validate({ token: codigo, window: 1 });
  if (delta === null) {
    const [r] = await sql`select auth_2fa_falha(${h}) as restam`;
    return { erro: r?.restam > 0 ? "Código incorreto. Confira o horário do celular e tente o código novo." : "Muitas tentativas. Entre de novo com e-mail e senha." };
  }
  const passo = Math.floor(Date.now() / 30_000) + delta;
  const sessao = novoToken();
  const HORAS = 12;
  const [r] = await sql`select auth_2fa_concluir(${h}, ${passo}, ${hashToken(sessao)}, ${new Date(Date.now() + HORAS * 3600_000)}) as perfil`;
  if (!r?.perfil) return { erro: "Este código já foi usado. Espere o próximo aparecer no aplicativo." };
  jar.delete({ name: COOKIE_2FA, path: "/entrar" });
  // Conta de demonstração: a sessão recém-criada aqui é encerrada e a pessoa segue para o ambiente com dados fictícios.
  const demo = await destinoDemo(d.usuario_id, d.login);
  if (demo) {
    await sql`select auth_sessao_encerrar(${hashToken(sessao)})`;
    if (!demo.url) return { erro: SEM_DEMO };
    redirect(demo.url);
  }
  await gravarCookie(sessao, HORAS);
  redirect(PAINEL[r.perfil as Perfil]);
}
