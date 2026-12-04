import { exigir } from "@/lib/auth/sessao";
import { PainelEdicao } from "@/componentes/painel-edicao";

export default async function Pagina() {
  const sessao = await exigir("equipe");
  return <PainelEdicao sessao={sessao} />;
}
