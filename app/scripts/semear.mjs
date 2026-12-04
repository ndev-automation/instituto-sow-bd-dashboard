// Dados FICTÍCIOS para desenvolvimento. Nunca rode em produção nem use dados reais aqui.
// Gera também os acessos de teste e grava em db/seed/acessos-dev.local.json (fora do git).
import postgres from 'postgres';
import { hash } from '@node-rs/argon2';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARQ_ACESSOS = path.join(raiz, 'db', 'seed', 'acessos-dev.local.json');

// Sorteio reproduzível
let semente = 20261124;
const rnd = () => ((semente = (semente * 1664525 + 1013904223) % 4294967296) / 4294967296);
const sorteia = (lista) => lista[Math.floor(rnd() * lista.length)];
const entre = (a, b) => a + Math.floor(rnd() * (b - a + 1));

const NOMES_M = ['Miguel','Heitor','Davi','Lucas','Pedro','Enzo','Samuel','Caio','Ruan','Isaac','Benício','Thiago','Vitor','Otávio','Raul','Gael','Theo','Bernardo','Kauã','Murilo'];
const NOMES_F = ['Alice','Helena','Laura','Sofia','Isabela','Lívia','Yasmin','Clara','Esther','Mirela','Lorena','Rebeca','Ana Júlia','Maitê','Bianca','Cecília','Valentina','Manuela','Ayla','Luna'];
const SOBRENOMES = ['Arruda','Campos','Taques','Figueiredo','Moraes','Leite','Corrêa','Paes','Brandão','Siqueira','Monteiro','Duarte','Pinheiro','Queiroz','Amorim','Barros','Rondon','Curvo','Saldanha','Bastos'];
const LIDERES = ['Marlene Taques','Rosângela Paes','Ivone Siqueira','Cleusa Brandão','Neide Amorim','Sueli Monteiro','Dalva Queiroz',
  'Aparecida Leite','Elza Duarte','Terezinha Barros','Zilda Pinheiro','Odete Corrêa','Jussara Rondon','Benedita Curvo','Lourdes Saldanha',
  'Graça Bastos','Edna Campos','Fátima Arruda','Vera Figueiredo','Nilza Moraes','Célia Taques','Rita Paes','Sônia Leite','Marta Duarte',
  'Joana Amorim','Lúcia Monteiro'];
const BAIRROS = [
  ['Cuiabá','Pedra 90'],['Cuiabá','Osmar Cabral'],['Cuiabá','Jardim Passaredo'],['Cuiabá','Tijucal'],['Cuiabá','Dr. Fábio'],
  ['Cuiabá','CPA III'],['Cuiabá','Altos da Serra'],['Cuiabá','Coxipó'],['Várzea Grande','Cristo Rei'],['Várzea Grande','Jardim Glória'],
  ['Várzea Grande','São Mateus'],['Várzea Grande','Água Limpa'],['Santo Antônio de Leverger','Centro'],['Chapada dos Guimarães','Bom Clima'],
];
const CAMISETAS = { 3: '4', 4: '6', 5: '6', 6: '8', 7: '8', 8: '10', 9: '10', 10: '12', 11: '12', 12: '14', 13: '16', 14: 'P', 15: 'M' };
const NECESSIDADES = ['Alergia a amendoim','Asma: leva a bombinha','TEA: prefere ficar perto da líder','Usa óculos','Intolerância à lactose'];
// Situação de cada célula fictícia: [situação, quantidade de crianças, prazo em dias a partir de hoje, faixa].
// "conferencia" mistura aprovadas, pendentes, rejeitadas e a conferir; "transporte" é aprovada com transporte confirmado.
const CENARIOS = [
  ['transporte', 16, 10, 'infantil'], ['transporte', 12, 10, 'mista'], ['aprovado', 14, 10, 'infantil'], ['aprovado', 9, 10, 'juvenil'],
  ['aprovado', 18, 10, 'infantil'], ['aprovado', 7, 10, 'mista'],
  ['conferencia', 15, 10, 'infantil'], ['conferencia', 11, 10, 'juvenil'], ['conferencia', 13, 10, 'mista'],
  ['enviado', 12, 10, 'infantil'], ['enviado', 8, 10, 'juvenil'], ['enviado', 10, 10, 'infantil'],
  ['rascunho', 11, 10, 'infantil'], ['rascunho', 6, 10, 'mista'], ['rascunho', 15, 6, 'infantil'], ['rascunho', 4, 3, 'juvenil'],
  ['rascunho', 9, 12, 'infantil'], ['rascunho', 3, -2, 'infantil'],
  ['rascunho', 0, 10, 'infantil'], ['rascunho', 0, -1, 'mista'], ['rascunho', 0, 14, 'juvenil'],
  ['devolvido', 10, 5, 'infantil'], ['devolvido', 6, 4, 'mista'],
  ['rejeitado', 5, 10, 'juvenil'],
  ['aprovado', 20, 10, 'infantil'], ['conferencia', 9, 10, 'infantil'],
];
const MOTIVO_PENDENTE = ['Falta a assinatura do responsável na ficha.','Data de nascimento não confere com o documento.','Confirmar o telefone do responsável.'];
const MOTIVO_REJEITADA = ['Já inscrita por outra célula.','Responsável desistiu da participação.'];

const dia = (d) => d.toISOString().slice(0, 10);
const somaDias = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };

/** Banco já semeado antes: acrescenta os perfis de teste que faltarem (ex.: voluntário) e anota no arquivo de acessos. */
async function completarPerfis(sql) {
  const [tem] = await sql`select 1 from usuario_perfil where perfil = 'voluntario'`;
  if (tem) return;
  const senha = crypto.randomBytes(9).toString('base64url');
  await sql.begin(async (tx) => {
    const [{ id: pid }] = await tx`insert into pessoa (nome) values ('Voluntário (teste)') returning id`;
    const [{ id }] = await tx`insert into usuario (pessoa_id, login, senha_hash)
      values (${pid}, 'voluntario@teste.local', ${await hash(senha)}) returning id`;
    await tx`insert into usuario_perfil (usuario_id, perfil) values (${id}, 'voluntario')`;
  });
  const acessos = JSON.parse(fs.readFileSync(ARQ_ACESSOS, 'utf8'));
  acessos.usuarios.push({ login: 'voluntario@teste.local', senha, perfil: 'voluntario' });
  fs.writeFileSync(ARQ_ACESSOS, JSON.stringify(acessos, null, 2));
}

export async function semear(urlAdmin, { urlBase = 'http://localhost:3210' } = {}) {
  const sql = postgres(urlAdmin, { max: 1, onnotice: () => {} });
  try {
    const [{ n }] = await sql`select count(*)::int as n from edicao`;
    if (n > 0) {
      await completarPerfis(sql);
      return null;
    }

    const acessos = { aviso: 'Acessos FICTÍCIOS do ambiente local. Não usar em produção.', usuarios: [], links: [] };
    const evento = somaDias(24);

    await sql.begin(async (tx) => {
      const pessoa = async (nome, extra = {}) =>
        (await tx`insert into pessoa ${tx({ nome, ...extra })} returning id`)[0].id;

      // Usuários de teste
      for (const [nome, login, perfil] of [
        ['Master 1 (teste)', 'master1@teste.local', 'master'],
        ['Master 2 (teste)', 'master2@teste.local', 'master'],
        ['Equipe (teste)', 'equipe@teste.local', 'equipe'],
        ['Voluntário (teste)', 'voluntario@teste.local', 'voluntario'],
      ]) {
        const senha = crypto.randomBytes(9).toString('base64url');
        const pid = await pessoa(nome);
        const [{ id }] = await tx`insert into usuario (pessoa_id, login, senha_hash)
          values (${pid}, ${login}, ${await hash(senha)}) returning id`;
        await tx`insert into usuario_perfil (usuario_id, perfil) values (${id}, ${perfil})`;
        acessos.usuarios.push({ login, senha, perfil });
      }
      const [{ id: master }] = await tx`select id from usuario order by id limit 1`;

      // "Mudar tipo" liberado no primeiro master de teste
      await tx`update usuario set pode_trocar_visao = true where id = ${master}`;

      // Territórios
      const bairroId = {};
      for (const [cidade, bairro] of BAIRROS) {
        const [m] = await tx`insert into municipio (nome, uf) values (${cidade}, 'MT')
          on conflict (nome, uf) do update set nome = excluded.nome returning id`;
        const [b] = await tx`insert into bairro (municipio_id, nome) values (${m.id}, ${bairro}) returning id`;
        bairroId[bairro] = b.id;
      }

      // Edições: a anterior (para sugestões) e a atual
      const [ant] = await tx`insert into edicao (ano, nome, data_evento, inscricoes_ate, exige_nascimento, status)
        values (${evento.getFullYear() - 1}, 'Edição anterior (fictícia)', ${dia(somaDias(-340))}, ${dia(somaDias(-354))}, false, 'encerrada') returning id`;
      // Criada sem exigir nascimento para algumas crianças fictícias ficarem só com a idade informada (aparecem em "O que falta").
      const [ed] = await tx`insert into edicao (ano, nome, data_evento, hora_inicio, local_descricao, inscricoes_inicio, inscricoes_ate, exige_nascimento, status)
        values (${evento.getFullYear()}, 'DiverSOW DAY · edição de demonstração', ${dia(evento)}, '15:00',
                'Campo de futebol (endereço fictício)', ${dia(somaDias(-20))}, ${dia(somaDias(10))}, false, 'inscricoes_abertas') returning id`;

      const novaCrianca = async (sobrenome, idade, comNascimento = true) => {
        const menina = rnd() < 0.5;
        const nome = `${sorteia(menina ? NOMES_F : NOMES_M)} ${sobrenome} ${sorteia(SOBRENOMES)}`;
        const nasc = new Date(evento); nasc.setFullYear(nasc.getFullYear() - idade); nasc.setDate(nasc.getDate() - entre(5, 300));
        const pid = await pessoa(nome, { sexo: menina ? 'F' : 'M', ...(comNascimento ? { data_nascimento: dia(nasc) } : {}) });
        await tx`insert into crianca (pessoa_id) values (${pid})`;
        return pid;
      };

      for (let k = 0; k < CENARIOS.length; k++) {
        const [cenario, qtd, prazoDias, faixa] = CENARIOS[k];
        const [, bairro] = BAIRROS[k % BAIRROS.length];
        const primeiro = LIDERES[k].split(' ')[0];
        const lider = await pessoa(LIDERES[k], { telefone: `659990${String(1000 + k * 37).padStart(4, '0')}0`.slice(0, 11) });
        const [g] = await tx`insert into grupo (codigo, nome, faixa, bairro_id, dia_reuniao, horario_reuniao)
          values (${'CEL-' + String(k + 1).padStart(2, '0')}, ${'Célula ' + primeiro},
                  ${faixa}, ${bairroId[bairro]}, ${sorteia(['Terças','Quartas','Quintas','Sábados'])}, ${sorteia(['18:30','19:00','19:30'])}) returning id`;
        await tx`insert into grupo_lideranca (grupo_id, pessoa_id, funcao) values (${g.id}, ${lider}, 'lider')`;
        const [pe] = await tx`insert into ponto_embarque (nome, bairro_id, referencia)
          values (${'Casa da líder ' + primeiro}, ${bairroId[bairro]}, 'Ponto fictício') returning id`;

        // Edição anterior: algumas crianças já participaram (viram sugestão neste ano)
        if (k % 3 === 0) {
          const [gea] = await tx`insert into grupo_edicao (edicao_id, grupo_id, responsavel_id, prazo_insercao, status)
            values (${ant.id}, ${g.id}, ${lider}, ${somaDias(-354)}, 'aprovado') returning id`;
          for (let j = 0; j < 4; j++) {
            const idade = entre(5, 10);
            const c = await novaCrianca(sorteia(SOBRENOMES), idade + 1, false);
            await tx`insert into inscricao (edicao_id, grupo_edicao_id, crianca_id, idade_informada, status)
              values (${ant.id}, ${gea.id}, ${c}, ${idade}, ${rnd() < 0.85 ? 'presente' : 'ausente'})`;
          }
        }

        const [ge] = await tx`insert into grupo_edicao (edicao_id, grupo_id, responsavel_id, ponto_embarque_id,
            criancas_estimadas, adultos_estimados, prazo_insercao)
          values (${ed.id}, ${g.id}, ${lider}, ${qtd ? pe.id : null}, ${qtd ? qtd + entre(0, 4) : null}, ${qtd ? entre(1, 4) : null},
                  ${somaDias(prazoDias)}) returning id`;

        const fechada = ['aprovado', 'transporte', 'conferencia'].includes(cenario);
        const inscricoes = [];
        for (let j = 0; j < qtd; j++) {
          // Faixa da edição é 5 a 12: algumas fora dela (3, 4, 13, 14, 15), e juvenis um pouco mais velhos.
          const idade = j === 0 && k % 4 === 1 ? sorteia([3, 4, 13, 14, 15]) : faixa === 'juvenil' ? entre(9, 13) : entre(5, 12);
          const semNascimento = j === 1 && k % 5 === 2;
          const c = await novaCrianca(sorteia(SOBRENOMES), idade, !semNascimento);
          const resp = await pessoa(`${sorteia(NOMES_F)} ${sorteia(SOBRENOMES)}`, { telefone: `6599${entre(1000000, 9999999)}` });
          await tx`insert into responsavel_legal (crianca_id, responsavel_id, parentesco, principal)
            values (${c}, ${resp}, ${sorteia(['mae','mae','mae','avo','pai','tio'])}, true)`;
          const pendencias = j === 2 && k % 6 === 0 ? ['Possível cadastro duplicado (mesmo nome e responsável em outra célula)'] : [];
          const [i] = await tx`insert into inscricao (edicao_id, grupo_edicao_id, crianca_id, tamanho_camiseta, idade_informada, pendencias)
            values (${ed.id}, ${ge.id}, ${c}, ${CAMISETAS[idade]}, ${semNascimento ? idade : null}, ${pendencias}) returning id`;
          inscricoes.push(i.id);
          if (rnd() < 0.12) {
            await tx`insert into crianca_dados_sensiveis (pessoa_id, necessidade_apoio) values (${c}, ${sorteia(NECESSIDADES)})`;
          }
          // Autorizações: completas nas células conferidas; parciais ou faltando nas demais
          const completas = fechada || rnd() < 0.6;
          const tipos = completas ? ['participacao', 'transporte', 'uso_imagem'] : rnd() < 0.7 ? ['participacao'] : [];
          for (const tipo of tipos) {
            await tx`insert into autorizacao (inscricao_id, tipo, concedida, responsavel_id, assinada_em, conferida_por, conferida_em)
              values (${i.id}, ${tipo}, ${tipo !== 'uso_imagem' || rnd() < 0.85}, ${resp}, ${dia(somaDias(-entre(1, 15)))},
                      ${fechada ? master : null}, ${fechada ? new Date() : null})`;
          }
        }
        if (qtd) {
          await tx`insert into acompanhante (grupo_edicao_id, pessoa_id, funcao, tamanho_camiseta)
            values (${ge.id}, ${lider}, 'responsavel_grupo', ${sorteia(['P','M','G','GG'])})`;
        }

        // Situação final da célula (os gatilhos levam as inscrições junto)
        if (cenario !== 'rascunho') {
          await tx`update grupo_edicao set status = 'enviado' where id = ${ge.id}`;
        }
        if (cenario === 'aprovado' || cenario === 'transporte') {
          await tx`update inscricao set status = 'aprovada' where grupo_edicao_id = ${ge.id}`;
          if (cenario === 'transporte') {
            await tx`update inscricao i set status = 'confirmada_transporte' where i.grupo_edicao_id = ${ge.id}
              and exists (select 1 from autorizacao a where a.inscricao_id = i.id and a.tipo = 'transporte' and a.concedida)`;
          }
          await tx`update grupo_edicao set status = 'aprovado', conferido_por = ${master}, conferido_em = now() where id = ${ge.id}`;
        }
        if (cenario === 'conferencia') {
          await tx`update grupo_edicao set status = 'em_conferencia' where id = ${ge.id}`;
          for (let j = 0; j < inscricoes.length; j++) {
            const r = j % 6;
            if (r <= 2) await tx`update inscricao set status = 'aprovada' where id = ${inscricoes[j]}`;
            else if (r === 3) await tx`update inscricao set status = 'pendente', motivo_status = ${sorteia(MOTIVO_PENDENTE)} where id = ${inscricoes[j]}`;
            else if (r === 4 && j < 6) await tx`update inscricao set status = 'rejeitada', motivo_status = ${sorteia(MOTIVO_REJEITADA)} where id = ${inscricoes[j]}`;
          }
        }
        if (cenario === 'devolvido') {
          await tx`update grupo_edicao set status = 'devolvido',
            motivo_status = ${sorteia(['Faltam as fichas de autorização de três crianças.','Ponto de embarque não confere com o bairro da célula.'])} where id = ${ge.id}`;
        }
        if (cenario === 'rejeitado') {
          await tx`update inscricao set status = 'rejeitada', motivo_status = 'Célula não participa nesta edição.' where grupo_edicao_id = ${ge.id}`;
          await tx`update grupo_edicao set status = 'rejeitado', motivo_status = 'A célula informou que não vai participar nesta edição.' where id = ${ge.id}`;
        }

        // Link da líder (só nas células que ainda podem ser preenchidas)
        if (cenario === 'rascunho' || cenario === 'devolvido' || cenario === 'enviado') {
          const token = crypto.randomBytes(24).toString('base64url');
          const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
          const [{ telefone }] = await tx`select telefone from pessoa where id = ${lider}`;
          await tx`insert into acesso_insercao (grupo_edicao_id, pessoa_id, token_hash, valido_ate, criado_por)
            values (${ge.id}, ${lider}, ${tokenHash}, ${somaDias(prazoDias)}, ${master})`;
          acessos.links.push({ celula: 'Célula ' + primeiro, situacao: cenario, prazo_em_dias: prazoDias,
            link: `${urlBase}/c/${token}`, quatro_digitos: telefone.slice(-4) });
        }
      }
      // A edição passa a exigir nascimento: os cadastros antigos sem data aparecem como pendência.
      await tx`update edicao set exige_nascimento = true where id = ${ed.id}`;
    });

    fs.mkdirSync(path.dirname(ARQ_ACESSOS), { recursive: true });
    fs.writeFileSync(ARQ_ACESSOS, JSON.stringify(acessos, null, 2));
    return ARQ_ACESSOS;
  } finally {
    await sql.end();
  }
}

// Uso direto (ex.: ambiente de demonstração no servidor):
//   DATABASE_URL_ADMIN=... SOW_URL_BASE=https://... node scripts/semear.mjs
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL_ADMIN;
  if (!url) { console.error('Defina DATABASE_URL_ADMIN.'); process.exit(1); }
  const arq = await semear(url, { urlBase: process.env.SOW_URL_BASE ?? 'http://localhost:3210' });
  console.log(arq ? 'Dados fictícios criados.' : 'O banco já tinha dados; nada foi criado.');
}
