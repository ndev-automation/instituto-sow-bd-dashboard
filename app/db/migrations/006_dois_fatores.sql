-- Instituto SOW · verificação em duas etapas (TOTP) para as contas master
-- Depois da senha, o login vira um "desafio" de curta duração que só é concluído com o código do app autenticador.

alter table usuario add column totp_ultimo_passo bigint;

create table desafio_2fa (
  id bigint generated always as identity primary key,
  usuario_id bigint not null references usuario on delete cascade,
  token_hash text not null unique,
  segredo_novo text,              -- só durante o primeiro cadastro do app autenticador
  tentativas int not null default 0,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null
);
alter table desafio_2fa enable row level security;
-- Sem permissão para o papel da aplicação: o acesso é só pelas funções abaixo.

create function auth_2fa_criar(p_usuario bigint, p_token_hash text, p_expira timestamptz)
returns void language sql security definer set search_path = public as
$$ delete from desafio_2fa where expira_em < now() or usuario_id = p_usuario;
   insert into desafio_2fa (usuario_id, token_hash, expira_em) values (p_usuario, p_token_hash, p_expira); $$;

create function auth_2fa_ler(p_token_hash text)
returns table (usuario_id bigint, login text, totp_segredo text, segredo_novo text, perfil text)
language sql stable security definer set search_path = public as
$$ select u.id, u.login, u.totp_segredo, d.segredo_novo, up.perfil
   from desafio_2fa d join usuario u on u.id = d.usuario_id
   left join usuario_perfil up on up.usuario_id = u.id
   where d.token_hash = p_token_hash and d.expira_em > now() and d.tentativas < 5 and u.ativo $$;

-- Guarda o segredo gerado para o primeiro cadastro (o mesmo enquanto o desafio durar).
create function auth_2fa_preparar(p_token_hash text, p_segredo text)
returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  update desafio_2fa set segredo_novo = coalesce(segredo_novo, p_segredo)
   where token_hash = p_token_hash and expira_em > now() returning segredo_novo into v;
  return v;
end $$;

create function auth_2fa_falha(p_token_hash text)
returns int language sql security definer set search_path = public as
$$ update desafio_2fa set tentativas = tentativas + 1 where token_hash = p_token_hash returning 5 - tentativas $$;

-- Conclui o login: grava o segredo (no primeiro cadastro), impede reusar o mesmo código e cria a sessão.
create function auth_2fa_concluir(p_token_hash text, p_passo bigint, p_sessao_hash text, p_expira timestamptz)
returns text language plpgsql security definer set search_path = public as $$
declare d record; v_perfil text;
begin
  select dz.id, dz.usuario_id, dz.segredo_novo, u.totp_ultimo_passo into d
    from desafio_2fa dz join usuario u on u.id = dz.usuario_id
   where dz.token_hash = p_token_hash and dz.expira_em > now() and dz.tentativas < 5
   for update of dz;
  if not found or (d.totp_ultimo_passo is not null and p_passo <= d.totp_ultimo_passo) then
    return null;
  end if;
  update usuario set totp_segredo = coalesce(d.segredo_novo, totp_segredo), totp_ultimo_passo = p_passo, ultimo_acesso = now()
   where id = d.usuario_id;
  delete from desafio_2fa where id = d.id;
  insert into sessao (usuario_id, token_hash, expira_em) values (d.usuario_id, p_sessao_hash, p_expira);
  select perfil into v_perfil from usuario_perfil where usuario_id = d.usuario_id;
  return v_perfil;
end $$;

-- O login passa a informar se a conta exige o segundo fator (master sempre; equipe se tiver cadastrado).
drop function auth_login_buscar(text);
create function auth_login_buscar(p_login text)
returns table (usuario_id bigint, senha_hash text, tem_totp boolean, exige_2fa boolean)
language sql stable security definer set search_path = public as
$$ select u.id, u.senha_hash, u.totp_segredo is not null,
          (u.totp_segredo is not null or up.perfil = 'master')
   from usuario u left join usuario_perfil up on up.usuario_id = u.id
   where lower(u.login) = lower(btrim(p_login)) and u.ativo $$;
