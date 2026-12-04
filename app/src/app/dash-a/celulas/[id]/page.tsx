import { exigir } from "@/lib/auth/sessao";
import { PaginaCelula } from "@/componentes/pagina-celula";

export default async function Pagina({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const sessao = await exigir("master");
  const { id } = await params;
  const { ok } = await searchParams;
  return <PaginaCelula sessao={sessao} id={id} ok={ok} />;
}
