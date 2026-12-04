"use client";
import { useEffect } from "react";

/** Abre a janela de impressão (onde também dá para salvar em PDF) assim que a página carrega. */
export function ImprimirAoAbrir() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <button type="button" onClick={() => window.print()}
      className="inline-flex h-10 items-center rounded-md bg-roxo px-4 text-sm font-semibold text-papel hover:bg-roxo-forte print:hidden">
      Imprimir ou salvar PDF
    </button>
  );
}
