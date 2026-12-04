// Sobe o banco local, aplica migrações e dados fictícios e confere as regras de acesso (RLS).
import postgres from 'postgres';
import fs from 'node:fs';
import { iniciarBanco, PASTA, URL_ADMIN, URL_APP, SENHA_APP_DEV } from './banco-local.mjs';
import { migrar } from './migrar.mjs';
import { semear } from './semear.mjs';

if (process.argv.includes('--zerar')) fs.rmSync(PASTA, { recursive: true, force: true });
const pg = await iniciarBanco();
let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FALHA') + ' ' + msg); if (!cond) falhas++; };
try {
  console.log('migrações:', (await migrar(URL_ADMIN, SENHA_APP_DEV)).join(', ') || 'nenhuma nova');
  console.log('seed:', (await semear(URL_ADMIN)) ? 'criado' : 'já existia');
  const adm = postgres(URL_ADMIN, { max: 1 });
  const app = postgres(URL_APP, { max: 1 });
  const como = (ident, fn) => app.begin(async (tx) => {
    await tx`select set_config('app.usuario_id', ${ident.usuario ?? ''}, true), set_config('app.acesso_id', ${ident.acesso ?? ''}, true)`;
    return fn(tx);
  });
  const [tot] = await adm`select * from vw_totais_edicao order by edicao_id desc limit 1`;
  console.log('totais:', JSON.stringify(tot));
  const [master] = await adm`select u.id from usuario u join usuario_perfil p on p.usuario_id=u.id where p.perfil='master' limit 1`;
  const [equipe] = await adm`select u.id from usuario u join usuario_perfil p on p.usuario_id=u.id where p.perfil='equipe' limit 1`;
  const links = await adm`select a.id, a.grupo_edicao_id, ge.status, a.valido_ate < now() as vencido,
     (select count(*)::int from inscricao i where i.grupo_edicao_id = ge.id) as n
     from acesso_insercao a join grupo_edicao ge on ge.id = a.grupo_edicao_id order by a.id`;
  const aberto = links.find((l) => l.status === 'rascunho' && !l.vencido && l.n > 0);
  const enviado = links.find((l) => l.status === 'enviado');
  const vencido = links.find((l) => l.vencido);

  console.log('regras de acesso:');
  ok((await como({}, (tx) => tx`select count(*)::int n from pessoa`))[0].n === 0, 'sem identidade: não vê nenhuma pessoa');
  ok((await como({}, (tx) => tx`select count(*)::int n from inscricao`))[0].n === 0, 'sem identidade: não vê nenhuma inscrição');
  ok((await como({ usuario: master.id }, (tx) => tx`select count(*)::int n from inscricao`))[0].n > 100, 'master: vê todas as inscrições');
  ok((await como({ usuario: equipe.id }, (tx) => tx`select count(*)::int n from vw_andamento_prazo`))[0].n >= 12, 'equipe: vê todas as células');
  ok((await como({ usuario: equipe.id }, (tx) => tx`select count(*)::int n from log_acesso`))[0].n === 0, 'equipe: não lê o registro de exportações');
  const v = await como({ acesso: aberto.id }, (tx) => tx`select count(*)::int n, count(distinct grupo_edicao_id)::int g from inscricao`);
  ok(v[0].n === aberto.n && v[0].g === 1, `líder: vê só as ${aberto.n} crianças da própria célula`);
  ok((await como({ acesso: aberto.id }, (tx) => tx`select count(*)::int n from grupo_edicao`))[0].n === 1, 'líder: vê só a própria célula');
  ok((await como({ acesso: aberto.id }, (tx) => tx`select count(*)::int n from crianca_dados_sensiveis`))[0].n === 0, 'líder: sem dados sensíveis de terceiros');
  ok((await como({ acesso: vencido.id }, (tx) => tx`select count(*)::int n from grupo_edicao`))[0].n === 0, 'líder com prazo vencido: não vê nada');
  const outra = links.find((l) => l.id !== aberto.id && l.n > 0);
  const r1 = await como({ acesso: aberto.id }, (tx) => tx`update inscricao set tamanho_camiseta = 'M' where grupo_edicao_id = ${outra.grupo_edicao_id}`);
  ok(r1.count === 0, 'líder: não altera inscrição de outra célula');
  const r2 = await como({ acesso: enviado.id }, (tx) => tx`update inscricao set tamanho_camiseta = 'M' where grupo_edicao_id = ${enviado.grupo_edicao_id}`);
  ok(r2.count === 0, 'líder: depois de enviar, não altera mais');
  let barrou = false;
  try { await como({ acesso: aberto.id }, (tx) => tx`update grupo_edicao set prazo_insercao = now() + interval '90 days' where id = ${aberto.grupo_edicao_id}`); }
  catch { barrou = true; }
  ok(barrou, 'líder: não consegue prorrogar o próprio prazo');
  barrou = false;
  try { await como({ acesso: aberto.id }, async (tx) => {
    const [p] = await tx`insert into pessoa (nome) values ('Criança Sem Nascimento') returning id`;
    await tx`insert into crianca (pessoa_id) values (${p.id})`;
    const [ge] = await tx`select id, edicao_id from grupo_edicao`;
    await tx`insert into inscricao (edicao_id, grupo_edicao_id, crianca_id) values (${ge.edicao_id}, ${ge.id}, ${p.id})`;
  }); } catch (e) { barrou = /nascimento/.test(e.message); }
  ok(barrou, 'inscrição sem data de nascimento é recusada');
  const antes = (await adm`select count(*)::int n from auditoria`)[0].n;
  await como({ acesso: aberto.id }, async (tx) => {
    const [p] = await tx`insert into pessoa (nome, data_nascimento) values ('Criança De Teste', current_date - 3000) returning id`;
    await tx`insert into crianca (pessoa_id) values (${p.id})`;
    const [ge] = await tx`select id, edicao_id from grupo_edicao`;
    await tx`insert into inscricao (edicao_id, grupo_edicao_id, crianca_id) values (${ge.edicao_id}, ${ge.id}, ${p.id})`;
    throw new Error('desfazer');
  }).catch((e) => { if (e.message !== 'desfazer') throw e; ok(true, 'líder: consegue cadastrar criança na própria célula'); });
  ok(antes > 100, `auditoria registrando alterações (${antes} linhas)`);
  barrou = false;
  try { await como({ usuario: master.id }, (tx) => tx`select * from desafio_2fa`); } catch (e) { barrou = /permission|permissão/i.test(e.message); }
  ok(barrou, 'aplicação não lê os desafios de segundo fator diretamente');

  // Conferência pela equipe
  const [cel] = await adm`select ge.id from grupo_edicao ge where ge.status = 'enviado' order by ge.id limit 1`;
  const [semFicha] = await adm`select i.id from inscricao i where i.grupo_edicao_id = ${cel.id} and i.status = 'enviada'
    and (select count(*) from autorizacao a where a.inscricao_id = i.id) < 3 limit 1`;
  if (semFicha) {
    barrou = false;
    try { await como({ usuario: equipe.id }, (tx) => tx`update inscricao set status = 'aprovada' where id = ${semFicha.id}`); }
    catch (e) { barrou = /autoriza/.test(e.message); }
    ok(barrou, 'equipe: não aprova criança sem as três autorizações');
  }
  barrou = false;
  try { await como({ usuario: equipe.id }, (tx) => tx`update inscricao set status = 'pendente' where grupo_edicao_id = ${cel.id} and status = 'enviada'`); }
  catch (e) { barrou = /motivo/i.test(e.message); }
  ok(barrou, 'equipe: pendência exige motivo');
  barrou = false;
  try { await como({ usuario: equipe.id }, (tx) => tx`update grupo_edicao set status = 'aprovado' where id = ${cel.id}`); }
  catch (e) { barrou = /sem conferência/.test(e.message); }
  ok(barrou, 'equipe: não aprova célula com crianças sem conferência');
  await como({ usuario: equipe.id }, async (tx) => {
    await tx`update grupo_edicao set status = 'devolvido', motivo_status = 'teste', prazo_insercao = now() + interval '2 days' where id = ${cel.id}`;
    const [{ n }] = await tx`select count(*)::int n from inscricao where grupo_edicao_id = ${cel.id} and status <> 'rascunho'`;
    ok(n === 0, 'devolver a célula volta as crianças para rascunho');
    throw new Error('desfazer');
  }).catch((e) => { if (e.message !== 'desfazer') throw e; });

  // Remover criança cadastrada pela líder apaga o cadastro inteiro (sem sobras)
  await como({ acesso: aberto.id }, async (tx) => {
    const [p] = await tx`insert into pessoa (nome, data_nascimento) values ('Criança Para Remover', current_date - 3000) returning id`;
    await tx`insert into crianca (pessoa_id) values (${p.id})`;
    const [r] = await tx`insert into pessoa (nome, telefone) values ('Responsável Para Remover', '65999990000') returning id`;
    await tx`insert into responsavel_legal (crianca_id, responsavel_id, parentesco, principal) values (${p.id}, ${r.id}, 'mae', true)`;
    const [ge] = await tx`select id, edicao_id from grupo_edicao`;
    const [i] = await tx`insert into inscricao (edicao_id, grupo_edicao_id, crianca_id) values (${ge.edicao_id}, ${ge.id}, ${p.id}) returning id`;
    await tx`select lider_remover(${i.id})`;
    const [{ n }] = await tx`select count(*)::int n from pessoa where id in (${p.id}, ${r.id})`;
    ok(n === 0, 'líder: remover criança apaga também o cadastro e o responsável');
    throw new Error('desfazer');
  }).catch((e) => { if (e.message !== 'desfazer') throw e; });
  const [antiga] = await adm`select i.id from inscricao i where i.grupo_edicao_id = ${outra.grupo_edicao_id} limit 1`;
  const r3 = await como({ acesso: aberto.id }, (tx) => tx`select lider_remover(${antiga.id}) as ok`);
  ok(r3[0].ok === false, 'líder: não remove criança de outra célula');

  // Sessão da líder cai quando o link é cancelado
  await adm.begin(async (tx) => {
    await tx`insert into sessao (acesso_id, token_hash, expira_em) values (${aberto.id}, 'teste-sessao-lider', now() + interval '1 hour')`;
    const antes = await tx`select * from auth_sessao_ler('teste-sessao-lider')`;
    await tx`update acesso_insercao set status = 'revogado' where id = ${aberto.id}`;
    const depois = await tx`select * from auth_sessao_ler('teste-sessao-lider')`;
    ok(antes.length === 1 && depois.length === 0, 'líder: cancelar o link encerra a sessão aberta por ele');
    throw new Error('desfazer');
  }).catch((e) => { if (e.message !== 'desfazer') throw e; });

  // "Mudar tipo": visão de líder escolhida por master autorizado, sempre só leitura
  const [autorizado] = await adm`select id from usuario where pode_trocar_visao order by id limit 1`;
  const [semPermissao] = await adm`select u.id from usuario u join usuario_perfil p on p.usuario_id = u.id
    where p.perfil = 'master' and not u.pode_trocar_visao limit 1`;
  const comoVisao = (usuario, ge, fn) => app.begin('read only', async (tx) => {
    await tx`select set_config('app.visao_usuario_id', ${usuario}, true), set_config('app.visao_grupo_edicao_id', ${ge}, true)`;
    return fn(tx);
  });
  const vis = await comoVisao(autorizado.id, aberto.grupo_edicao_id,
    (tx) => tx`select count(*)::int n, count(distinct grupo_edicao_id)::int g from inscricao`);
  ok(vis[0].n === aberto.n && vis[0].g === 1, 'mudar tipo: master autorizado vê como líder só a célula escolhida');
  ok((await comoVisao(semPermissao.id, aberto.grupo_edicao_id, (tx) => tx`select count(*)::int n from inscricao`))[0].n === 0,
    'mudar tipo: master sem autorização não vê nada como líder');
  ok((await comoVisao(equipe.id, aberto.grupo_edicao_id, (tx) => tx`select count(*)::int n from inscricao`))[0].n === 0,
    'mudar tipo: conta de equipe não usa a visão de líder');
  barrou = false;
  try { await comoVisao(autorizado.id, aberto.grupo_edicao_id, (tx) => tx`update inscricao set tamanho_camiseta = 'M' where grupo_edicao_id = ${aberto.grupo_edicao_id}`); }
  catch (e) { barrou = e.code === '25006'; }
  ok(barrou, 'mudar tipo: a visão não grava nada');
  await adm.begin(async (tx) => {
    await tx`insert into sessao (usuario_id, token_hash, expira_em) values (${autorizado.id}, 'teste-visao-ok', now() + interval '1 hour'),
                                                                            (${semPermissao.id}, 'teste-visao-nao', now() + interval '1 hour')`;
    const [a] = await tx`select auth_visao_definir('teste-visao-ok', 'lider', ${aberto.grupo_edicao_id}) as ok`;
    const [b] = await tx`select auth_visao_definir('teste-visao-nao', 'lider', ${aberto.grupo_edicao_id}) as ok`;
    const [c] = await tx`select auth_visao_definir('teste-visao-ok', 'admin', null) as ok`;
    const [s] = await tx`select visao, visao_grupo_edicao_id from auth_sessao_ler('teste-visao-ok')`;
    const [{ n }] = await tx`select count(*)::int n from log_acesso where acao = 'trocar_visao' and usuario_id = ${autorizado.id}`;
    ok(a.ok && !b.ok && !c.ok, 'mudar tipo: só o master autorizado troca, e só para perfis válidos');
    ok(s.visao === 'lider' && String(s.visao_grupo_edicao_id) === String(aberto.grupo_edicao_id) && n === 1,
      'mudar tipo: a escolha fica na sessão e a troca é registrada');
    throw new Error('desfazer');
  }).catch((e) => { if (e.message !== 'desfazer') throw e; });

  // Passe de entrada da demonstração: vale uma vez só
  await adm.begin(async (tx) => {
    const [{ login }] = await tx`select login from usuario where id = ${autorizado.id}`;
    const [a] = await tx`select auth_ponte_entrar(${login}, 'nonce-teste', 'teste-ponte-1', now() + interval '1 hour') as perfil`;
    const [b] = await tx`select auth_ponte_entrar(${login}, 'nonce-teste', 'teste-ponte-2', now() + interval '1 hour') as perfil`;
    const [c] = await tx`select auth_ponte_entrar('ninguem@teste.local', 'nonce-outro', 'teste-ponte-3', now() + interval '1 hour') as perfil`;
    ok(a.perfil === 'master' && b.perfil === null && c.perfil === null, 'demonstração: passe de entrada só vale uma vez e para conta existente');
    throw new Error('desfazer');
  }).catch((e) => { if (e.message !== 'desfazer') throw e; });
  ok((await app`select auth_usuario_demo(${autorizado.id}) as d`)[0].d === false, 'demonstração: contas são normais por padrão');
  barrou = false;
  try { await app`select * from ponte_uso`; } catch (e) { barrou = /permission|permissão/i.test(e.message); }
  ok(barrou, 'aplicação não lê os passes usados diretamente');

  const sug = await como({ acesso: links[0].id }, (tx) => tx`select * from lider_sugestoes()`);
  console.log('  info  sugestões da 1ª célula:', sug.length);
  await adm.end(); await app.end();
} catch (e) { console.error(e); falhas++; }
await pg.stop();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.');
process.exitCode = falhas ? 1 : 0;
