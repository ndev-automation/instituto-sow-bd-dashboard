-- Instituto SOW · Etapa 1 · identidade da requisição, regras, RLS e auditoria
-- A aplicação conecta como sow_app e, em cada transação, informa quem acessa:
--   select set_config('app.usuario_id', '42', true);   -- master, equipe ou voluntário
--   select set_config('app.acesso_id',  '317', true);  -- ou o link de inserção da líder

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'sow_app') then
    create role sow_app nologin;
  end if;
end $$;

-- ---------- Contexto ----------
create function ctx_usuario_id() returns bigint language sql stable as
$$ select nullif(current_setting('app.usuario_id', true), '')::bigint $$;

create function ctx_acesso_id() returns bigint language sql stable as
$$ select nullif(current_setting('app.acesso_id', true), '')::bigint $$;

create function ctx_perfil() returns text language sql stable security definer set search_path = public as
$$ select up.perfil from usuario u join usuario_perfil up on up.usuario_id = u.id
   where u.id = ctx_usuario_id() and u.ativo $$;

create function ctx_eh_equipe() returns boolean language sql stable as
$$ select coalesce(ctx_perfil() in ('master','equipe'), false) $$;

create function ctx_eh_master() returns boolean language sql stable as
$$ select coalesce(ctx_perfil() = 'master', false) $$;

-- Célula que o link da líder enxerga. Fora do prazo ou revogado, não enxerga nada.
create function ctx_grupo_edicao_id() returns bigint language sql stable security definer set search_path = public as
$$ select a.grupo_edicao_id from acesso_insercao a
   where a.id = ctx_acesso_id() and a.status = 'ativo' and now() >= a.valido_de and now() < a.valido_ate $$;

create function ctx_grupo_editavel(p_grupo_edicao bigint) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from grupo_edicao ge
     where ge.id = p_grupo_edicao and ge.id = ctx_grupo_edicao_id() and ge.status in ('rascunho','devolvido')) $$;

create function ctx_pessoa_visivel(p_pessoa bigint) returns boolean language sql stable security definer set search_path = public as
$$ select ctx_grupo_edicao_id() is not null and (
     exists (select 1 from pessoa p where p.id = p_pessoa and p.criado_por_acesso_id = ctx_acesso_id())
  or exists (select 1 from inscricao i where i.crianca_id = p_pessoa and i.grupo_edicao_id = ctx_grupo_edicao_id())
  or exists (select 1 from responsavel_legal r join inscricao i on i.crianca_id = r.crianca_id
             where r.responsavel_id = p_pessoa and i.grupo_edicao_id = ctx_grupo_edicao_id())
  or exists (select 1 from acompanhante a where a.pessoa_id = p_pessoa and a.grupo_edicao_id = ctx_grupo_edicao_id())
  or exists (select 1 from grupo_edicao ge where ge.id = ctx_grupo_edicao_id() and ge.responsavel_id = p_pessoa)
  or exists (select 1 from acesso_insercao a where a.id = ctx_acesso_id() and a.pessoa_id = p_pessoa)) $$;

create function ctx_pessoa_editavel(p_pessoa bigint) returns boolean language sql stable security definer set search_path = public as
$$ select ctx_grupo_editavel(ctx_grupo_edicao_id()) and (
     exists (select 1 from pessoa p where p.id = p_pessoa and p.criado_por_acesso_id = ctx_acesso_id())
  or exists (select 1 from inscricao i where i.crianca_id = p_pessoa
             and i.grupo_edicao_id = ctx_grupo_edicao_id() and i.status = 'rascunho')
  or exists (select 1 from responsavel_legal r join inscricao i on i.crianca_id = r.crianca_id
             where r.responsavel_id = p_pessoa and i.grupo_edicao_id = ctx_grupo_edicao_id() and i.status = 'rascunho')) $$;

-- Crianças que a líder pode reaproveitar: mesma célula (ou a célula de origem) em edições anteriores.
create function ctx_crianca_sugerida(p_crianca bigint) returns boolean language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from grupo_edicao atual
     join grupo g on g.id = atual.grupo_id
     join grupo_edicao ant on ant.grupo_id in (g.id, g.grupo_origem_id) and ant.edicao_id <> atual.edicao_id
     join inscricao i on i.grupo_edicao_id = ant.id
     where atual.id = ctx_grupo_edicao_id() and i.crianca_id = p_crianca
       and i.status not in ('rascunho','rejeitada')) $$;

create function lider_sugestoes() returns table (crianca_id bigint, nome text, idade int)
language sql stable security definer set search_path = public as
$$ select distinct on (p.id) p.id, p.nome,
          coalesce(extract(year from age(e.data_evento, p.data_nascimento))::int,
                   i.idade_informada + (e.ano - ea.ano))
   from grupo_edicao atual
   join edicao e on e.id = atual.edicao_id
   join grupo g on g.id = atual.grupo_id
   join grupo_edicao ant on ant.grupo_id in (g.id, g.grupo_origem_id) and ant.edicao_id <> atual.edicao_id
   join edicao ea on ea.id = ant.edicao_id
   join inscricao i on i.grupo_edicao_id = ant.id and i.status not in ('rascunho','rejeitada')
   join pessoa p on p.id = i.crianca_id and p.excluido_em is null
   where atual.id = ctx_grupo_edicao_id()
     and not exists (select 1 from inscricao n where n.crianca_id = p.id and n.edicao_id = atual.edicao_id)
   order by p.id, ea.ano desc $$;

alter table pessoa alter column criado_por_acesso_id set default ctx_acesso_id();

-- ---------- Códigos sequenciais por edição ----------
create function tg_grupo_edicao_codigo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(7001, new.edicao_id::int);
  select coalesce(max(sequencial), 0) + 1 into new.sequencial from grupo_edicao where edicao_id = new.edicao_id;
  new.codigo := 'RESP-' || lpad(new.sequencial::text, 4, '0');
  return new;
end $$;
create trigger grupo_edicao_codigo before insert on grupo_edicao
  for each row execute function tg_grupo_edicao_codigo();

create function tg_inscricao_codigo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(7002, new.edicao_id::int);
  select coalesce(max(sequencial), 0) + 1 into new.sequencial from inscricao where edicao_id = new.edicao_id;
  select e.ano || '-' || lpad(new.sequencial::text, 4, '0') into new.codigo from edicao e where e.id = new.edicao_id;
  return new;
end $$;
create trigger inscricao_codigo before insert on inscricao
  for each row execute function tg_inscricao_codigo();

-- ---------- Regras de situação ----------
create function tg_grupo_edicao_guarda() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.atualizado_em := now();
  if ctx_acesso_id() is not null and not ctx_eh_equipe() then
    if (new.edicao_id, new.grupo_id, new.responsavel_id, new.prazo_insercao, new.codigo, new.sequencial)
         is distinct from (old.edicao_id, old.grupo_id, old.responsavel_id, old.prazo_insercao, old.codigo, old.sequencial)
       or new.conferido_por is distinct from old.conferido_por
       or new.conferido_em is distinct from old.conferido_em
       or new.motivo_status is distinct from old.motivo_status then
      raise exception 'A líder não pode alterar estes campos da célula.' using errcode = '42501';
    end if;
    if new.status is distinct from old.status and new.status <> 'enviado' then
      raise exception 'A líder só pode enviar a célula para conferência.' using errcode = '42501';
    end if;
  end if;
  if new.status = 'enviado' and old.status is distinct from 'enviado' then
    new.enviado_em := now();
  end if;
  return new;
end $$;
create trigger grupo_edicao_guarda before update on grupo_edicao
  for each row execute function tg_grupo_edicao_guarda();

-- Enviar leva as inscrições em rascunho junto; devolver as reabre.
create function tg_grupo_edicao_propaga() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'enviado' and old.status is distinct from 'enviado' then
    update inscricao set status = 'enviada' where grupo_edicao_id = new.id and status = 'rascunho';
  elsif new.status = 'devolvido' and old.status is distinct from 'devolvido' then
    update inscricao set status = 'rascunho' where grupo_edicao_id = new.id and status in ('enviada','pendente');
  end if;
  return null;
end $$;
create trigger grupo_edicao_propaga after update of status on grupo_edicao
  for each row execute function tg_grupo_edicao_propaga();

create function tg_inscricao_regras() returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_exige boolean;
  v_nasc date;
  v_ok int;
begin
  new.atualizado_em := now();
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    select e.exige_nascimento into v_exige from edicao e where e.id = new.edicao_id;
    select p.data_nascimento into v_nasc from pessoa p where p.id = new.crianca_id;
    if v_exige and v_nasc is null then
      raise exception 'A data de nascimento da criança é obrigatória nesta edição.' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.status = 'aprovada' and old.status is distinct from 'aprovada' then
    select count(*) into v_ok from autorizacao a
      where a.inscricao_id = new.id and a.conferida_em is not null and a.revogada_em is null;
    if v_ok < 3 or not exists (select 1 from autorizacao a where a.inscricao_id = new.id
         and a.tipo = 'participacao' and a.concedida and a.revogada_em is null) then
      raise exception 'Para aprovar, as três autorizações precisam estar conferidas e a participação concedida.' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.status = 'confirmada_transporte' and old.status is distinct from 'confirmada_transporte' then
    if not exists (select 1 from grupo_edicao ge where ge.id = new.grupo_edicao_id and ge.ponto_embarque_id is not null)
       or not exists (select 1 from autorizacao a where a.inscricao_id = new.id
         and a.tipo = 'transporte' and a.concedida and a.revogada_em is null) then
      raise exception 'Para confirmar o transporte, a célula precisa de ponto de embarque e a criança de autorização de transporte.' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger inscricao_regras before insert or update on inscricao
  for each row execute function tg_inscricao_regras();

create function tg_atualizado_em() returns trigger language plpgsql as $$
begin new.atualizado_em := now(); return new; end $$;
create trigger pessoa_atualizado_em before update on pessoa
  for each row execute function tg_atualizado_em();

-- ---------- Auditoria ----------
create function tg_auditoria() returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_antes jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'senha_hash' - 'totp_segredo' - 'token_hash' end;
  v_depois jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'senha_hash' - 'totp_segredo' - 'token_hash' end;
  v_ref jsonb := coalesce(v_depois, v_antes);
begin
  if tg_op = 'UPDATE' and v_antes - 'atualizado_em' = v_depois - 'atualizado_em' then
    return null;
  end if;
  insert into auditoria (tabela, registro_id, acao, antes, depois, usuario_id, acesso_id, motivo)
  values (tg_table_name,
          coalesce(v_ref->>'id', v_ref->>'pessoa_id', v_ref->>'usuario_id')::bigint,
          left(tg_op, 1), v_antes, v_depois, ctx_usuario_id(), ctx_acesso_id(),
          nullif(current_setting('app.motivo', true), ''));
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['pessoa','crianca','crianca_dados_sensiveis','responsavel_legal','grupo','grupo_lideranca',
    'edicao','grupo_edicao','inscricao','acompanhante','autorizacao','apoio_grupo','ponto_embarque',
    'usuario','usuario_perfil','acesso_insercao','nota_interna']
  loop
    execute format('create trigger %I after insert or update or delete on %I for each row execute function tg_auditoria()',
                   t || '_auditoria', t);
  end loop;
end $$;

-- ---------- Login, sessões e link da líder (únicas portas sem identidade) ----------
create function auth_login_buscar(p_login text)
returns table (usuario_id bigint, senha_hash text, tem_totp boolean)
language sql stable security definer set search_path = public as
$$ select u.id, u.senha_hash, u.totp_segredo is not null from usuario u
   where lower(u.login) = lower(btrim(p_login)) and u.ativo $$;

create function auth_sessao_criar(p_usuario bigint, p_token_hash text, p_expira timestamptz)
returns void language sql security definer set search_path = public as
$$ insert into sessao (usuario_id, token_hash, expira_em) values (p_usuario, p_token_hash, p_expira);
   update usuario set ultimo_acesso = now() where id = p_usuario;
   delete from sessao where expira_em < now() - interval '7 days'; $$;

create function auth_sessao_ler(p_token_hash text)
returns table (usuario_id bigint, acesso_id bigint, perfil text, nome text)
language sql stable security definer set search_path = public as
$$ select s.usuario_id, s.acesso_id, up.perfil, p.nome
   from sessao s
   left join usuario u on u.id = s.usuario_id
   left join usuario_perfil up on up.usuario_id = u.id
   left join acesso_insercao a on a.id = s.acesso_id
   left join pessoa p on p.id = coalesce(u.pessoa_id, a.pessoa_id)
   where s.token_hash = p_token_hash and s.expira_em > now()
     and (s.usuario_id is null or u.ativo) $$;

create function auth_sessao_encerrar(p_token_hash text) returns void
language sql security definer set search_path = public as
$$ delete from sessao where token_hash = p_token_hash $$;

create function auth_acesso_info(p_token_hash text)
returns table (acesso_id bigint, grupo_nome text, edicao_nome text, lider_nome text, valido_ate timestamptz, situacao text)
language sql stable security definer set search_path = public as
$$ select a.id, g.nome, e.nome, split_part(p.nome, ' ', 1), a.valido_ate,
          case when a.status = 'revogado' then 'revogado'
               when a.tentativas_falhas >= 5 then 'bloqueado'
               when now() >= a.valido_ate then 'expirado'
               when now() < a.valido_de then 'expirado'
               else 'ok' end
   from acesso_insercao a
   join grupo_edicao ge on ge.id = a.grupo_edicao_id
   join grupo g on g.id = ge.grupo_id
   join edicao e on e.id = ge.edicao_id
   join pessoa p on p.id = a.pessoa_id
   where a.token_hash = p_token_hash $$;

create function auth_acesso_confirmar(p_token_hash text, p_digitos text, p_sessao_hash text, p_expira timestamptz)
returns boolean language plpgsql security definer set search_path = public as $$
declare v record;
begin
  select a.id, a.status, a.tentativas_falhas, a.valido_de, a.valido_ate, p.telefone
    into v from acesso_insercao a join pessoa p on p.id = a.pessoa_id
    where a.token_hash = p_token_hash for update of a;
  if not found or v.status <> 'ativo' or v.tentativas_falhas >= 5
     or now() < v.valido_de or now() >= v.valido_ate then
    return false;
  end if;
  if v.telefone is null or right(v.telefone, 4) <> p_digitos then
    update acesso_insercao set tentativas_falhas = tentativas_falhas + 1 where id = v.id;
    return false;
  end if;
  update acesso_insercao set tentativas_falhas = 0, usos = usos + 1, ultimo_uso = now() where id = v.id;
  insert into sessao (acesso_id, token_hash, expira_em) values (v.id, p_sessao_hash, least(p_expira, v.valido_ate));
  return true;
end $$;

-- ---------- Permissões do papel da aplicação ----------
grant usage on schema public to sow_app;
grant select, insert, update, delete on all tables in schema public to sow_app;
revoke all on sessao from sow_app;
revoke update, delete on auditoria, log_acesso from sow_app;
revoke insert on auditoria from sow_app;

-- ---------- Row Level Security ----------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
  -- Equipe (master e equipe) opera todas estas tabelas.
  foreach t in array array['municipio','bairro','endereco','ponto_embarque','pessoa','crianca','crianca_dados_sensiveis',
    'responsavel_legal','grupo','grupo_lideranca','edicao','grupo_edicao','nota_interna','inscricao','acompanhante',
    'arquivo','autorizacao','apoio_grupo','importacao','registro_origem']
  loop
    execute format('create policy equipe_tudo on %I for all to sow_app using (ctx_eh_equipe()) with check (ctx_eh_equipe())', t);
  end loop;
end $$;

-- Só master: usuários, perfis e links das líderes.
create policy usuario_ler on usuario for select to sow_app using (ctx_eh_equipe());
create policy usuario_master on usuario for all to sow_app using (ctx_eh_master()) with check (ctx_eh_master());
create policy perfil_ler on usuario_perfil for select to sow_app using (ctx_eh_equipe());
create policy perfil_master on usuario_perfil for all to sow_app using (ctx_eh_master()) with check (ctx_eh_master());
create policy acesso_ler on acesso_insercao for select to sow_app using (ctx_eh_equipe());
create policy acesso_master on acesso_insercao for all to sow_app using (ctx_eh_master()) with check (ctx_eh_master());
create policy auditoria_ler on auditoria for select to sow_app using (ctx_eh_equipe());
create policy log_ler on log_acesso for select to sow_app using (ctx_eh_master());
create policy log_gravar on log_acesso for insert to sow_app with check (ctx_eh_equipe() and usuario_id = ctx_usuario_id());

-- Líder (link de inserção): só a própria célula, e só grava enquanto estiver em rascunho ou devolvida.
create policy lider_ler on municipio for select to sow_app using (ctx_grupo_edicao_id() is not null);
create policy lider_ler on bairro for select to sow_app using (ctx_grupo_edicao_id() is not null);
create policy lider_ler on ponto_embarque for select to sow_app using (ctx_grupo_edicao_id() is not null and ativo);

create policy lider_ler on grupo_edicao for select to sow_app using (id = ctx_grupo_edicao_id());
create policy lider_editar on grupo_edicao for update to sow_app
  using (ctx_grupo_editavel(id)) with check (id = ctx_grupo_edicao_id());
create policy lider_ler on grupo for select to sow_app
  using (id = (select ge.grupo_id from grupo_edicao ge where ge.id = ctx_grupo_edicao_id()));
create policy lider_ler on edicao for select to sow_app
  using (id = (select ge.edicao_id from grupo_edicao ge where ge.id = ctx_grupo_edicao_id()));

-- A comparação direta com criado_por_acesso_id deixa a líder ler a linha que acabou de inserir (RETURNING).
create policy lider_ler on pessoa for select to sow_app
  using ((criado_por_acesso_id = ctx_acesso_id() and ctx_grupo_edicao_id() is not null) or ctx_pessoa_visivel(id));
create policy lider_criar on pessoa for insert to sow_app
  with check (criado_por_acesso_id = ctx_acesso_id() and ctx_grupo_editavel(ctx_grupo_edicao_id()));
create policy lider_editar on pessoa for update to sow_app
  using (ctx_pessoa_editavel(id)) with check (ctx_pessoa_visivel(id));

create policy lider_ler on crianca for select to sow_app using (ctx_pessoa_visivel(pessoa_id));
create policy lider_criar on crianca for insert to sow_app with check (ctx_pessoa_editavel(pessoa_id));
create policy lider_editar on crianca for update to sow_app
  using (ctx_pessoa_editavel(pessoa_id)) with check (ctx_pessoa_editavel(pessoa_id));

create policy lider_tudo on crianca_dados_sensiveis for all to sow_app
  using (ctx_pessoa_editavel(pessoa_id)) with check (ctx_pessoa_editavel(pessoa_id));

create policy lider_ler on responsavel_legal for select to sow_app using (ctx_pessoa_visivel(crianca_id));
create policy lider_criar on responsavel_legal for insert to sow_app with check (ctx_pessoa_editavel(crianca_id));
create policy lider_editar on responsavel_legal for update to sow_app
  using (ctx_pessoa_editavel(crianca_id)) with check (ctx_pessoa_editavel(crianca_id));
create policy lider_apagar on responsavel_legal for delete to sow_app using (ctx_pessoa_editavel(crianca_id));

create policy lider_ler on inscricao for select to sow_app using (grupo_edicao_id = ctx_grupo_edicao_id());
create policy lider_criar on inscricao for insert to sow_app
  with check (ctx_grupo_editavel(grupo_edicao_id) and status = 'rascunho'
              and (ctx_pessoa_visivel(crianca_id) or ctx_crianca_sugerida(crianca_id)));
create policy lider_editar on inscricao for update to sow_app
  using (ctx_grupo_editavel(grupo_edicao_id) and status = 'rascunho')
  with check (ctx_grupo_editavel(grupo_edicao_id) and status = 'rascunho');
create policy lider_apagar on inscricao for delete to sow_app
  using (ctx_grupo_editavel(grupo_edicao_id) and status = 'rascunho');

create policy lider_ler on acompanhante for select to sow_app using (grupo_edicao_id = ctx_grupo_edicao_id());
create policy lider_criar on acompanhante for insert to sow_app with check (ctx_grupo_editavel(grupo_edicao_id));
create policy lider_editar on acompanhante for update to sow_app
  using (ctx_grupo_editavel(grupo_edicao_id)) with check (ctx_grupo_editavel(grupo_edicao_id));
create policy lider_apagar on acompanhante for delete to sow_app using (ctx_grupo_editavel(grupo_edicao_id));

create policy lider_ler on autorizacao for select to sow_app
  using (exists (select 1 from inscricao i where i.id = inscricao_id and i.grupo_edicao_id = ctx_grupo_edicao_id()));
create policy lider_criar on autorizacao for insert to sow_app
  with check (conferida_em is null and conferida_por is null and exists
    (select 1 from inscricao i where i.id = inscricao_id and ctx_grupo_editavel(i.grupo_edicao_id) and i.status = 'rascunho'));
create policy lider_editar on autorizacao for update to sow_app
  using (conferida_em is null and exists
    (select 1 from inscricao i where i.id = inscricao_id and ctx_grupo_editavel(i.grupo_edicao_id) and i.status = 'rascunho'))
  with check (conferida_em is null and conferida_por is null);

create policy lider_ler on arquivo for select to sow_app using (enviado_por_acesso = ctx_acesso_id());
create policy lider_criar on arquivo for insert to sow_app
  with check (enviado_por_acesso = ctx_acesso_id() and ctx_grupo_editavel(ctx_grupo_edicao_id()));
