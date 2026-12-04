import { exigir } from "@/lib/auth/sessao";
import { PaginaCelula } from "@/componentes/pagina-celula";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await exigir("equipe");
  const { id } = await params;
  return <PaginaCelula sessao={sessao} id={id} />;
}
