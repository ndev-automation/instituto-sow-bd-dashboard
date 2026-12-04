"use client";
import Link from "next/link";
import { useActionState } from "react";
import { salvarCrianca } from "@/lib/dominio/lider-acoes";
import type { Ficha } from "@/lib/dominio/lider";
import { AreaTexto, Aviso, Botao, Campo, ESTILO_BOTAO, Marcar, Selecao } from "@/componentes/formulario";

const CAMISETAS = ["2", "4", "6", "8", "10", "12", "14", "16", "PP", "P", "M", "G", "GG"];

export function FormCrianca({ ficha, reaproveitar, nomeFixo }: { ficha?: Ficha; reaproveitar?: string; nomeFixo?: string }) {
  const [estado, acao, enviando] = useActionState(salvarCrianca, undefined);
  const e = estado?.campos ?? {};
  const v = estado?.valores;
  const txt = (k: string, inicial?: string | null) => v?.[k] ?? inicial ?? "";
  const marcado = (k: string, inicial: boolean) => (v ? v[k] === "on" : inicial);
  return (
    <form key={JSON.stringify(v ?? null)} action={acao} className="mt-6 grid max-w-xl gap-5" noValidate>
      {ficha && <input type="hidden" name="inscricao_id" value={ficha.id} />}
      {reaproveitar && <input type="hidden" name="reaproveitar" value={reaproveitar} />}

      <fieldset className="grid gap-4">
        <legend className="mb-3 font-serif text-xl text-ameixa">Criança</legend>
        <Campo rotulo="Nome completo" name="nome" defaultValue={txt("nome", ficha?.nome ?? nomeFixo)} readOnly={!!nomeFixo} erro={e.nome}
          autoComplete="off" required dica={nomeFixo ? "Criança que já participou com a sua célula." : undefined} />
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Data de nascimento" name="nascimento" type="date" defaultValue={txt("nascimento", ficha?.nascimento)} erro={e.nascimento} required />
          <Selecao rotulo="Menino ou menina" name="sexo" defaultValue={txt("sexo", ficha?.sexo)} erro={e.sexo} required>
            <option value="" disabled>Escolha</option>
            <option value="M">Menino</option>
            <option value="F">Menina</option>
          </Selecao>
        </div>
        <Selecao rotulo="Tamanho da camiseta" name="camiseta" defaultValue={txt("camiseta", ficha?.tamanho_camiseta)} erro={e.camiseta} required className="max-w-[12rem]">
          <option value="" disabled>Escolha</option>
          {CAMISETAS.map((t) => <option key={t} value={t}>{t}</option>)}
        </Selecao>
      </fieldset>

      <fieldset className="grid gap-4 border-t border-linha pt-5">
        <legend className="sr-only">Responsável</legend>
        <h2 className="font-serif text-xl text-ameixa">Pai, mãe ou responsável</h2>
        <Campo rotulo="Nome do responsável" name="responsavel" defaultValue={txt("responsavel", ficha?.responsavel)} erro={e.responsavel} autoComplete="off" required />
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Celular com DDD" name="telefone" type="tel" inputMode="numeric" placeholder="65 99999-0000"
            defaultValue={txt("telefone", ficha?.responsavel_telefone)} erro={e.telefone} autoComplete="off" required />
          <Selecao rotulo="Parentesco" name="parentesco" defaultValue={txt("parentesco", ficha?.parentesco ?? "mae")}>
            <option value="mae">Mãe</option>
            <option value="pai">Pai</option>
            <option value="avo">Avó ou avô</option>
            <option value="tio">Tia ou tio</option>
            <option value="irmao">Irmã ou irmão</option>
            <option value="outro">Outro</option>
          </Selecao>
        </div>
      </fieldset>

      <fieldset className="grid gap-3 border-t border-linha pt-5">
        <legend className="sr-only">Autorização</legend>
        <h2 className="font-serif text-xl text-ameixa">Autorização</h2>
        <Marcar name="ficha_assinada" defaultChecked={marcado("ficha_assinada", ficha?.ficha_assinada ?? false)} rotulo="Tenho a ficha assinada pelo responsável"
          dica="A ficha autoriza a participação e o transporte de ônibus. Sem ela, a criança fica pendente." />
        <p className="text-sm text-mudo">
          Só marque se o pai, a mãe ou o responsável assinou a ficha. Os dados da criança são usados apenas para organizar o
          DiverSOW DAY, conforme a{" "}
          <a href="/privacidade" target="_blank" className="font-semibold text-roxo underline-offset-2 hover:underline">política de privacidade</a>.
        </p>
        <Marcar name="uso_imagem" defaultChecked={marcado("uso_imagem", ficha?.uso_imagem ?? true)} rotulo="O responsável autoriza fotos e vídeos"
          dica="Desmarque se a família não quer que a criança apareça em imagens." />
      </fieldset>

      <fieldset className="grid gap-4 border-t border-linha pt-5">
        <legend className="sr-only">Cuidados</legend>
        <AreaTexto rotulo="Precisa de algum cuidado especial? (opcional)" name="apoio" defaultValue={txt("apoio", ficha?.apoio)} maxLength={500}
          dica="Alergia, remédio, dificuldade de locomoção. Só a equipe do Instituto vê esta informação." />
      </fieldset>

      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
      <div className="flex flex-wrap gap-3">
        <Botao type="submit" carregando={enviando}>{ficha ? "Salvar alterações" : "Salvar criança"}</Botao>
        <Link href="/dash-l" className={ESTILO_BOTAO.secundario}>Cancelar</Link>
      </div>
    </form>
  );
}
