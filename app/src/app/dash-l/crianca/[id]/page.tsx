import Link from "next/link";
import { redirect } from "next/navigation";
import { comAcesso } from "@/lib/db";
import { exigir, identidade } from "@/lib/auth/sessao";
import { ficha, minhaCelula } from "@/lib/dominio/lider";
import { FormCrianca } from "../form";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await exigir("lider");
  const { id } = await params;
  const f = /^[0-9]{1,18}$/.test(id)
    ? await comAcesso(identidade(sessao), async (tx) => ((await minhaCelula(tx))?.aberta ? ficha(tx, id) : null))
    : null;
  if (!f) redirect("/dash-l");
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/dash-l" className="text-sm font-semibold text-roxo underline-offset-2 hover:underline">← Voltar para a célula</Link>
      <h1 className="mt-4 font-serif text-[2rem] leading-tight tracking-tight text-ameixa">Corrigir cadastro</h1>
      <FormCrianca ficha={f} />
    </div>
  );
}
