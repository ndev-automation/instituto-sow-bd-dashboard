import Link from "next/link";
import { comAcesso } from "@/lib/db";
import { exigir, identidade } from "@/lib/auth/sessao";
import { cartoes, minhaCelula, sugestoes } from "@/lib/dominio/lider";
import { Etiqueta, INSCRICAO, prazoTexto } from "@/componentes/etiqueta";
import { Aviso, ESTILO_BOTAO } from "@/componentes/formulario";
import { Enviar } from "./enviar";
import { Remover } from "./remover";

const OK: Record<string, string> = {
  crianca: "Criança salva.",
  removida: "Criança removida da lista.",
  celula: "Dados da célula salvos.",
  enviado: "Célula enviada para conferência. A equipe do Instituto SOW vai conferir os cadastros.",
};

export default async function Pagina({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sessao = await exigir("lider");
  const { ok } = await searchParams;
  const dados = await comAcesso(identidade(sessao), async (tx) => {
    const c = await minhaCelula(tx);
    if (!c) return null;
    return { c, lista: await cartoes(tx, c.id), sug: c.aberta ? await sugestoes(tx) : [] };
  });

  if (!dados) {
    return (
      <div className="rounded-lg border border-linha bg-papel p-8">
        <h1 className="font-serif text-2xl text-ameixa">O prazo deste link terminou</h1>
        <p className="mt-2 text-mudo">O que você já tinha preenchido continua guardado. Para reabrir, fale com a equipe do Instituto SOW.</p>
      </div>
    );
  }
  const { c, lista, sug } = dados;
  const semFicha = lista.filter((i) => i.autorizacoes < 3).length;
  const temPonto = !!(c.ponto_embarque_id || c.ponto_embarque_sugerido);

  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-ouro-tinta">{c.edicao_nome}</p>
      <h1 className="mt-1.5 font-serif text-[2.1rem] leading-tight tracking-tight text-ameixa">{c.grupo_nome}</h1>

      <div className="mt-5 grid gap-3">
        {ok && OK[ok] && <Aviso tom="ok">{OK[ok]}</Aviso>}
        {c.status === "devolvido" && (
          <Aviso tom="erro">
            <strong className="font-semibold">A equipe devolveu para correção:</strong> {c.motivo_status}
          </Aviso>
        )}
        {c.aberta ? (
          <Aviso tom="info">
            Você pode cadastrar e corrigir até <strong className="font-semibold">{c.prazo}</strong> ({prazoTexto(c.dias_restantes)}). Depois
            disso o link fecha.
          </Aviso>
        ) : (
          <Aviso tom="info">Célula enviada. Agora a equipe confere os cadastros. Se precisar de correção, ela devolve para você.</Aviso>
        )}
      </div>

      <section className="mt-8 border-t border-linha pt-6" aria-labelledby="t-celula">
        <div className="flex items-start justify-between gap-4">
          <h2 id="t-celula" className="font-serif text-2xl text-ameixa">Dados da célula</h2>
          {c.aberta && <Link href="/dash-l/celula" className={`${ESTILO_BOTAO.secundario} !h-10 !px-4 text-sm`}>{temPonto ? "Alterar" : "Preencher"}</Link>}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 text-[0.95rem]">
          <div className="col-span-2">
            <dt className="text-sm text-mudo">Ponto de embarque</dt>
            <dd className={temPonto ? "font-semibold text-ameixa" : "font-semibold text-alerta"}>
              {c.ponto_embarque ?? c.ponto_embarque_sugerido ?? "Falta informar"}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-mudo">Crianças previstas</dt>
            <dd className="num font-semibold text-ameixa">{c.criancas_estimadas ?? "Falta informar"}</dd>
          </div>
          <div>
            <dt className="text-sm text-mudo">Adultos que vão junto</dt>
            <dd className="num font-semibold text-ameixa">{c.adultos_estimados ?? "Falta informar"}</dd>
          </div>
        </dl>
      </section>

      <section className="mt-8 border-t border-linha pt-6" aria-labelledby="t-criancas">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="t-criancas" className="font-serif text-2xl text-ameixa">Crianças</h2>
            <p className="num mt-0.5 text-sm text-mudo">
              {lista.length} {lista.length === 1 ? "cadastrada" : "cadastradas"}
              {semFicha > 0 && <span className="font-semibold text-alerta"> · {semFicha} sem ficha assinada</span>}
            </p>
          </div>
          {c.aberta && <Link href="/dash-l/crianca/nova" className={`${ESTILO_BOTAO.primario} !h-11 shrink-0 !px-4`}>Adicionar criança</Link>}
        </div>

        {lista.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-[#d6cbd7] bg-papel px-6 py-9 text-center">
            <p className="font-semibold text-ameixa">Nenhuma criança cadastrada ainda</p>
            <p className="mt-1 text-sm text-mudo">Toque em Adicionar criança para começar. Dá para salvar e continuar depois.</p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-2.5">
            {lista.map((i) => (
              <li key={i.id} className="rounded-lg border border-linha bg-papel px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-ameixa">{i.nome}</p>
                    <p className="num mt-0.5 text-sm text-mudo">
                      {i.idade ?? "?"} anos · camiseta {i.tamanho_camiseta ?? "?"}
                      {i.responsavel ? ` · ${i.responsavel}` : ""}
                    </p>
                  </div>
                  {(!c.aberta || i.status !== "rascunho") && <Etiqueta mapa={INSCRICAO} valor={i.status} />}
                </div>
                {i.motivo_status && (
                  <p className="mt-2 rounded-md bg-alerta-fundo px-3 py-2 text-sm text-alerta">
                    <strong className="font-semibold">Equipe:</strong> {i.motivo_status}
                  </p>
                )}
                {(i.fora_da_faixa || i.autorizacoes < 3 || i.imagem_negada) && (
                  <p className="mt-2 text-sm">
                    {i.autorizacoes < 3 && <span className="font-semibold text-alerta">Falta a ficha assinada. </span>}
                    {i.fora_da_faixa && (
                      <span className="font-semibold text-alerta">
                        Fora da faixa de {c.idade_minima} a {c.idade_maxima} anos: a equipe vai analisar.{" "}
                      </span>
                    )}
                    {i.imagem_negada && <span className="text-mudo">Sem autorização de fotos e vídeos.</span>}
                  </p>
                )}
                {c.aberta && i.status === "rascunho" && (
                  <div className="mt-3 flex gap-2">
                    <Link href={`/dash-l/crianca/${i.id}`} className={`${ESTILO_BOTAO.secundario} !h-10 !px-4 text-sm`}>Corrigir</Link>
                    <Remover id={i.id} nome={i.nome} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {sug.length > 0 && (
          <div className="mt-6">
            <h3 className="font-semibold text-ameixa">Participaram com a sua célula antes</h3>
            <p className="text-sm text-mudo">Toque para inscrever de novo sem digitar o nome.</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {sug.map((s) => (
                <li key={s.crianca_id}>
                  <Link href={`/dash-l/crianca/nova?reaproveitar=${s.crianca_id}`}
                    className="inline-flex h-10 items-center rounded-full border border-[#d6cbd7] bg-papel px-4 text-sm font-semibold text-roxo transition-colors duration-150 hover:border-lilas hover:bg-lilas-claro">
                    + {s.nome}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {c.aberta && (
        <section className="mt-8 border-t border-linha pt-6" aria-labelledby="t-enviar">
          <h2 id="t-enviar" className="font-serif text-2xl text-ameixa">Enviar para conferência</h2>
          <p className="mt-1 text-[0.95rem] text-mudo">
            Quando terminar, envie a lista para a equipe. Depois de enviar você não consegue mais alterar, a não ser que a equipe devolva.
          </p>
          <Enviar total={lista.length} semFicha={semFicha} />
        </section>
      )}
    </div>
  );
}
