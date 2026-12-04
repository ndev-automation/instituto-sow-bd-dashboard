-- Instituto SOW · Etapa 1 · conferência pela equipe

-- O prazo do link passa a seguir o prazo da célula. Assim, prorrogar ou devolver com novo prazo
-- (feito por master ou equipe) reabre o mesmo link, sem precisar mexer no acesso da líder.
create or replace function ctx_grupo_edicao_id() returns bigint language sql stable security definer set search_path = public as
$$ select a.grupo_edicao_id from acesso_insercao a join grupo_edicao ge on ge.id = a.grupo_edicao_id
   where a.id = ctx_acesso_id() and a.status = 'ativo' and now() >= a.valido_de and now() < ge.prazo_insercao $$;

create or replace function auth_acesso_info(p_token_hash text)
returns table (acesso_id bigint, grupo_nome text, edicao_nome text, lider_nome text, valido_ate timestamptz, situacao text)
language sql stable security definer set search_path = public as
$$ select a.id, g.nome, e.nome, split_part(p.nome, ' ', 1), ge.prazo_insercao,
          case when a.status = 'revogado' then 'revogado'
               when a.tentativas_falhas >= 5 then 'bloqueado'
               when now() >= ge.prazo_insercao or now() < a.valido_de then 'expirado'
               else 'ok' end
   from acesso_insercao a
   join grupo_edicao ge on ge.id = a.grupo_edicao_id
   join grupo g on g.id = ge.grupo_id
   join edicao e on e.id = ge.edicao_id
   join pessoa p on p.id = a.pessoa_id
   where a.token_hash = p_token_hash $$;

create or replace function auth_acesso_confirmar(p_token_hash text, p_digitos text, p_sessao_hash text, p_expira timestamptz)
returns boolean language plpgsql security definer set search_path = public as $$
declare v record;
begin
  select a.id, a.status, a.tentativas_falhas, a.valido_de, ge.prazo_insercao, p.telefone
    into v from acesso_insercao a
    join grupo_edicao ge on ge.id = a.grupo_edicao_id
    join pessoa p on p.id = a.pessoa_id
    where a.token_hash = p_token_hash for update of a;
  if not found or v.status <> 'ativo' or v.tentativas_falhas >= 5
     or now() < v.valido_de or now() >= v.prazo_insercao then
    return false;
  end if;
  if v.telefone is null or right(v.telefone, 4) <> p_digitos then
    update acesso_insercao set tentativas_falhas = tentativas_falhas + 1 where id = v.id;
    return false;
  end if;
  update acesso_insercao set tentativas_falhas = 0, usos = usos + 1, ultimo_uso = now() where id = v.id;
  insert into sessao (acesso_id, token_hash, expira_em) values (v.id, p_sessao_hash, least(p_expira, v.prazo_insercao));
  return true;
end $$;

-- Situação "tem link" no painel também segue o prazo da célula.
create or replace view vw_andamento_prazo with (security_invoker = true) as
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
         when ge.status = 'devolvido' and ge.prazo_insercao >= now() then 'devolvido'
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
         coalesce(bool_or(a.status = 'ativo'), false) and ge.prazo_insercao > now() as tem_link
  from acesso_insercao a where a.grupo_edicao_id = ge.id
) l;

-- Transições de situação que a equipe pode fazer numa inscrição.
create or replace function tg_inscricao_transicao() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status and ctx_eh_equipe() then
    if not (
      (old.status in ('enviada','pendente') and new.status in ('aprovada','pendente','rejeitada'))
      or (old.status in ('aprovada','pendente','rejeitada') and new.status = 'enviada')
      or (old.status = 'aprovada' and new.status in ('confirmada_transporte'))
      or (old.status in ('confirmada_transporte') and new.status in ('aprovada','presente','ausente'))
      or (old.status in ('presente','ausente') and new.status in ('presente','ausente'))
      or (old.status in ('enviada','pendente') and new.status = 'rascunho')  -- devolução da célula
    ) then
      raise exception 'Não é possível passar a inscrição de % para %.', old.status, new.status using errcode = '23514';
    end if;
    if new.status in ('pendente','rejeitada') and coalesce(btrim(new.motivo_status), '') = '' then
      raise exception 'Informe o motivo.' using errcode = '23514';
    end if;
    if new.status in ('aprovada','enviada') then
      new.motivo_status := null;
    end if;
  end if;
  return new;
end $$;
create trigger inscricao_transicao before update of status on inscricao
  for each row execute function tg_inscricao_transicao();

-- Célula só é aprovada quando não sobra ninguém esperando conferência.
create or replace function tg_grupo_edicao_aprovar() returns trigger language plpgsql as $$
begin
  if new.status = 'aprovado' and old.status is distinct from 'aprovado' then
    if exists (select 1 from inscricao i where i.grupo_edicao_id = new.id and i.status in ('rascunho','enviada')) then
      raise exception 'Ainda há crianças sem conferência nesta célula.' using errcode = '23514';
    end if;
    new.conferido_em := now();
    new.conferido_por := ctx_usuario_id();
  end if;
  return new;
end $$;
create trigger grupo_edicao_aprovar before update of status on grupo_edicao
  for each row execute function tg_grupo_edicao_aprovar();
