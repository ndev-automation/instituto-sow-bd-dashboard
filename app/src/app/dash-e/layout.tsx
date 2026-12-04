import { exigir } from "@/lib/auth/sessao";
import { Moldura } from "@/componentes/moldura";

export const metadata = { title: "Equipe" };

// Só entra quem está logado com o perfil "equipe". Os demais são levados ao próprio painel.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const sessao = await exigir("equipe");
  return <Moldura sessao={sessao}>{children}</Moldura>;
}
