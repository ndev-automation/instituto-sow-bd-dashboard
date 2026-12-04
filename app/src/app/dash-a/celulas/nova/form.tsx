"use client";
import Link from "next/link";
import { useActionState } from "react";
import { criarCelula } from "@/lib/dominio/edicao-acoes";
import { Aviso, Botao, Campo, ESTILO_BOTAO, Selecao } from "@/componentes/formulario";

export function FormNovaCelula() {
  const [estado, acao, enviando] = useActionState(criarCelula, undefined);
  const v = estado?.valores;
  const e = estado?.campos ?? {};
  return (
    <form key={JSON.stringify(v ?? null)} action={acao} className="mt-7 grid gap-5" noValidate>
      <div className="grid grid-cols-[1fr_10rem] gap-4">
        <Campo rotulo="Nome da célula" name="nome" defaultValue={v?.nome ?? "Célula "} erro={e.nome} required />
        <Selecao rotulo="Faixa" name="faixa" defaultValue={v?.faixa ?? "infantil"}>
          <option value="infantil">Infantil</option>
          <option value="juvenil">Juvenil</option>
          <option value="mista">Mista</option>
        </Selecao>
      </div>
      <fieldset className="grid gap-4 border-t border-linha pt-5">
        <legend className="sr-only">Líder</legend>
        <h2 className="font-serif text-xl text-ameixa">Líder</h2>
        <Campo rotulo="Nome completo" name="lider" defaultValue={v?.lider ?? ""} erro={e.lider} autoComplete="off" required />
        <Campo rotulo="Celular com DDD" name="telefone" type="tel" inputMode="numeric" placeholder="65 99999-0000"
          defaultValue={v?.telefone ?? ""} erro={e.telefone} required
          dica="A líder confirma o link com os 4 últimos números deste celular." />
      </fieldset>
      <fieldset className="grid gap-4 border-t border-linha pt-5">
        <legend className="sr-only">Local</legend>
        <h2 className="font-serif text-xl text-ameixa">Onde fica</h2>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Bairro" name="bairro" defaultValue={v?.bairro ?? ""} erro={e.bairro} required />
          <Campo rotulo="Cidade" name="cidade" defaultValue={v?.cidade ?? "Cuiabá"} erro={e.cidade} required />
        </div>
        <Campo rotulo="Ponto de embarque do ônibus" name="ponto" defaultValue={v?.ponto ?? ""} erro={e.ponto} required
          dica="Rua, número e um ponto de referência." />
        <Campo rotulo="Dia e horário da reunião (opcional)" name="reuniao" defaultValue={v?.reuniao ?? ""} placeholder="Terças às 19h" />
      </fieldset>
      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
      <div className="flex flex-wrap gap-3">
        <Botao type="submit" carregando={enviando}>Salvar célula</Botao>
        <Link href="/dash-a" className={ESTILO_BOTAO.secundario}>Cancelar</Link>
      </div>
    </form>
  );
}
