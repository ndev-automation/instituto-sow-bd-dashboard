import Link from "next/link";
import { comAcesso } from "@/lib/db";
import { exigir, identidade } from "@/lib/auth/sessao";
import { FormEdicao } from "./form";

export const metadata = { title: "Nova edição" };

export default async function Pagina() {
  const sessao = await exigir("master");
  const anterior = await comAcesso(identidade(sessao), async (tx) => {
    const [e] = await tx`select e.ano, e.nome, (select count(*)::int from grupo_edicao ge join grupo g on g.id = ge.grupo_id
                          where ge.edicao_id = e.id and ge.status <> 'rejeitado' and g.ativo) as celulas
                         from edicao e order by e.ano desc limit 1`;
    return e ? { ano: e.ano as number, nome: e.nome as string, celulas: e.celulas as number } : null;
  });
  const ano = Math.max(new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0), (anterior?.ano ?? 0) + 1);
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/dash-a" className="text-sm font-semibold text-roxo underline-offset-2 hover:underline">← Voltar ao painel</Link>
      <h1 className="mt-4 font-serif text-[2.1rem] leading-tight tracking-tight text-ameixa">Nova edição</h1>
      <p className="mt-1 text-mudo">
        Crie a edição do ano. Depois, gere o link de cada célula para as líderes cadastrarem as crianças.
      </p>
      <FormEdicao ano={ano} anterior={anterior} />
    </div>
  );
}
