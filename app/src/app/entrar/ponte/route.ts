import { notFound, redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { abrirPasse } from "@/lib/auth/ponte";
import { gravarCookie, hashToken, novoToken } from "@/lib/auth/sessao";
import { PAINEL, type Perfil } from "@/lib/auth/perfis";

/** Entrada no ambiente de demonstração com o passe gerado pelo sistema principal (só existe na demonstração). */
export async function GET(req: Request) {
  if (process.env.SOW_DEMO !== "1") notFound();
  const passe = abrirPasse(new URL(req.url).searchParams.get("p") ?? "");
  if (!passe) redirect("/entrar?passe=invalido");

  const token = novoToken();
  const HORAS = 12;
  const [r] = await sql`select auth_ponte_entrar(${passe.login}, ${hashToken(passe.nonce)}, ${hashToken(token)},
                                                 ${new Date(Date.now() + HORAS * 3600_000)}) as perfil`;
  if (!r?.perfil) redirect("/entrar?passe=invalido");
  await gravarCookie(token, HORAS);
  redirect(PAINEL[r.perfil as Perfil]);
}
