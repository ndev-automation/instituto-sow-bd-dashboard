import Link from "next/link";
import { redirect } from "next/navigation";
import { comAcesso } from "@/lib/db";
import { exigir, identidade } from "@/lib/auth/sessao";
import { minhaCelula, pontos } from "@/lib/dominio/lider";
import { FormCelula } from "./form";

export default async function Pagina() {
  const sessao = await exigir("lider");
  const dados = await comAcesso(identidade(sessao), async (tx) => {
    const c = await minhaCelula(tx);
    return c?.aberta ? { c, pontos: await pontos(tx) } : null;
  });
  if (!dados) redirect("/dash-l");
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/dash-l" className="text-sm font-semibold text-roxo underline-offset-2 hover:underline">← Voltar para a célula</Link>
      <h1 className="mt-4 font-serif text-[2rem] leading-tight tracking-tight text-ameixa">Dados da célula</h1>
      <FormCelula celula={dados.c} pontos={dados.pontos} />
    </div>
  );
}
