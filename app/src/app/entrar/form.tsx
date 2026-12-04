"use client";
import { useActionState } from "react";
import { entrar } from "@/lib/auth/acoes";
import { Botao, Campo } from "@/componentes/formulario";

export function FormEntrar() {
  const [estado, acao, enviando] = useActionState(entrar, undefined);
  return (
    <form action={acao} className="mt-7 grid gap-4" noValidate>
      <Campo rotulo="E-mail" name="login" type="email" autoComplete="username" required autoFocus />
      <Campo rotulo="Senha" name="senha" type="password" autoComplete="current-password" required />
      {estado?.erro && (
        <p role="alert" className="rounded-md bg-erro-fundo px-3 py-2 text-sm text-erro">
          {estado.erro}
        </p>
      )}
      <Botao type="submit" carregando={enviando}>
        Entrar
      </Botao>
    </form>
  );
}
