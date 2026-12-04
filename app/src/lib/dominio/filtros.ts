import "server-only";
import type { Tx } from "@/lib/db";

/**
 * Filtros dos relatórios. Chegam pela URL (?celula=12&sexo=F...), são validados aqui e
 * aplicados dentro da consulta SQL, então valem igual na tela, no Excel e na impressão.
 */
export type Filtros = {
  celula: string | null;
  cidade: string | null;
  bairro: string | null;
  faixa: string | null;
  andamento: string | null;
  situacao: string | null;
  sexo: string | null;
  idade_de: number | null;
  idade_ate: number | null;
  camiseta: string | null;
  ficha: string | null;
  fotos: string | null;
  problema: string | null;
  publico: string | null;
  busca: string | null;
};
export type ChaveFiltro = keyof Filtros;

type Opcao = { valor: string; rotulo: string };
export type DefFiltro = { chave: ChaveFiltro; rotulo: string; tipo: "selecao" | "numero" | "texto"; opcoes?: Opcao[]; dica?: string };

const op = (pares: [string, string][]): Opcao[] => pares.map(([valor, rotulo]) => ({ valor, rotulo }));

export const ANDAMENTOS = op([
  ["nao_comecou", "Não começou"], ["em_andamento", "Em andamento"], ["enviado", "Enviado"], ["aprovado", "Aprovado"],
  ["devolvido", "Devolvido"], ["atrasado", "Prazo vencido"], ["rejeitado", "Rejeitado"],
]);
export const SITUACOES = op([
  ["rascunho", "Rascunho"], ["enviada", "A conferir"], ["pendente", "Pendente"], ["aprovada", "Aprovada"],
  ["confirmada_transporte", "Transporte confirmado"], ["presente", "Presente"], ["ausente", "Ausente"], ["rejeitada", "Rejeitada"],
]);
const FAIXAS = op([["infantil", "Infantil"], ["juvenil", "Juvenil"], ["mista", "Mista"]]);
const SEXOS = op([["F", "Meninas"], ["M", "Meninos"]]);
const CAMISETAS = ["2", "4", "6", "8", "10", "12", "14", "16", "PP", "P", "M", "G", "GG", "XG", "XGG"].map((t) => ({ valor: t, rotulo: t }));
const FICHAS = op([["completa", "Completa (3 de 3)"], ["incompleta", "Incompleta"]]);
const FOTOS = op([["sim", "Autorizou"], ["nao", "Não autorizou"]]);
export const PROBLEMAS = op([
  ["ficha", "Falta ficha de autorização"], ["idade", "Idade fora da faixa"], ["nascimento", "Sem data de nascimento"],
  ["equipe", "Pendente pela equipe"], ["rascunho", "Líder ainda não enviou"], ["outras", "Outras (ex.: possível duplicado)"],
]);
const PUBLICOS = op([["crianca", "Crianças"], ["adulto", "Adultos"]]);

const DEFS: Record<ChaveFiltro, Omit<DefFiltro, "chave">> = {
  celula: { rotulo: "Célula", tipo: "selecao" },
  cidade: { rotulo: "Cidade", tipo: "selecao" },
  bairro: { rotulo: "Bairro", tipo: "selecao" },
  faixa: { rotulo: "Faixa da célula", tipo: "selecao", opcoes: FAIXAS },
  andamento: { rotulo: "Situação", tipo: "selecao", opcoes: ANDAMENTOS },
  situacao: { rotulo: "Situação", tipo: "selecao", opcoes: SITUACOES },
  sexo: { rotulo: "Sexo", tipo: "selecao", opcoes: SEXOS },
  idade_de: { rotulo: "Idade de", tipo: "numero" },
  idade_ate: { rotulo: "até", tipo: "numero" },
  camiseta: { rotulo: "Camiseta", tipo: "selecao", opcoes: CAMISETAS },
  ficha: { rotulo: "Ficha", tipo: "selecao", opcoes: FICHAS },
  fotos: { rotulo: "Fotos", tipo: "selecao", opcoes: FOTOS },
  problema: { rotulo: "O que falta", tipo: "selecao", opcoes: PROBLEMAS },
  publico: { rotulo: "Para", tipo: "selecao", opcoes: PUBLICOS },
  busca: { rotulo: "Buscar", tipo: "texto" },
};

export const VAZIO: Filtros = {
  celula: null, cidade: null, bairro: null, faixa: null, andamento: null, situacao: null, sexo: null, idade_de: null,
  idade_ate: null, camiseta: null, ficha: null, fotos: null, problema: null, publico: null, busca: null,
};

type Params = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

/** Lê só os filtros que o relatório aceita, e só valores válidos. O resto é ignorado. */
export function lerFiltros(params: Params, aceitos: ChaveFiltro[]): Filtros {
  const f: Filtros = { ...VAZIO };
  for (const k of aceitos) {
    const v = um(params[k]);
    if (!v) continue;
    const def = DEFS[k];
    if (k === "celula" || k === "cidade" || k === "bairro") {
      if (/^\d{1,18}$/.test(v)) f[k] = v;
    } else if (def.tipo === "numero") {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 0 && n <= 25) (f[k] as number | null) = n;
    } else if (def.tipo === "texto") {
      f[k] = v.replace(/\s+/g, " ").slice(0, 80) as never;
    } else if (def.opcoes?.some((o) => o.valor === v)) {
      (f[k] as string | null) = v;
    }
  }
  return f;
}

/** Filtros preenchidos, para montar links (Excel, impressão) que respeitam a mesma seleção. */
export function paraQuery(f: Filtros): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== null && v !== "") q.set(k, String(v));
  return q.toString();
}

export const algumFiltro = (f: Filtros) => Object.values(f).some((v) => v !== null && v !== "");

/** Texto de busca pronto para "ilike": sem curingas digitados pela pessoa. */
export const termo = (f: Filtros) => (f.busca ? `%${f.busca.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null);

/** Definições com as opções que dependem da edição (células, cidades e bairros). */
export async function definicoes(tx: Tx, edicaoId: string, aceitos: ChaveFiltro[], f: Filtros): Promise<DefFiltro[]> {
  const precisa = (k: ChaveFiltro) => aceitos.includes(k);
  const [celulas, cidades, bairros] = await Promise.all([
    precisa("celula")
      ? tx<{ valor: string; rotulo: string }[]>`select ge.id::text as valor, g.nome as rotulo from grupo_edicao ge
          join grupo g on g.id = ge.grupo_id where ge.edicao_id = ${edicaoId} order by g.nome`
      : [],
    precisa("cidade")
      ? tx<{ valor: string; rotulo: string }[]>`select distinct m.id::text as valor, m.nome as rotulo from grupo_edicao ge
          join grupo g on g.id = ge.grupo_id join bairro b on b.id = g.bairro_id join municipio m on m.id = b.municipio_id
          where ge.edicao_id = ${edicaoId} order by m.nome`
      : [],
    precisa("bairro")
      ? tx<{ valor: string; rotulo: string }[]>`select distinct b.id::text as valor, b.nome as rotulo from grupo_edicao ge
          join grupo g on g.id = ge.grupo_id join bairro b on b.id = g.bairro_id
          where ge.edicao_id = ${edicaoId} and (${f.cidade}::bigint is null or b.municipio_id = ${f.cidade}) order by b.nome`
      : [],
  ]);
  const dinamicas: Partial<Record<ChaveFiltro, Opcao[]>> = { celula: [...celulas], cidade: [...cidades], bairro: [...bairros] };
  return aceitos.map((chave) => ({ chave, ...DEFS[chave], opcoes: dinamicas[chave] ?? DEFS[chave].opcoes }));
}

/** Resumo legível dos filtros em uso (vai no topo da impressão e no Excel). */
export function resumo(defs: DefFiltro[], f: Filtros): string {
  const partes: string[] = [];
  for (const d of defs) {
    const v = f[d.chave];
    if (v === null || v === "") continue;
    if (d.chave === "idade_de" || d.chave === "idade_ate") continue;
    const rot = d.opcoes?.find((o) => o.valor === String(v))?.rotulo ?? String(v);
    partes.push(d.chave === "busca" ? `busca "${v}"` : `${d.rotulo.toLowerCase()}: ${rot}`);
  }
  if (f.idade_de !== null || f.idade_ate !== null) {
    partes.push(f.idade_de !== null && f.idade_ate !== null ? `idade: ${f.idade_de} a ${f.idade_ate} anos`
      : f.idade_de !== null ? `idade: a partir de ${f.idade_de} anos` : `idade: até ${f.idade_ate} anos`);
  }
  return partes.join(" · ");
}
