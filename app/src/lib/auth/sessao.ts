import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import { sql, type Identidade } from "@/lib/db";
import { PAINEL, type Perfil } from "./perfis";

export type Sessao = { perfil: Perfil; nome: string; usuarioId?: string; acessoId?: string };

export const COOKIE = "sow_sessao";

export const novoToken = () => crypto.randomBytes(32).toString("base64url");
export const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export const lerSessao = cache(async (): Promise<Sessao | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [s] = await sql`select usuario_id, acesso_id, perfil, nome from auth_sessao_ler(${hashToken(token)})`;
  if (!s) return null;
  const perfil: Perfil | null = s.usuario_id ? s.perfil : s.acesso_id ? "lider" : null;
  if (!perfil) return null;
  return { perfil, nome: s.nome ?? "", usuarioId: s.usuario_id ?? undefined, acessoId: s.acesso_id ?? undefined };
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

export const identidade =(s: Sessao): Identidade => ({ usuarioId: s.usuarioId, acessoId: s.acessoId });

export async function gravarCookie(token: string, horas: number) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: horas * 3600,
  });
}
