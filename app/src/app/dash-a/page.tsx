import { exigir } from "@/lib/auth/sessao";
import { PainelEdicao } from "@/componentes/painel-edicao";

export default async function Pagina({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sessao = await exigir("master");
  const { ok } = await searchParams;
  return <PainelEdicao sessao={sessao} ok={ok} />;
}
