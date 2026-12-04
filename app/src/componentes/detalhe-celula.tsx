import type { Celula, Inscrito } from "@/lib/dominio/painel";
import { AcoesCelula, AcoesInscricao } from "./conferencia";
import { ANDAMENTO, Etiqueta, INSCRICAO, prazoTexto, telefone } from "./etiqueta";

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-mudo">{rotulo}</dt>
      <dd className="mt-0.5 font-semibold text-ameixa">{children}</dd>
    </div>
  );
}

/** Resumo de uma célula e suas crianças. Usado pela administração, pela equipe e pela própria líder. */
export function DetalheCelula({ celula: c, inscritos, paraLider = false, conferir = false }: { celula: Celula; inscritos: Inscrito[]; paraLider?: boolean; conferir?: boolean }) {
  const aberta = ["nao_comecou", "em_andamento", "devolvido"].includes(c.andamento);
  const emConferencia = conferir && ["enviado", "em_conferencia"].includes(c.status);
  const completa = (i: Inscrito) => i.autorizacoes >= 3 && i.participa;
  const aguardando = inscritos.filter((i) => ["enviada", "pendente"].includes(i.status));
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="font-serif text-[2.1rem] leading-tight tracking-tight text-ameixa">{c.grupo_nome}</h1>
        <Etiqueta mapa={ANDAMENTO} valor={c.andamento} />
      </div>
      <p className="mt-1 font-mono text-sm text-mudo">
        {c.grupo_codigo} · {c.codigo}
      </p>

      {c.andamento === "devolvido" && c.motivo_status && (
        <p role="status" className="mt-5 rounded-md bg-erro-fundo px-4 py-3 text-erro">
          <strong className="font-semibold">Devolvido para correção:</strong> {c.motivo_status}
        </p>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-5 border-y border-linha py-5 sm:grid-cols-4">
        <Dado rotulo="Líder">
          {c.lider_nome}
          {!paraLider && c.lider_telefone && <span className="num block text-sm font-normal text-mudo">{telefone(c.lider_telefone)}</span>}
        </Dado>
        <Dado rotulo="Bairro">
          {c.bairro ?? "Não informado"}
          {c.municipio && <span className="block text-sm font-normal text-mudo">{c.municipio}</span>}
        </Dado>
        <Dado rotulo="Ponto de embarque">{c.ponto_embarque ?? "Não informado"}</Dado>
        <Dado rotulo="Prazo para enviar">
          <span className="num">{c.prazo}</span>
          {aberta && <span className="block text-sm font-normal text-mudo">{prazoTexto(c.dias_restantes)}</span>}
        </Dado>
      </dl>

      {emConferencia && (
        <AcoesCelula id={c.grupo_edicao_id} aguardando={inscritos.filter((i) => i.status === "enviada").length}
          completas={aguardando.filter(completa).length} />
      )}

      <div className="mt-9 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-serif text-2xl text-ameixa">Crianças</h2>
        <p className="num text-sm text-mudo">
          {c.criancas} cadastradas{c.criancas_estimadas != null ? ` de ${c.criancas_estimadas} estimadas` : ""} · {c.adultos}{" "}
          {c.adultos === 1 ? "adulto" : "adultos"}
        </p>
      </div>

      {inscritos.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-[#d6cbd7] bg-papel px-6 py-10 text-center">
          <p className="font-semibold text-ameixa">Nenhuma criança cadastrada ainda</p>
          <p className="mt-1 text-sm text-mudo">
            {paraLider ? "O cadastro das crianças por aqui será liberado em breve." : "A líder ainda não começou o cadastro desta célula."}
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border border-linha bg-papel">
          <table className={`w-full border-collapse text-left text-sm ${emConferencia ? "min-w-[860px]" : "min-w-[620px]"}`}>
            <thead>
              <tr className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-ouro-tinta">
                <th className="px-4 py-3 font-bold">Criança</th>
                <th className="px-3 py-3 text-right font-bold">Idade</th>
                <th className="px-3 py-3 font-bold">Camiseta</th>
                <th className="px-3 py-3 font-bold">Responsável</th>
                <th className="px-3 py-3 font-bold">Autorizações</th>
                <th className="px-3 py-3 font-bold">Situação</th>
                {emConferencia && <th className="px-3 py-3 font-bold">Conferência</th>}
              </tr>
            </thead>
            <tbody>
              {inscritos.map((i) => (
                <tr key={i.id} className="border-t border-linha">
                  <td className="px-4 py-3">
                    <span className="font-semibold text-ameixa">{i.nome}</span>
                    <span className="block font-mono text-xs text-mudo">{i.codigo}</span>
                  </td>
                  <td className="num px-3 py-3 text-right">
                    {i.idade ?? "?"}
                    {i.fora_da_faixa && <span className="block text-xs font-semibold text-alerta">fora da faixa</span>}
                  </td>
                  <td className="num px-3 py-3">{i.tamanho_camiseta ?? ""}</td>
                  <td className="px-3 py-3">
                    {i.responsavel ?? <span className="text-alerta">Falta informar</span>}
                    {!paraLider && i.responsavel_telefone && <span className="num block text-xs text-mudo">{telefone(i.responsavel_telefone)}</span>}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`num ${i.autorizacoes < 3 ? "font-semibold text-alerta" : ""}`}>{i.autorizacoes} de 3</span>
                    {i.imagem_negada && <span className="block text-xs text-mudo">sem uso de imagem</span>}
                  </td>
                  <td className="px-3 py-3">
                    <Etiqueta mapa={INSCRICAO} valor={i.status} />
                    {i.motivo_status && <span className="mt-1 block max-w-[14rem] text-xs text-mudo">{i.motivo_status}</span>}
                  </td>
                  {emConferencia && (
                    <td className="px-3 py-3">
                      <AcoesInscricao key={`${i.id}-${i.status}`} id={i.id} status={i.status} completa={completa(i)} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
