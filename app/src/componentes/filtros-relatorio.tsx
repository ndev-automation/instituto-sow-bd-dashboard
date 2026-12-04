"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { Funnel, X } from "@phosphor-icons/react";

type Opcao = { valor: string; rotulo: string };
export type CampoFiltro = { chave: string; rotulo: string; tipo: "selecao" | "numero" | "texto"; opcoes?: Opcao[]; valor: string };

const CAIXA =
  "h-10 w-full rounded-md border border-[#cfc4c9] bg-papel px-3 text-sm text-tinta transition-[border-color,box-shadow] duration-150 hover:border-lilas focus:border-lilas focus:shadow-[0_0_0_3px_rgba(132,85,145,0.18)] focus:outline-none";

/**
 * Barra de filtros. É um formulário comum (GET): os filtros ficam na URL, então dá para
 * voltar, recarregar e compartilhar o link. Listas aplicam na hora; texto e idade, com Enter ou "Aplicar".
 */
export function FiltrosRelatorio({ acao, relatorio, campos, ativos, limpar }: {
  acao: string; relatorio: string; campos: CampoFiltro[]; ativos: number; limpar: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [aberto, setAberto] = useState(ativos > 0);
  const enviar = () => form.current?.requestSubmit();

  const idadeDe = campos.find((c) => c.chave === "idade_de");
  const idadeAte = campos.find((c) => c.chave === "idade_ate");
  const busca = campos.find((c) => c.chave === "busca");
  const listas = campos.filter((c) => c.tipo === "selecao");

  return (
    <div className="mt-6 rounded-lg border border-linha bg-papel print:hidden">
      <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-roxo md:hidden">
        <Funnel size={18} weight="bold" aria-hidden />
        Filtros{ativos > 0 && <span className="num rounded-full bg-roxo px-2 py-0.5 text-xs text-papel">{ativos}</span>}
        <span className="ml-auto text-mudo">{aberto ? "Fechar" : "Abrir"}</span>
      </button>

      <form ref={form} action={acao} method="get"
        onSubmit={(ev) => {
          // Campos vazios não vão para o endereço, que fica curto e fácil de compartilhar.
          for (const el of Array.from(ev.currentTarget.elements)) {
            if ((el instanceof HTMLInputElement || el instanceof HTMLSelectElement) && el.name && !el.value) el.disabled = true;
          }
        }}
        className={`${aberto ? "grid" : "hidden"} gap-4 border-t border-linha p-4 md:grid md:border-t-0`}>
        <input type="hidden" name="r" value={relatorio} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {busca && (
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-bold uppercase tracking-[0.1em] text-ouro-tinta">{busca.rotulo}</span>
              <input type="search" name="busca" defaultValue={busca.valor} placeholder="Nome, código…" maxLength={80}
                className={CAIXA} />
            </label>
          )}
          {listas.map((c) => (
            <label key={c.chave} className="grid gap-1">
              <span className="text-xs font-bold uppercase tracking-[0.1em] text-ouro-tinta">{c.rotulo}</span>
              <select name={c.chave} defaultValue={c.valor} className={CAIXA}
                onChange={(ev) => {
                  // Trocar de cidade limpa o bairro, que depende dela.
                  if (c.chave === "cidade") {
                    const b = ev.currentTarget.form?.elements.namedItem("bairro") as HTMLSelectElement | null;
                    if (b) b.value = "";
                  }
                  enviar();
                }}>
                <option value="">Todos</option>
                {c.opcoes?.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
              </select>
            </label>
          ))}
          {idadeDe && idadeAte && (
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-xs font-bold uppercase tracking-[0.1em] text-ouro-tinta">Idade</legend>
              <div className="flex items-center gap-2">
                <input type="number" name="idade_de" min={0} max={25} inputMode="numeric" defaultValue={idadeDe.valor}
                  aria-label="Idade a partir de" placeholder="de" className={`${CAIXA} num`} />
                <span className="text-sm text-mudo">a</span>
                <input type="number" name="idade_ate" min={0} max={25} inputMode="numeric" defaultValue={idadeAte.valor}
                  aria-label="Idade até" placeholder="até" className={`${CAIXA} num`} />
              </div>
            </fieldset>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="inline-flex h-10 items-center rounded-md bg-roxo px-4 text-sm font-semibold text-papel transition-colors duration-150 hover:bg-roxo-forte active:scale-[0.98]">
            Aplicar
          </button>
          {ativos > 0 && (
            <Link href={limpar}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#d6cbd7] bg-papel px-3.5 text-sm font-semibold text-roxo transition-colors duration-150 hover:border-lilas hover:bg-lilas-claro">
              <X size={14} weight="bold" aria-hidden /> Limpar filtros
            </Link>
          )}
        </div>
      </form>
    </div>
  );
}
