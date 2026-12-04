-- Instituto SOW · revisão geral: sessões da líder, remoção sem sobras, índices e desempenho das regras de acesso

-- ---------- Sessão da líder acompanha o link ----------
-- Se o link for cancelado, substituído por um novo ou bloqueado, a sessão aberta por ele deixa de valer na hora.
create or replace function auth_sessao_ler(p_token_hash text)
returns table (usuario_id bigint, acesso_id bigint, perfil text, nome text)
language sql stable security definer set search_path = public as
$$ select s.usuario_id, s.acesso_id, up.perfil, p.nome
   from sessao s
   left join usuario u on u.id = s.usuario_id
   left join usuario_perfil up on up.usuario_id = u.id
   left join acesso_insercao a on a.id = s.acesso_id
   left join pessoa p on p.id = coalesce(u.pessoa_id, a.pessoa_id)
   where s.token_hash = p_token_hash and s.expira_em > now()
     and (s.usuario_id is null or u.ativo)
     and (s.acesso_id is null or (a.status = 'ativo' and a.tentativas_falhas < 5)) $$;

-- Cancelar um link encerra as sessões abertas por ele.
create function tg_acesso_revogado() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'ativo' and old.status = 'ativo' then
    delete from sessao where acesso_id = new.id;
  end if;
  return null;
end $$;
create trigger acesso_revogado after update of status on acesso_insercao
  for each row execute function tg_acesso_revogado();

-- ---------- Remover criança sem deixar sobras ----------
-- Quando a líder remove uma criança que ela mesma cadastrou e que não tem outra inscrição,
-- o cadastro inteiro é apagado (não há motivo para guardar). Crianças de anos anteriores só perdem a inscrição.
create function lider_remover(p_inscricao bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_ge bigint := ctx_grupo_edicao_id();
  v_crianca bigint;
  v_resp bigint[];
  r bigint;
begin
  if v_ge is null or not ctx_grupo_editavel(v_ge) then
    raise exception 'A célula não está aberta para cadastro.' using errcode = '42501';
  end if;
  delete from inscricao where id = p_inscricao and grupo_edicao_id = v_ge and status = 'rascunho'
  returning crianca_id into v_crianca;
  if v_crianca is null then
    return false;
  end if;
  if exists (select 1 from pessoa where id = v_crianca and criado_por_acesso_id = ctx_acesso_id())
     and not exists (select 1 from inscricao where crianca_id = v_crianca) then
    select array_agg(responsavel_id) into v_resp from responsavel_legal where crianca_id = v_crianca;
    begin
      delete from crianca_dados_sensiveis where pessoa_id = v_crianca;
      delete from responsavel_legal where crianca_id = v_crianca;
      delete from crianca where pessoa_id = v_crianca;
      delete from pessoa where id = v_crianca;
    exception when foreign_key_violation then
      null;  -- o cadastro é usado em outro lugar: fica só sem a inscrição
    end;
    foreach r in array coalesce(v_resp, '{}') loop
      begin
        delete from pessoa p where p.id = r and p.criado_por_acesso_id = ctx_acesso_id()
          and not exists (select 1 from responsavel_legal x where x.responsavel_id = p.id);
      exception when foreign_key_violation then
        null;
      end;
    end loop;
  end if;
  return true;
end $$;

-- ---------- Índices que faltavam (regras de acesso e telas consultam por estas colunas) ----------
create index if not exists inscricao_crianca_idx on inscricao (crianca_id);
create index if not exists responsavel_legal_resp_idx on responsavel_legal (responsavel_id);
create index if not exists pessoa_criado_por_acesso_idx on pessoa (criado_por_acesso_id) where criado_por_acesso_id is not null;
create index if not exists acompanhante_pessoa_idx on acompanhante (pessoa_id);
create index if not exists grupo_edicao_responsavel_idx on grupo_edicao (responsavel_id);
create index if not exists sessao_usuario_idx on sessao (usuario_id);
create index if not exists sessao_acesso_idx on sessao (acesso_id);
create index if not exists auditoria_em_idx on auditoria (em);

-- ---------- Regras de acesso calculadas uma vez por consulta ----------
-- Com "(select ...)" o Postgres avalia o perfil uma vez por consulta, e não uma vez por linha.
do $$
declare t text;
begin
  foreach t in array array['municipio','bairro','endereco','ponto_embarque','pessoa','crianca','crianca_dados_sensiveis',
    'responsavel_legal','grupo','grupo_lideranca','edicao','grupo_edicao','nota_interna','inscricao','acompanhante',
    'arquivo','autorizacao','apoio_grupo','importacao','registro_origem']
  loop
    execute format('drop policy equipe_tudo on %I', t);
    execute format('create policy equipe_tudo on %I for all to sow_app using ((select ctx_eh_equipe())) with check ((select ctx_eh_equipe()))', t);
  end loop;
end $$;

drop policy usuario_ler on usuario;
create policy usuario_ler on usuario for select to sow_app using ((select ctx_eh_equipe()));
drop policy usuario_master on usuario;
create policy usuario_master on usuario for all to sow_app using ((select ctx_eh_master())) with check ((select ctx_eh_master()));
drop policy perfil_ler on usuario_perfil;
create policy perfil_ler on usuario_perfil for select to sow_app using ((select ctx_eh_equipe()));
drop policy perfil_master on usuario_perfil;
create policy perfil_master on usuario_perfil for all to sow_app using ((select ctx_eh_master())) with check ((select ctx_eh_master()));
drop policy acesso_ler on acesso_insercao;
create policy acesso_ler on acesso_insercao for select to sow_app using ((select ctx_eh_equipe()));
drop policy acesso_master on acesso_insercao;
create policy acesso_master on acesso_insercao for all to sow_app using ((select ctx_eh_master())) with check ((select ctx_eh_master()));
drop policy auditoria_ler on auditoria;
create policy auditoria_ler on auditoria for select to sow_app using ((select ctx_eh_equipe()));
drop policy log_ler on log_acesso;
create policy log_ler on log_acesso for select to sow_app using ((select ctx_eh_master()));

drop policy lider_ler on inscricao;
create policy lider_ler on inscricao for select to sow_app using (grupo_edicao_id = (select ctx_grupo_edicao_id()));
drop policy lider_ler on grupo_edicao;
create policy lider_ler on grupo_edicao for select to sow_app using (id = (select ctx_grupo_edicao_id()));
drop policy lider_ler on acompanhante;
create policy lider_ler on acompanhante for select to sow_app using (grupo_edicao_id = (select ctx_grupo_edicao_id()));
