import Link from "next/link";
import { redirect } from "next/navigation";
import { comAcesso } from "@/lib/db";
import { identidadeReal, lerSessao } from "@/lib/auth/sessao";
import { NOME_PERFIL, PAINEL, type Perfil } from "@/lib/auth/perfis";
import { trocarVisao } from "@/lib/auth/visao";
import { edicaoAtual } from "@/lib/dominio/painel";
import { Moldura } from "@/componentes/moldura";
import { Aviso, ESTILO_BOTAO } from "@/componentes/formulario";

export const metadata = { title: "Mudar tipo" };

const DESCRICAO: Record<Perfil, string> = {
  master: "Painel completo: células, conferência, relatórios e exportação.",
  equipe: "Painel da equipe: células, conferência e relatórios na tela, sem exportar.",
  lider: "O que a líder vê pelo link: a própria célula, as crianças e o envio para conferência.",
  voluntario: "Tela do voluntário, com a lista do ônibus quando o transporte for fechado.",
};

const BOTAO: Record<Perfil, string> = {
  master: "Voltar para Master",
  equipe: "Ver como equipe",
  lider: "Ver como líder",
  voluntario: "Ver como voluntário",
};

const ERROS: Record<string, string> = {
  celula: "Escolha a célula para ver como líder.",
  troca: "Não foi possível mudar o tipo. Saia e entre de novo.",
};

/** "Mudar tipo": só para masters autorizados no banco. Mostra as quatro visões do sistema. */
export default async function Pagina({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const sessao = await lerSessao();
  if (!sessao) redirect("/entrar");
  if (!sessao.podeTrocarVisao) redirect(PAINEL[sessao.perfil]);
  const { erro } = await searchParams;

  // A lista de células é lida com a conta do master, mesmo que outra visão esteja em uso.
  const celulas = await comAcesso(identidadeReal(sessao), async (tx) => {
    const e = await edicaoAtual(tx);
    if (!e) return [];
    return tx<{ id: string; nome: string; bairro: string | null }[]>`
      select ge.id, g.nome, b.nome as bairro from grupo_edicao ge
      join grupo g on g.id = ge.grupo_id left join bairro b on b.id = g.bairro_id
      where ge.edicao_id = ${e.id} order by g.nome`;
  });
  const atual: Perfil = sessao.visao?.perfil ?? "master";

  const cartao = (perfil: Perfil, extra?: React.ReactNode) => (
    <form action={trocarVisao}
      className={`grid content-between gap-4 rounded-lg border bg-papel p-5 ${atual === perfil ? "border-lilas shadow-[0_0_0_3px_rgba(132,85,145,0.14)]" : "border-linha"}`}>
      <input type="hidden" name="perfil" value={perfil} />
      <div>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl text-ameixa">{NOME_PERFIL[perfil]}</h2>
          {atual === perfil && <span className="rounded-full bg-lilas-claro px-2.5 py-0.5 text-xs font-bold text-roxo">Em uso</span>}
        </div>
        <p className="mt-1 text-sm text-mudo">{DESCRICAO[perfil]}</p>
      </div>
      {extra}
      <button className={`${atual === perfil && perfil !== "lider" ? ESTILO_BOTAO.secundario : ESTILO_BOTAO.primario} !h-11`}>
        {BOTAO[perfil]}
      </button>
    </form>
  );

  return (
    <Moldura sessao={sessao}>
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-ouro-tinta">Mudar tipo</p>
        <h1 className="mt-1.5 font-serif text-[2.1rem] leading-tight tracking-tight text-ameixa">Ver o sistema como outro perfil</h1>
        <p className="mt-2 max-w-prose text-mudo">
          As outras visões são só para conferir as telas: nada pode ser alterado nelas. Cada troca fica registrada.
        </p>
        {erro && ERROS[erro] && <div className="mt-4"><Aviso tom="erro">{ERROS[erro]}</Aviso></div>}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {cartao("master")}
          {cartao("equipe")}
          {cartao("lider",
            celulas.length ? (
              <label className="grid gap-1.5">
                <span className="text-sm font-semibold text-ameixa">Célula</span>
                <select name="celula" required defaultValue={sessao.visao?.grupoEdicaoId ?? ""}
                  className="h-11 rounded-md border border-[#cfc4c9] bg-papel px-3 text-base text-tinta hover:border-lilas focus:border-lilas focus:shadow-[0_0_0_3px_rgba(132,85,145,0.18)] focus:outline-none">
                  <option value="" disabled>Escolha a célula</option>
                  {celulas.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.bairro ? ` · ${c.bairro}` : ""}</option>)}
                </select>
              </label>
            ) : (
              <p className="text-sm text-alerta">Nenhuma célula na edição atual.</p>
            ))}
          {cartao("voluntario")}
        </div>

        <p className="mt-8 text-sm">
          <Link href={PAINEL[sessao.perfil]} className="font-semibold text-roxo underline-offset-2 hover:underline">Voltar ao painel</Link>
        </p>
      </div>
    </Moldura>
  );
}
