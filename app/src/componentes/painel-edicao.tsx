import { comAcesso } from "@/lib/db";
import { identidade, type Sessao } from "@/lib/auth/sessao";
import { PAINEL } from "@/lib/auth/perfis";
import { celulas, edicaoAtual, idades, localidades, totais } from "@/lib/dominio/painel";
import Link from "next/link";
import { GraficoIdades } from "./grafico-idades";
import { Aviso, ESTILO_BOTAO } from "./formulario";
import { TabelaCelulas } from "./tabela-celulas";

function Indicador({ rotulo, valor, detalhe }: { rotulo: string; valor: number; detalhe?: string }) {
  return (
    <div className="px-5 py-4 first:pl-0 sm:py-1">
      <dt className="text-sm text-mudo">{rotulo}</dt>
      <dd className="num mt-1 font-serif text-[2.4rem] leading-none text-ameixa">{valor}</dd>
      {detalhe && <dd className="mt-1.5 text-[0.8rem] text-mudo">{detalhe}</dd>}
    </div>
  );
}

const dias = (n: number, quando: string) =>
  n > 1 ? `em ${n} dias` : n === 1 ? "amanhã" : n === 0 ? "hoje" : `${quando} há ${-n} ${n === -1 ? "dia" : "dias"}`;

/** Painel da edição, usado pela administração (/dash-a) e pela equipe (/dash-e). */
export async function PainelEdicao({ sessao, ok }: { sessao: Sessao; ok?: string }) {
  const dados = await comAcesso(identidade(sessao), async (tx) => {
    const edicao = await edicaoAtual(tx);
    if (!edicao) return null;
    return {
      edicao,
      totais: await totais(tx, edicao.id),
      celulas: await celulas(tx, edicao.id),
      idades: await idades(tx, edicao.id),
      localidades: await localidades(tx, edicao.id),
    };
  });

  if (!dados) {
    return (
      <div className="rounded-lg border border-linha bg-papel p-8">
        <h1 className="font-serif text-2xl text-ameixa">Nenhuma edição aberta</h1>
        <p className="mt-2 text-mudo">
          {sessao.perfil === "master" ? "Crie a edição do ano para começar." : "Quando a administração criar a edição, o painel dela aparece aqui."}
        </p>
        {sessao.perfil === "master" && <Link href="/dash-a/edicao/nova" className={`${ESTILO_BOTAO.primario} mt-5`}>Criar edição</Link>}
      </div>
    );
  }
  const { edicao: e, totais: t } = dados;
  const master = sessao.perfil === "master";
  const maior = Math.max(1, ...dados.localidades.map((l) => l.criancas));

  return (
    <>
      {ok === "edicao" && <div className="mb-6"><Aviso tom="ok">Edição criada. Agora gere o link de cada célula para as líderes.</Aviso></div>}
      {master && e.dias_evento < 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-linha bg-papel px-5 py-4">
          <p className="text-ameixa">
            <strong className="font-semibold">{e.nome}</strong> já aconteceu. Os dados ficam guardados para consulta.
          </p>
          <Link href="/dash-a/edicao/nova" className={`${ESTILO_BOTAO.primario} !h-10 !px-4 text-sm`}>Criar a edição de {e.ano + 1}</Link>
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-ouro-tinta">{e.nome}</p>
          <h1 className="mt-1.5 font-serif text-[2.1rem] leading-tight tracking-tight text-ameixa">Painel da edição</h1>
        </div>
        <dl className="flex gap-8 text-sm">
          <div>
            <dt className="text-mudo">Prazo das líderes</dt>
            <dd className="font-semibold text-ameixa">
              <span className="num">{e.prazo}</span> · {dias(e.dias_prazo, "venceu")}
            </dd>
          </div>
          <div>
            <dt className="text-mudo">Evento</dt>
            <dd className="font-semibold text-ameixa">
              <span className="num">{e.data}</span> · {dias(e.dias_evento, "foi")}
            </dd>
          </div>
        </dl>
      </div>

      <dl className="mt-7 grid grid-cols-2 divide-linha border-y border-linha py-4 sm:grid-cols-4 sm:divide-x">
        <Indicador rotulo="Crianças cadastradas" valor={t.criancas} detalhe={`de ${t.estimadas} estimadas pelas líderes`} />
        <Indicador rotulo="Aprovadas" valor={t.aprovadas} detalhe={`${t.rascunhos} ainda em rascunho`} />
        <Indicador rotulo="A conferir" valor={t.a_conferir} detalhe={`${t.autorizacoes_pendentes} com autorização pendente`} />
        <Indicador rotulo="Células que enviaram" valor={t.grupos_enviados} detalhe={`de ${t.grupos} células · ${t.adultos} adultos`} />
      </dl>

      <section className="mt-10" aria-labelledby="t-celulas">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="t-celulas" className="font-serif text-2xl text-ameixa">
            Células e prazo
          </h2>
          {master && e.dias_evento >= 0 && (
            <Link href="/dash-a/celulas/nova" className={`${ESTILO_BOTAO.secundario} !h-10 !px-4 text-sm`}>Nova célula</Link>
          )}
        </div>
        <p className="mb-4 mt-1 text-sm text-mudo">
          {master
            ? "Toque no nome da célula para ver as crianças. Em vermelho, quem tem 3 dias ou menos para enviar."
            : "Toque no nome da célula para ver as crianças e conferir os cadastros."}
        </p>
        <TabelaCelulas celulas={dados.celulas} base={PAINEL[sessao.perfil]} mostrarLink={master} />
      </section>

      <div className="mt-12 grid gap-x-12 gap-y-10 lg:grid-cols-2">
        <section aria-labelledby="t-idades">
          <h2 id="t-idades" className="font-serif text-2xl text-ameixa">
            Crianças por idade
          </h2>
          <div className="mt-4">
            <GraficoIdades dados={dados.idades} minima={e.idade_minima} maxima={e.idade_maxima} />
          </div>
        </section>

        <section aria-labelledby="t-bairros">
          <h2 id="t-bairros" className="font-serif text-2xl text-ameixa">
            Crianças por bairro
          </h2>
          <ul className="mt-4 grid gap-2.5">
            {dados.localidades.map((l) => (
              <li key={`${l.municipio}-${l.bairro}`} className="grid grid-cols-[minmax(0,11rem)_1fr_2.5rem] items-center gap-3 text-sm">
                <span className="truncate">
                  <span className="font-semibold text-ameixa">{l.bairro}</span>
                  <span className="text-mudo"> · {l.municipio}</span>
                </span>
                <span className="h-2 rounded-full bg-lilas" style={{ width: `${Math.max(2, (l.criancas / maior) * 100)}%` }} />
                <span className="num text-right font-semibold text-ameixa">{l.criancas}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
