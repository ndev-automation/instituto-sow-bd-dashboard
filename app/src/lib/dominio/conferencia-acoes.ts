"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { SO_VISUALIZACAO, comAcesso, type Tx } from "@/lib/db";
import { exigirUm, identidade } from "@/lib/auth/sessao";

export type RetornoConf = { erro?: string; ok?: string } | undefined;

const Id = z.string().regex(/^\d{1,18}$/);
const texto = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");

function traduzir(e: unknown): string | null {
  const c = (e as { code?: string }).code;
  if (c === "23514") return (e as Error).message;
  if (c === "42501") return "Você não tem permissão para esta ação.";
  if (c === "25006") return SO_VISUALIZACAO;
  return null;
}

async function executar(motivo: string, fn: (tx: Tx) => Promise<string | void>): Promise<RetornoConf> {
  const sessao = await exigirUm(["master", "equipe"]);
  try {
    const erro = await comAcesso(identidade(sessao), async (tx) => {
      await tx`select set_config('app.motivo', ${motivo}, true)`;
      return fn(tx);
    });
    if (erro) return { erro };
  } catch (e) {
    const msg = traduzir(e);
    if (msg) return { erro: msg };
    throw e;
  }
  revalidatePath("/dash-a", "layout");
  revalidatePath("/dash-e", "layout");
  return { ok: "Salvo." };
}

/** Marca a célula como em conferência na primeira ação da equipe. */
async function emConferencia(tx: Tx, grupoEdicaoId: string) {
  await tx`update grupo_edicao set status = 'em_conferencia' where id = ${grupoEdicaoId} and status = 'enviado'`;
}

/** Confere as autorizações da criança e aprova. Exige as três autorizações registradas pela líder. */
async function aprovarUma(tx: Tx, inscricaoId: string, usuarioId: string): Promise<string | void> {
  const [i] = await tx`select i.id, i.grupo_edicao_id, i.status, ge.status as celula,
      (select count(*)::int from autorizacao a where a.inscricao_id = i.id and a.revogada_em is null) as aut,
      exists (select 1 from autorizacao a where a.inscricao_id = i.id and a.tipo = 'participacao' and a.concedida) as participa
    from inscricao i join grupo_edicao ge on ge.id = i.grupo_edicao_id where i.id = ${inscricaoId}`;
  if (!i) return "Inscrição não encontrada.";
  if (!["enviado", "em_conferencia"].includes(i.celula)) return "A célula não está em conferência.";
  if (i.aut < 3 || !i.participa) return "Falta a ficha de autorização assinada. Marque como pendente.";
  await emConferencia(tx, i.grupo_edicao_id);
  await tx`update autorizacao set conferida_por = ${usuarioId}, conferida_em = now()
           where inscricao_id = ${inscricaoId} and conferida_em is null and revogada_em is null`;
  await tx`update inscricao set status = 'aprovada' where id = ${inscricaoId}`;
}

export async function decidirInscricao(_: RetornoConf, form: FormData): Promise<RetornoConf> {
  const sessao = await exigirUm(["master", "equipe"]);
  const id = Id.safeParse(form.get("inscricao_id"));
  const acao = z.enum(["aprovar", "pendente", "rejeitar", "reabrir"]).safeParse(form.get("acao"));
  if (!id.success || !acao.success) return { erro: "Ação inválida." };
  const motivo = texto(form.get("motivo"));
  if ((acao.data === "pendente" || acao.data === "rejeitar") && motivo.length < 3) return { erro: "Escreva o motivo." };

  return executar(motivo ? `Conferência: ${motivo}` : "Conferência", async (tx) => {
    if (acao.data === "aprovar") return aprovarUma(tx, id.data, sessao.usuarioId!);
    const [i] = await tx`select grupo_edicao_id from inscricao where id = ${id.data}`;
    if (!i) return "Inscrição não encontrada.";
    await emConferencia(tx, i.grupo_edicao_id);
    const status = { pendente: "pendente", rejeitar: "rejeitada", reabrir: "enviada" }[acao.data];
    await tx`update inscricao set status = ${status}, motivo_status = ${motivo || null} where id = ${id.data}`;
  });
}

/** Aprova de uma vez todas as crianças da célula que estão com as três autorizações. */
export async function aprovarCompletas(_: RetornoConf, form: FormData): Promise<RetornoConf> {
  const sessao = await exigirUm(["master", "equipe"]);
  const id = Id.safeParse(form.get("grupo_edicao_id"));
  if (!id.success) return { erro: "Célula inválida." };
  let n = 0;
  const r = await executar("Conferência: aprovadas as fichas completas", async (tx) => {
    const lista = await tx`select i.id from inscricao i where i.grupo_edicao_id = ${id.data} and i.status in ('enviada','pendente')
      and (select count(*) from autorizacao a where a.inscricao_id = i.id and a.revogada_em is null) >= 3
      and exists (select 1 from autorizacao a where a.inscricao_id = i.id and a.tipo = 'participacao' and a.concedida)`;
    for (const i of lista) {
      const erro = await aprovarUma(tx, i.id, sessao.usuarioId!);
      if (erro) return erro;
      n++;
    }
    if (n === 0) return "Nenhuma criança com as três autorizações esperando aprovação.";
  });
  return r?.erro ? r : { ok: n === 1 ? "1 criança aprovada." : `${n} crianças aprovadas.` };
}

export async function aprovarCelula(_: RetornoConf, form: FormData): Promise<RetornoConf> {
  const id = Id.safeParse(form.get("grupo_edicao_id"));
  if (!id.success) return { erro: "Célula inválida." };
  const r = await executar("Célula aprovada", async (tx) => {
    const res = await tx`update grupo_edicao set status = 'aprovado', motivo_status = null
                         where id = ${id.data} and status in ('enviado','em_conferencia')`;
    if (res.count === 0) return "A célula não está em conferência.";
  });
  return r?.erro ? r : { ok: "Célula aprovada." };
}

const Devolver = z.object({
  id: Id,
  motivo: z.string().min(5, "Escreva o que a líder precisa corrigir."),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha até quando a líder pode corrigir."),
});

/** Devolve a célula para a líder corrigir, com motivo e novo prazo. As crianças voltam para rascunho. */
export async function devolverCelula(_: RetornoConf, form: FormData): Promise<RetornoConf> {
  const p = Devolver.safeParse({ id: form.get("grupo_edicao_id"), motivo: texto(form.get("motivo")), data: form.get("data") });
  if (!p.success) return { erro: p.error.issues[0].message };
  const d = p.data;
  let temLink = false;
  const r = await executar(`Devolvida: ${d.motivo}`, async (tx) => {
    const res = await tx`
      update grupo_edicao ge
         set status = 'devolvido', motivo_status = ${d.motivo},
             prazo_insercao = (${d.data}::date + interval '1 day' - interval '1 minute') at time zone 'America/Cuiaba'
        from edicao e
       where ge.id = ${d.id} and e.id = ge.edicao_id and ge.status in ('enviado','em_conferencia')
         and ${d.data}::date >= current_date and ${d.data}::date < e.data_evento`;
    if (res.count === 0) return "Confira a data: precisa ser de hoje em diante e antes do evento.";
    const [l] = await tx`select exists (select 1 from acesso_insercao where grupo_edicao_id = ${d.id} and status = 'ativo') as tem`;
    temLink = l.tem;
  });
  if (r?.erro) return r;
  return {
    ok: temLink
      ? "Célula devolvida. A líder já pode corrigir pelo mesmo link até a nova data."
      : "Célula devolvida. Ela está sem link ativo: gere um link para a líder poder corrigir.",
  };
}
