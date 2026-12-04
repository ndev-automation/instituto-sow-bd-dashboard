"use client";
import { useActionState, useState } from "react";
import { aprovarCelula, aprovarCompletas, decidirInscricao, devolverCelula } from "@/lib/dominio/conferencia-acoes";
import { AreaTexto, Aviso, Botao, Campo } from "./formulario";

const PEQUENO = "!h-9 !px-3 text-sm";

/** Botões de decisão de uma criança, na tabela da célula. */
export function AcoesInscricao({ id, status, completa }: { id: string; status: string; completa: boolean }) {
  const [estado, acao, enviando] = useActionState(decidirInscricao, undefined);
  const [motivo, setMotivo] = useState<null | "pendente" | "rejeitar">(null);

  if (["aprovada", "rejeitada"].includes(status)) {
    return (
      <form action={acao}>
        <input type="hidden" name="inscricao_id" value={id} />
        <input type="hidden" name="acao" value="reabrir" />
        <button disabled={enviando} className="text-sm font-semibold text-roxo underline-offset-2 hover:underline disabled:opacity-60">
          Desfazer
        </button>
        {estado?.erro && <p className="mt-1 text-xs text-erro">{estado.erro}</p>}
      </form>
    );
  }
  if (!["enviada", "pendente"].includes(status)) return null;

  return (
    <div className="grid gap-2">
      {!motivo ? (
        <div className="flex flex-wrap gap-1.5">
          <form action={acao}>
            <input type="hidden" name="inscricao_id" value={id} />
            <input type="hidden" name="acao" value="aprovar" />
            <Botao type="submit" carregando={enviando} disabled={!completa} className={PEQUENO}
              title={completa ? undefined : "Falta a ficha assinada"}>
              Aprovar
            </Botao>
          </form>
          {status !== "pendente" && (
            <Botao type="button" variante="secundario" className={PEQUENO} onClick={() => setMotivo("pendente")}>Pendente</Botao>
          )}
          <Botao type="button" variante="perigo" className={PEQUENO} onClick={() => setMotivo("rejeitar")}>Rejeitar</Botao>
        </div>
      ) : (
        <form action={acao} className="grid gap-2">
          <input type="hidden" name="inscricao_id" value={id} />
          <input type="hidden" name="acao" value={motivo} />
          <label className="text-xs font-semibold text-ameixa">
            {motivo === "pendente" ? "O que está faltando?" : "Motivo da rejeição"}
            <input name="motivo" required autoFocus maxLength={200}
              className="mt-1 h-9 w-full rounded-md border border-[#cfc4c9] bg-papel px-2.5 text-sm font-normal text-tinta focus:border-lilas focus:outline-none" />
          </label>
          <div className="flex gap-1.5">
            <Botao type="submit" carregando={enviando} variante={motivo === "rejeitar" ? "perigo" : "primario"} className={PEQUENO}>Confirmar</Botao>
            <Botao type="button" variante="secundario" className={PEQUENO} onClick={() => setMotivo(null)}>Cancelar</Botao>
          </div>
        </form>
      )}
      {estado?.erro && <p className="text-xs font-medium text-erro">{estado.erro}</p>}
    </div>
  );
}

/** Ações da célula inteira: aprovar as fichas completas, aprovar a célula e devolver para a líder. */
export function AcoesCelula({ id, aguardando, completas }: { id: string; aguardando: number; completas: number }) {
  const [lote, aprovarLote, aprovandoLote] = useActionState(aprovarCompletas, undefined);
  const [celula, aprovar, aprovando] = useActionState(aprovarCelula, undefined);
  const [dev, devolver, devolvendo] = useActionState(devolverCelula, undefined);
  const [abrirDevolver, setAbrirDevolver] = useState(false);
  const retorno = dev ?? celula ?? lote;

  return (
    <section className="mt-6 rounded-lg border border-linha bg-papel p-5" aria-labelledby="t-conf">
      <h2 id="t-conf" className="font-serif text-xl text-ameixa">Conferência</h2>
      <p className="num mt-1 text-sm text-mudo">
        {aguardando === 0
          ? "Todas as crianças já foram conferidas."
          : `${aguardando} ${aguardando === 1 ? "criança espera" : "crianças esperam"} conferência, ${completas} com a ficha completa.`}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {completas > 0 && (
          <form action={aprovarLote}>
            <input type="hidden" name="grupo_edicao_id" value={id} />
            <Botao type="submit" carregando={aprovandoLote}>Aprovar as {completas} com ficha completa</Botao>
          </form>
        )}
        <form action={aprovar}>
          <input type="hidden" name="grupo_edicao_id" value={id} />
          <Botao type="submit" variante={aguardando === 0 ? "primario" : "secundario"} carregando={aprovando} disabled={aguardando > 0}
            title={aguardando > 0 ? "Confira todas as crianças antes" : undefined}>
            Aprovar célula
          </Botao>
        </form>
        <Botao type="button" variante="perigo" onClick={() => setAbrirDevolver((v) => !v)} aria-expanded={abrirDevolver}>
          Devolver para a líder
        </Botao>
      </div>
      {retorno?.erro && <div className="mt-3"><Aviso tom="erro">{retorno.erro}</Aviso></div>}
      {retorno?.ok && <div className="mt-3"><Aviso tom="ok">{retorno.ok}</Aviso></div>}
      {abrirDevolver && (
        <form action={devolver} className="mt-4 grid max-w-md gap-4 border-t border-linha pt-4">
          <input type="hidden" name="grupo_edicao_id" value={id} />
          <AreaTexto rotulo="O que a líder precisa corrigir" name="motivo" required maxLength={300}
            dica="A líder vê esta mensagem no painel dela." />
          <Campo rotulo="Prazo para a correção" name="data" type="date" required dica="Vale até o fim do dia escolhido." />
          <div>
            <Botao type="submit" variante="perigo" carregando={devolvendo}>Devolver</Botao>
          </div>
        </form>
      )}
    </section>
  );
}
