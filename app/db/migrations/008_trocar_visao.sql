-- Instituto SOW · "Mudar tipo": um master autorizado vê o sistema como equipe, líder ou voluntário.
-- É só visualização: a aplicação abre essas transações como somente leitura, e o banco confere
-- quem pode usar a visão de líder antes de mostrar qualquer célula.

-- Quem pode trocar a visão. Liga-se por conta, no servidor: sow-sistema trocar-visao <login>
alter table usuario add column pode_trocar_visao boolean not null default false;

-- A visão escolhida fica na sessão (no servidor), não em cookie: não dá para forjar pelo navegador.
alter table sessao
  add column visao text check (visao in ('equipe','lider','voluntario')),
  add column visao_grupo_edicao_id bigint references grupo_edicao on delete set null;

-- Cada troca de visão fica registrada.
alter table log_acesso drop constraint log_acesso_acao_check;
alter table log_acesso add constraint log_acesso_acao_check check (acao in ('ver_sensivel','exportar','trocar_visao'));

-- Master ativo e autorizado que está visualizando (informado pela aplicação em app.visao_usuario_id).
create function ctx_visao_usuario_id() returns bigint language sql stable security definer set search_path = public as
$$ select u.id from usuario u join usuario_perfil up on up.usuario_id = u.id
   where u.id = nullif(current_setting('app.visao_usuario_id', true), '')::bigint
     and u.ativo and u.pode_trocar_visao and up.perfil = 'master' $$;

-- Célula que a identidade enxerga como líder: a do link em uso ou, na visualização, a escolhida pelo master.
-- Na visualização não há usuário nem link na identidade, então valem só as regras da líder.
create or replace function ctx_grupo_edicao_id() returns bigint language sql stable security definer set search_path = public as
$$ select coalesce(
     (select a.grupo_edicao_id from acesso_insercao a join grupo_edicao ge on ge.id = a.grupo_edicao_id
       where a.id = ctx_acesso_id() and a.status = 'ativo' and now() >= a.valido_de and now() < ge.prazo_insercao),
     (select ge.id from grupo_edicao ge
       where ge.id = nullif(current_setting('app.visao_grupo_edicao_id', true), '')::bigint
         and ctx_acesso_id() is null and ctx_usuario_id() is null and ctx_visao_usuario_id() is not null)) $$;

-- A sessão passa a informar a visão escolhida e se a conta pode trocar.
drop function auth_sessao_ler(text);
create function auth_sessao_ler(p_token_hash text)
returns table (usuario_id bigint, acesso_id bigint, perfil text, nome text,
               pode_trocar_visao boolean, visao text, visao_grupo_edicao_id bigint, visao_grupo_nome text)
language sql stable security definer set search_path = public as
$$ select s.usuario_id, s.acesso_id, up.perfil, p.nome,
          coalesce(u.pode_trocar_visao and up.perfil = 'master', false),
          case when u.pode_trocar_visao and up.perfil = 'master' then s.visao end,
          case when u.pode_trocar_visao and up.perfil = 'master' then s.visao_grupo_edicao_id end,
          case when u.pode_trocar_visao and up.perfil = 'master' then g.nome end
   from sessao s
   left join usuario u on u.id = s.usuario_id
   left join usuario_perfil up on up.usuario_id = u.id
   left join acesso_insercao a on a.id = s.acesso_id
   left join pessoa p on p.id = coalesce(u.pessoa_id, a.pessoa_id)
   left join grupo_edicao ge on ge.id = s.visao_grupo_edicao_id
   left join grupo g on g.id = ge.grupo_id
   where s.token_hash = p_token_hash and s.expira_em > now()
     and (s.usuario_id is null or u.ativo)
     and (s.acesso_id is null or (a.status = 'ativo' and a.tentativas_falhas < 5)) $$;

-- Troca a visão da sessão. p_visao null volta para a visão de master.
create function auth_visao_definir(p_token_hash text, p_visao text, p_grupo_edicao bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_sessao bigint; v_usuario bigint;
begin
  if p_visao is not null and p_visao not in ('equipe','lider','voluntario') then
    return false;
  end if;
  if p_visao = 'lider' and not exists (select 1 from grupo_edicao where id = p_grupo_edicao) then
    return false;
  end if;
  select s.id, u.id into v_sessao, v_usuario
    from sessao s join usuario u on u.id = s.usuario_id join usuario_perfil up on up.usuario_id = u.id
   where s.token_hash = p_token_hash and s.expira_em > now()
     and u.ativo and u.pode_trocar_visao and up.perfil = 'master';
  if not found then
    return false;
  end if;
  update sessao set visao = p_visao,
                    visao_grupo_edicao_id = case when p_visao = 'lider' then p_grupo_edicao end
   where id = v_sessao;
  insert into log_acesso (usuario_id, acao, alvo, detalhes)
  values (v_usuario, 'trocar_visao', coalesce(p_visao, 'master'),
          case when p_visao = 'lider' then jsonb_build_object('grupo_edicao_id', p_grupo_edicao) end);
  return true;
end $$;

-- ---------- Conta de demonstração ----------
-- Uma conta marcada com ambiente_demo nunca abre sessão no banco onde está marcada: depois da senha
-- (e do código do app, se houver), a aplicação a envia para o ambiente de demonstração, que tem banco próprio
-- só com dados fictícios. Liga-se no servidor: sow-sistema conta-demo <login>
alter table usuario add column ambiente_demo boolean not null default false;

create function auth_usuario_demo(p_usuario bigint) returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select ambiente_demo from usuario where id = p_usuario), false) $$;

-- Passe de entrada vindo do sistema principal: usado uma única vez.
create table ponte_uso (
  nonce_hash text primary key,
  em timestamptz not null default now()
);
alter table ponte_uso enable row level security;
-- Sem permissão para o papel da aplicação: o acesso é só pela função abaixo.

create function auth_ponte_entrar(p_login text, p_nonce_hash text, p_sessao_hash text, p_expira timestamptz)
returns text language plpgsql security definer set search_path = public as $$
declare v_usuario bigint; v_perfil text;
begin
  delete from ponte_uso where em < now() - interval '1 day';
  insert into ponte_uso (nonce_hash) values (p_nonce_hash) on conflict do nothing;
  if not found then
    return null;  -- passe já usado
  end if;
  select u.id, up.perfil into v_usuario, v_perfil
    from usuario u join usuario_perfil up on up.usuario_id = u.id
   where lower(u.login) = lower(btrim(p_login)) and u.ativo;
  if not found then
    return null;
  end if;
  insert into sessao (usuario_id, token_hash, expira_em) values (v_usuario, p_sessao_hash, p_expira);
  update usuario set ultimo_acesso = now() where id = v_usuario;
  return v_perfil;
end $$;
