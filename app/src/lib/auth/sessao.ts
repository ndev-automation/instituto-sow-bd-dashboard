import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import { sql, type Identidade } from "@/lib/db";
import { PAINEL, type Perfil } from "./perfis";

/** Visão de outro perfil que um master autorizado escolheu em "Mudar tipo". Só leitura. */
export type Visao = { perfil: Exclude<Perfil, "master">; grupoEdicaoId?: string; grupoNome?: string };

/**
 * perfil é o perfil em uso nas telas: o da conta ou, em "Mudar tipo", o escolhido.
 * podeTrocarVisao e visao só aparecem para masters autorizados no banco.
 */
export type Sessao = {
  perfil: Perfil; nome: string; usuarioId?: string; acessoId?: string;
  podeTrocarVisao?: boolean; visao?: Visao;
};

export const COOKIE = "sow_sessao";

export const novoToken = () => crypto.randomBytes(32).toString("base64url");
export const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export const lerSessao = cache(async (): Promise<Sessao | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [s] = await sql`select usuario_id, acesso_id, perfil, nome, pode_trocar_visao, visao, visao_grupo_edicao_id,
                               visao_grupo_nome from auth_sessao_ler(${hashToken(token)})`;
  if (!s) return null;
  const perfil: Perfil | null = s.usuario_id ? s.perfil : s.acesso_id ? "lider" : null;
  if (!perfil) return null;
  const base: Sessao = { perfil, nome: s.nome ?? "", usuarioId: s.usuario_id ?? undefined, acessoId: s.acesso_id ?? undefined };
  if (!s.pode_trocar_visao || perfil !== "master") return base;
  base.podeTrocarVisao = true;
  // Visão de líder sem célula (ex.: a célula foi apagada) volta para a de master.
  if (!s.visao || (s.visao === "lider" && !s.visao_grupo_edicao_id)) return base;
  const visao: Visao = { perfil: s.visao, grupoEdicaoId: s.visao_grupo_edicao_id ?? undefined, grupoNome: s.visao_grupo_nome ?? undefined };
  return { ...base, perfil: visao.perfil, visao };
});

/** Exige login e o perfil certo. Sem login vai para /entrar; com outro perfil, para o próprio painel. */
export async function exigir(perfil: Perfil): Promise<Sessao> {
  const s = await lerSessao();
  if (!s) redirect("/entrar");
  if (s.perfil !== perfil) redirect(PAINEL[s.perfil]);
  return s;
}

/** Para ações que mais de um perfil pode fazer (ex.: conferência por master ou equipe). */
export async function exigirUm(perfis: Perfil[]): Promise<Sessao> {
  const s = await lerSessao();
  if (!s) redirect("/entrar");
  if (!perfis.includes(s.perfil)) redirect(PAINEL[s.perfil]);
  return s;
}

/**
 * Identidade que o banco usa nas regras de acesso.
 * Em "Mudar tipo" a transação é só leitura: equipe usa a conta do master; líder usa só a célula escolhida
 * (o banco confere se o master está autorizado); voluntário não lê dados.
 */
export function identidade(s: Sessao): Identidade {
  if (!s.visao) return { usuarioId: s.usuarioId, acessoId: s.acessoId };
  if (s.visao.perfil === "equipe") return { usuarioId: s.usuarioId, somenteLeitura: true };
  if (s.visao.perfil === "lider") return { visaoUsuarioId: s.usuarioId, visaoGrupoEdicaoId: s.visao.grupoEdicaoId, somenteLeitura: true };
  return { somenteLeitura: true };
}

/** Identidade da própria conta, ignorando a visão escolhida (usada só na tela de "Mudar tipo"). */
export const identidadeReal = (s: Sessao): Identidade => ({ usuarioId: s.usuarioId, acessoId: s.acessoId });

export async function gravarCookie(token: string, horas: number) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: horas * 3600,
  });
}
