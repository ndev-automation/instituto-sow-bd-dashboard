import "server-only";
import type { Tx } from "@/lib/db";

export type Edicao = { id: string; ano: number; nome: string; data: string; dias_evento: number; prazo: string; dias_prazo: number; local: string | null; idade_minima: number; idade_maxima: number };
export type Totais = {
  grupos: number; grupos_enviados: number; criancas: number; aprovadas: number; a_conferir: number;
  rascunhos: number; adultos: number; localidades: number; autorizacoes_pendentes: number; estimadas: number;
};
export type Andamento = "nao_comecou" | "em_andamento" | "enviado" | "aprovado" | "devolvido" | "rejeitado" | "atrasado";
export type Celula = {
  grupo_edicao_id: string; codigo: string; grupo_codigo: string; grupo_nome: string; faixa: string;
  bairro: string | null; municipio: string | null; lider_nome: string; lider_telefone: string | null;
  ponto_embarque: string | null; status: string; andamento: Andamento; motivo_status: string | null;
  prazo: string; dias_restantes: number; criancas: number; criancas_estimadas: number | null; adultos: number;
  aprovadas: number; pendentes: number; rascunhos: number; tem_link: boolean; ultimo_uso: string | null;
};
export type Inscrito = {
  id: string; codigo: string; nome: string; idade: number | null; fora_da_faixa: boolean; sexo: string | null;
  tamanho_camiseta: string | null; status: string; responsavel: string | null; responsavel_telefone: string | null;
  autorizacoes: number; conferidas: number; imagem_negada: boolean; motivo_status: string | null; participa: boolean;
};

export async function edicaoAtual(tx: Tx): Promise<Edicao | null> {
  const [e] = await tx<Edicao[]>`
    select id, ano, nome, to_char(data_evento, 'DD/MM/YYYY') as data, (data_evento - current_date)::int as dias_evento,
           to_char(inscricoes_ate, 'DD/MM') as prazo, (inscricoes_ate - current_date)::int as dias_prazo,
           local_descricao as local, idade_minima, idade_maxima
    from edicao where status not in ('encerrada','arquivada') order by ano desc limit 1`;
  return e ?? null;
}

export async function totais(tx: Tx, edicaoId: string): Promise<Totais> {
  const [t] = await tx<Totais[]>`
    select t.*, (select coalesce(sum(criancas_estimadas), 0)::int from grupo_edicao where edicao_id = t.edicao_id) as estimadas
    from vw_totais_edicao t where t.edicao_id = ${edicaoId}`;
  return t;
}

const COLUNAS_CELULA = `grupo_edicao_id, codigo, grupo_codigo, grupo_nome, faixa, bairro, municipio, lider_nome, lider_telefone,
  ponto_embarque, status, andamento, motivo_status, dias_restantes, criancas, criancas_estimadas, adultos, aprovadas,
  pendentes, rascunhos, tem_link,
  to_char(prazo_insercao at time zone 'America/Cuiaba', 'DD/MM') as prazo,
  to_char(ultimo_uso at time zone 'America/Cuiaba', 'DD/MM HH24:MI') as ultimo_uso`;

export function celulas(tx: Tx, edicaoId: string) {
  return tx<Celula[]>`select ${tx.unsafe(COLUNAS_CELULA)} from vw_andamento_prazo
    where edicao_id = ${edicaoId} order by grupo_codigo`;
}

export async function celula(tx: Tx, grupoEdicaoId: string): Promise<Celula | null> {
  const [c] = await tx<Celula[]>`select ${tx.unsafe(COLUNAS_CELULA)} from vw_andamento_prazo
    where grupo_edicao_id = ${grupoEdicaoId}`;
  return c ?? null;
}

/** A célula que o link da líder enxerga (o banco só devolve a dela). */
export async function minhaCelula(tx: Tx): Promise<Celula | null> {
  const [c] = await tx<Celula[]>`select ${tx.unsafe(COLUNAS_CELULA)} from vw_andamento_prazo limit 1`;
  return c ?? null;
}

export function inscritos(tx: Tx, grupoEdicaoId: string) {
  return tx<Inscrito[]>`
    select v.id, v.codigo, v.nome, v.idade, v.fora_da_faixa, v.sexo, v.tamanho_camiseta, v.status, v.motivo_status,
           a.participa,
           r.nome as responsavel, r.telefone as responsavel_telefone,
           a.total as autorizacoes, a.conferidas, a.imagem_negada
    from vw_inscricao v
    left join lateral (
      select p.nome, p.telefone from responsavel_legal rl join pessoa p on p.id = rl.responsavel_id
      where rl.crianca_id = v.crianca_id order by rl.principal desc limit 1) r on true
    cross join lateral (
      select count(*)::int as total, count(*) filter (where au.conferida_em is not null)::int as conferidas,
             coalesce(bool_or(au.tipo = 'uso_imagem' and not au.concedida), false) as imagem_negada,
             coalesce(bool_or(au.tipo = 'participacao' and au.concedida), false) as participa
      from autorizacao au where au.inscricao_id = v.id and au.revogada_em is null) a
    where v.grupo_edicao_id = ${grupoEdicaoId} order by v.nome`;
}

export function idades(tx: Tx, edicaoId: string) {
  return tx<{ idade: number; criancas: number }[]>`
    select idade, criancas from vw_idades where edicao_id = ${edicaoId} order by idade`;
}

export function localidades(tx: Tx, edicaoId: string) {
  return tx<{ municipio: string; bairro: string; grupos: number; criancas: number }[]>`
    select municipio, bairro, grupos, criancas from vw_criancas_por_localidade
    where edicao_id = ${edicaoId} order by criancas desc, bairro`;
}
