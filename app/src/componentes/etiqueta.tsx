const TONS = {
  neutro: "bg-creme text-mudo",
  lilas: "bg-lilas-claro text-roxo",
  ok: "bg-ok-fundo text-ok",
  alerta: "bg-alerta-fundo text-alerta",
  erro: "bg-erro-fundo text-erro",
} as const;

export const ANDAMENTO: Record<string, { rotulo: string; tom: keyof typeof TONS }> = {
  nao_comecou: { rotulo: "Não começou", tom: "neutro" },
  em_andamento: { rotulo: "Em andamento", tom: "alerta" },
  enviado: { rotulo: "Enviado", tom: "lilas" },
  aprovado: { rotulo: "Aprovado", tom: "ok" },
  devolvido: { rotulo: "Devolvido", tom: "erro" },
  rejeitado: { rotulo: "Rejeitado", tom: "erro" },
  atrasado: { rotulo: "Prazo vencido", tom: "erro" },
};

export const INSCRICAO: Record<string, { rotulo: string; tom: keyof typeof TONS }> = {
  rascunho: { rotulo: "Rascunho", tom: "neutro" },
  enviada: { rotulo: "A conferir", tom: "lilas" },
  pendente: { rotulo: "Pendente", tom: "alerta" },
  aprovada: { rotulo: "Aprovada", tom: "ok" },
  rejeitada: { rotulo: "Rejeitada", tom: "erro" },
  confirmada_transporte: { rotulo: "Transporte confirmado", tom: "ok" },
  presente: { rotulo: "Presente", tom: "ok" },
  ausente: { rotulo: "Ausente", tom: "neutro" },
};

export function Etiqueta({ mapa, valor }: { mapa: typeof ANDAMENTO; valor: string }) {
  const e = mapa[valor] ?? { rotulo: valor, tom: "neutro" as const };
  return (
    <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold ${TONS[e.tom]}`}>
      {e.rotulo}
    </span>
  );
}

export function prazoTexto(dias: number) {
  if (dias > 1) return `faltam ${dias} dias`;
  if (dias === 1) return "falta 1 dia";
  if (dias === 0) return "vence hoje";
  return dias === -1 ? "venceu ontem" : `venceu há ${-dias} dias`;
}

export function telefone(t: string | null) {
  if (!t) return "";
  return t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`;
}
