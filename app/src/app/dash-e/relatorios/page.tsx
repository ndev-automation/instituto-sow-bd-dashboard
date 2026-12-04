import { exigir } from "@/lib/auth/sessao";
import { PaginaRelatorios } from "@/componentes/pagina-relatorios";

export const metadata = { title: "Relatórios" };

export default async function Pagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await exigir("equipe");
  return <PaginaRelatorios sessao={sessao} params={await searchParams} />;
}
