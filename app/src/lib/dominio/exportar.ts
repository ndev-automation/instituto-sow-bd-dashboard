import "server-only";
import ExcelJS from "exceljs";
import { comAcesso } from "@/lib/db";
import { identidade, type Sessao } from "@/lib/auth/sessao";
import { edicaoAtual, type Edicao } from "./painel";
import { relatorio, totais, type Linha, type Relatorio } from "./relatorios";
import { definicoes, lerFiltros, paraQuery, resumo } from "./filtros";

/** Lê o relatório e registra a exportação em log_acesso, na mesma transação. */
export async function lerParaExportar(sessao: Sessao, id: string, formato: "xlsx" | "pdf", params: Record<string, string | string[] | undefined> = {}) {
  const r = relatorio(id);
  if (!r) return null;
  const f = lerFiltros(params, r.filtros);
  return comAcesso(identidade(sessao), async (tx) => {
    const e = await edicaoAtual(tx);
    if (!e) return null;
    const linhas = await r.consultar(tx, e.id, f);
    const filtros = resumo(await definicoes(tx, e.id, r.filtros, f), f);
    await tx`insert into log_acesso (usuario_id, acao, alvo, detalhes)
             values (${sessao.usuarioId!}, 'exportar', ${r.id},
                     ${tx.json({ formato, linhas: linhas.length, edicao: e.id, filtros: paraQuery(f) })})`;
    return { r, e, linhas, filtros };
  });
}

const ROXO = "FF562566";
const CREME = "FFF3EEE8";

export async function planilha(r: Relatorio, e: Edicao, linhas: Linha[], filtros = "") {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Instituto SOW";
  wb.created = new Date();
  const ws = wb.addWorksheet(r.titulo.slice(0, 31), { views: [{ state: "frozen", ySplit: 3 }] });

  ws.mergeCells(1, 1, 1, r.colunas.length);
  ws.getCell(1, 1).value = `${r.titulo} · ${e.nome}`;
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: ROXO } };
  ws.mergeCells(2, 1, 2, r.colunas.length);
  ws.getCell(2, 1).value = `Gerado em ${new Date().toLocaleString("pt-BR", { timeZone: "America/Cuiaba" })}${filtros ? ` · Filtros: ${filtros}` : ""}${r.nominal ? " · Contém dados pessoais: uso interno do Instituto SOW" : ""}`;
  ws.getCell(2, 1).font = { italic: true, size: 9, color: { argb: "FF655D66" } };

  const cab = ws.getRow(3);
  r.colunas.forEach((c, i) => {
    const cel = cab.getCell(i + 1);
    cel.value = c.rotulo;
    cel.font = { bold: true, color: { argb: "FFFFFDFA" } };
    cel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ROXO } };
    cel.alignment = { vertical: "middle", horizontal: c.numero ? "right" : "left" };
    ws.getColumn(i + 1).width = c.largura ?? 14;
  });
  cab.height = 20;

  linhas.forEach((l, n) => {
    const row = ws.addRow(r.colunas.map((c) => (c.numero && l[c.chave] != null ? Number(l[c.chave]) : (l[c.chave] ?? ""))));
    if (n % 2 === 1) row.eachCell((cel) => (cel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: CREME } }));
  });
  const t = totais(r, linhas);
  if (t) {
    const row = ws.addRow(r.colunas.map((c) => t[c.chave] ?? ""));
    row.font = { bold: true };
    row.eachCell((cel) => (cel.border = { top: { style: "thin", color: { argb: "FFB68E56" } } }));
  }
  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: r.colunas.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
