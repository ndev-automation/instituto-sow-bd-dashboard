"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { salvarCelula } from "@/lib/dominio/lider-acoes";
import type { MinhaCelula } from "@/lib/dominio/lider";
import { Aviso, Botao, Campo, ESTILO_BOTAO, Selecao } from "@/componentes/formulario";

type Ponto = { id: string; nome: string; bairro: string | null };

export function FormCelula({ celula: c, pontos }: { celula: MinhaCelula; pontos: Ponto[] }) {
  const [estado, acao, enviando] = useActionState(salvarCelula, undefined);
  const v = estado?.valores;
  const [ponto, setPonto] = useState(c.ponto_embarque_id ?? (c.ponto_embarque_sugerido ? "outro" : ""));
  return (
    <form key={JSON.stringify(v ?? null)} action={acao} className="mt-6 grid max-w-xl gap-5" noValidate>
      <Selecao rotulo="Onde o ônibus busca as crianças" name="ponto" value={ponto} onChange={(e) => setPonto(e.target.value)}>
        <option value="" disabled>Escolha</option>
        {pontos.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
            {p.bairro ? ` (${p.bairro})` : ""}
          </option>
        ))}
        <option value="outro">Outro lugar</option>
      </Selecao>
      {ponto === "outro" && (
        <Campo rotulo="Descreva o local" name="sugerido" defaultValue={v?.sugerido ?? c.ponto_embarque_sugerido ?? ""}
          erro={estado?.campos?.sugerido} dica="Rua, número, bairro e um ponto de referência." />
      )}
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Crianças previstas" name="criancas" type="number" inputMode="numeric" min={0} max={300}
          defaultValue={v?.criancas ?? c.criancas_estimadas ?? ""} />
        <Campo rotulo="Adultos que vão junto" name="adultos" type="number" inputMode="numeric" min={0} max={50}
          defaultValue={v?.adultos ?? c.adultos_estimados ?? ""} dica="Contando você." />
      </div>
      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
      <div className="flex flex-wrap gap-3">
        <Botao type="submit" carregando={enviando}>Salvar</Botao>
        <Link href="/dash-l" className={ESTILO_BOTAO.secundario}>Cancelar</Link>
      </div>
    </form>
  );
}
