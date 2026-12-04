// Ajustes de conta feitos no servidor (conexão de administrador). Não mostra senhas nem dados pessoais.
//   node scripts/conta.mjs trocar-visao  LOGIN [--desligar]   libera "Mudar tipo" para um master
//   node scripts/conta.mjs conta-demo    LOGIN [--desligar]   a conta passa a entrar só no ambiente de demonstração
//   node scripts/conta.mjs preparar-demo LOGIN "NOME"         (no banco da demonstração) cria a conta master com
//                                                               "Mudar tipo"; sem senha utilizável: entra só pelo passe
import postgres from 'postgres';
import crypto from 'node:crypto';
import { hash } from '@node-rs/argon2';

const url = process.env.DATABASE_URL_ADMIN;
if (!url) { console.error('Defina DATABASE_URL_ADMIN.'); process.exit(1); }
const [acao, loginBruto, terceiro] = process.argv.slice(2);
const login = (loginBruto ?? '').trim().toLowerCase();
const ligar = terceiro !== '--desligar';
if (!['trocar-visao', 'conta-demo', 'preparar-demo'].includes(acao) || !login) {
  console.error('uso: conta.mjs [trocar-visao|conta-demo] LOGIN [--desligar]  |  conta.mjs preparar-demo LOGIN "NOME"');
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  if (acao === 'preparar-demo') {
    const nome = (terceiro ?? '').trim();
    if (nome.length < 3) { console.error('Informe o nome entre aspas.'); process.exit(1); }
    const senhaInutil = await hash(crypto.randomBytes(32).toString('base64url'));
    await sql.begin(async (tx) => {
      let [u] = await tx`select id, pessoa_id from usuario where lower(login) = ${login}`;
      if (!u) {
        const [p] = await tx`insert into pessoa (nome) values (${nome}) returning id`;
        [u] = await tx`insert into usuario (pessoa_id, login, senha_hash) values (${p.id}, ${login}, ${senhaInutil}) returning id, pessoa_id`;
      } else {
        await tx`update pessoa set nome = ${nome} where id = ${u.pessoa_id}`;
      }
      await tx`update usuario set ativo = true, pode_trocar_visao = true, ambiente_demo = false where id = ${u.id}`;
      await tx`insert into usuario_perfil (usuario_id, perfil) values (${u.id}, 'master')
               on conflict (usuario_id) do update set perfil = 'master'`;
    });
    console.log('Conta preparada no banco da demonstração (master, com "Mudar tipo"; entra só pelo sistema principal).');
  } else {
    const coluna = acao === 'trocar-visao' ? 'pode_trocar_visao' : 'ambiente_demo';
    const r = await sql`update usuario set ${sql(coluna)} = ${ligar} where lower(login) = ${login} returning id`;
    if (!r.length) { console.error('Conta não encontrada.'); process.exit(1); }
    // Encerra as sessões abertas para a mudança valer já no próximo acesso.
    await sql`delete from sessao where usuario_id = ${r[0].id}`;
    const efeito = acao === 'trocar-visao'
      ? (ligar ? '"Mudar tipo" liberado (vale só para master).' : '"Mudar tipo" desligado.')
      : (ligar ? 'A conta agora entra só no ambiente de demonstração.' : 'A conta voltou a entrar no sistema principal.');
    console.log(`${efeito} Sessões abertas da conta foram encerradas.`);
  }
} finally {
  await sql.end();
}
