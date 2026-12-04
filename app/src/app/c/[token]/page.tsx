import Image from "next/image";
import { sql } from "@/lib/db";
import { hashToken } from "@/lib/auth/sessao";
import { FormConfirmar } from "./form";

export const metadata = { title: "Minha célula" };

const AVISOS: Record<string, [string, string]> = {
  expirado: ["O prazo deste link terminou", "O que você já tinha preenchido continua guardado. Para reabrir, fale com a equipe do Instituto SOW."],
  revogado: ["Este link foi cancelado", "Peça um link novo para a equipe do Instituto SOW."],
  bloqueado: ["Link bloqueado por segurança", "Foram muitas tentativas com números errados. Peça um link novo para a equipe do Instituto SOW."],
  invalido: ["Link não encontrado", "Confira se o link foi copiado inteiro ou peça um novo para a equipe do Instituto SOW."],
};

export default async function Pagina({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valido = /^[A-Za-z0-9_-]{20,200}$/.test(token);
  const [info] = valido
    ? await sql`select grupo_nome, edicao_nome, lider_nome, situacao,
                       to_char(valido_ate at time zone 'America/Cuiaba', 'DD/MM "às" HH24:MI') as ate
                from auth_acesso_info(${hashToken(token)})`
    : [];
  const situacao: string = info?.situacao ?? "invalido";

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-sm">
        <Image src="/logo-sow.png" alt="Instituto SOW" width={104} height={84} priority className="h-auto w-[104px]" />
        {situacao === "ok" ? (
          <>
            <p className="mt-8 text-xs font-bold uppercase tracking-[0.16em] text-ouro-tinta">{info.edicao_nome}</p>
            <h1 className="mt-1.5 font-serif text-[2rem] leading-tight tracking-tight text-ameixa">
              Olá, <em className="text-lilas">{info.lider_nome}</em>
            </h1>
            <p className="mt-2 text-[0.95rem] text-mudo">
              Este é o acesso da <strong className="font-semibold text-ameixa">{info.grupo_nome}</strong>. Ele vale até {info.ate}.
            </p>
            <FormConfirmar token={token} />
          </>
        ) : (
          <>
            <h1 className="mt-8 font-serif text-[2rem] leading-tight tracking-tight text-ameixa">{AVISOS[situacao][0]}</h1>
            <p className="mt-2 text-mudo">{AVISOS[situacao][1]}</p>
          </>
        )}
      </div>
    </main>
  );
}
