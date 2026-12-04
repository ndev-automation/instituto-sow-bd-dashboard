import "server-only";
import type { Tx } from "@/lib/db";
import { termo, type ChaveFiltro, type Filtros } from "./filtros";

export type Coluna = { chave: string; rotulo: string; largura?: number; numero?: boolean };
export type Linha = Record<string, string | number | null>;
export type Relatorio = {
  id: string;
  titulo: string;
  descricao: string;
  /** Lista com nome de crianças ou contatos: exige cuidado ao compartilhar (LGPD). */
  nominal: boolean;
  colunas: Coluna[];
  /** Filtros que aparecem na tela para este relatório. */
  filtros: ChaveFiltro[];
  consultar: (tx: Tx, edicaoId: string, f: Filtros) => Promise<Linha[]>;
};

const SITUACAO = `case i.status when 'rascunho' then 'Rascunho' when 'enviada' then 'A conferir' when 'pendente' then 'Pendente'
  when 'aprovada' then 'Aprovada' when 'rejeitada' then 'Rejeitada' when 'confirmada_transporte' then 'Transporte confirmado'
  when 'presente' then 'Presente' when 'ausente' then 'Ausente' else i.status end`;

const telefone = (col: string) =>
  `case when length(${col}) = 11 then '(' || substr(${col},1,2) || ') ' || substr(${col},3,5) || '-' || substr(${col},8)
        when length(${col}) = 10 then '(' || substr(${col},1,2) || ') ' || substr(${col},3,4) || '-' || substr(${col},7)
        else ${col} end`;

export const RELATORIOS: Relatorio[] = [
  {
    id: "celulas",
    titulo: "Resumo por célula",
    descricao: "Situação, líder, ponto de embarque e totais de cada célula.",
    nominal: true,
    colunas: [
      { chave: "codigo", rotulo: "Código", largura: 9 },
      { chave: "celula", rotulo: "Célula", largura: 22 },
      { chave: "lider", rotulo: "Líder", largura: 24 },
      { chave: "telefone", rotulo: "Celular", largura: 16 },
      { chave: "bairro", rotulo: "Bairro", largura: 18 },
      { chave: "ponto", rotulo: "Ponto de embarque", largura: 26 },
      { chave: "situacao", rotulo: "Situação", largura: 14 },
      { chave: "criancas", rotulo: "Crianças", numero: true, largura: 10 },
      { chave: "aprovadas", rotulo: "Aprovadas", numero: true, largura: 10 },
      { chave: "adultos", rotulo: "Adultos", numero: true, largura: 9 },
      { chave: "prazo", rotulo: "Prazo", largura: 10 },
    ],
    filtros: ["andamento", "cidade", "bairro", "faixa", "busca"],
    consultar: (tx, edicaoId, f) => tx<Linha[]>`
      select grupo_codigo as codigo, grupo_nome as celula, lider_nome as lider,
             ${tx.unsafe(telefone("lider_telefone"))} as telefone, bairro,
             coalesce(ponto_embarque, '') as ponto,
             case andamento when 'nao_comecou' then 'Não começou' when 'em_andamento' then 'Em andamento'
               when 'enviado' then 'Enviado' when 'aprovado' then 'Aprovado' when 'devolvido' then 'Devolvido'
               when 'rejeitado' then 'Rejeitado' when 'atrasado' then 'Prazo vencido' end as situacao,
             criancas, aprovadas, greatest(adultos, coalesce(adultos_estimados, 0)) as adultos,
             to_char(prazo_insercao at time zone 'America/Cuiaba', 'DD/MM') as prazo
      from vw_andamento_prazo v
      where edicao_id = ${edicaoId}
        and (${f.andamento}::text is null or andamento = ${f.andamento})
        and (${f.faixa}::text is null or faixa = ${f.faixa})
        and (${f.bairro}::bigint is null or exists (select 1 from grupo g where g.id = v.grupo_id and g.bairro_id = ${f.bairro}))
        and (${f.cidade}::bigint is null or exists (select 1 from grupo g join bairro b on b.id = g.bairro_id
                                                    where g.id = v.grupo_id and b.municipio_id = ${f.cidade}))
        and (${termo(f)}::text is null or grupo_nome ilike ${termo(f)} or lider_nome ilike ${termo(f)} or grupo_codigo ilike ${termo(f)})
      order by grupo_codigo`,
  },
  {
    id: "criancas",
    titulo: "Lista de crianças por célula",
    descricao: "Relação nominal com idade, camiseta, responsável e autorizações.",
    nominal: true,
    colunas: [
      { chave: "celula", rotulo: "Célula", largura: 20 },
      { chave: "codigo", rotulo: "Inscrição", largura: 11 },
      { chave: "nome", rotulo: "Criança", largura: 30 },
      { chave: "idade", rotulo: "Idade", numero: true, largura: 7 },
      { chave: "nascimento", rotulo: "Nascimento", largura: 12 },
      { chave: "camiseta", rotulo: "Camiseta", largura: 9 },
      { chave: "responsavel", rotulo: "Responsável", largura: 26 },
      { chave: "telefone", rotulo: "Celular", largura: 16 },
      { chave: "autorizacoes", rotulo: "Autorizações", largura: 12 },
      { chave: "imagem", rotulo: "Fotos", largura: 9 },
      { chave: "situacao", rotulo: "Situação", largura: 14 },
    ],
    filtros: ["celula", "cidade", "bairro", "situacao", "sexo", "idade_de", "idade_ate", "camiseta", "ficha", "fotos", "busca"],
    consultar: (tx, edicaoId, f) => tx<Linha[]>`
      select v.grupo_nome as celula, v.codigo, v.nome, v.idade, to_char(v.data_nascimento, 'DD/MM/YYYY') as nascimento,
             coalesce(i.tamanho_camiseta, '') as camiseta, coalesce(r.nome, '') as responsavel,
             coalesce(${tx.unsafe(telefone("r.telefone"))}, '') as telefone,
             a.total || ' de 3' as autorizacoes,
             case when a.imagem_negada then 'Não' when a.total >= 3 then 'Sim' else '' end as imagem,
             ${tx.unsafe(SITUACAO)} as situacao
      from vw_inscricao v
      join inscricao i on i.id = v.id
      left join lateral (select p.nome, p.telefone from responsavel_legal rl join pessoa p on p.id = rl.responsavel_id
                         where rl.crianca_id = v.crianca_id order by rl.principal desc limit 1) r on true
      cross join lateral (select count(*)::int as total,
                                 coalesce(bool_or(au.tipo = 'uso_imagem' and not au.concedida), false) as imagem_negada
                          from autorizacao au where au.inscricao_id = v.id and au.revogada_em is null) a
      join grupo g on g.id = v.grupo_id
      left join bairro b on b.id = g.bairro_id
      where v.edicao_id = ${edicaoId}
        and (case when ${f.situacao}::text is null then v.status <> 'rejeitada' else v.status = ${f.situacao} end)
        and (${f.celula}::bigint is null or v.grupo_edicao_id = ${f.celula})
        and (${f.bairro}::bigint is null or g.bairro_id = ${f.bairro})
        and (${f.cidade}::bigint is null or b.municipio_id = ${f.cidade})
        and (${f.sexo}::text is null or v.sexo = ${f.sexo})
        and (${f.idade_de}::int is null or v.idade >= ${f.idade_de})
        and (${f.idade_ate}::int is null or v.idade <= ${f.idade_ate})
        and (${f.camiseta}::text is null or i.tamanho_camiseta = ${f.camiseta})
        and (${f.ficha}::text is null or (a.total >= 3) = (${f.ficha} = 'completa'))
        and (${f.fotos}::text is null or (a.total >= 3 and not a.imagem_negada) = (${f.fotos} = 'sim'))
        and (${termo(f)}::text is null or v.nome ilike ${termo(f)} or r.nome ilike ${termo(f)} or v.codigo ilike ${termo(f)})
      order by v.grupo_codigo, v.nome`,
  },
  {
    id: "pendencias",
    titulo: "Pendências",
    descricao: "Crianças sem ficha assinada, fora da faixa etária, pendentes, em rascunho ou com possível cadastro duplicado.",
    nominal: true,
    colunas: [
      { chave: "celula", rotulo: "Célula", largura: 20 },
      { chave: "nome", rotulo: "Criança", largura: 30 },
      { chave: "idade", rotulo: "Idade", numero: true, largura: 7 },
      { chave: "situacao", rotulo: "Situação", largura: 13 },
      { chave: "problema", rotulo: "O que falta", largura: 50 },
    ],
    filtros: ["problema", "celula", "cidade", "bairro", "busca"],
    consultar: (tx, edicaoId, f) => tx<Linha[]>`
      select v.grupo_nome as celula, v.nome, v.idade, ${tx.unsafe(SITUACAO)} as situacao,
             concat_ws('; ',
               case when a.total < 3 then 'Ficha de autorização (' || a.total || ' de 3)' end,
               case when v.fora_da_faixa then 'Idade fora da faixa da edição' end,
               case when v.data_nascimento is null then 'Data de nascimento' end,
               case when i.status = 'pendente' then 'Equipe: ' || coalesce(i.motivo_status, '') end,
               case when i.status = 'rascunho' then 'Líder ainda não enviou' end,
               nullif(array_to_string(i.pendencias, '; '), '')) as problema
      from vw_inscricao v
      join inscricao i on i.id = v.id
      cross join lateral (select count(*)::int as total from autorizacao au
                          where au.inscricao_id = v.id and au.revogada_em is null) a
      join grupo g on g.id = v.grupo_id
      left join bairro b on b.id = g.bairro_id
      where v.edicao_id = ${edicaoId} and v.status <> 'rejeitada'
        and ((v.status in ('rascunho','enviada','pendente')
              and (a.total < 3 or v.fora_da_faixa or v.data_nascimento is null or i.status in ('pendente','rascunho')))
             or cardinality(i.pendencias) > 0)
        and (case ${f.problema}::text
               when 'ficha' then a.total < 3 and v.status in ('rascunho','enviada','pendente')
               when 'idade' then v.fora_da_faixa and v.status in ('rascunho','enviada','pendente')
               when 'nascimento' then v.data_nascimento is null and v.status in ('rascunho','enviada','pendente')
               when 'equipe' then i.status = 'pendente'
               when 'rascunho' then i.status = 'rascunho'
               when 'outras' then cardinality(i.pendencias) > 0
               else true end)
        and (${f.celula}::bigint is null or v.grupo_edicao_id = ${f.celula})
        and (${f.bairro}::bigint is null or g.bairro_id = ${f.bairro})
        and (${f.cidade}::bigint is null or b.municipio_id = ${f.cidade})
        and (${termo(f)}::text is null or v.nome ilike ${termo(f)})
      order by v.grupo_codigo, v.nome`,
  },
  {
    id: "bairros",
    titulo: "Crianças por bairro",
    descricao: "Quantidade de células e de crianças em cada bairro e cidade.",
    nominal: false,
    colunas: [
      { chave: "municipio", rotulo: "Cidade", largura: 18 },
      { chave: "bairro", rotulo: "Bairro", largura: 24 },
      { chave: "grupos", rotulo: "Células", numero: true, largura: 10 },
      { chave: "criancas", rotulo: "Crianças", numero: true, largura: 10 },
    ],
    filtros: ["cidade", "faixa", "situacao", "busca"],
    consultar: (tx, edicaoId, f) => tx<Linha[]>`
      select coalesce(m.nome, 'Sem cidade') as municipio, coalesce(b.nome, 'Sem bairro') as bairro,
             count(distinct ge.id)::int as grupos,
             count(i.id) filter (where case when ${f.situacao}::text is null then i.status <> 'rejeitada'
                                            else i.status = ${f.situacao} end)::int as criancas
      from grupo_edicao ge
      join grupo g on g.id = ge.grupo_id
      left join bairro b on b.id = g.bairro_id
      left join municipio m on m.id = b.municipio_id
      left join inscricao i on i.grupo_edicao_id = ge.id
      where ge.edicao_id = ${edicaoId}
        and (${f.cidade}::bigint is null or m.id = ${f.cidade})
        and (${f.faixa}::text is null or g.faixa = ${f.faixa})
        and (${termo(f)}::text is null or b.nome ilike ${termo(f)})
      group by 1, 2
      order by municipio, criancas desc, bairro`,
  },
  {
    id: "camisetas",
    titulo: "Camisetas por tamanho",
    descricao: "Quantas camisetas de cada tamanho, para crianças e adultos.",
    nominal: false,
    colunas: [
      { chave: "publico", rotulo: "Para", largura: 12 },
      { chave: "tamanho", rotulo: "Tamanho", largura: 10 },
      { chave: "quantidade", rotulo: "Quantidade", numero: true, largura: 12 },
    ],
    filtros: ["publico", "celula", "cidade", "bairro", "sexo", "situacao"],
    consultar: (tx, edicaoId, f) => tx<Linha[]>`
      with base as (
        select 'crianca'::text as publico, i.tamanho_camiseta as tamanho, i.grupo_edicao_id, p.sexo, i.status
        from inscricao i join pessoa p on p.id = i.crianca_id
        where i.edicao_id = ${edicaoId} and i.tamanho_camiseta is not null
        union all
        select 'adulto', a.tamanho_camiseta, a.grupo_edicao_id, p.sexo, null
        from acompanhante a join grupo_edicao ge on ge.id = a.grupo_edicao_id join pessoa p on p.id = a.pessoa_id
        where ge.edicao_id = ${edicaoId} and a.tamanho_camiseta is not null
      )
      select case x.publico when 'crianca' then 'Crianças' else 'Adultos' end as publico, x.tamanho, count(*)::int as quantidade
      from base x
      join grupo_edicao ge on ge.id = x.grupo_edicao_id
      join grupo g on g.id = ge.grupo_id
      left join bairro b on b.id = g.bairro_id
      where (x.status is null or (case when ${f.situacao}::text is null then x.status <> 'rejeitada' else x.status = ${f.situacao} end))
        and (${f.situacao}::text is null or x.publico = 'crianca')
        and (${f.publico}::text is null or x.publico = ${f.publico})
        and (${f.celula}::bigint is null or ge.id = ${f.celula})
        and (${f.bairro}::bigint is null or g.bairro_id = ${f.bairro})
        and (${f.cidade}::bigint is null or b.municipio_id = ${f.cidade})
        and (${f.sexo}::text is null or x.sexo = ${f.sexo})
      group by x.publico, x.tamanho
      order by x.publico desc, array_position(array['2','4','6','8','10','12','14','16','PP','P','M','G','GG','XG','XGG'], tamanho)`,
  },
];

export const relatorio = (id: string) => RELATORIOS.find((r) => r.id === id) ?? null;

/** Soma das colunas numéricas, para a linha de total. */
export function totais(r: Relatorio, linhas: Linha[]): Linha | null {
  const numericas = r.colunas.filter((c) => c.numero && c.chave !== "idade");
  if (!numericas.length || linhas.length < 2) return null;
  const t: Linha = { [r.colunas[0].chave]: "Total" };
  for (const c of numericas) t[c.chave] = linhas.reduce((s, l) => s + Number(l[c.chave] ?? 0), 0);
  return t;
}
