"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { criarEdicao } from "@/lib/dominio/edicao-acoes";
import { Aviso, Botao, Campo, ESTILO_BOTAO, Marcar } from "@/componentes/formulario";

const menos14 = (data: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return "";
  const d = new Date(data + "T12:00:00");
  d.setDate(d.getDate() - 14);
  return d.toISOString().slice(0, 10);
};

export function FormEdicao({ ano, anterior }: { ano: number; anterior: { ano: number; nome: string; celulas: number } | null }) {
  const [estado, acao, enviando] = useActionState(criarEdicao, undefined);
  const v = estado?.valores;
  const e = estado?.campos ?? {};
  const [data, setData] = useState(v?.data ?? "");
  const [prazo, setPrazo] = useState(v?.prazo ?? "");
  const [prazoTocado, setPrazoTocado] = useState(!!v?.prazo);

  return (
    <form key={JSON.stringify(v ?? null)} action={acao} className="mt-7 grid gap-5" noValidate>
      <div className="grid grid-cols-[8rem_1fr] gap-4">
        <Campo rotulo="Ano" name="ano" type="number" inputMode="numeric" defaultValue={v?.ano ?? ano} erro={e.ano} required />
        <Campo rotulo="Nome da edição" name="nome" defaultValue={v?.nome ?? `DiverSOW DAY ${ano}`} erro={e.nome} required />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Data do evento" name="data" type="date" value={data} erro={e.data} required
          onChange={(ev) => { setData(ev.target.value); if (!prazoTocado) setPrazo(menos14(ev.target.value)); }} />
        <Campo rotulo="Horário de início" name="hora" type="time" defaultValue={v?.hora ?? "15:00"} erro={e.hora} />
      </div>
      <Campo rotulo="Local" name="local" defaultValue={v?.local ?? ""} maxLength={300} dica="Nome do lugar e endereço." />
      <Campo rotulo="Prazo para as líderes enviarem" name="prazo" type="date" value={prazo} erro={e.prazo} required
        onChange={(ev) => { setPrazo(ev.target.value); setPrazoTocado(true); }}
        dica="Sugestão automática: 14 dias antes do evento. O link de cada líder fecha no fim desse dia." />
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Idade mínima" name="idade_min" type="number" inputMode="numeric" min={0} max={25} defaultValue={v?.idade_min ?? 5} erro={e.idadeMin} />
        <Campo rotulo="Idade máxima" name="idade_max" type="number" inputMode="numeric" min={0} max={25} defaultValue={v?.idade_max ?? 12} erro={e.idadeMax} />
      </div>
      {anterior && anterior.celulas > 0 && (
        <Marcar name="trazer_celulas" defaultChecked={v ? v.trazer_celulas === "on" : true}
          rotulo={`Trazer as ${anterior.celulas} células de ${anterior.nome}`}
          dica="Cada célula entra em rascunho, com a mesma líder e o mesmo ponto de embarque, sem crianças. A líder vê as crianças do ano anterior como sugestão." />
      )}
      <p className="text-sm text-mudo">Nesta edição a data de nascimento das crianças é obrigatória.</p>
      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
      <div className="flex flex-wrap gap-3">
        <Botao type="submit" carregando={enviando}>Criar edição</Botao>
        <Link href="/dash-a" className={ESTILO_BOTAO.secundario}>Cancelar</Link>
      </div>
    </form>
  );
}
