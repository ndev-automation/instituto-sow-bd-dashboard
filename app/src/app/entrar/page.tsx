import Image from "next/image";
import { redirect } from "next/navigation";
import { lerSessao } from "@/lib/auth/sessao";
import { PAINEL } from "@/lib/auth/perfis";
import { FormEntrar } from "./form";

export const metadata = { title: "Entrar" };

export default async function Entrar() {
  const s = await lerSessao();
  if (s) redirect(PAINEL[s.perfil]);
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
