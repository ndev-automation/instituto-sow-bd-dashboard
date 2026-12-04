"use client";
import Link from "next/link";
import { useActionState } from "react";
import { confirmarCodigo } from "@/lib/auth/acoes";
import { Aviso, Botao, Campo } from "@/componentes/formulario";

export function FormCodigo() {
  const [estado, acao, enviando] = useActionState(confirmarCodigo, undefined);
  return (
    <form action={acao} className="mt-6 grid gap-4" noValidate>
      <Campo rotulo="Código de 6 números" name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
        maxLength={7} required autoFocus className="num max-w-[11rem] text-center text-xl tracking-[0.3em]" />
      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
      <Botao type="submit" carregando={enviando}>Confirmar</Botao>
      <Link href="/entrar" className="text-sm font-semibold text-roxo underline-offset-2 hover:underline">Voltar para o e-mail e senha</Link>
    </form>
  );
}
