import { exigir } from "@/lib/auth/sessao";
import { Moldura } from "@/componentes/moldura";

export const metadata = { title: "Minha célula" };

// Só entra quem confirmou o link da própria célula. O banco só devolve os dados dessa célula.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const sessao = await exigir("lider");
  return <Moldura sessao={sessao}>{children}</Moldura>;
}
