import Image from "next/image";
import { redirect } from "next/navigation";
import { lerSessao } from "@/lib/auth/sessao";
import { PAINEL } from "@/lib/auth/perfis";
import { FormEntrar } from "./form";

export const metadata = { title: "Entrar" };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ passe?: string }> }) {
  const s = await lerSessao();
  if (s) redirect(PAINEL[s.perfil]);
  const { passe } = await searchParams;
  const principal = process.env.SOW_PRINCIPAL_URL;

  // Ambiente de demonstração: a entrada é sempre pelo sistema principal.
  if (process.env.SOW_DEMO === "1") {
    return (
      <main className="grid min-h-dvh place-items-center px-5 py-10">
        <div className="w-full max-w-sm">
          <Image src="/logo-sow.png" alt="Instituto SOW" width={104} height={84} priority className="h-auto w-[104px]" />
          <p className="mt-8 text-xs font-bold uppercase tracking-[0.16em] text-ouro-tinta">Ambiente de demonstração</p>
          <h1 className="mt-1.5 font-serif text-[2rem] leading-tight tracking-tight text-ameixa">Dados fictícios</h1>
          <p className="mt-2 text-[0.95rem] text-mudo">
            {passe === "invalido"
              ? "O acesso expirou ou já foi usado. Entre de novo pelo sistema principal."
              : "Este ambiente é aberto a partir do login no sistema principal."}
          </p>
          {principal && (
            <a href={`${principal.replace(/\/$/, "")}/entrar`}
              className="mt-6 inline-flex h-12 items-center rounded-md bg-roxo px-5 font-semibold text-papel hover:bg-roxo-forte">
              Ir para o login
            </a>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-sm">
        <Image src="/logo-sow.png" alt="Instituto SOW" width={104} height={84} priority className="h-auto w-[104px]" />
        <h1 className="mt-8 font-serif text-[2rem] leading-tight tracking-tight text-ameixa">
          Entrar no <em className="text-lilas">sistema</em>
        </h1>
        <p className="mt-2 text-[0.95rem] text-mudo">Acesso da equipe do Instituto SOW.</p>
        <FormEntrar />
        <p className="mt-8 border-t border-linha pt-4 text-sm text-mudo">
          É líder de célula? Use o link que você recebeu pelo WhatsApp. Ele abre direto a sua célula.
        </p>
        <p className="mt-3 text-sm">
          <a href="/privacidade" className="font-semibold text-roxo underline-offset-2 hover:underline">Política de privacidade</a>
        </p>
      </div>
    </main>
  );
}
