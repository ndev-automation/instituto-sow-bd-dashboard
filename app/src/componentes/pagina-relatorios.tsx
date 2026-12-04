import Link from "next/link";
import { comAcesso } from "@/lib/db";
import { identidade, type Sessao } from "@/lib/auth/sessao";
import { PAINEL } from "@/lib/auth/perfis";
import { edicaoAtual } from "@/lib/dominio/painel";
import { RELATORIOS, relatorio, totais, type Linha, type Relatorio } from "@/lib/dominio/relatorios";
import { definicoes, lerFiltros, paraQuery, resumo } from "@/lib/dominio/filtros";
import { ESTILO_BOTAO } from "./formulario";
import { FiltrosRelatorio, type CampoFiltro } from "./filtros-relatorio";

export function TabelaRelatorio({ r, linhas }: { r: Relatorio; linhas: Linha[] }) {
  const total = totais(r, linhas);
  if (linhas.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[#d6cbd7] bg-papel px-6 py-10 text-center print:border-0">
        <p className="font-semibold text-ameixa">Nada para mostrar neste relatório</p>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-linha bg-papel print:overflow-visible print:border-0">
      <table className="w-full border-collapse text-left text-sm print:text-[9pt]">
        <thead>
          <tr className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-ouro-tinta">
            {r.colunas.map((c) => (
              <th key={c.chave} className={`whitespace-nowrap px-3 py-3 font-bold first:pl-4 ${c.numero ? "text-right" : ""}`}>{c.rotulo}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, n) => (
            <tr key={n} className="border-t border-linha break-inside-avoid">
              {r.colunas.map((c) => (
                <td key={c.chave} className={`px-3 py-2.5 align-top first:pl-4 ${c.numero ? "num text-right" : ""} ${(c.largura ?? 14) < 26 ? "whitespace-nowrap" : "min-w-[14rem]"}`}>{l[c.chave] ?? ""}</td>
              ))}
            </tr>
          ))}
          {total && (
            <tr className="border-t-2 border-ouro font-semibold text-ameixa">
              {r.colunas.map((c) => (
                <td key={c.chave} className={`px-3 py-2.5 first:pl-4 ${c.numero ? "num text-right" : ""}`}>{total[c.chave] ?? ""}</td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

type Params = Record<string, string | string[] | undefined>;

/** Página de relatórios. Master vê e exporta; equipe só vê. Os filtros valem também para o Excel e a impressão. */
export async function PaginaRelatorios({ sessao, params }: { sessao: Sessao; params: Params }) {
  const id = Array.isArray(params.r) ? params.r[0] : params.r;
  const r = relatorio(id ?? "") ?? RELATORIOS[0];
  const base = `${PAINEL[sessao.perfil]}/relatorios`;
  const podeExportar = sessao.perfil === "master";
  const f = lerFiltros(params, r.filtros);
  const dados = await comAcesso(identidade(sessao), async (tx) => {
    const e = await edicaoAtual(tx);
    if (!e) return null;
    const [linhas, defs] = await Promise.all([r.consultar(tx, e.id, f), definicoes(tx, e.id, r.filtros, f)]);
    return { e, linhas, defs };
  });
  const ativos = Object.values(f).filter((v) => v !== null && v !== "").length;
  const q = paraQuery(f);
  const sufixo = `?r=${r.id}${q ? `&${q}` : ""}`;
  const campos: CampoFiltro[] = (dados?.defs ?? []).map((d) => ({
    chave: d.chave, rotulo: d.rotulo, tipo: d.tipo, opcoes: d.opcoes, valor: f[d.chave] === null ? "" : String(f[d.chave]),
  }));

  return (
    <>
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-ouro-tinta">{dados?.e.nome ?? "Sem edição aberta"}</p>
      <h1 className="mt-1.5 font-serif text-[2.1rem] leading-tight tracking-tight text-ameixa">Relatórios</h1>

      <nav aria-label="Escolher relatório" className="mt-6 flex flex-wrap gap-1.5">
        {RELATORIOS.map((x) => {
          const ativo = x.id === r.id;
          return (
            <Link key={x.id} href={`${base}?r=${x.id}`} aria-current={ativo ? "page" : undefined}
              className={`inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold transition-colors duration-150 ${
                ativo ? "border-roxo bg-roxo text-papel" : "border-[#d6cbd7] bg-papel text-roxo hover:border-lilas hover:bg-lilas-claro"}`}>
              {x.titulo}
            </Link>
          );
        })}
      </nav>

      {dados && campos.length > 0 && (
        <FiltrosRelatorio key={`${r.id}?${q}`} acao={base} relatorio={r.id} campos={campos} ativos={ativos} limpar={`${base}?r=${r.id}`} />
      )}

      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl text-ameixa">{r.titulo}</h2>
          <p className="mt-1 text-sm text-mudo">
            {r.descricao}{" "}
            {dados && (
              <strong className="num font-semibold text-ameixa">
                {dados.linhas.length} {dados.linhas.length === 1 ? "linha" : "linhas"}{ativos > 0 ? " com os filtros" : ""}.
              </strong>
            )}
          </p>
          {dados && ativos > 0 && <p className="mt-1 text-sm text-mudo">Filtros: {resumo(dados.defs, f)}</p>}
        </div>
        {podeExportar && dados && dados.linhas.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <a href={`${base}/exportar${sufixo}`} className={`${ESTILO_BOTAO.primario} !h-10 !px-4 text-sm`}>
              {ativos > 0 ? "Baixar Excel filtrado" : "Baixar Excel"}
            </a>
            <a href={`${base}/imprimir${sufixo}`} target="_blank" rel="noopener" className={`${ESTILO_BOTAO.secundario} !h-10 !px-4 text-sm`}>
              Imprimir ou salvar PDF
            </a>
          </div>
        )}
      </div>
      {r.nominal && podeExportar && (
        <p className="mt-3 text-sm text-mudo">
          Este relatório tem nomes e contatos de crianças e famílias. Cada exportação fica registrada. Compartilhe só com quem precisa.
        </p>
      )}
      {!podeExportar && <p className="mt-3 text-sm text-mudo">Exportar para Excel ou PDF é feito pela administração.</p>}

      <div className="mt-5">{dados && <TabelaRelatorio r={r} linhas={dados.linhas} />}</div>
    </>
  );
}
