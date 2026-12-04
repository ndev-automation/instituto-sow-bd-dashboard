import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const CAIXA =
  "rounded-md border bg-papel px-3.5 text-base text-tinta transition-[border-color,box-shadow] duration-150 placeholder:text-[#7a717b] hover:border-lilas focus:border-lilas focus:shadow-[0_0_0_3px_rgba(132,85,145,0.18)] focus:outline-none";
const borda = (erro?: string) => (erro ? "border-erro" : "border-[#cfc4c9]");

type Extra = { rotulo: string; dica?: string; erro?: string };

function Envelope({ id, rotulo, dica, erro, children }: Extra & { id: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ameixa">
        {rotulo}
      </label>
      {children}
      {erro ? (
        <p id={`${id}-msg`} className="text-sm font-medium text-erro">
          {erro}
        </p>
      ) : (
        dica && (
          <p id={`${id}-msg`} className="text-sm text-mudo">
            {dica}
          </p>
        )
      )}
    </div>
  );
}

export function Campo({ rotulo, dica, erro, className = "", ...props }: InputHTMLAttributes<HTMLInputElement> & Extra) {
  const id = useId();
  return (
    <Envelope id={id} rotulo={rotulo} dica={dica} erro={erro}>
      <input id={id} aria-invalid={!!erro} aria-describedby={erro || dica ? `${id}-msg` : undefined}
        className={`h-12 ${CAIXA} ${borda(erro)} ${className}`} {...props} />
    </Envelope>
  );
}

export function Selecao({ rotulo, dica, erro, className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & Extra) {
  const id = useId();
  return (
    <Envelope id={id} rotulo={rotulo} dica={dica} erro={erro}>
      <select id={id} aria-invalid={!!erro} aria-describedby={erro || dica ? `${id}-msg` : undefined}
        className={`h-12 ${CAIXA} ${borda(erro)} ${className}`} {...props}>
        {children}
      </select>
    </Envelope>
  );
}

export function AreaTexto({ rotulo, dica, erro, className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & Extra) {
  const id = useId();
  return (
    <Envelope id={id} rotulo={rotulo} dica={dica} erro={erro}>
      <textarea id={id} aria-invalid={!!erro} aria-describedby={erro || dica ? `${id}-msg` : undefined}
        className={`min-h-24 py-3 ${CAIXA} ${borda(erro)} ${className}`} {...props} />
    </Envelope>
  );
}

export function Marcar({ rotulo, dica, ...props }: InputHTMLAttributes<HTMLInputElement> & { rotulo: string; dica?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-md border border-[#cfc4c9] bg-papel px-3.5 py-3 transition-colors duration-150 hover:border-lilas has-[:checked]:border-roxo has-[:checked]:bg-lilas-claro">
      <input id={id} type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[#562566]" {...props} />
      <span>
        <span className="block font-semibold text-ameixa">{rotulo}</span>
        {dica && <span className="block text-sm text-mudo">{dica}</span>}
      </span>
    </label>
  );
}

const BOTAO = "inline-flex h-12 items-center justify-center rounded-md px-5 text-[0.95rem] font-semibold transition-[background-color,border-color,transform] duration-150 ease-saida active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60";
export const ESTILO_BOTAO = {
  primario: `${BOTAO} bg-roxo text-papel hover:bg-roxo-forte`,
  secundario: `${BOTAO} border border-[#d6cbd7] bg-papel text-roxo hover:border-lilas hover:bg-lilas-claro`,
  perigo: `${BOTAO} border border-[#e3c4c0] bg-papel text-erro hover:bg-erro-fundo`,
};

export function Botao({ carregando, variante = "primario", children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { carregando?: boolean; variante?: keyof typeof ESTILO_BOTAO }) {
  return (
    <button disabled={carregando || props.disabled} aria-busy={carregando} className={`${ESTILO_BOTAO[variante]} ${className}`} {...props}>
      {carregando ? "Aguarde…" : children}
    </button>
  );
}

export function Aviso({ tom, children }: { tom: "erro" | "ok" | "info"; children: React.ReactNode }) {
  const cor = { erro: "bg-erro-fundo text-erro", ok: "bg-ok-fundo text-ok", info: "bg-lilas-claro text-roxo" }[tom];
  return (
    <p role={tom === "erro" ? "alert" : "status"} className={`rounded-md px-4 py-3 text-[0.95rem] ${cor}`}>
      {children}
    </p>
  );
}
