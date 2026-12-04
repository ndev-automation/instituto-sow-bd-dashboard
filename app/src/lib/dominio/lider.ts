import "server-only";
import type { Tx } from "@/lib/db";

export type MinhaCelula = {
  id: string; edicao_id: string; status: string; motivo_status: string | null;
  grupo_nome: string; grupo_codigo: string; codigo: string; edicao_nome: string; evento: string;
  idade_minima: number; idade_maxima: number;
  ponto_embarque_id: string | null; ponto_embarque: string | null; ponto_embarque_sugerido: string | null;
  criancas_estimadas: number | null; adultos_estimados: number | null;
  prazo: string; dias_restantes: number; aberta: boolean;
};
export type Cartao = {
  id: string; nome: string; idade: number | null; fora_da_faixa: boolean; tamanho_camiseta: string | null;
  status: string; responsavel: string | null; autorizacoes: number; imagem_negada: boolean; motivo_status: string | null;
};
export type Ficha = {
  id: string; nome: string; nascimento: string | null; sexo: string | null; tamanho_camiseta: string | null;
  responsavel: string | null; responsavel_telefone: string | null; parentesco: string | null;
  ficha_assinada: boolean; uso_imagem: boolean; apoio: string | null;
};

/** O banco só devolve a célula do link em uso; fora do prazo não devolve nada. */
export async function minhaCelula(tx: Tx): Promise<MinhaCelula | null> {
  const [c] = await tx<MinhaCelula[]>`
    select ge.id, ge.edicao_id, ge.status, ge.motivo_status, g.nome as grupo_nome, g.codigo as grupo_codigo, ge.codigo,
           e.nome as edicao_nome, to_char(e.data_evento, 'DD/MM/YYYY') as evento, e.idade_minima, e.idade_maxima,
           ge.ponto_embarque_id, pe.nome as ponto_embarque, ge.ponto_embarque_sugerido,
           ge.criancas_estimadas, ge.adultos_estimados,
           to_char(ge.prazo_insercao at time zone 'America/Cuiaba', 'DD/MM "às" HH24:MI') as prazo,
           ceil(extract(epoch from (ge.prazo_insercao - now())) / 86400.0)::int as dias_restantes,
           ge.status in ('rascunho','devolvido') as aberta
    from grupo_edicao ge
    join grupo g on g.id = ge.grupo_id
    join edicao e on e.id = ge.edicao_id
    left join ponto_embarque pe on pe.id = ge.ponto_embarque_id
    limit 1`;
  return c ?? null;
}

export function cartoes(tx: Tx, grupoEdicaoId: string) {
  return tx<Cartao[]>`
    select v.id, v.nome, v.idade, v.fora_da_faixa, v.tamanho_camiseta, v.status, v.motivo_status,
           (select p.nome from responsavel_legal rl join pessoa p on p.id = rl.responsavel_id
             where rl.crianca_id = v.crianca_id order by rl.principal desc limit 1) as responsavel,
           (select count(*)::int from autorizacao a where a.inscricao_id = v.id and a.revogada_em is null) as autorizacoes,
           coalesce((select not a.concedida from autorizacao a where a.inscricao_id = v.id and a.tipo = 'uso_imagem'), false) as imagem_negada
    from vw_inscricao v where v.grupo_edicao_id = ${grupoEdicaoId} order by v.nome`;
}

export async function ficha(tx: Tx, inscricaoId: string): Promise<Ficha | null> {
  const [f] = await tx<Ficha[]>`
    select i.id, p.nome, to_char(p.data_nascimento, 'YYYY-MM-DD') as nascimento, p.sexo, i.tamanho_camiseta,
           r.nome as responsavel, r.telefone as responsavel_telefone, r.parentesco,
           exists (select 1 from autorizacao a where a.inscricao_id = i.id and a.tipo = 'participacao') as ficha_assinada,
           coalesce((select a.concedida from autorizacao a where a.inscricao_id = i.id and a.tipo = 'uso_imagem'), true) as uso_imagem,
           (select s.necessidade_apoio from crianca_dados_sensiveis s where s.pessoa_id = i.crianca_id) as apoio
    from inscricao i
    join pessoa p on p.id = i.crianca_id
    left join lateral (
      select rp.nome, rp.telefone, rl.parentesco from responsavel_legal rl join pessoa rp on rp.id = rl.responsavel_id
      where rl.crianca_id = i.crianca_id order by rl.principal desc limit 1) r on true
    where i.id = ${inscricaoId} and i.status = 'rascunho'`;
  return f ?? null;
}

export function sugestoes(tx: Tx) {
  return tx<{ crianca_id: string; nome: string; idade: number | null }[]>`
    select crianca_id, nome, idade from lider_sugestoes() order by nome`;
}

export function pontos(tx: Tx) {
  return tx<{ id: string; nome: string; bairro: string | null }[]>`
    select pe.id, pe.nome, b.nome as bairro from ponto_embarque pe left join bairro b on b.id = pe.bairro_id
    order by pe.nome`;
}
