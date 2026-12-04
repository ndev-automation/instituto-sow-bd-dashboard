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

const NOMES_M = ['Miguel','Heitor','Davi','Lucas','Pedro','Enzo','Samuel','Caio','Ruan','Isaac','Benício','Thiago','Vitor','Otávio','Raul'];
const NOMES_F = ['Alice','Helena','Laura','Sofia','Isabela','Lívia','Yasmin','Clara','Esther','Mirela','Lorena','Rebeca','Ana Júlia','Maitê','Bianca'];
const SOBRENOMES = ['Arruda','Campos','Taques','Figueiredo','Moraes','Leite','Corrêa','Paes','Brandão','Siqueira','Monteiro','Duarte','Pinheiro','Queiroz','Amorim','Barros'];
const LIDERES = ['Marlene Taques','Rosângela Paes','Ivone Siqueira','Cleusa Brandão','Neide Amorim','Sueli Monteiro','Dalva Queiroz','Aparecida Leite','Elza Duarte','Terezinha Barros','Zilda Pinheiro','Odete Corrêa'];
const BAIRROS = [
  ['Cuiabá','Pedra 90'],['Cuiabá','Osmar Cabral'],['Cuiabá','Jardim Passaredo'],['Cuiabá','Tijucal'],['Cuiabá','Dr. Fábio'],
  ['Cuiabá','CPA III'],['Cuiabá','Altos da Serra'],['Várzea Grande','Cristo Rei'],['Várzea Grande','Jardim Glória'],['Várzea Grande','São Mateus'],
];
const CAMISETAS = { 4: '6', 5: '6', 6: '8', 7: '8', 8: '10', 9: '10', 10: '12', 11: '12', 12: '14', 13: '14' };
// Situação de cada célula fictícia: [status do grupo, quantidade de crianças, prazo em dias a partir de hoje]
const CENARIOS = [
  ['aprovado', 14, 10], ['aprovado', 9, 10], ['aprovado', 17, 10],
  ['enviado', 12, 10], ['enviado', 8, 10],
  ['rascunho', 11, 10], ['rascunho', 6, 10], ['rascunho', 15, 10], ['rascunho', 4, 3],
  ['rascunho', 0, 10], ['rascunho', 0, -1],
  ['devolvido', 10, 5],
];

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
      const [ed] = await tx`insert into edicao (ano, nome, data_evento, hora_inicio, local_descricao, inscricoes_inicio, inscricoes_ate, status)
        values (${evento.getFullYear()}, 'DiverSOW DAY · edição de teste', ${dia(evento)}, '15:00',
                'Campo de futebol (endereço fictício)', ${dia(somaDias(-20))}, ${dia(somaDias(10))}, 'inscricoes_abertas') returning id`;

      const novaCrianca = async (sobrenome, idade, comNascimento = true) => {
        const menina = rnd() < 0.5;
        const nome = `${sorteia(menina ? NOMES_F : NOMES_M)} ${sobrenome} ${sorteia(SOBRENOMES)}`;
        const nasc = new Date(evento); nasc.setFullYear(nasc.getFullYear() - idade); nasc.setDate(nasc.getDate() - entre(5, 300));
        const pid = await pessoa(nome, { sexo: menina ? 'F' : 'M', ...(comNascimento ? { data_nascimento: dia(nasc) } : {}) });
        await tx`insert into crianca (pessoa_id) values (${pid})`;
        return pid;
      };

      for (let k = 0; k < CENARIOS.length; k++) {
        const [status, qtd, prazoDias] = CENARIOS[k];
        const [, bairro] = BAIRROS[k % BAIRROS.length];
        const lider = await pessoa(LIDERES[k], { telefone: `659990${String(1000 + k * 37).padStart(4, '0')}0`.slice(0, 11) });
        const [g] = await tx`insert into grupo (codigo, nome, faixa, bairro_id, dia_reuniao, horario_reuniao)
          values (${'CEL-' + String(k + 1).padStart(2, '0')}, ${'Célula ' + LIDERES[k].split(' ')[0]},
                  ${k % 4 === 3 ? 'juvenil' : 'infantil'}, ${bairroId[bairro]}, ${sorteia(['Terças','Quartas','Sábados'])}, '19:00') returning id`;
        await tx`insert into grupo_lideranca (grupo_id, pessoa_id, funcao) values (${g.id}, ${lider}, 'lider')`;
        const [pe] = await tx`insert into ponto_embarque (nome, bairro_id, referencia)
          values (${'Casa da líder ' + LIDERES[k].split(' ')[0]}, ${bairroId[bairro]}, 'Ponto fictício') returning id`;

        // Edição anterior: algumas crianças já participaram (viram sugestão neste ano)
        if (k % 3 === 0) {
          const [gea] = await tx`insert into grupo_edicao (edicao_id, grupo_id, responsavel_id, prazo_insercao, status)
            values (${ant.id}, ${g.id}, ${lider}, ${somaDias(-354)}, 'aprovado') returning id`;
          for (let j = 0; j < 4; j++) {
            const idade = entre(5, 10);
            const c = await novaCrianca(sorteia(SOBRENOMES), idade + 1, false);
            await tx`insert into inscricao (edicao_id, grupo_edicao_id, crianca_id, idade_informada, status)
              values (${ant.id}, ${gea.id}, ${c}, ${idade}, 'presente')`;
          }
        }

        const [ge] = await tx`insert into grupo_edicao (edicao_id, grupo_id, responsavel_id, ponto_embarque_id,
            criancas_estimadas, adultos_estimados, prazo_insercao)
          values (${ed.id}, ${g.id}, ${lider}, ${qtd ? pe.id : null}, ${qtd ? qtd + entre(0, 3) : null}, ${qtd ? 2 : null},
                  ${somaDias(prazoDias)}) returning id`;

        for (let j = 0; j < qtd; j++) {
          const idade = j === 0 && k % 5 === 1 ? 13 : entre(5, 12);
          const c = await novaCrianca(sorteia(SOBRENOMES), idade);
          const resp = await pessoa(`${sorteia(NOMES_F)} ${sorteia(SOBRENOMES)}`, { telefone: `6599${entre(1000000, 9999999)}` });
          await tx`insert into responsavel_legal (crianca_id, responsavel_id, parentesco, principal) values (${c}, ${resp}, 'mae', true)`;
          const [i] = await tx`insert into inscricao (edicao_id, grupo_edicao_id, crianca_id, tamanho_camiseta)
            values (${ed.id}, ${ge.id}, ${c}, ${CAMISETAS[idade]}) returning id`;
          // Autorizações: completas nas células aprovadas; parciais nas demais
          const completas = status === 'aprovado' || rnd() < 0.6;
          for (const tipo of completas ? ['participacao', 'transporte', 'uso_imagem'] : ['participacao']) {
            await tx`insert into autorizacao (inscricao_id, tipo, concedida, responsavel_id, assinada_em, conferida_por, conferida_em)
              values (${i.id}, ${tipo}, ${tipo !== 'uso_imagem' || rnd() < 0.9}, ${resp}, ${dia(somaDias(-entre(1, 15)))},
                      ${status === 'aprovado' ? master : null}, ${status === 'aprovado' ? new Date() : null})`;
          }
        }
        if (qtd) {
          await tx`insert into acompanhante (grupo_edicao_id, pessoa_id, funcao, tamanho_camiseta)
            values (${ge.id}, ${lider}, 'responsavel_grupo', ${sorteia(['P','M','G','GG'])})`;
        }

        // Situação final da célula (os gatilhos levam as inscrições junto)
        if (status !== 'rascunho') {
          await tx`update grupo_edicao set status = 'enviado' where id = ${ge.id}`;
        }
        if (status === 'aprovado') {
          await tx`update inscricao set status = 'aprovada' where grupo_edicao_id = ${ge.id}`;
          await tx`update grupo_edicao set status = 'aprovado', conferido_por = ${master}, conferido_em = now() where id = ${ge.id}`;
        }
        if (status === 'devolvido') {
          await tx`update grupo_edicao set status = 'devolvido',
            motivo_status = 'Faltam as fichas de autorização de três crianças.' where id = ${ge.id}`;
        }

        // Link da líder (menos nas células já aprovadas)
        if (status !== 'aprovado') {
          const token = crypto.randomBytes(24).toString('base64url');
          const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
          const [{ telefone }] = await tx`select telefone from pessoa where id = ${lider}`;
          await tx`insert into acesso_insercao (grupo_edicao_id, pessoa_id, token_hash, valido_ate, criado_por)
            values (${ge.id}, ${lider}, ${tokenHash}, ${somaDias(prazoDias)}, ${master})`;
          acessos.links.push({ celula: 'Célula ' + LIDERES[k].split(' ')[0], situacao: status, prazo_em_dias: prazoDias,
            link: `${urlBase}/c/${token}`, quatro_digitos: telefone.slice(-4) });
        }
      }
    });

    fs.mkdirSync(path.dirname(ARQ_ACESSOS), { recursive: true });
    fs.writeFileSync(ARQ_ACESSOS, JSON.stringify(acessos, null, 2));
    return ARQ_ACESSOS;
  } finally {
    await sql.end();
  }
}
