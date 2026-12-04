// Banco PostgreSQL local de desenvolvimento (sem instalar nada na máquina).
// Os dados ficam fora do projeto, numa pasta sem espaços no caminho.
import EmbeddedPostgres from 'embedded-postgres';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PORTA = Number(process.env.SOW_PG_PORTA || 54329);
export const PASTA = process.env.SOW_PG_PASTA || path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'sow-dev-pg');
export const SENHA_APP_DEV = 'sow_app_dev';
// SOW_PG_DB permite um segundo banco local (ex.: testar a importação num banco vazio, sem os dados fictícios).
export const BANCO = process.env.SOW_PG_DB || 'sow';
export const URL_ADMIN = `postgres://postgres:postgres@127.0.0.1:${PORTA}/${BANCO}`;
export const URL_APP = `postgres://sow_app:${SENHA_APP_DEV}@127.0.0.1:${PORTA}/${BANCO}`;

// Encerra sobras de uma execução anterior deste banco de desenvolvimento (só os processos do
// PostgreSQL embutido deste projeto), para a porta e a memória compartilhada ficarem livres.
export function encerrarSobras() {
  try {
    if (process.platform === 'win32') {
      const filtro = "Get-CimInstance Win32_Process -Filter \"Name='postgres.exe'\" | " +
        "Where-Object { $_.CommandLine -like '*embedded-postgres*' } | " +
        "ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Seconds 2";
      execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', filtro], { stdio: 'ignore' });
    }
    fs.rmSync(path.join(PASTA, 'postmaster.pid'), { force: true });
  } catch {}
}

export async function iniciarBanco({ silencioso = true } = {}) {
  const pg = new EmbeddedPostgres({
    databaseDir: PASTA,
    user: 'postgres',
    password: 'postgres',
    port: PORTA,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: silencioso ? () => {} : console.log,
    onError: (e) => { if (!silencioso) console.error(e); },
  });
  encerrarSobras();
  const novo = !fs.existsSync(path.join(PASTA, 'PG_VERSION'));
  if (novo) await pg.initialise();
  await pg.start();
  if (novo) await pg.createDatabase('sow');
  if (BANCO !== 'sow') { try { await pg.createDatabase(BANCO); } catch {} }
  return pg;
}
