// Importa a planilha "DiverSOW DAY 2026.xlsx" para o modelo do sistema (edição 2026).
//
//   node scripts/importar-planilha-2026.mjs ARQUIVO.xlsx                 relatório (não grava nada)
//   node scripts/importar-planilha-2026.mjs ARQUIVO.xlsx --sql SAIDA.sql gera o SQL da importação
//
// O SQL roda numa transação única e recusa rodar se a edição 2026 já existir. Ele é aplicado no banco
// com o usuário administrador (local: scripts/dev; servidor: psql dentro do container do banco).
// O relatório mostra só contagens: nenhum nome de criança é impresso.
import ExcelJS from 'exceljs';
import fs from 'node:fs';

const [arquivo, ...args] = process.argv.slice(2);
if (!arquivo) { console.error('uso: importar-planilha-2026.mjs ARQUIVO.xlsx [--sql SAIDA.sql]'); process.exit(1); }
const saidaSql = args.includes('--sql') ? args[args.indexOf('--sql') + 1] : null;

const ABAS_IGNORADAS = /^(camisetas|diversow 26|celulas|página35)/i;
const CAMISETAS = new Set(['2', '4', '6', '8', '10', '12', '14', '16', 'PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG']);
const EDICAO = {
  ano: 2026, nome: 'DiverSOW DAY 2026', data: '2026-10-17', hora: '15:00',
  local: 'Campo de Futebol Meninos da Vila, R. Pe. Cícero Romão Batista, 18, Jardim Universitário, Cuiabá (MT)',
  prazo: '2026-10-03',
};

// ---------- leitura ----------
const txt = (c) => {
  const v = c?.value;
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((r) => r.text).join('').trim();
    if (v.text) return (typeof v.text === 'string' ? v.text : (v.text.richText ?? []).map((r) => r.text).join('')).trim();
    if (v.result !== undefined) return String(v.result ?? '').trim();
    if (v.hyperlink) return String(v.hyperlink).trim();
    return '';
  }
  return String(v).replace(/\s+/g, ' ').trim();
};
const limpa = (s) => s.replace(/\s+/g, ' ').trim();
const nomeProprio = (s) => limpa(s.replace(/[|*]/g, ' ')).slice(0, 120);
const normaliza = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function telefone(s) {
  let d = (s || '').replace(/\D/g, '');
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
  if (d.length === 8) d = '659' + d;        // número antigo sem o 9 e sem DDD
  else if (d.length === 9) d = '65' + d;    // sem DDD
  return /^\d{10,11}$/.test(d) ? d : null;
}

function coordenadas(s) {
  const m = (s || '').replace(/%2C/gi, ',').match(/[?&]q=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/);
  return m ? { lat: Number(Number(m[1]).toFixed(6)), lng: Number(Number(m[2]).toFixed(6)) } : null;
}

function valor(s) {
  const m = (s || '').match(/(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{2})?|\d+)(?!\s*-?\s*\d{4})/);
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, '').replace(',', '.'));
  return n >= 10 && n <= 100000 ? n : null;
}

function lerAba(ws, ordem) {
  let cab = null;
  ws.eachRow((row, r) => {
    if (cab) return;
    row.eachCell((c, col) => { if (/NOME DA CRIAN/i.test(txt(c))) cab = { r, col }; });
  });
  if (!cab) return null;
  const colunas = {};
  ws.getRow(cab.r).eachCell((c, col) => {
    const t = normaliza(txt(c));
    if (t.startsWith('idade')) colunas.idade = col;
    else if (t.startsWith('camiseta')) colunas.camiseta = col;
    else if (t.startsWith('nome da mae')) colunas.mae = col;
  });

  // Cabeçalho livre (linhas acima da tabela): título, endereço, mapa, telefone, reunião, madrinha, liderança.
  const celulas = [];
  for (let r = 1; r < cab.r; r++) {
    const vistos = new Set();
    ws.getRow(r).eachCell((c, col) => {
      const t = txt(c);
      if (t && !vistos.has(t)) { vistos.add(t); celulas.push({ r, col, t }); }
    });
  }
  const em = (r, col) => celulas.find((x) => x.r === r && x.col === col)?.t ?? '';
  const titulo = em(1, 1) || em(1, 2);
  const mTitulo = titulo.match(/C[ÉE]LULA\s*(\d+)\s*[-–]\s*(?:L[íi]der\s+)?(.+)/i);
  const liderNome = nomeProprio((mTitulo ? mTitulo[2] : titulo).split(/\s[-–(]\s?/)[0].replace(/\s*\(.*$/, ''));
  const mapa = celulas.find((x) => /maps|goo\.gl/i.test(x.t))?.t ?? '';
  const endereco = celulas.find((x) => x.col <= 4 && x.r >= 2 && !/maps|goo\.gl/i.test(x.t))?.t ?? '';
  const madrinhaTxt = celulas.find((x) => /MADRINHA|PADRINHO/i.test(x.t))?.t ?? '';
  const madrinhaNome = limpa(madrinhaTxt.replace(/^(MADRINHA|PADRINHO)S?\s*:?/i, '').replace(/R\$.*$/i, '').replace(/\d.*$/, ''));
  const discip = celulas.find((x) => /DISCIPULADORA/i.test(x.t))?.t.replace(/.*DISCIPULADORA\s*:?/i, '') ?? '';
  const obreira = celulas.find((x) => /OBREIRA/i.test(x.t))?.t.replace(/.*OBREIRA\s*:?/i, '') ?? '';
  const colTreino = celulas.find((x) => /treinamento/i.test(x.t))?.col;
  const treino = colTreino
    ? celulas.filter((x) => x.col === colTreino && !/treinamento/i.test(x.t))
        .map((x) => nomeProprio(x.t.replace(/[-–]?\s*(tamanho)?\s*[-–:]?\s*(PP|P|M|G|GG|XG|XGG)\s*$/i, '')))
        .filter((n) => n.length >= 3 && !/^\d+$/.test(n))
    : [];
  const fone = celulas.find((x) => x.r <= 2 && /^\(?\d{2}\)?\s?\d{4,5}-?\d{4}$|^\d{4,5}-\d{4}$/.test(x.t.trim()))?.t ?? '';
  const reuniao = celulas.find((x) => /(segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)/i.test(x.t) && !/MADRINHA/i.test(x.t))?.t ?? '';

  const criancas = [];
  for (let r = cab.r + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const nome = nomeProprio(txt(row.getCell(cab.col)));
    if (!nome || /^\d+$/.test(nome) || nome.length < 2) continue;
    const idadeTxt = colunas.idade ? txt(row.getCell(colunas.idade)) : '';
    const idade = /^\d{1,2}/.test(idadeTxt) ? Number(idadeTxt.match(/^\d{1,2}/)[0]) : null;
    const camTxt = colunas.camiseta ? txt(row.getCell(colunas.camiseta)).toUpperCase().replace(/\s/g, '') : '';
    // "P ou 10" vira 10; número ímpar sobe para o tamanho par seguinte (5 vira 6).
    let cam = camTxt.replace(/^[A-Z]+OU(\d+)$/, '$1');
    if (/^\d+$/.test(cam) && Number(cam) % 2 === 1 && Number(cam) < 16) cam = String(Number(cam) + 1);
    const camiseta = CAMISETAS.has(cam) ? cam : null;
    const mae = colunas.mae ? nomeProprio(txt(row.getCell(colunas.mae))) : '';
    criancas.push({
      linha: r, nome, idade: idade != null && idade <= 25 ? idade : null, camiseta, camTxt, mae: mae.length >= 3 ? mae : null,
      original: Object.fromEntries([...Array(8)].map((_, i) => [String.fromCharCode(65 + i), txt(row.getCell(i + 1))]).filter(([, v]) => v)),
    });
  }

  const nomeAba = ws.name.trim();
  return {
    ordem, aba: nomeAba,
    nome: 'Célula ' + limpa(nomeAba.replace(/^\d+\s*-?\s*/, '')),
    numeroPlanilha: mTitulo ? Number(mTitulo[1]) : null,
    lider: { nome: liderNome || limpa(nomeAba.replace(/^\d+\s*-?\s*/, '')), telefone: telefone(fone) },
    endereco: limpa(endereco).slice(0, 300), mapa, coord: coordenadas(mapa), reuniao: limpa(reuniao).slice(0, 60),
    madrinha: madrinhaNome.length >= 3 ? { nome: madrinhaNome.slice(0, 120), valor: valor(madrinhaTxt) } : null,
    discipuladora: nomeProprio(discip), obreira: nomeProprio(obreira), treino,
    estimadas: Number((celulas.find((x) => /crian[çc]as/i.test(x.t))?.t.match(/\d+/) ?? [])[0]) || null,
    criancas,
  };
}

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(arquivo);
const grupos = [];
let ordem = 0;
for (const ws of wb.worksheets) {
  if (ABAS_IGNORADAS.test(ws.name.trim())) continue;
  const g = lerAba(ws, ++ordem);
  if (g) grupos.push(g);
}
grupos.forEach((g, i) => (g.codigo = 'CEL-' + String(i + 1).padStart(2, '0')));
// Mesmo nome em células diferentes: pode ser a mesma criança inscrita duas vezes. Marca para a equipe revisar.
const celulasPorNome = new Map();
for (const g of grupos) for (const c of g.criancas) {
  const k = normaliza(c.nome);
  celulasPorNome.set(k, new Set([...(celulasPorNome.get(k) ?? []), g.codigo]));
}
for (const g of grupos) for (const c of g.criancas) c.duplicado = celulasPorNome.get(normaliza(c.nome)).size > 1;

// ---------- relatório (só contagens) ----------
const total = grupos.reduce((s, g) => s + g.criancas.length, 0);
const porNome = new Map();
for (const g of grupos) for (const c of g.criancas) {
  const k = normaliza(c.nome);
  porNome.set(k, [...(porNome.get(k) ?? []), g.codigo]);
}
const repetidos = [...porNome.values()].filter((v) => v.length > 1);
console.log(`Células: ${grupos.length} · Crianças: ${total}`);
console.log('código  aba                     crianças sem_idade fora_5a12 sem_camiseta coord lider_fone madrinha');
for (const g of grupos) {
  const semIdade = g.criancas.filter((c) => c.idade == null).length;
  const fora = g.criancas.filter((c) => c.idade != null && (c.idade < 5 || c.idade > 12)).length;
  const semCam = g.criancas.filter((c) => !c.camiseta).length;
  console.log(`${g.codigo}  ${g.aba.padEnd(22).slice(0, 22)}  ${String(g.criancas.length).padStart(8)} ${String(semIdade).padStart(9)} ${String(fora).padStart(9)} ${String(semCam).padStart(12)} ${g.coord ? '  sim' : '  não'} ${g.lider.telefone ? '       sim' : '       não'} ${g.madrinha ? '     sim' : '     não'}`);
}
console.log(`Nomes repetidos (mesmo nome em mais de uma linha): ${repetidos.length} casos` +
  (repetidos.length ? ` (${repetidos.filter((v) => new Set(v).size > 1).length} entre células diferentes)` : ''));
const camInvalidas = [...new Set(grupos.flatMap((g) => g.criancas.filter((c) => c.camTxt && !c.camiseta).map((c) => c.camTxt)))];
if (camInvalidas.length) console.log('Tamanhos de camiseta não reconhecidos:', camInvalidas.join(', '));

// ---------- SQL ----------
if (saidaSql) {
  const q = (v) => (v == null || v === '' ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
  const n = (v) => (v == null ? 'null' : String(v));
  const L = [];
  L.push('-- Importação DiverSOW DAY 2026 (gerado por scripts/importar-planilha-2026.mjs)');
  L.push('begin;');
  L.push('do $imp$');
  L.push('declare v_ed bigint; v_imp bigint; v_g bigint; v_ge bigint; v_p bigint; v_pe bigint; v_c bigint; v_i bigint; v_r bigint;');
  L.push('begin');
  L.push(`  if exists (select 1 from edicao where ano = ${EDICAO.ano}) then raise exception 'A edição ${EDICAO.ano} já existe; nada foi importado.'; end if;`);
  L.push(`  insert into edicao (ano, nome, data_evento, hora_inicio, local_descricao, idade_minima, idade_maxima, exige_nascimento, inscricoes_ate, status)
    values (${EDICAO.ano}, ${q(EDICAO.nome)}, ${q(EDICAO.data)}, ${q(EDICAO.hora)}, ${q(EDICAO.local)}, 5, 12, false, ${q(EDICAO.prazo)}, 'realizada') returning id into v_ed;`);
  L.push(`  insert into importacao (arquivo, aba) values (${q(arquivo.split(/[\\/]/).pop())}, null) returning id into v_imp;`);
  for (const g of grupos) {
    L.push(`  -- ${g.codigo}`);
    L.push(`  insert into pessoa (nome, telefone) values (${q(g.lider.nome)}, ${q(g.lider.telefone)}) returning id into v_p;`);
    L.push(`  insert into ponto_embarque (nome, latitude, longitude, referencia) values (${q('Casa da líder ' + g.lider.nome.split(' ')[0])}, ${n(g.coord?.lat)}, ${n(g.coord?.lng)}, ${q([g.endereco, g.mapa].filter(Boolean).join(' · ').slice(0, 500))}) returning id into v_pe;`);
    L.push(`  insert into grupo (codigo, nome, dia_reuniao) values (${q(g.codigo)}, ${q(g.nome)}, ${q(g.reuniao)}) returning id into v_g;`);
    L.push(`  insert into grupo_lideranca (grupo_id, pessoa_id, funcao, inicio) values (v_g, v_p, 'lider', '2026-01-01');`);
    for (const [funcao, nome] of [['discipuladora', g.discipuladora], ['obreira', g.obreira], ...g.treino.map((t) => ['lider_em_treinamento', t])]) {
      if (!nome || nome.length < 3) continue;
      L.push(`  insert into pessoa (nome) values (${q(nome)}) returning id into v_r; insert into grupo_lideranca (grupo_id, pessoa_id, funcao, inicio) values (v_g, v_r, '${funcao}', '2026-01-01');`);
    }
    L.push(`  insert into grupo_edicao (edicao_id, grupo_id, responsavel_id, ponto_embarque_id, criancas_estimadas, prazo_insercao, status, enviado_em, conferido_em)
    values (v_ed, v_g, v_p, v_pe, ${n(g.estimadas)}, '${EDICAO.prazo} 23:59:00-04', 'aprovado', '${EDICAO.prazo} 23:59:00-04', '${EDICAO.prazo} 23:59:00-04') returning id into v_ge;`);
    if (g.madrinha) L.push(`  insert into apoio_grupo (grupo_edicao_id, nome_livre, valor_prometido) values (v_ge, ${q(g.madrinha.nome)}, ${n(g.madrinha.valor)});`);
    for (const c of g.criancas) {
      L.push(`  insert into pessoa (nome) values (${q(c.nome)}) returning id into v_c; insert into crianca (pessoa_id) values (v_c);`);
      L.push(`  insert into inscricao (edicao_id, grupo_edicao_id, crianca_id, idade_informada, tamanho_camiseta, status, pendencias) values (v_ed, v_ge, v_c, ${n(c.idade)}, ${q(c.camiseta)}, 'aprovada', ${c.duplicado ? "'{\"Possível duplicado: mesmo nome em outra célula\"}'" : "'{}'"}) returning id into v_i;`);
      if (c.mae) L.push(`  insert into pessoa (nome) values (${q(c.mae)}) returning id into v_r; insert into responsavel_legal (crianca_id, responsavel_id, parentesco, principal) values (v_c, v_r, 'mae', true);`);
      L.push(`  insert into registro_origem (importacao_id, linha, conteudo, pessoa_id, grupo_id, inscricao_id) values (v_imp, ${c.linha}, ${q(JSON.stringify({ aba: g.aba, ...c.original }))}::jsonb, v_c, v_g, v_i);`);
    }
  }
  L.push('end $imp$;');
  L.push('commit;');
  fs.writeFileSync(saidaSql, L.join('\n') + '\n');
  console.log(`SQL gerado: ${saidaSql} (${L.length} linhas)`);
}
