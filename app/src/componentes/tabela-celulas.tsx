"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Celula } from "@/lib/dominio/painel";
import { ANDAMENTO, Etiqueta, prazoTexto } from "./etiqueta";

const FILTROS = [
  { id: "todas", rotulo: "Todas" },
  { id: "falta_enviar", rotulo: "Falta enviar" },
  { id: "enviado", rotulo: "A conferir" },
  { id: "aprovado", rotulo: "Aprovadas" },
] as const;
type Filtro = (typeof FILTROS)[number]["id"];

const FALTA_ENVIAR = new Set(["nao_comecou", "em_andamento", "devolvido", "atrasado"]);

export function TabelaCelulas({ celulas, base, mostrarLink }: { celulas: Celula[]; base: string; mostrarLink: boolean }) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");

  const contagem = useMemo(
    () => ({
      todas: celulas.length,
      falta_enviar: celulas.filter((c) => FALTA_ENVIAR.has(c.andamento)).length,
      enviado: celulas.filter((c) => c.andamento === "enviado").length,
      aprovado: celulas.filter((c) => c.andamento === "aprovado").length,
    }),
    [celulas],
  );

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return celulas.filter((c) => {
      if (filtro === "falta_enviar" && !FALTA_ENVIAR.has(c.andamento)) return false;
      if ((filtro === "enviado" || filtro === "aprovado") && c.andamento !== filtro) return false;
      if (!termo) return true;
      return [c.grupo_nome, c.grupo_codigo, c.lider_nome, c.bairro ?? ""].some((v) => v.toLowerCase().includes(termo));
    });
  }, [celulas, filtro, busca]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Filtrar células" className="flex flex-wrap gap-1.5">
          {FILTROS.map((f) => {
            const ativo = filtro === f.id;
            return (
              <button
                key={f.id}
                role="tab"
                aria-selected={ativo}
                onClick={() => setFiltro(f.id)}
                className={`h-9 rounded-full border px-3.5 text-sm font-semibold transition-colors duration-150 active:scale-[0.97] ${
                  ativo ? "border-roxo bg-roxo text-papel" : "border-[#d6cbd7] bg-papel text-roxo hover:border-lilas hover:bg-lilas-claro"
                }`}
              >
                {f.rotulo} <span className={`num ml-1 ${ativo ? "text-papel/80" : "text-mudo"}`}>{contagem[f.id]}</span>
              </button>
            );
          })}
        </div>
        <label className="ml-auto w-full sm:w-64">
          <span className="sr-only">Buscar célula, líder ou bairro</span>
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar célula, líder ou bairro"
            className="h-9 w-full rounded-md border border-[#cfc4c9] bg-papel px-3 text-sm placeholder:text-[#7a717b] hover:border-lilas focus:border-lilas focus:outline-none focus:shadow-[0_0_0_3px_rgba(132,85,145,0.18)]"
          />
        </label>
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-linha bg-papel">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-ouro-tinta">
              <th className="px-4 py-3 font-bold">Célula</th>
              <th className="px-3 py-3 font-bold">Situação</th>
              <th className="px-3 py-3 text-right font-bold">Crianças</th>
              <th className="px-3 py-3 font-bold">Prazo</th>
              {mostrarLink && <th className="px-3 py-3 font-bold">Último acesso da líder</th>}
            </tr>
          </thead>
          <tbody>
            {visiveis.map((c) => {
              const urgente = FALTA_ENVIAR.has(c.andamento) && c.dias_restantes <= 3;
              return (
                <tr key={c.grupo_edicao_id} className="border-t border-linha transition-colors duration-150 hover:bg-fundo">
                  <td className="px-4 py-3">
                    <Link href={`${base}/celulas/${c.grupo_edicao_id}`} className="font-semibold text-ameixa underline-offset-2 hover:underline">
                      {c.grupo_nome}
                    </Link>
                    <div className="text-[0.8rem] text-mudo">
                      {c.lider_nome}
                      {c.bairro ? ` · ${c.bairro}` : ""}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <Etiqueta mapa={ANDAMENTO} valor={c.andamento} />
                  </td>
                  <td className="num px-3 py-3 text-right">
                    <span className="font-semibold text-ameixa">{c.criancas}</span>
                    {c.criancas_estimadas != null && <span className="text-mudo"> de {c.criancas_estimadas}</span>}
                  </td>
                  <td className="px-3 py-3">
                    <span className="num">{c.prazo}</span>
                    {FALTA_ENVIAR.has(c.andamento) && (
                      <span className={`ml-2 text-[0.8rem] ${urgente ? "font-semibold text-erro" : "text-mudo"}`}>
                        {prazoTexto(c.dias_restantes)}
                      </span>
                    )}
                  </td>
                  {mostrarLink && (
                    <td className="num px-3 py-3 text-mudo">
                      {c.andamento === "aprovado" ? "" : c.ultimo_uso ?? (c.tem_link ? "Ainda não abriu o link" : "Sem link ativo")}
                    </td>
                  )}
                </tr>
              );
            })}
            {visiveis.length === 0 && (
              <tr>
                <td colSpan={mostrarLink ? 5 : 4} className="px-4 py-10 text-center text-mudo">
                  Nenhuma célula encontrada com esse filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
