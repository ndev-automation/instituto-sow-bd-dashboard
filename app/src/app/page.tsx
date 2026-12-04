import { redirect } from "next/navigation";
import { lerSessao } from "@/lib/auth/sessao";
import { PAINEL } from "@/lib/auth/perfis";

export default async function Inicio() {
  const s = await lerSessao();
  redirect(s ? PAINEL[s.perfil] : "/entrar");
}
