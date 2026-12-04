"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { COOKIE, hashToken, lerSessao } from "./sessao";
import { PAINEL, type Perfil } from "./perfis";

const VISOES = ["master", "equipe", "lider", "voluntario"] as const;

/**
 * "Mudar tipo": troca a visão da sessão de um master autorizado.
 * O banco confere a autorização de novo, guarda a escolha na sessão e registra a troca.
 */
export async function trocarVisao(form: FormData) {
  const s = await lerSessao();
  if (!s) redirect("/entrar");
  if (!s.podeTrocarVisao) redirect(PAINEL[s.perfil]);

  const perfil = String(form.get("perfil") ?? "");
  const celula = String(form.get("celula") ?? "");
  if (!(VISOES as readonly string[]).includes(perfil)) redirect("/visao");
  if (perfil === "lider" && !/^\d{1,18}$/.test(celula)) redirect("/visao?erro=celula");

  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) redirect("/entrar");
  const [r] = await sql`select auth_visao_definir(${hashToken(token)}, ${perfil === "master" ? null : perfil},
                                                  ${perfil === "lider" ? celula : null}) as ok`;
  if (!r?.ok) redirect("/visao?erro=troca");
  redirect(PAINEL[perfil as Perfil]);
}
