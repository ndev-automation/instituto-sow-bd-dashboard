import Link from "next/link";
import { exigir } from "@/lib/auth/sessao";
import { FormNovaCelula } from "./form";

export const metadata = { title: "Nova célula" };

export default async function Pagina() {
  await exigir("master");
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/dash-a" className="text-sm font-semibold text-roxo underline-offset-2 hover:underline">← Voltar ao painel</Link>
      <h1 className="mt-4 font-serif text-[2.1rem] leading-tight tracking-tight text-ameixa">Nova célula</h1>
      <p className="mt-1 text-mudo">A célula entra na edição atual. Depois de salvar, gere o link para a líder.</p>
      <FormNovaCelula />
    </div>
  );
}
