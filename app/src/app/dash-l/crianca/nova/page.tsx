import Link from "next/link";
import { redirect } from "next/navigation";
import { comAcesso } from "@/lib/db";
import { exigir, identidade } from "@/lib/auth/sessao";
import { minhaCelula, sugestoes } from "@/lib/dominio/lider";
import { FormCrianca } from "../form";

export default async function Pagina({ searchParams }: { searchParams: Promise<{ reaproveitar?: string }> }) {
  const sessao = await exigir("lider");
  const { reaproveitar } = await searchParams;
  const dados = await comAcesso(identidade(sessao), async (tx) => {
    const c = await minhaCelula(tx);
    if (!c?.aberta) return null;
    const s = reaproveitar ? (await sugestoes(tx)).find((x) => x.crianca_id === reaproveitar) : undefined;
    return { c, s };
  });
  if (!dados || (reaproveitar && !dados.s)) redirect("/dash-l");
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/dash-l" className="text-sm font-semibold text-roxo underline-offset-2 hover:underline">← Voltar para a célula</Link>
      <h1 className="mt-4 font-serif text-[2rem] leading-tight tracking-tight text-ameixa">Adicionar criança</h1>
      <p className="mt-1 text-mudo">
        {dados.c.grupo_nome} · faixa de {dados.c.idade_minima} a {dados.c.idade_maxima} anos
      </p>
      <FormCrianca reaproveitar={dados.s?.crianca_id} nomeFixo={dados.s?.nome} />
    </div>
  );
}
