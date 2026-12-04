import Image from "next/image";
import { notFound } from "next/navigation";
import { exigir } from "@/lib/auth/sessao";
import { lerParaExportar } from "@/lib/dominio/exportar";
import { TabelaRelatorio } from "@/componentes/pagina-relatorios";
import { ImprimirAoAbrir } from "@/componentes/imprimir";

export const metadata = { title: "Imprimir relatório" };

// Versão para impressão ou PDF. Abrir esta página conta como exportação e fica registrado.
export default async function Pagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await exigir("master");
  const params = await searchParams;
  const id = Array.isArray(params.r) ? params.r[0] : params.r;
  const dados = await lerParaExportar(sessao, id ?? "", "pdf", params);
  if (!dados) notFound();
  const { r, e, linhas, filtros } = dados;
  const agora = new Date().toLocaleString("pt-BR", { timeZone: "America/Cuiaba", dateStyle: "short", timeStyle: "short" });
  return (
    <div className="print:-mt-8">
      <div className="flex items-start justify-between gap-6 border-b border-ouro pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-ouro-tinta">{e.nome}</p>
          <h1 className="mt-1 font-serif text-[1.9rem] leading-tight text-ameixa">{r.titulo}</h1>
          <p className="mt-1 text-sm text-mudo">
            Gerado em {agora} por {sessao.nome}.{r.nominal ? " Contém dados pessoais: uso interno do Instituto SOW." : ""}
          </p>
          {filtros && <p className="mt-1 text-sm font-semibold text-ameixa">Filtros: {filtros}</p>}
          <p className="num mt-1 text-sm text-mudo">{linhas.length} {linhas.length === 1 ? "linha" : "linhas"}</p>
        </div>
        <Image src="/logo-sow.png" alt="Instituto SOW" width={70} height={56} className="h-14 w-auto" />
      </div>
      <div className="mt-4 print:hidden">
        <ImprimirAoAbrir />
      </div>
      <div className="mt-5">
        <TabelaRelatorio r={r} linhas={linhas} />
      </div>
    </div>
  );
}
