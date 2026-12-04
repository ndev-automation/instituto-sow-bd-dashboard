# Instituto SOW · Banco de Dados e Dashboard

**Projeto Extensionista Integrador III – Implementação de Inteligência de Negócios**
Construção do Banco de Dados e Dashboard do Instituto SOW · Tecnólogo em Análise e Desenvolvimento de Sistemas ·
UNIVAG – Centro Universitário de Várzea Grande

Equipe: Nicolas Castanha Giostri, Kaio Davi Neves Alves e Marco Antônio Rodrigues Paraguassu ·
Orientação: Germano Manente Neto

Sistema web que substitui as planilhas de inscrição do **DiverSOW DAY**, evento anual do Instituto SOW para crianças
de comunidades atendidas por células. Líderes de célula cadastram as crianças, a equipe confere e aprova, e a
coordenação acompanha painéis e relatórios. O acesso é restrito por perfil, célula e prazo, em conformidade com a LGPD.

## Arquitetura

```
Navegador ──HTTPS──> Traefik (VPS, Dokploy)
                         │
                Aplicação Next.js (um container)
                páginas no servidor · ações validadas com zod
                         │ papel sow_app (sem BYPASSRLS)
                PostgreSQL 16
                tabelas · views · triggers de auditoria
                Row Level Security por perfil, célula e prazo
                         │
                Backup diário criptografado
```

| Perfil | Entrada | O que vê |
|---|---|---|
| Master | `/entrar` (senha + TOTP) → `/dash-a` | Tudo, incluindo exportação para Excel/PDF |
| Equipe | `/entrar` → `/dash-e` | Painel, células, conferência e relatórios na tela |
| Líder | link `/c/<token>` + 4 dígitos do celular → `/dash-l` | Só a própria célula, até o prazo |
| Voluntário | `/entrar` → `/dash-v` | Lista do próprio ônibus |

Fluxo da inscrição: **rascunho** (líder cadastra) → **enviada** (célula enviada) → conferência da equipe → **aprovada**.

**Mudar tipo.** Um master autorizado no banco (`usuario.pode_trocar_visao`) vê o sistema como equipe, líder (de uma
célula escolhida) ou voluntário. Essas visões são transações somente leitura, o banco confere a autorização antes de
mostrar qualquer célula e cada troca fica registrada em `log_acesso`.

**Ambiente de demonstração.** Uma segunda instância, com banco próprio e apenas dados fictícios. Contas marcadas com
`usuario.ambiente_demo` entram pelo login normal e, depois da senha e do segundo fator, são enviadas para a
demonstração com um passe cifrado (AES-256-GCM), válido por 60 segundos e de uso único. Essas contas nunca abrem
sessão no banco real.

## Estrutura

```
app/db/migrations/   SQL numerado: tabelas, RLS, views, auditoria
app/scripts/         banco local, migrações, dados fictícios, testes de acesso, importação
app/src/app/         páginas por perfil (dash-a, dash-e, dash-l, dash-v) e login
app/src/lib/         conexão com identidade por transação, autenticação, regras de domínio
app/deploy/          script de implantação no servidor
docs/                modelo de dados e plano de construção
```

## Rodar localmente

Requer Node.js 22+. O PostgreSQL de desenvolvimento é embutido, então não precisa instalar nada.

```bash
cd app
npm install
npm run dev         # sobe o banco local, aplica migrações, cria dados FICTÍCIOS e abre em http://localhost:3210
npm run verificar   # testes automáticos das regras de acesso (RLS) contra o banco real
```

Os logins fictícios de desenvolvimento são gerados em `app/db/seed/acessos-dev.local.json`, que fica fora do repositório.

## Segurança e dados

- **Nenhum segredo no repositório.** Senhas do banco e chaves são geradas no servidor e ficam em um `.env` que só o
  root lê. Veja `app/.env.example` para os nomes das variáveis.
- **Nenhum dado real.** Planilhas, cópias do banco e arquivos de importação estão no `.gitignore`. O desenvolvimento
  usa apenas dados fictícios.
- Senhas com **argon2id**, segundo fator **TOTP** para master, auditoria por trigger e registro de cada exportação.

## Licença

Código disponibilizado para fins acadêmicos. Marca e nome do Instituto SOW pertencem ao Instituto.
