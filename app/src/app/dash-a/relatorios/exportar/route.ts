import { exigir } from "@/lib/auth/sessao";
import { lerParaExportar, planilha } from "@/lib/dominio/exportar";

// Só master exporta. Cada download fica registrado em log_acesso, com os filtros usados.
export async function GET(request: Request) {
  const sessao = await exigir("master");
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const dados = await lerParaExportar(sessao, params.r ?? "", "xlsx", params);
  if (!dados) return new Response("Relatório não encontrado.", { status: 404 });
  const arquivo = await planilha(dados.r, dados.e, dados.linhas, dados.filtros);
  const nome = `instituto-sow-${dados.r.id}${dados.filtros ? "-filtrado" : ""}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return new Response(new Uint8Array(arquivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}
