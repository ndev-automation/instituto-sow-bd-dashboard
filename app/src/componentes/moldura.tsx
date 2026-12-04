import Image from "next/image";
import Link from "next/link";
import { sair } from "@/lib/auth/acoes";
import { NOME_PERFIL, PAINEL } from "@/lib/auth/perfis";
import type { Sessao } from "@/lib/auth/sessao";

/** Cabeçalho comum a todos os painéis: logo, perfil, quem está logado e sair. */
export function Moldura({ sessao, children }: { sessao: Sessao; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-linha bg-fundo/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link href={PAINEL[sessao.perfil]} aria-label="Início do painel" className="shrink-0">
            <Image src="/logo-sow.png" alt="Instituto SOW" width={52} height={42} className="h-[42px] w-auto" />
          </Link>
          <span className="hidden text-xs font-bold uppercase tracking-[0.16em] text-ouro-tinta lg:block">
            {NOME_PERFIL[sessao.perfil]}
          </span>
          {(sessao.perfil === "master" || sessao.perfil === "equipe") && (
            <nav aria-label="Seções" className="flex items-center gap-1 text-sm font-semibold">
              <Link href={PAINEL[sessao.perfil]} className="rounded-md px-2.5 py-2 text-roxo hover:bg-lilas-claro">Painel</Link>
              <Link href={`${PAINEL[sessao.perfil]}/relatorios`} className="rounded-md px-2.5 py-2 text-roxo hover:bg-lilas-claro">Relatórios</Link>
            </nav>
          )}
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden max-w-[30vw] truncate text-sm text-mudo sm:block">{sessao.nome}</span>
            <form action={sair}>
              <button className="h-10 rounded-md border border-[#d6cbd7] bg-papel px-3.5 text-sm font-semibold text-roxo transition-colors duration-150 hover:border-lilas hover:bg-lilas-claro active:scale-[0.98]">
                Sair
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-10 pt-8 sm:px-6 print:max-w-none print:p-0">{children}</main>
      <footer className="mx-auto max-w-6xl border-t border-linha px-4 py-6 text-sm text-mudo sm:px-6 print:hidden">
        Instituto SOW ·{" "}
        <a href="/privacidade" className="font-semibold text-roxo underline-offset-2 hover:underline">Política de privacidade</a>
      </footer>
    </div>
  );
}
