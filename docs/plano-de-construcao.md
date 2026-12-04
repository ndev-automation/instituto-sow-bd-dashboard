# Instituto SOW · Plano de construção do sistema

Aplicação do modelo de dados (ver `modelo-de-dados.md`) em um sistema web com painel por perfil.
Equipe: Nicolas Castanha Giostri e Kaio Davi Neves Alves.

## 1. Arquitetura

```
Navegador (celular da líder / computador das masters)
        │ HTTPS
Traefik (VPS, Dokploy) ── sistema.institutosow.com.br
        │
Aplicação Next.js (um único container)
  ├─ páginas e formulários renderizados no servidor
  ├─ ações de servidor (gravações), validadas com zod
  └─ camada de acesso: toda consulta roda numa transação que informa
     quem está acessando (usuário ou link da líder)
        │ papel sow_app (sem privilégio de ignorar RLS)
PostgreSQL 16 (container próprio, volume persistente)
  ├─ tabelas, views e regras do modelo de dados
  ├─ Row Level Security por perfil, grupo e prazo
  └─ auditoria por trigger
        │
Backup diário criptografado → Cloudflare R2 (já em operação)
```

O site de Natal continua separado em `institutosow.com.br`. O sistema fica em um subdomínio próprio.

## 2. Bibliotecas

| Camada | Escolha | Por quê |
|---|---|---|
| Aplicação | **Next.js (App Router) + React + TypeScript** | Páginas no servidor (rápidas no celular), formulários com ações de servidor, um só container para publicar |
| Banco | **PostgreSQL 16** | RLS, views, triggers e JSON, como o modelo pede |
| Acesso ao banco | **postgres** (postgres.js) com SQL explícito | O modelo depende de RLS, views e `SET LOCAL`; SQL direto deixa isso visível e testável |
| Migrações | Arquivos `.sql` numerados + script próprio | Mesmo formato do `schema.sql` do modelo; sem camada escondida |
| Validação | **zod** | Mesmas regras no formulário e no servidor |
| Senhas | **@node-rs/argon2** (argon2id) | Padrão atual para guardar senha |
| Segundo fator | **otpauth** (TOTP) | Verificação em duas etapas das masters, com app autenticador |
| Estilo | **Tailwind CSS 4** com os tokens da marca | Creme, roxo, ameixa e dourado do site; Playfair Display + DM Sans |
| Ícones | **@phosphor-icons/react** | Conjunto único e leve |
| Gráficos | **Recharts** | Barras e rosca simples no painel |
| Planilhas | **exceljs** | Importar a planilha 2026 e exportar relatórios |
| Banco local de desenvolvimento | **embedded-postgres** | PostgreSQL de verdade sem instalar nada na máquina |
| Testes | Script próprio (`npm run verificar`) | Confere as regras de acesso (RLS) contra o banco real |

## 3. Objetos do sistema

**Banco (Etapa 1):** `pessoa`, `crianca`, `crianca_dados_sensiveis`, `responsavel_legal`, `endereco`,
`municipio`, `bairro`, `ponto_embarque`, `grupo`, `grupo_lideranca`, `edicao`, `grupo_edicao`, `inscricao`,
`acompanhante`, `autorizacao`, `apoio_grupo`, `usuario`, `usuario_perfil`, `sessao`, `acesso_insercao`,
`auditoria`, `log_acesso`, `arquivo`, `importacao`, `registro_origem`.

**Views:** `vw_totais_edicao`, `vw_andamento_prazo`, `vw_lista_por_grupo`, `vw_criancas_por_localidade`,
`vw_pendencias`, `vw_camisetas`, `vw_possiveis_duplicados`.

**Telas por perfil:**

| Perfil | Entrada | O que vê |
|---|---|---|
| Master | `/entrar` → **`/dash-a`** | Painel da edição, células e prazos, conferência e aprovação, links das líderes, relatórios, exportação, usuários, configurações |
| Equipe | `/entrar` → **`/dash-e`** | Painel, células, conferência e aprovação (sem exportar, sem prorrogar) |
| Líder | Link `/c/<código>` + 4 últimos dígitos do celular → **`/dash-l`** | Só a própria célula: dados do grupo, crianças, acompanhantes, autorizações, botão de enviar |
| Voluntário (Etapa 2) | `/entrar` → **`/dash-v`** | Lista do ônibus em que atua |

Nenhum painel abre sem login. Cada perfil só entra no próprio painel: quem tenta abrir o de outro perfil é levado de volta ao seu, e quem não está logado vai para `/entrar`. Além disso, o banco só devolve os dados que aquele perfil pode ver.

**Pastas do projeto (`sistema/app`):**

```
db/migrations/      SQL numerado (tabelas, acesso, views, auditoria)
db/seed/            dados fictícios para desenvolvimento
scripts/            banco local, migração, seed, importação da planilha
src/lib/db.ts       conexão e transação com identidade (RLS)
src/lib/auth/       senha, sessão, link da líder
src/lib/dominio/    regras e consultas por assunto (edicao, grupo, inscricao…)
src/app/entrar        login da equipe
src/app/dash-a        administração (master)
src/app/dash-e        equipe
src/app/dash-l        líder (depois de confirmar o link)
src/app/dash-v        voluntário
src/app/c/[token]     porta de entrada do link da líder
src/componentes/    botões, tabelas, cartões, gráficos
```

## 4. Etapas de construção

| # | Entrega | Situação |
|---|---|---|
| 1 | Fundação: projeto, banco local, migrações, acesso por RLS, dados fictícios | feito |
| 2 | Login, painéis por perfil (`/dash-a`, `/dash-e`, `/dash-l`, `/dash-v`), painel da edição e página da célula (leitura) | feito |
| 3 | Células: lista, detalhe, gerar link da líder, prorrogar prazo, devolver com motivo e novo prazo | feito |
| 4 | Área da líder: dados da célula, cadastro e correção de crianças, reaproveitar criança do ano anterior, enviar (feito); foto da ficha e acompanhantes por nome (a fazer) | em andamento |
| 5 | Conferência (master e equipe): aprovar criança, aprovar em lote as fichas completas, pendente/rejeitar com motivo, desfazer, aprovar célula, devolver | feito |
| 6 | Relatórios (resumo por célula, lista de crianças, pendências, bairros, camisetas) na tela para master e equipe; exportar Excel e imprimir/salvar PDF só master, com registro em `log_acesso` | feito |
| 7 | Verificação em duas etapas (TOTP) obrigatória para master: cadastro por QR code no primeiro login, código a cada login, bloqueio de reuso e de 5 erros; `sow-sistema criar-master` redefine senha e app | feito (lembretes e política de privacidade ainda a fazer) |
| 8 | Importação da planilha 2026 (`scripts/importar-planilha-2026.mjs`): 31 células, 643 crianças, lideranças e madrinhas; 55 inscrições marcadas como possível duplicado para revisão | feito |
| 8b | Nova edição (com opção de trazer as células da edição anterior, em rascunho) e Nova célula, só master | feito |
| 9 | Publicação no VPS em https://sistema.institutosow.com.br (containers `sow-sistema` e `sow-sistema-db`, comando `sow-sistema`), banco no backup diário | feito |
| 9b | Revisão geral (migração `007_revisao.sql`): sessão da líder cai quando o link é cancelado ou trocado; remover criança apaga o cadastro sem sobras (com confirmação na tela); login não revela quais e-mails existem; índices e regras de acesso calculadas uma vez por consulta; rota `/api/saude` testa o banco; logs com rotação e só 3 imagens guardadas no VPS | feito |
| 10 | Etapa 2 do produto: ônibus e roteirização, estoque, voluntários | depois |

## 5. Regras de trabalho

- Nenhum dado real de criança no ambiente de desenvolvimento: só dados fictícios.
- Toda regra de acesso tem teste automático contra o banco (líder não vê outra célula, prazo fecha o link).
- Toda gravação passa por validação no servidor, mesmo que o formulário já valide.
- Senhas e chaves ficam em variáveis de ambiente, nunca no repositório.

## 6. Como rodar localmente

```
cd sistema/app
npm install
npm run dev          # banco local + dados fictícios + sistema em http://localhost:3210
npm run verificar    # testa as regras de acesso no banco
npm run dev:zerar    # recomeça o banco local do zero
```

Os logins e links de teste (fictícios) são gerados em `db/seed/acessos-dev.local.json`, que não vai para o repositório.

## 7. Produção (VPS)

- Endereço: https://sistema.institutosow.com.br (registro A na Cloudflare, sem proxy; certificado Let's Encrypt pelo Traefik do Dokploy).
- Código em `/opt/sow-sistema/app`; senhas do banco em `/opt/sow-sistema/.env` (só root); dados em `/opt/sow-sistema/pgdata`.
- Comandos no servidor:
  - `sow-sistema implantar`: constrói a imagem, aplica migrações e reinicia.
  - `sow-sistema criar-master`: cria ou redefine conta master/equipe (a senha é digitada por quem roda).
  - `sow-sistema status` / `sow-sistema logs`.
- Atualizar: enviar o código para `/opt/sow-sistema/app` e rodar `sow-sistema implantar`.
- Backup: o `sow-backup` das 03:15 inclui `sistema-banco.sql.gz` (cópia completa do banco), criptografado no R2.
