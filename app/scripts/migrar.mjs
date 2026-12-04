// Aplica as migrações SQL de db/migrations, em ordem, uma única vez cada.
// Uso direto: DATABASE_URL_ADMIN=... SOW_APP_SENHA=... node scripts/migrar.mjs
import postgres from 'postgres';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function migrar(urlAdmin, senhaApp) {
  const sql = postgres(urlAdmin, { max: 1, onnotice: () => {} });
  try {
    await sql`create table if not exists _migracao (nome text primary key, aplicada_em timestamptz not null default now())`;
    const feitas = new Set((await sql`select nome from _migracao`).map((r) => r.nome));
    const pasta = path.join(raiz, 'db', 'migrations');
    const arquivos = fs.readdirSync(pasta).filter((f) => f.endsWith('.sql')).sort();
    const aplicadas = [];
    for (const nome of arquivos) {
      if (feitas.has(nome)) continue;
      const texto = fs.readFileSync(path.join(pasta, nome), 'utf8');
      await sql.begin(async (tx) => {
        await tx.unsafe(texto);
        await tx`insert into _migracao (nome) values (${nome})`;
      });
      aplicadas.push(nome);
    }
    if (senhaApp) {
      // A senha do papel da aplicação vem do ambiente, nunca do repositório.
      await sql.unsafe(`alter role sow_app login password '${senhaApp.replace(/'/g, "''")}'`);
    }
    return aplicadas;
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL_ADMIN;
  if (!url) { console.error('Defina DATABASE_URL_ADMIN.'); process.exit(1); }
  const feitas = await migrar(url, process.env.SOW_APP_SENHA);
  console.log(feitas.length ? `Migrações aplicadas: ${feitas.join(', ')}` : 'Banco já estava atualizado.');
}
