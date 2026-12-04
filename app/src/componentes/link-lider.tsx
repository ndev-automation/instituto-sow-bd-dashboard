"use client";
import { useActionState, useState } from "react";
import { gerarLink, prorrogarPrazo } from "@/lib/dominio/admin-acoes";
import { AreaTexto, Aviso, Botao, Campo } from "./formulario";

/** Ações da administração sobre o acesso da líder: gerar link e prorrogar prazo. */
export function LinkLider({ grupoEdicaoId, temLink, ultimoUso, aprovada }: { grupoEdicaoId: string; temLink: boolean; ultimoUso: string | null; aprovada: boolean }) {
  const [link, gerar, gerando] = useActionState(gerarLink, undefined);
  const [prazo, prorrogar, prorrogando] = useActionState(prorrogarPrazo, undefined);
  const [copiado, setCopiado] = useState(false);
  const [abrirPrazo, setAbrirPrazo] = useState(false);

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  if (aprovada) return null;
  return (
    <section className="mt-9 border-t border-linha pt-6" aria-labelledby="t-link">
      <h2 id="t-link" className="font-serif text-2xl text-ameixa">Link da líder</h2>
      <p className="mt-1 text-sm text-mudo">
        {temLink ? (ultimoUso ? `Link ativo. Último acesso da líder: ${ultimoUso}.` : "Link ativo. A líder ainda não abriu.") : "Esta célula está sem link ativo."}
      </p>

      <div className="mt-4 grid gap-3">
        {link?.erro && <Aviso tom="erro">{link.erro}</Aviso>}
        {prazo?.erro && <Aviso tom="erro">{prazo.erro}</Aviso>}
        {prazo?.ok && <Aviso tom="ok">{prazo.ok}</Aviso>}

        {link?.mensagem ? (
          <div className="rounded-lg border border-roxo bg-papel p-4">
            <p className="font-semibold text-ameixa">Link novo gerado. Copie agora: ele não aparece de novo.</p>
            <pre className="mt-3 whitespace-pre-wrap break-words rounded-md bg-creme p-3 font-sans text-sm text-tinta">{link.mensagem}</pre>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Botao type="button" onClick={() => copiar(link.mensagem!)}>Copiar mensagem para o WhatsApp</Botao>
              <span role="status" className="text-sm font-semibold text-ok">{copiado ? "Copiado." : ""}</span>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <form action={gerar}>
              <input type="hidden" name="grupo_edicao_id" value={grupoEdicaoId} />
              <Botao type="submit" carregando={gerando}>{temLink ? "Gerar link novo" : "Gerar link"}</Botao>
            </form>
            <Botao type="button" variante="secundario" onClick={() => setAbrirPrazo((v) => !v)} aria-expanded={abrirPrazo}>
              Prorrogar prazo
            </Botao>
          </div>
        )}
        {temLink && !link?.mensagem && <p className="text-sm text-mudo">Gerar um link novo cancela o link anterior desta célula.</p>}

        {abrirPrazo && (
          <form action={prorrogar} className="grid max-w-md gap-4 rounded-lg border border-linha bg-papel p-4">
            <input type="hidden" name="grupo_edicao_id" value={grupoEdicaoId} />
            <Campo rotulo="Novo prazo" name="data" type="date" required dica="Vale até o fim do dia escolhido." />
            <AreaTexto rotulo="Motivo" name="motivo" required maxLength={300} dica="Fica registrado no histórico da célula." />
            <div>
              <Botao type="submit" carregando={prorrogando}>Salvar novo prazo</Botao>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
