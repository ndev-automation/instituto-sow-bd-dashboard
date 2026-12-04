import { exigir } from "@/lib/auth/sessao";
import { Moldura } from "@/componentes/moldura";

export const metadata = { title: "Administração" };

// Só entra quem está logado com o perfil "master". Os demais são levados ao próprio painel.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const sessao = await exigir("master");
  return <Moldura sessao={sessao}>{children}</Moldura>;
}
