import Image from "next/image";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { sql } from "@/lib/db";
import { hashToken } from "@/lib/auth/sessao";
import { COOKIE_2FA, novoSegredo, totp } from "@/lib/auth/totp";
import { FormCodigo } from "./form";

export const metadata = { title: "Código de acesso" };

export default async function Pagina() {
  const desafio = (await cookies()).get(COOKIE_2FA)?.value;
  if (!desafio) redirect("/entrar");
  const h = hashToken(desafio);
  const [d] = await sql`select login, totp_segredo, segredo_novo from auth_2fa_ler(${h})`;
  if (!d) redirect("/entrar");

  // Primeiro acesso: mostra o QR code para cadastrar o app. O segredo fica guardado no desafio até a confirmação.
  let cadastro: { qr: string; segredo: string } | null = null;
  if (!d.totp_segredo) {
    const [r] = await sql`select auth_2fa_preparar(${h}, ${novoSegredo()}) as s`;
    const uri = totp(r.s, d.login).toString();
    const qr = await QRCode.toString(uri, { type: "svg", margin: 1, width: 200, color: { dark: "#321d36", light: "#fffdfa" } });
    cadastro = { qr, segredo: String(r.s).match(/.{1,4}/g)!.join(" ") };
  }

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-sm">
        <Image src="/logo-sow.png" alt="Instituto SOW" width={104} height={84} priority className="h-auto w-[104px]" />
        {cadastro ? (
          <>
            <h1 className="mt-8 font-serif text-[2rem] leading-tight tracking-tight text-ameixa">
              Proteja sua <em className="text-lilas">conta</em>
            </h1>
            <p className="mt-2 text-[0.95rem] text-mudo">
              Contas de administração usam um código do celular além da senha. Faça isso uma vez só:
            </p>
            <ol className="mt-4 grid list-decimal gap-2 pl-5 text-[0.95rem] text-tinta marker:font-semibold marker:text-ouro-tinta">
              <li>Instale no celular o <strong className="font-semibold text-ameixa">Google Authenticator</strong> ou o <strong className="font-semibold text-ameixa">Microsoft Authenticator</strong>.</li>
              <li>No aplicativo, toque em <strong className="font-semibold text-ameixa">+</strong> e leia o código abaixo com a câmera.</li>
              <li>Digite os 6 números que o aplicativo mostrar.</li>
            </ol>
            <div className="mt-5 grid justify-items-center rounded-lg border border-linha bg-papel p-4">
              <div aria-label="QR code para cadastrar o aplicativo" role="img" className="size-[200px]" dangerouslySetInnerHTML={{ __html: cadastro.qr }} />
              <details className="mt-3 w-full text-sm text-mudo">
                <summary className="cursor-pointer font-semibold text-roxo">Não consigo ler o QR code</summary>
                <p className="mt-2">No aplicativo, escolha digitar a chave e use:</p>
                <p className="num mt-1 select-all break-all rounded-md bg-creme px-3 py-2 font-mono text-[0.9rem] text-ameixa">{cadastro.segredo}</p>
              </details>
            </div>
          </>
        ) : (
          <>
            <h1 className="mt-8 font-serif text-[2rem] leading-tight tracking-tight text-ameixa">
              Código de <em className="text-lilas">acesso</em>
            </h1>
            <p className="mt-2 text-[0.95rem] text-mudo">Abra o aplicativo autenticador no celular e digite os 6 números do Instituto SOW.</p>
          </>
        )}
        <FormCodigo />
        <p className="mt-8 border-t border-linha pt-4 text-sm text-mudo">
          Perdeu o celular? Peça para a equipe técnica redefinir seu acesso.
        </p>
      </div>
    </main>
  );
}
