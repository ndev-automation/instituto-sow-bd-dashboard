// Cria (ou redefine a senha de) uma conta master ou de equipe, perguntando os dados no terminal.
// A senha é digitada por quem roda o comando e nunca aparece na tela nem em log.
// Uso no servidor: sow-sistema criar-master
import postgres from 'postgres';
import { hash } from '@node-rs/argon2';
import readline from 'node:readline';

const url = process.env.DATABASE_URL_ADMIN;
if (!url) { console.error('Defina DATABASE_URL_ADMIN.'); process.exit(1); }

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
const perguntar = (q) => new Promise((r) => rl.question(q, (a) => r(a.trim())));
function perguntarSenha(q) {
  return new Promise((resolve) => {
    process.stdout.write(q);
    const original = rl._writeToOutput;
    rl._writeToOutput = () => {};
    rl.question('', (a) => { rl._writeToOutput = original; process.stdout.write('\n'); resolve(a); });
  });
}

const nome = await perguntar('Nome completo: ');
const login = (await perguntar('E-mail (login): ')).toLowerCase();
const perfil = (await perguntar('Perfil [master/equipe] (master): ')) || 'master';
const senha = await perguntarSenha('Senha (mínimo 12 caracteres, não aparece): ');
const confirma = await perguntarSenha('Repita a senha: ');
rl.close();

if (nome.length < 3 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(login)) { console.error('Nome ou e-mail inválido.'); process.exit(1); }
if (!['master', 'equipe'].includes(perfil)) { console.error('Perfil deve ser master ou equipe.'); process.exit(1); }
if (senha.length < 12) { console.error('A senha precisa ter pelo menos 12 caracteres.'); process.exit(1); }
if (senha !== confirma) { console.error('As senhas não conferem.'); process.exit(1); }

const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  const h = await hash(senha);
  await sql.begin(async (tx) => {
    const [u] = await tx`select id, pessoa_id from usuario where lower(login) = ${login}`;
    if (u) {
      // Redefinir também zera o app autenticador: no próximo login a pessoa cadastra o celular de novo.
      await tx`update usuario set senha_hash = ${h}, ativo = true, totp_segredo = null, totp_ultimo_passo = null where id = ${u.id}`;
      await tx`update pessoa set nome = ${nome} where id = ${u.pessoa_id}`;
      await tx`insert into usuario_perfil (usuario_id, perfil) values (${u.id}, ${perfil})
               on conflict (usuario_id) do update set perfil = excluded.perfil`;
      await tx`delete from sessao where usuario_id = ${u.id}`;
      console.log(`Conta ${login} atualizada (${perfil}). Sessões antigas encerradas; no próximo login o app autenticador é cadastrado de novo.`);
    } else {
      const [p] = await tx`insert into pessoa (nome) values (${nome}) returning id`;
      const [n] = await tx`insert into usuario (pessoa_id, login, senha_hash) values (${p.id}, ${login}, ${h}) returning id`;
      await tx`insert into usuario_perfil (usuario_id, perfil) values (${n.id}, ${perfil})`;
      console.log(`Conta ${login} criada (${perfil}).${perfil === 'master' ? ' No primeiro login, a pessoa cadastra o app autenticador no celular.' : ''}`);
    }
  });
} finally {
  await sql.end();
}
