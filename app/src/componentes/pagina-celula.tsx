import Link from "next/link";
import { notFound } from "next/navigation";
import { comAcesso } from "@/lib/db";
import { identidade, type Sessao } from "@/lib/auth/sessao";
import { PAINEL } from "@/lib/auth/perfis";
import { celula, inscritos } from "@/lib/dominio/painel";
import { DetalheCelula } from "./detalhe-celula";
import { LinkLider } from "./link-lider";
import { Aviso } from "./formulario";

/** Página de uma célula para administração e equipe. */
export async function PaginaCelula({ sessao, id, ok }: { sessao: Sessao; id: string; ok?: string }) {
  if (!/^\d{1,18}$/.test(id)) notFound();
  const dados = await comAcesso(identidade(sessao), async (tx) => {
    const c = await celula(tx, id);
    return c ? { c, lista: await inscritos(tx, id) } : null;
  });
  if (!dados) notFound();
  return (
    <>
      <Link href={PAINEL[sessao.perfil]} className="text-sm font-semibold text-roxo underline-offset-2 hover:underline">
        ← Voltar ao painel
      </Link>
      {ok === "nova" && <div className="mt-5"><Aviso tom="ok">Célula criada. Agora gere o link para a líder, mais abaixo.</Aviso></div>}
      <div className="mt-5">
        <DetalheCelula celula={dados.c} inscritos={dados.lista} conferir />
      </div>
      {sessao.perfil === "master" && (
        <LinkLider grupoEdicaoId={dados.c.grupo_edicao_id} temLink={dados.c.tem_link} ultimoUso={dados.c.ultimo_uso}
          aprovada={dados.c.andamento === "aprovado"} />
      )}
    </>
  );
}
