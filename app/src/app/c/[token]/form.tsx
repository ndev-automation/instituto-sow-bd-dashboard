"use client";
import { useActionState } from "react";
import { confirmarLink } from "@/lib/auth/acoes";
import { Botao, Campo } from "@/componentes/formulario";

export function FormConfirmar({ token }: { token: string }) {
  const [estado, acao, enviando] = useActionState(confirmarLink, undefined);
  return (
    <form action={acao} className="mt-7 grid gap-4" noValidate>
      <input type="hidden" name="token" value={token} />
      <Campo
        rotulo="4 últimos números do seu celular"
        name="digitos"
        inputMode="numeric"
        pattern="[0-9]{4}"
        maxLength={4}
        autoComplete="off"
        required
        autoFocus
        dica="É só para confirmar que é você."
        className="num max-w-[9rem] text-center text-xl tracking-[0.3em]"
      />
      {estado?.erro && (
        <p role="alert" className="rounded-md bg-erro-fundo px-3 py-2 text-sm text-erro">
          {estado.erro}
        </p>
      )}
      <Botao type="submit" carregando={enviando}>
        Abrir minha célula
      </Botao>
      <p className="text-sm text-mudo">
        Os dados que você cadastrar são usados só para organizar o evento.{" "}
        <a href="/privacidade" target="_blank" className="font-semibold text-roxo underline-offset-2 hover:underline">Política de privacidade</a>
      </p>
    </form>
  );
}
