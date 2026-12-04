-- Instituto SOW · Etapa 1 · views do painel
-- security_invoker: cada view respeita as regras de acesso (RLS) de quem consulta.

create view vw_inscricao with (security_invoker = true) as
select i.id, i.codigo, i.edicao_id, i.grupo_edicao_id, i.crianca_id, i.status, i.motivo_status,
       i.pendencias, i.tamanho_camiseta, i.criado_em,
       p.nome, p.data_nascimento, p.sexo,
       x.idade,
       (x.idade is not null and x.idade not between e.idade_minima and e.idade_maxima) as fora_da_faixa,
       g.id as grupo_id, g.codigo as grupo_codigo, g.nome as grupo_nome
from inscricao i
join edicao e on e.id = i.edicao_id
join pessoa p on p.id = i.crianca_id
join grupo_edicao ge on ge.id = i.grupo_edicao_id
join grupo g on g.id = ge.grupo_id
cross join lateral (
  select coalesce(extract(year from age(e.data_evento, p.data_nascimento))::int, i.idade_informada) as idade
) x;

create view vw_andamento_prazo with (security_invoker = true) as
select ge.id as grupo_edicao_id, ge.edicao_id, ge.codigo, ge.status, ge.prazo_insercao, ge.enviado_em,
       ge.motivo_status, ge.criancas_estimadas, ge.adultos_estimados,
       g.id as grupo_id, g.codigo as grupo_codigo, g.nome as grupo_nome, g.faixa,
       b.nome as bairro, m.nome as municipio,
       lp.nome as lider_nome, lp.telefone as lider_telefone,
       pe.nome as ponto_embarque,
       ceil(extract(epoch from (ge.prazo_insercao - now())) / 86400.0)::int as dias_restantes,
       c.criancas, c.rascunhos, c.aprovadas, c.pendentes,
       ac.adultos,
       l.ultimo_uso, l.tem_link,
       case
         when ge.status = 'aprovado' then 'aprovado'
         when ge.status in ('enviado','em_conferencia') then 'enviado'
         when ge.status = 'devolvido' then 'devolvido'
         when ge.status = 'rejeitado' then 'rejeitado'
         when ge.prazo_insercao < now() then 'atrasado'
         when c.criancas = 0 then 'nao_comecou'
         else 'em_andamento'
       end as andamento
from grupo_edicao ge
join grupo g on g.id = ge.grupo_id
join pessoa lp on lp.id = ge.responsavel_id
left join bairro b on b.id = g.bairro_id
left join municipio m on m.id = b.municipio_id
left join ponto_embarque pe on pe.id = ge.ponto_embarque_id
cross join lateral (
  select count(*) filter (where i.status <> 'rejeitada')::int as criancas,
         count(*) filter (where i.status = 'rascunho')::int as rascunhos,
         count(*) filter (where i.status in ('aprovada','confirmada_transporte','presente','ausente'))::int as aprovadas,
         count(*) filter (where i.status in ('enviada','pendente'))::int as pendentes
  from inscricao i where i.grupo_edicao_id = ge.id
) c
cross join lateral (
  select count(*)::int as adultos from acompanhante a where a.grupo_edicao_id = ge.id
) ac
cross join lateral (
  select max(a.ultimo_uso) as ultimo_uso,
         coalesce(bool_or(a.status = 'ativo' and now() < a.valido_ate), false) as tem_link
  from acesso_insercao a where a.grupo_edicao_id = ge.id
) l;

create view vw_totais_edicao with (security_invoker = true) as
select e.id as edicao_id,
       (select count(*)::int from grupo_edicao ge where ge.edicao_id = e.id) as grupos,
       (select count(*)::int from grupo_edicao ge where ge.edicao_id = e.id
          and ge.status in ('enviado','em_conferencia','aprovado')) as grupos_enviados,
       (select count(*)::int from inscricao i where i.edicao_id = e.id and i.status <> 'rejeitada') as criancas,
       (select count(*)::int from inscricao i where i.edicao_id = e.id
          and i.status in ('aprovada','confirmada_transporte','presente','ausente')) as aprovadas,
       (select count(*)::int from inscricao i where i.edicao_id = e.id and i.status in ('enviada','pendente')) as a_conferir,
       (select count(*)::int from inscricao i where i.edicao_id = e.id and i.status = 'rascunho') as rascunhos,
       (select count(*)::int from acompanhante a join grupo_edicao ge on ge.id = a.grupo_edicao_id
          where ge.edicao_id = e.id) as adultos,
       (select count(distinct g.bairro_id)::int from grupo_edicao ge join grupo g on g.id = ge.grupo_id
          where ge.edicao_id = e.id) as localidades,
       (select count(*)::int from inscricao i where i.edicao_id = e.id and i.status in ('enviada','pendente')
          and (select count(*) from autorizacao a where a.inscricao_id = i.id
                 and a.conferida_em is not null and a.revogada_em is null) < 3) as autorizacoes_pendentes
from edicao e;

create view vw_camisetas with (security_invoker = true) as
select i.edicao_id, 'crianca'::text as publico, i.tamanho_camiseta as tamanho, count(*)::int as quantidade
from inscricao i where i.tamanho_camiseta is not null and i.status <> 'rejeitada'
group by 1, 3
union all
select ge.edicao_id, 'adulto', a.tamanho_camiseta, count(*)::int
from acompanhante a join grupo_edicao ge on ge.id = a.grupo_edicao_id
where a.tamanho_camiseta is not null
group by 1, 3;

create view vw_criancas_por_localidade with (security_invoker = true) as
select ge.edicao_id, coalesce(m.nome, 'Sem cidade') as municipio, coalesce(b.nome, 'Sem bairro') as bairro,
       count(distinct ge.id)::int as grupos,
       count(i.id) filter (where i.status <> 'rejeitada')::int as criancas
from grupo_edicao ge
join grupo g on g.id = ge.grupo_id
left join bairro b on b.id = g.bairro_id
left join municipio m on m.id = b.municipio_id
left join inscricao i on i.grupo_edicao_id = ge.id
group by 1, 2, 3;

create view vw_idades with (security_invoker = true) as
select v.edicao_id, v.idade, count(*)::int as criancas
from vw_inscricao v where v.status <> 'rejeitada' and v.idade is not null
group by 1, 2;

grant select on vw_inscricao, vw_andamento_prazo, vw_totais_edicao, vw_camisetas,
                vw_criancas_por_localidade, vw_idades to sow_app;
