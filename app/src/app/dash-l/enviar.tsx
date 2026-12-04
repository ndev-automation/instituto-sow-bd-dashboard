"use client";
import { useActionState, useState } from "react";
import { enviarCelula } from "@/lib/dominio/lider-acoes";
import { Aviso, Botao } from "@/componentes/formulario";

export function Enviar({ total, semFicha }: { total: number; semFicha: number }) {
  const [estado, acao, enviando] = useActionState(enviarCelula, undefined);
  const [confirmando, setConfirmando] = useState(false);
  const plural = total === 1 ? "criança" : "crianças";
  return (
    <div className="mt-4 grid gap-3">
      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
      {!confirmando ? (
        <div>
          <Botao type="button" onClick={() => setConfirmando(true)} disabled={total === 0}>
            Enviar {total} {plural}
          </Botao>
        </div>
      ) : (
        <form action={acao} className="rounded-lg border border-roxo bg-papel p-4">
          <p className="font-semibold text-ameixa">
            Enviar a lista com {total} {plural}?
          </p>
          {semFicha > 0 && (
            <p className="mt-1 text-sm text-alerta">
              {semFicha === 1 ? "1 criança está sem ficha assinada e vai ficar pendente." : `${semFicha} crianças estão sem ficha assinada e vão ficar pendentes.`}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Botao type="submit" carregando={enviando}>Sim, enviar</Botao>
            <Botao type="button" variante="secundario" onClick={() => setConfirmando(false)}>Ainda não</Botao>
          </div>
        </form>
      )}
    </div>
  );
}
