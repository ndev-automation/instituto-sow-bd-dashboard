// Aplica um SQL de importação num banco local separado (SOW_PG_DB=sow_import) e confere os totais.
// Cria também um login master FICTÍCIO só neste banco local, para revisar no painel.
//   SOW_PG_DB=sow_import node scripts/testar-importacao.mjs ARQUIVO.sql
import postgres from 'postgres';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { iniciarBanco, URL_ADMIN, SENHA_APP_DEV, BANCO } from './banco-local.mjs';
import { migrar } from './migrar.mjs';

if (BANCO === 'sow') { console.error('Use SOW_PG_DB=sow_import (não misture com os dados fictícios).'); process.exit(1); }
const pg = await iniciarBanco();
console.log('migrações:', (await migrar(URL_ADMIN, SENHA_APP_DEV)).join(', ') || 'nenhuma nova');
const sql = postgres(URL_ADMIN, { max: 1, onnotice: () => {} });
try {
  await sql.unsafe(fs.readFileSync(process.argv[2], 'utf8'));
  const [t] = await sql`select (select count(*) from grupo_edicao)::int celulas, (select count(*) from inscricao)::int criancas,
    (select count(*) from inscricao where cardinality(pendencias) > 0)::int duplicados,
    (select count(*) from grupo_lideranca)::int liderancas, (select count(*) from apoio_grupo)::int madrinhas,
    (select count(*) from registro_origem)::int origem`;
  console.log('importado:', JSON.stringify(t));
  const [{ n }] = await sql`select count(*)::int n from usuario`;
  if (n === 0) {
    const senha = crypto.randomBytes(9).toString('base64url');
    await sql.begin(async (tx) => {
      const [p] = await tx`insert into pessoa (nome) values ('Revisão local (teste)') returning id`;
      const [u] = await tx`insert into usuario (pessoa_id, login, senha_hash) values (${p.id}, 'revisao@teste.local', ${await hash(senha)}) returning id`;
      await tx`insert into usuario_perfil (usuario_id, perfil) values (${u.id}, 'master')`;
    });
    console.log(`login local de revisão: revisao@teste.local / ${senha}`);
  }
} catch (e) {
  console.error('ERRO:', e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
  await pg.stop();
}
