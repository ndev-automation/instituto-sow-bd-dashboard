"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { removerCrianca } from "@/lib/dominio/lider-acoes";
import { ESTILO_BOTAO } from "@/componentes/formulario";

function Confirmar() {
  const { pending } = useFormStatus();
  return (
    <button className={`${ESTILO_BOTAO.perigo} !h-10 !px-4 text-sm`} disabled={pending}>
      {pending ? "Removendo…" : "Sim, remover"}
    </button>
  );
}

/** Remover pede confirmação: o cadastro da criança é apagado junto. */
export function Remover({ id, nome }: { id: string; nome: string }) {
  const [confirmando, setConfirmando] = useState(false);
  if (!confirmando) {
    return (
      <button type="button" onClick={() => setConfirmando(true)} className={`${ESTILO_BOTAO.perigo} !h-10 !px-4 text-sm`}>
        Remover
      </button>
    );
  }
  return (
    <form action={removerCrianca} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="inscricao_id" value={id} />
      <span className="text-sm text-tinta">Remover {nome.split(" ")[0]} da lista?</span>
      <Confirmar />
      <button type="button" onClick={() => setConfirmando(false)} className={`${ESTILO_BOTAO.secundario} !h-10 !px-4 text-sm`}>
        Cancelar
      </button>
    </form>
  );
}
