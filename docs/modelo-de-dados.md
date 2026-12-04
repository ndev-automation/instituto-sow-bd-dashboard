# Instituto SOW — Planejamento do banco de dados (v2)

Revisão do modelo de 16/11/2026 ("Modelo de dados e roteirização de ônibus"), ajustada à operação real do Instituto:
a planilha `DiverSOW DAY 2026.xlsx`, a Ficha de Autorização 2026, os mapas de ônibus e o documento de requisitos
`Projeto_Formularios_DIVERSOW_DAY` (4ª edição: 630 crianças, 33 localidades, 19 ônibus).

**O que muda em uma frase:** o modelo deixa de girar em torno de *escola* e passa a girar em torno de
**edição → grupo (célula) → inscrição da criança**, mantendo o cadastro único de pessoas, a LGPD e a roteirização do modelo original.

---

## 1. Princípios

1. **Cadastro único de pessoas.** Cada pessoa existe uma vez (`pessoa`). Ser criança, responsável legal, líder,
   madrinha, voluntária ou usuária do sistema são *papéis* ligados a ela. *(mantido do modelo original)*
2. **Separar o que é permanente do que é anual.** A criança, a célula e o ponto de embarque existem entre os anos;
   a inscrição, a autorização, a camiseta, o padrinho e o ônibus pertencem a uma **edição**. Assim, ninguém fica
   "inscrito" no ano seguinte automaticamente, e o histórico de cada ano fica intacto.
3. **A unidade de trabalho é o grupo.** A responsável cadastra o grupo dela e as crianças do grupo; a equipe confere
   e aprova por grupo; o ônibus é montado por ponto de embarque do grupo. Permissões também são por grupo.
4. **Situação explícita, com histórico.** Grupo e inscrição têm um `status` com fluxo definido; toda mudança
   fica registrada em `auditoria` com autor e motivo.
5. **Coletar só o necessário.** NIS não é coletado. CPF é opcional. Data de nascimento é obrigatória a partir
   da edição 2027 (em 2026 vale a idade informada na planilha). Dados de saúde/acessibilidade ficam em tabela
   separada, só para quem precisa.
6. **Prazo é regra do sistema, não combinado.** Cada líder tem um acesso provisório que só serve para inserir os
   dados do próprio grupo e que se fecha sozinho no prazo. Depois disso, só as contas master reabrem.
7. **Entregar por etapas**, na ordem pedida pelo Instituto: Etapa 1 (cadastro e aprovação) → Etapa 2 (logística) →
   Etapa 3 (gestão anual e parceiros).

---

## 2. Visão geral

```mermaid
erDiagram
    pessoa ||--o| crianca : "é"
    pessoa ||--o{ responsavel_legal : "responde por"
    crianca ||--o{ responsavel_legal : "tem"
    grupo ||--o{ grupo_lideranca : "tem"
    pessoa ||--o{ grupo_lideranca : "exerce"
    bairro ||--o{ ponto_embarque : "fica em"
    municipio ||--o{ bairro : "tem"
    edicao ||--o{ grupo_edicao : "recebe"
    grupo ||--o{ grupo_edicao : "participa"
    ponto_embarque ||--o{ grupo_edicao : "embarca em"
    grupo_edicao ||--o{ inscricao : "contém"
    crianca ||--o{ inscricao : "é inscrita"
    grupo_edicao ||--o{ acompanhante : "leva"
    grupo_edicao ||--o{ apoio_grupo : "é apoiado por"
    inscricao ||--o{ autorizacao : "tem"
    edicao ||--o{ plano_transporte : "tem"
    plano_transporte ||--o{ rota : "tem"
    rota ||--o{ rota_parada : "para em"
    rota ||--o{ passageiro : "leva"
```

| Bloco | Tabelas | Etapa |
|---|---|---|
| Cadastro permanente | `pessoa`, `crianca`, `crianca_dados_sensiveis`, `responsavel_legal`, `endereco` | 1 |
| Territórios | `municipio`, `bairro`, `ponto_embarque` | 1 |
| Grupos | `grupo`, `grupo_lideranca` | 1 |
| Edição anual | `edicao`, `grupo_edicao`, `inscricao`, `acompanhante`, `autorizacao`, `apoio_grupo` | 1 |
| Acesso e LGPD | `usuario`, `usuario_perfil`, `acesso_insercao`, `auditoria`, `log_acesso`, `arquivo`, `arquivamento_edicao` | 1 |
| Migração | `importacao`, `registro_origem` | 1 |
| Transporte | `tipo_veiculo`, `plano_transporte`, `rota`, `rota_parada`, `passageiro` | 2 |
| Logística | `item`, `necessidade_item`, `movimento_estoque`, `voluntario_edicao` | 2 |
| Gestão anual | `organizacao`, `compromisso`, `tarefa` | 3 |

---

## 3. Tabelas — Etapa 1 (essencial)

Convenções para todas as tabelas: chave `id bigint identity`; `criado_em`, `atualizado_em`;
exclusão lógica com `excluido_em` onde houver dado pessoal; nomes em `snake_case` no singular;
situações como `CHECK (status IN (...))` (ou `enum`) para o banco recusar valores inválidos.

### 3.1 Cadastro permanente

**`pessoa`** — toda pessoa física.

| Campo | Tipo | Observação |
|---|---|---|
| `codigo` | text único | legível: `PES-000123` |
| `nome` | text, obrigatório | sem espaços sobrando |
| `apelido` | text | muitas crianças constam só pelo primeiro nome |
| `data_nascimento` | date | obrigatória para crianças inscritas a partir de 2027 (regra em `edicao.exige_nascimento`); nula só nos dados migrados de 2026 |
| `sexo` | `M` / `F` / null | a ficha pergunta menino/menina |
| `cpf` | char(11), opcional, único | só dígitos; **não** é obrigatório |
| `telefone` | text, opcional | só dígitos, com DDD; `telefone_whatsapp bool` |
| `email` | text, opcional | |
| `endereco_id` | → `endereco` | opcional |

> Diferença do original: sai a divisão `pessoa_fisica`/`pessoa_juridica` com chave composta. Organizações
> (igrejas, empresas, transportadoras) viram `organizacao` na Etapa 3. Fica mais simples de entender e consultar.

**`crianca`** — papel de criança (`pessoa_id` PK). Campos que não mudam por ano: `observacoes_gerais`.
Escola e série saem do núcleo (opcionais, se um dia forem úteis).

**`crianca_dados_sensiveis`** — `pessoa_id` PK, `necessidade_apoio` (acessibilidade, alergia, medicação),
`observacoes_saude`. Só `master` e `equipe` leem; toda leitura vai para `log_acesso`.
**NIS não existe no sistema** (decisão do Instituto: nenhum parceiro exige).

**`responsavel_legal`** — liga criança a pai, mãe ou outro responsável.
`crianca_id`, `responsavel_id` (→ `pessoa`), `parentesco` (`mae`, `pai`, `avo`, `tio`, `outro`),
`principal bool` (no máximo um por criança), `contato_emergencia bool`.

**`endereco`** — `logradouro`, `numero`, `complemento`, `bairro_id`, `cep`, `latitude`, `longitude`,
`fonte_geo` (`link_maps`, `nominatim`, `google`, `manual`).

### 3.2 Territórios

**`municipio`** — código IBGE, nome, UF (tabela de referência, carregada uma vez).

**`bairro`** — `municipio_id`, `nome` (único por município). Garante que "Jd. Passaredo" e "Jardim Passaredo"
sejam o mesmo bairro nos totais.

**`ponto_embarque`** — onde o ônibus para. `nome` ("Casa da líder Jéssica", "Igreja X"), `endereco_id`,
`bairro_id`, `latitude`, `longitude`, `referencia`, `ativo`.
O requisito pede para distinguir **bairro** de **ponto de embarque**: grupos do mesmo bairro podem embarcar em
lugares diferentes, e é o ponto que entra na roteirização.

### 3.3 Grupos

**`grupo`** — a célula ou comunidade, permanente entre edições.
`codigo` (`CEL-04`, como na planilha), `nome`, `tipo` (`celula`, `comunidade`, `instituicao`),
`faixa` (`infantil`, `juvenil`, `mista`), `bairro_id`, `endereco_id` (endereço da reunião), `dia_reuniao`,
`horario_reuniao`, `grupo_origem_id` (→ `grupo`, a célula que se multiplicou e deu origem a esta),
`criado_em_data`, `encerrado_em_data`, `ativo`.

**A criança não pertence à célula; ela é inscrita por uma célula em cada edição.** Isso cobre os dois casos
que o Instituto relatou:
- **Passou do infantil para o juvenil:** em 2027 ela é inscrita pela célula juvenil; a inscrição de 2026 continua
  apontando para a infantil. Nada é sobrescrito.
- **Multiplicação:** a célula nova é criada com `grupo_origem_id` apontando para a antiga. Na hora de cadastrar,
  a líder da célula nova vê as crianças da célula de origem como sugestão.

Por isso não há "célula atual" gravada na criança: a célula de cada ano está em `inscricao`, e a mais recente
é só a última inscrição.

**`grupo_lideranca`** — quem exerce cada função no grupo, com início e fim.
`grupo_id`, `pessoa_id`, `funcao` (`lider`, `lider_em_treinamento`, `discipuladora`, `obreira`,
`contato_alternativo`), `inicio`, `fim`.
Cobre o cabeçalho de cada aba da planilha (líder, discipuladora, obreira, "líder em treinamento").

### 3.4 Edição anual

**`edicao`** — `ano` (único), `nome` ("DiverSOW DAY 2026"), `data_evento`, `hora_inicio`,
`local_endereco_id`, `idade_minima` (5), `idade_maxima` (12), `exige_nascimento` (`true` a partir de 2027),
`inscricoes_inicio`, `inscricoes_ate` (**prazo geral das líderes**; padrão = `data_evento` − 14 dias, editável
pelas masters), `lembretes_dias` (padrão `{7,3,1}` dias antes do prazo),
`status` (`planejamento`, `inscricoes_abertas`, `inscricoes_fechadas`, `realizada`, `encerrada`, `arquivada`).

**`grupo_edicao`** — a participação de um grupo em uma edição. É o "Formulário 1".

| Campo | Observação |
|---|---|
| `edicao_id`, `grupo_id` | únicos juntos |
| `responsavel_id` → `pessoa` | a mulher responsável pelo grupo neste ano |
| `codigo` | `RESP-0001`, gerado por edição |
| `ponto_embarque_id` | onde o grupo embarca |
| `criancas_estimadas`, `adultos_estimados` | o que ela informa antes de cadastrar cada criança |
| `prazo_insercao` | por padrão `edicao.inscricoes_ate`; só um master prorroga, com motivo |
| `enviado_em` | quando a líder clicou em "Enviar para conferência" |
| `status` | `rascunho` → `enviado` → `em_conferencia` → `aprovado` / `devolvido` / `rejeitado` |
| `motivo_status`, `conferido_por`, `conferido_em` | obrigatório para devolver ou rejeitar |
| `observacoes_internas` | só equipe |

**`inscricao`** — uma criança em uma edição. É o "Formulário 2".

| Campo | Observação |
|---|---|
| `codigo` | `2026-0001` |
| `edicao_id`, `grupo_edicao_id`, `crianca_id` | `UNIQUE (edicao_id, crianca_id)`: a mesma criança não entra duas vezes no ano |
| `idade_na_data` | calculada de `data_nascimento` e `edicao.data_evento`; em 2026, `idade_informada` |
| `inscricao_anterior_id` | → `inscricao` do ano anterior, quando a líder reaproveita a criança (mesmo que de outra célula) |
| `fora_da_faixa` | calculado; sinaliza para análise, não bloqueia |
| `tamanho_camiseta` | `2`…`16`, `PP`…`XGG` |
| `status` | `rascunho` → `enviada` → `aprovada` / `pendente` / `rejeitada` → `confirmada_transporte` → `presente` / `ausente` |
| `pendencias` | lista: "sem autorização de imagem", "possível duplicado", etc. |

**`acompanhante`** — adultos que vão com o grupo (coluna "ADULTOS" da planilha).
`grupo_edicao_id`, `pessoa_id`, `funcao` (`responsavel_grupo`, `monitor`, `apoio`),
`tamanho_camiseta`, `vai_no_onibus bool`. **Entram na lotação do ônibus.**

**`autorizacao`** — uma linha por tipo, por inscrição. A ficha em papel gera três linhas.
`inscricao_id`, `tipo` (`participacao`, `transporte`, `uso_imagem`), `concedida bool`,
`responsavel_legal_id`, `forma` (`papel`, `digital`), `versao_termo`, `assinada_em`,
`arquivo_id` (foto/scan da ficha), `conferida_por`, `conferida_em`, `revogada_em`.

> Diferença do original: `consentimento` passa a ser **por edição** (a ficha é anual e cita data e local do evento)
> e ganha a conferência da equipe, como o requisito pede.

**`apoio_grupo`** — madrinha/padrinho do grupo no ano (aba "Celulas": com e sem madrinha).
`grupo_edicao_id`, `pessoa_id` ou `organizacao_id`, `valor_prometido`, `valor_recebido`, `recebido_em`.

### 3.5 Acesso, auditoria e arquivos

Dois tipos de acesso, porque são usos muito diferentes:

**A) Contas permanentes** (equipe do Instituto)

**`usuario`** — `pessoa_id`, `login` (e-mail), `senha_hash`, `segundo_fator` (obrigatório para master),
`ativo`, `ultimo_acesso`.

**`usuario_perfil`** — `usuario_id`, `perfil`.

| Perfil | Quem é | Vê crianças | Dados sensíveis | Exporta nominal | Reabre/prorroga |
|---|---|---|---|---|---|
| `master` | as duas coordenadoras | todas | sim | sim | sim |
| `equipe` | quem ajuda a conferir (opcional, criado pelas masters) | todas da edição | sim, com log | não | não |
| `voluntario` | apoio no dia do evento (Etapa 2) | só a lista do ônibus/equipe em que atua | não | não | não |

**B) Acesso provisório das líderes** — sem conta, sem senha para decorar

As líderes não ganham conta permanente. Cada `grupo_edicao` ganha um **link de inserção** que vale só para aquele
grupo, naquela edição, até o prazo.

**`acesso_insercao`**

| Campo | Observação |
|---|---|
| `grupo_edicao_id` | o único grupo que esse acesso enxerga |
| `pessoa_id` | a líder que recebeu |
| `token_hash` | o link enviado por WhatsApp leva um código aleatório; o banco guarda só o hash |
| `confirmacao` | ao abrir o link, a líder confirma os 4 últimos dígitos do próprio celular |
| `valido_de`, `valido_ate` | `valido_ate` = `grupo_edicao.prazo_insercao` |
| `status` | `ativo` → `enviado` / `expirado` / `revogado` |
| `ultimo_uso`, `usos` | para a equipe ver quem já começou |
| `criado_por`, `revogado_por`, `motivo` | |

**O que a líder pode fazer com o link:**
- Preencher os dados do grupo (Formulário 1) e cadastrar crianças e acompanhantes (Formulário 2), salvando
  rascunho e voltando depois pelo mesmo link.
- Ver e corrigir **só as crianças que ela mesma cadastrou neste grupo e nesta edição**, enquanto o grupo estiver
  em `rascunho` ou `devolvido`.
- Ver como sugestão as crianças do mesmo grupo no ano anterior e da célula de origem (multiplicação), mostrando
  apenas nome e idade, para reaproveitar sem redigitar.
- Fotografar e anexar a ficha de autorização assinada.

**O que ela não pode:** ver outros grupos, ver dados de saúde depois de enviados, exportar, aprovar,
nem acessar nada depois do prazo.

**Como o acesso se fecha:**
1. A líder clica em **"Enviar para conferência"** → `grupo_edicao.status = enviado` e o link vira **somente
   leitura** (ela vê o resumo do que enviou, mas não altera).
2. **Prazo vencido** → o link para de funcionar, mesmo que ela não tenha enviado. O que estava em rascunho fica
   salvo e aparece para as masters como "não enviado".
3. **Devolução para correção** → a master devolve com motivo; o link volta a aceitar edição até um novo prazo curto
   definido por ela.
4. **Prorrogação** → só master, por grupo, com motivo registrado em `auditoria`.

**Prazo e lembretes (para as líderes que mandam em cima da hora):**
- O painel das masters mostra por grupo: *não começou*, *em andamento (N crianças)*, *enviado*, *aprovado*,
  com os dias restantes.
- O sistema prepara lembretes automáticos nos dias de `edicao.lembretes_dias` (ex.: 7, 3 e 1 dia antes) para quem
  ainda não enviou. Na Etapa 1 o painel gera a mensagem pronta para colar no WhatsApp; envio automático pode vir
  depois.
- Depois do prazo, inscrição nova só por uma master (que pode cadastrar direto ou prorrogar o link).

Tudo isso é aplicado no banco com Row Level Security, como no modelo original: cada requisição informa se é um
usuário master/equipe ou um acesso de inserção, e as políticas filtram **por grupo e por prazo**. Mesmo que
alguém altere um número na URL, o banco não devolve dados de outro grupo.

**`auditoria`** — preenchida por *trigger* em todas as tabelas de dados: `tabela`, `registro_id`, `acao`,
`antes jsonb`, `depois jsonb`, `usuario_id`, `motivo`, `em`. Atende "histórico de alterações, autor e motivo".

**`log_acesso`** — leituras de dado sensível e exportações nominais (mantido do original).

**`arquivo`** — scans de fichas e anexos: `caminho`, `tipo`, `tamanho`, `hash`, `enviado_por`.
Os arquivos ficam fora do banco, em pasta protegida do servidor.

### 3.6 Migração das planilhas

**`importacao`** — um lote (arquivo, aba, data, quem rodou).
**`registro_origem`** — cada linha original em JSON, apontando para o que gerou (mantido do original).

---

## 4. Tabelas — Etapa 2 (logística)

### Transporte

- **`tipo_veiculo`** — `nome`, `lugares`, `custo_diaria`, `custo_km`, `frota_disponivel`.
- **`plano_transporte`** — `edicao_id`, `sentido` (`ida`, `volta`), `status` (`rascunho`, `aprovado`),
  `parametros jsonb` (tempo máximo, divisão de grupo), `custo_estimado`.
  Um único plano aprovado por edição e sentido (índice único parcial).
- **`rota`** — o ônibus: `plano_id`, `numero` ("Ônibus 14"), `tipo_veiculo_id`, `organizacao_id`
  (transportadora), `motorista_nome`, `motorista_telefone`, `valor_contratado`, `saida_prevista`.
- **`rota_parada`** — `rota_id`, `ordem`, `ponto_embarque_id`, `horario_previsto`.
- **`passageiro`** — `rota_id`, `inscricao_id` **ou** `acompanhante_id`, `ponto_embarque_id`,
  `embarcou_ida`, `embarcou_volta` (hora e quem conferiu). Uma pessoa só pode estar em uma rota por plano.

**Roteirização** (mantida do modelo original, com ajustes):
1. A demanda vem da view `vw_demanda_transporte`: por ponto de embarque, crianças `confirmada_transporte`
   **+ acompanhantes que vão no ônibus**.
2. Regra padrão: **o grupo viaja junto**; só divide quando não cabe em um veículo (opção que já existe no protótipo).
3. As coordenadas vêm do link do Google Maps que já está em cada aba da planilha; geocodificar só o que faltar.
4. Validação: rodar com os dados de 2026 e comparar com os 19 ônibus montados à mão.

### Estoque e voluntários

- **`item`** — `nome`, `categoria` (`alimento`, `guloseima`, `brinquedo`, `cesta_basica`, `camiseta`), `unidade`,
  `tamanho` (para camiseta).
- **`necessidade_item`** — `edicao_id`, `item_id`, `quantidade_necessaria`. Camisetas calculadas a partir de
  `inscricao.tamanho_camiseta` e `acompanhante.tamanho_camiseta`.
- **`movimento_estoque`** — `edicao_id`, `item_id`, `tipo` (`doacao`, `compra`, `distribuicao`, `ajuste`),
  `quantidade`, `origem` (pessoa ou organização), `local_armazenamento`, `responsavel_id`, `data`.
  **Saldo = soma dos movimentos**, numa view; nunca um número digitado à mão.
- **`voluntario_edicao`** — `edicao_id`, `pessoa_id`, `equipe`, `tarefa`, `disponibilidade`,
  `tamanho_camiseta`, `camiseta_entregue`, `status`.

## 5. Tabelas — Etapa 3 (gestão anual)

- **`organizacao`** — igrejas, empresas, escolas, transportadoras, fornecedores: `nome`, `cnpj` (opcional, único),
  `tipo`, contato principal (→ `pessoa`).
- **`compromisso`** — parceiro/patrocinador: `edicao_id`, `organizacao_id` ou `pessoa_id`, `descricao`,
  `valor_ou_quantidade_prometida`, `recebido`, `status`.
- **`tarefa`** — `edicao_id`, `titulo`, `responsavel_id`, `prazo`, `prioridade`, `status`, `observacoes`.
- Comparação entre edições sai de views sobre `edicao`, `inscricao` e `rota`, sem tabela nova.

---

## 6. Regras que o banco garante

- A mesma criança não é inscrita duas vezes na mesma edição.
- Um grupo participa no máximo uma vez por edição; cada criança tem no máximo um responsável legal principal.
- Inscrição só fica `aprovada` com as três autorizações conferidas e participação concedida
  (uso de imagem pode ser negado: a criança participa e é marcada para não aparecer em fotos).
- Inscrição só fica `confirmada_transporte` se o grupo tiver ponto de embarque e autorização de transporte.
- Devolver ou rejeitar exige `motivo`.
- Um plano de transporte aprovado por edição e sentido; um passageiro em uma rota por plano;
  a soma de passageiros de uma rota não passa da lotação do tipo de veículo.
- CPF, código do grupo, código da inscrição e login são únicos; telefone e CEP só com dígitos.
- Toda alteração gera linha em `auditoria`; toda exportação nominal gera linha em `log_acesso`.
- Em edições com `exige_nascimento`, inscrição sem data de nascimento da criança é recusada.
- Acesso de inserção só grava no próprio `grupo_edicao`, só com status `rascunho`/`devolvido` e só antes de
  `valido_ate`; prorrogar prazo ou reabrir grupo exige perfil `master` e motivo.

## 7. Views para o painel e relatórios

| View | Atende |
|---|---|
| `vw_totais_edicao` | indicadores: crianças cadastradas, aprovadas, pendentes; grupos; localidades; autorizações pendentes; ônibus |
| `vw_andamento_prazo` | por grupo: não começou / em andamento / enviado / aprovado, dias restantes, último acesso da líder |
| `vw_lembretes` | grupos que precisam de lembrete hoje, com o texto pronto para o WhatsApp |
| `vw_criancas_por_localidade` | relatório por cidade/bairro (quantidade e lista nominal) |
| `vw_lista_por_grupo` | crianças de cada responsável (substitui as abas por célula) |
| `vw_pendencias` | cadastros incompletos, autorizações faltando, fora da faixa, possíveis duplicados |
| `vw_demanda_transporte` | entrada do roteirizador |
| `vw_lista_onibus` | passageiros por ônibus, com conferência de ida e volta |
| `vw_camisetas` | quantidade por tamanho (substitui as abas "Camisetas Amarelas/Azuis") |
| `vw_possiveis_duplicados` | pares para revisão manual |
| `vw_ficha_pessoa` | ficha única com todos os papéis (mantida do original, agora com histórico por edição) |

## 8. Migração da planilha 2026

| Na planilha | Vai para |
|---|---|
| Cada aba de célula ("14 Jéssica", "Chapada"…) | `grupo` + `grupo_edicao` (edição 2026) |
| Linha 1: "CÉLULA 04 - nome" | `grupo.codigo`, `grupo_lideranca` (líder) |
| Linha 2: endereço + link do Maps | `endereco` e `ponto_embarque` (latitude/longitude tiradas do link) |
| "Terças às 19 hrs" | `grupo.dia_reuniao`, `grupo.horario_reuniao` |
| Discipuladora, obreira, líder em treinamento | `grupo_lideranca` |
| Madrinha + valor; aba "Celulas" | `apoio_grupo` |
| Linhas de criança: nome, idade, camiseta | `pessoa` + `crianca` + `inscricao` (`idade_informada`, `tamanho_camiseta`, status `presente`) |
| Colunas CPF, telefone, endereço (vazias) | ignorar se vazias |
| Coluna NIS | **não importar** (decisão do Instituto) |
| Aba "DIVERSOW 26" (idades, totais, adultos) | conferência dos totais importados; `adultos_estimados` |
| Abas de camisetas | conferência de `vw_camisetas` |
| PDFs/PNG de ônibus | `plano_transporte` 2026 (base para comparar a roteirização) |

Passos (ajustados do original):
1. Carregar cada linha crua em `registro_origem`.
2. Padronizar nomes, telefones e bairros.
3. Casar pessoas **dentro do mesmo grupo** por nome parecido + idade; entre grupos, só sugerir em
   `vw_possiveis_duplicados`. CPF e data de nascimento quase nunca existem, então não servem de chave.
4. Criar grupos, lideranças, inscrições e pontos de embarque.
5. Conferir os totais contra a aba "DIVERSOW 26" antes de liberar o sistema.

## 9. LGPD

- **Base legal:** consentimento do responsável legal (art. 14) por edição, com versão do termo.
- **Minimização:** NIS não é coletado; CPF e endereço da criança não são pedidos no cadastro padrão.
- **Separação:** saúde/acessibilidade em `crianca_dados_sensiveis`, com acesso restrito e registrado.
- **Acesso das líderes:** temporário, restrito ao próprio grupo e encerrado no prazo (seção 3.5-B).
- **Direitos do titular:** `vw_ficha_pessoa` responde "que dados vocês têm sobre mim/meu filho"; exclusão lógica + anonimização.

### Guarda anual na nuvem (decisão do Instituto)

Ao encerrar cada edição, o sistema gera um **pacote anual** e envia para a nuvem do Instituto:

| Conteúdo do pacote | Formato |
|---|---|
| Cópia completa dos dados da edição (grupos, crianças, inscrições, autorizações, ônibus) | arquivo do banco + planilha Excel |
| Relatórios finais: por célula, por bairro, por ônibus, totais | PDF |
| Fichas de autorização fotografadas | pasta de imagens/PDF |

- **Criptografado** antes de sair do servidor (senha guardada só pelas masters). Mesmo que a conta da nuvem seja
  invadida, os arquivos não abrem sem ela.
- **Destino:** ver "Onde guardar" abaixo. Sempre numa conta do Instituto, nunca de pessoa física.
- **`arquivamento_edicao`** registra cada pacote: `edicao_id`, data, quem gerou, tamanho, hash e onde foi guardado,
  e se o teste de abertura deu certo.
- Isso é **diferente do backup diário** do servidor (que protege contra perda de dados no dia a dia) e não o substitui.

**Prazo de guarda (decidido):** os pacotes anuais ficam **5 anos** e depois são apagados automaticamente
(regra de ciclo de vida no armazenamento). No sistema, ficam com nome a edição atual e as duas anteriores
(para sugerir reinscrições e achar duplicados); as mais antigas são anonimizadas, preservando os totais.
O prazo fica configurável, caso as masters queiram mudar. Ele precisa constar na política de privacidade.

### Onde guardar (o Instituto ainda não tem nuvem)

Volume estimado: dados + relatórios cabem em poucos MB; as fotos das fichas (~630 × 1–2 MB) somam cerca de
**1 GB por edição**, ou **~5 GB em 5 anos**.

| Opção | Custo | Prós | Contras |
|---|---|---|---|
| **Cloudflare R2** (recomendada como destino automático) | Gratuito até 10 GB/mês de armazenamento; acima disso, US$ 0,015/GB/mês | O domínio já está numa conta Cloudflare; o servidor envia sozinho (rclone); regra de apagar após 5 anos; sem custo de download | Exige cadastrar forma de pagamento na conta mesmo no plano gratuito (confirmar); dados fora do Brasil, por isso o pacote vai criptografado |
| **Backblaze B2** (alternativa ao R2) | ~US$ 6,95/TB/mês: para 5 GB, centavos por mês; há relatos de 10 GB gratuitos | Simples, com bloqueio contra exclusão (Object Lock) | Conta nova a criar; pagamento em dólar |
| **Google Workspace para ONGs** (complementar) | Gratuito para ONGs aprovadas | Drive e e-mails institucionais; masters abrem os PDFs pelo navegador | Exige aprovação do programa com documentos do Instituto; o e-mail @institutosow.com.br hoje está na Hostinger, então o Workspace teria de usar só o Drive ou outro domínio |
| **Microsoft 365 para ONGs** (complementar) | Business Basic gratuito para até 300 usuários, 1 TB de OneDrive cada | Muito espaço | Elegibilidade de ONG brasileira precisa ser confirmada; mesma questão do e-mail |

**Recomendação:**
1. **Agora:** bucket no **Cloudflare R2**, na conta Cloudflare do Instituto, recebendo o pacote anual
   criptografado direto do servidor, com exclusão automática após 5 anos. Custo esperado: R$ 0.
   Também serve para os backups diários do servidor (em pasta separada, com prazo curto).
2. **Quando houver tempo:** solicitar o **Google para ONGs**. Se aprovado, um Drive institucional recebe uma
   segunda cópia dos relatórios em PDF, para as masters consultarem sem depender do sistema.
3. **Senha de abertura dos pacotes:** guardada só pelas coordenadoras (ex.: num gerenciador de senhas),
   nunca no mesmo lugar dos arquivos.
4. **Titularidade:** a conta Cloudflare onde o domínio está hoje foi criada pelo desenvolvedor. Antes de guardar dados
   do Instituto nela, convém incluir as coordenadoras como administradoras ou transferir para um e-mail do Instituto.

## 10. Decisões do Instituto (17/11/2026)

| Pergunta | Resposta | Como entrou no modelo |
|---|---|---|
| NIS é exigido? | Não | NIS removido do sistema e da migração |
| Data de nascimento obrigatória a partir de 2027? | Sim | `edicao.exige_nascimento`; inscrição sem nascimento é recusada |
| A criança fica na mesma célula entre os anos? | Nem sempre: passa do infantil ao juvenil, ou a célula se multiplica | Célula registrada por inscrição; `grupo.faixa`; `grupo.grupo_origem_id`; sugestões a partir da célula de origem |
| Quem tem login? | Duas masters; líderes só para inserir, com prazo | Perfil `master` com segundo fator; `acesso_insercao` por link com prazo, fechamento automático e lembretes |
| Por quanto tempo guardar? | Guardar por ano numa nuvem; 5 anos por padrão | Pacote anual criptografado (`arquivamento_edicao`), apagado após 5 anos; prazo configurável |
| Quem são as masters? | as duas coordenadoras | Perfil `master` |
| Prazo das líderes? | 14 dias antes do evento, por enquanto | Padrão de `edicao.inscricoes_ate`; editável pelas masters |
| Qual nuvem? | Cloudflare R2 (aprovado em 17/11/2026) | Bucket privado para pacotes anuais (5 anos) e backups diários (prazo curto); Google para ONGs fica como segunda cópia opcional |

**Ainda a confirmar:**
1. De quem será a conta Cloudflare que guarda os pacotes (ver "Titularidade", seção 9).
2. Dias dos lembretes (padrão sugerido: 7, 3 e 1 dia antes do prazo).

## 11. Resumo das mudanças em relação ao modelo de 16/11

| Modelo original | Versão 2 | Motivo |
|---|---|---|
| Centro em escola (INEP, série) | Centro em grupo/célula e ponto de embarque | É assim que o Instituto se organiza e embarca |
| Sem edição anual | `edicao`, `grupo_edicao`, `inscricao` | Histórico anual e "não reinscrever automaticamente" |
| Status em `crianca` | Status em `inscricao` e `grupo_edicao`, com fluxo e motivo | Conferência e aprovação por ano |
| Um tipo de responsável | Responsável legal + responsável pelo grupo | Quem cadastra não é necessariamente pai/mãe |
| Perfis admin/colaborador/comum | `master`/`equipe`/`voluntario` + acesso provisório da líder por link, só do próprio grupo e com prazo | Decisão do Instituto e requisito de permissões |
| Sem prazo de inserção | Prazo por edição e por grupo, fechamento automático, lembretes e painel de andamento | Líderes que mandam em cima da hora |
| Sem política de guarda | Pacote anual criptografado na nuvem + backup diário | Decisão do Instituto |
| `pessoa_fisica`/`pessoa_juridica` | `pessoa` + `organizacao` (Etapa 3) | Mais simples; PJ não é necessária na Etapa 1 |
| CPF e nascimento como chave de migração | Casamento por grupo + nome + idade, com revisão | Os dados reais não têm CPF nem nascimento |
| Consentimento sem edição | `autorizacao` por inscrição, com conferência | A ficha é anual |
| `log_acesso` | `log_acesso` + `auditoria` de alterações | Requisito de histórico com autor e motivo |
| Lotação só com crianças | Crianças + acompanhantes | Adultos ocupam lugar no ônibus |
| Sem camisetas, estoque, voluntários por edição | `tamanho_camiseta`, `movimento_estoque`, `voluntario_edicao` | Módulos complementares do requisito |
