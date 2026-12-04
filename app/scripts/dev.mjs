// Ambiente de desenvolvimento em um comando: banco local + migrações + dados fictícios + Next.js.
//   npm run dev            sobe tudo em http://localhost:3210
//   npm run dev -- --zerar apaga o banco local antes de subir
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { iniciarBanco, PASTA, URL_ADMIN, URL_APP, SENHA_APP_DEV } from './banco-local.mjs';
import { migrar } from './migrar.mjs';
import { semear } from './semear.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORTA_WEB = process.env.PORT || '3210';
const soBanco = process.argv.includes('--so-banco');

if (process.argv.includes('--zerar')) fs.rmSync(PASTA, { recursive: true, force: true });

const pg = await iniciarBanco();
const feitas = await migrar(URL_ADMIN, SENHA_APP_DEV);
if (feitas.length) console.log(`[banco] migrações aplicadas: ${feitas.join(', ')}`);
const arq = process.env.SOW_PG_DB ? null : await semear(URL_ADMIN, { urlBase: `http://localhost:${PORTA_WEB}` });
if (arq) console.log(`[banco] dados fictícios criados. Acessos de teste em: ${arq}`);
console.log('[banco] pronto');

let encerrando = false;
const encerrar = async (codigo = 0) => {
  if (encerrando) return;
  encerrando = true;
  try { await pg.stop(); } catch {}
  process.exit(codigo);
};
process.on('SIGINT', () => encerrar(0));
process.on('SIGTERM', () => encerrar(0));

if (soBanco) {
  console.log(`[banco] admin: ${URL_ADMIN}`);
} else {
  const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', PORTA_WEB], {
    stdio: 'inherit',
    cwd: raiz,
    env: { ...process.env, DATABASE_URL: URL_APP },
  });
  next.on('exit', (c) => encerrar(c ?? 0));
}
