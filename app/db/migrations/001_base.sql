-- Instituto SOW · Etapa 1 · tabelas base
-- Convenções: id bigint identity, snake_case no singular, situações com CHECK.

-- ---------- Territórios ----------
create table municipio (
  id bigint generated always as identity primary key,
  codigo_ibge char(7) unique,
  nome text not null,
  uf char(2) not null,
  unique (nome, uf)
);

create table bairro (
  id bigint generated always as identity primary key,
  municipio_id bigint not null references municipio,
  nome text not null,
  unique (municipio_id, nome)
);

create table endereco (
  id bigint generated always as identity primary key,
  logradouro text,
  numero text,
  complemento text,
  bairro_id bigint references bairro,
  cep text check (cep ~ '^\d{8}$'),
  latitude numeric(9,6),
  longitude numeric(9,6),
  fonte_geo text check (fonte_geo in ('link_maps','nominatim','google','manual')),
  criado_em timestamptz not null default now()
);

create table ponto_embarque (
  id bigint generated always as identity primary key,
  nome text not null,
  endereco_id bigint references endereco,
  bairro_id bigint references bairro,
  latitude numeric(9,6),
  longitude numeric(9,6),
  referencia text,
  ativo boolean not null default true
);

-- ---------- Cadastro único ----------
create table pessoa (
  id bigint generated always as identity primary key,
  nome text not null check (nome = btrim(nome) and nome <> ''),
  apelido text,
  data_nascimento date check (data_nascimento > date '1900-01-01' and data_nascimento <= current_date),
  sexo char(1) check (sexo in ('M','F')),
  cpf char(11) unique check (cpf ~ '^\d{11}$'),
  telefone text check (telefone ~ '^\d{10,11}$'),
  telefone_whatsapp boolean not null default true,
  email text,
  endereco_id bigint references endereco,
  criado_por_acesso_id bigint,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  excluido_em timestamptz
);
create index pessoa_nome_idx on pessoa (lower(nome));

create table crianca (
  pessoa_id bigint primary key references pessoa,
  observacoes_gerais text
);

create table crianca_dados_sensiveis (
  pessoa_id bigint primary key references crianca,
  necessidade_apoio text,
  observacoes_saude text,
  atualizado_em timestamptz not null default now()
);

create table responsavel_legal (
  id bigint generated always as identity primary key,
  crianca_id bigint not null references crianca,
  responsavel_id bigint not null references pessoa,
  parentesco text not null check (parentesco in ('mae','pai','avo','tio','irmao','outro')),
  principal boolean not null default false,
  contato_emergencia boolean not null default false,
  unique (crianca_id, responsavel_id),
  check (crianca_id <> responsavel_id)
);
create unique index responsavel_principal_unico on responsavel_legal (crianca_id) where principal;

-- ---------- Grupos (células) ----------
create table grupo (
  id bigint generated always as identity primary key,
  codigo text not null unique,
  nome text not null,
  tipo text not null default 'celula' check (tipo in ('celula','comunidade','instituicao')),
  faixa text not null default 'infantil' check (faixa in ('infantil','juvenil','mista')),
  bairro_id bigint references bairro,
  endereco_id bigint references endereco,
  dia_reuniao text,
  horario_reuniao time,
  grupo_origem_id bigint references grupo,
  ativo boolean not null default true,
  encerrado_em date,
  criado_em timestamptz not null default now()
);

create table grupo_lideranca (
  id bigint generated always as identity primary key,
  grupo_id bigint not null references grupo,
  pessoa_id bigint not null references pessoa,
  funcao text not null check (funcao in ('lider','lider_em_treinamento','discipuladora','obreira','contato_alternativo')),
  inicio date not null default current_date,
  fim date,
  check (fim is null or fim >= inicio)
);
create index grupo_lideranca_grupo_idx on grupo_lideranca (grupo_id);

-- ---------- Acesso (definido antes da edição porque é referenciado) ----------
create table usuario (
  id bigint generated always as identity primary key,
  pessoa_id bigint not null unique references pessoa,
  login text not null,
  senha_hash text not null,
  totp_segredo text,
  ativo boolean not null default true,
  ultimo_acesso timestamptz,
  criado_em timestamptz not null default now()
);
create unique index usuario_login_unico on usuario (lower(login));

create table usuario_perfil (
  usuario_id bigint primary key references usuario,
  perfil text not null check (perfil in ('master','equipe','voluntario'))
);

-- ---------- Edição anual ----------
create table edicao (
  id bigint generated always as identity primary key,
  ano int not null unique,
  nome text not null,
  data_evento date not null,
  hora_inicio time,
  local_descricao text,
  local_endereco_id bigint references endereco,
  idade_minima int not null default 5,
  idade_maxima int not null default 12,
  exige_nascimento boolean not null default true,
  inscricoes_inicio date,
  inscricoes_ate date not null,
  lembretes_dias int[] not null default '{7,3,1}',
  status text not null default 'planejamento'
    check (status in ('planejamento','inscricoes_abertas','inscricoes_fechadas','realizada','encerrada','arquivada')),
  check (idade_minima <= idade_maxima),
  check (inscricoes_ate <= data_evento)
);

create table grupo_edicao (
  id bigint generated always as identity primary key,
  edicao_id bigint not null references edicao,
  grupo_id bigint not null references grupo,
  responsavel_id bigint not null references pessoa,
  sequencial int,
  codigo text,
  ponto_embarque_id bigint references ponto_embarque,
  ponto_embarque_sugerido text,
  criancas_estimadas int check (criancas_estimadas >= 0),
  adultos_estimados int check (adultos_estimados >= 0),
  prazo_insercao timestamptz not null,
  status text not null default 'rascunho'
    check (status in ('rascunho','enviado','em_conferencia','aprovado','devolvido','rejeitado')),
  motivo_status text,
  enviado_em timestamptz,
  conferido_por bigint references usuario,
  conferido_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (edicao_id, grupo_id),
  unique (id, edicao_id),
  unique (edicao_id, codigo),
  check (status not in ('devolvido','rejeitado') or coalesce(btrim(motivo_status),'') <> '')
);

create table nota_interna (
  id bigint generated always as identity primary key,
  grupo_edicao_id bigint not null references grupo_edicao,
  texto text not null,
  usuario_id bigint references usuario,
  criado_em timestamptz not null default now()
);

create table inscricao (
  id bigint generated always as identity primary key,
  edicao_id bigint not null references edicao,
  grupo_edicao_id bigint not null,
  crianca_id bigint not null references crianca,
  sequencial int,
  codigo text,
  idade_informada int check (idade_informada between 0 and 25),
  tamanho_camiseta text check (tamanho_camiseta in ('2','4','6','8','10','12','14','16','PP','P','M','G','GG','XG','XGG')),
  status text not null default 'rascunho'
    check (status in ('rascunho','enviada','aprovada','pendente','rejeitada','confirmada_transporte','presente','ausente')),
  motivo_status text,
  pendencias text[] not null default '{}',
  inscricao_anterior_id bigint references inscricao,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (grupo_edicao_id, edicao_id) references grupo_edicao (id, edicao_id),
  unique (edicao_id, crianca_id),
  unique (edicao_id, codigo),
  check (status <> 'rejeitada' or coalesce(btrim(motivo_status),'') <> '')
);
create index inscricao_grupo_idx on inscricao (grupo_edicao_id);

create table acompanhante (
  id bigint generated always as identity primary key,
  grupo_edicao_id bigint not null references grupo_edicao,
  pessoa_id bigint not null references pessoa,
  funcao text not null default 'apoio' check (funcao in ('responsavel_grupo','monitor','apoio')),
  tamanho_camiseta text check (tamanho_camiseta in ('PP','P','M','G','GG','XG','XGG')),
  vai_no_onibus boolean not null default true,
  unique (grupo_edicao_id, pessoa_id)
);

create table arquivo (
  id bigint generated always as identity primary key,
  caminho text not null,
  tipo text not null,
  tamanho bigint not null,
  hash text not null,
  enviado_por_usuario bigint references usuario,
  enviado_por_acesso bigint,
  criado_em timestamptz not null default now()
);

create table autorizacao (
  id bigint generated always as identity primary key,
  inscricao_id bigint not null references inscricao on delete cascade,
  tipo text not null check (tipo in ('participacao','transporte','uso_imagem')),
  concedida boolean not null,
  responsavel_id bigint references pessoa,
  forma text not null default 'papel' check (forma in ('papel','digital')),
  versao_termo text,
  assinada_em date,
  arquivo_id bigint references arquivo,
  conferida_por bigint references usuario,
  conferida_em timestamptz,
  revogada_em timestamptz,
  unique (inscricao_id, tipo)
);

create table apoio_grupo (
  id bigint generated always as identity primary key,
  grupo_edicao_id bigint not null references grupo_edicao,
  pessoa_id bigint references pessoa,
  nome_livre text,
  valor_prometido numeric(10,2) check (valor_prometido >= 0),
  valor_recebido numeric(10,2) check (valor_recebido >= 0),
  recebido_em date,
  check (pessoa_id is not null or nome_livre is not null)
);

-- ---------- Link da líder, sessões, auditoria ----------
create table acesso_insercao (
  id bigint generated always as identity primary key,
  grupo_edicao_id bigint not null references grupo_edicao,
  pessoa_id bigint not null references pessoa,
  token_hash text not null unique,
  valido_de timestamptz not null default now(),
  valido_ate timestamptz not null,
  status text not null default 'ativo' check (status in ('ativo','revogado')),
  ultimo_uso timestamptz,
  usos int not null default 0,
  tentativas_falhas int not null default 0,
  criado_por bigint references usuario,
  revogado_por bigint references usuario,
  motivo text,
  criado_em timestamptz not null default now()
);
create index acesso_insercao_grupo_idx on acesso_insercao (grupo_edicao_id);

alter table pessoa add constraint pessoa_criado_por_acesso_fk
  foreign key (criado_por_acesso_id) references acesso_insercao;
alter table arquivo add constraint arquivo_acesso_fk
  foreign key (enviado_por_acesso) references acesso_insercao;

create table sessao (
  id bigint generated always as identity primary key,
  usuario_id bigint references usuario,
  acesso_id bigint references acesso_insercao,
  token_hash text not null unique,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null,
  check ((usuario_id is null) <> (acesso_id is null))
);

create table auditoria (
  id bigint generated always as identity primary key,
  tabela text not null,
  registro_id bigint,
  acao text not null check (acao in ('I','U','D')),
  antes jsonb,
  depois jsonb,
  usuario_id bigint,
  acesso_id bigint,
  motivo text,
  em timestamptz not null default now()
);
create index auditoria_registro_idx on auditoria (tabela, registro_id);

create table log_acesso (
  id bigint generated always as identity primary key,
  usuario_id bigint not null references usuario,
  acao text not null check (acao in ('ver_sensivel','exportar')),
  alvo text not null,
  detalhes jsonb,
  em timestamptz not null default now()
);

-- ---------- Migração de planilhas ----------
create table importacao (
  id bigint generated always as identity primary key,
  arquivo text not null,
  aba text,
  usuario_id bigint references usuario,
  em timestamptz not null default now()
);

create table registro_origem (
  id bigint generated always as identity primary key,
  importacao_id bigint not null references importacao,
  linha int not null,
  conteudo jsonb not null,
  pessoa_id bigint references pessoa,
  grupo_id bigint references grupo,
  inscricao_id bigint references inscricao
);
