"use server";
import crypto from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { comAcesso } from "@/lib/db";
import { exigir, hashToken, identidade } from "@/lib/auth/sessao";

export type RetornoLink = { erro?: string; link?: string; mensagem?: string; ok?: string } | undefined;

const Id = z.string().regex(/^\d{1,18}$/);

async function enderecoBase() {
  // Em produção o endereço vem da configuração, e não do cabeçalho da requisição.
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Gera um link novo para a líder da célula. O link anterior, se houver, deixa de funcionar. */
export async function gerarLink(_: RetornoLink, form: FormData): Promise<RetornoLink> {
  const sessao = await exigir("master");
  const id = Id.safeParse(form.get("grupo_edicao_id"));
  if (!id.success) return { erro: "Célula inválida." };
  const token = crypto.randomBytes(24).toString("base64url");
  const base = await enderecoBase();

  return comAcesso(identidade(sessao), async (tx): Promise<RetornoLink> => {
    const [c] = await tx`
      select ge.id, ge.responsavel_id, ge.prazo_insercao, ge.prazo_insercao > now() as no_prazo, ge.status,
             p.nome, p.telefone, g.nome as grupo, e.nome as edicao,
             to_char(ge.prazo_insercao at time zone 'America/Cuiaba', 'DD/MM "às" HH24:MI') as prazo
      from grupo_edicao ge join pessoa p on p.id = ge.responsavel_id
      join grupo g on g.id = ge.grupo_id join edicao e on e.id = ge.edicao_id
      where ge.id = ${id.data}`;
    if (!c) return { erro: "Célula não encontrada." };
    if (!c.telefone) return { erro: "A líder está sem celular cadastrado. O link é confirmado pelos 4 últimos números do celular dela." };
    if (!c.no_prazo) return { erro: "O prazo desta célula já venceu. Prorrogue o prazo antes de gerar o link." };
    if (c.status === "aprovado") return { erro: "Esta célula já foi aprovada." };

    await tx`update acesso_insercao set status = 'revogado', revogado_por = ${sessao.usuarioId!}, motivo = 'Substituído por um link novo'
             where grupo_edicao_id = ${c.id} and status = 'ativo'`;
    await tx`insert into acesso_insercao (grupo_edicao_id, pessoa_id, token_hash, valido_ate, criado_por)
             values (${c.id}, ${c.responsavel_id}, ${hashToken(token)}, ${c.prazo_insercao}, ${sessao.usuarioId!})`;

    const link = `${base}/c/${token}`;
    const primeiro = String(c.nome).split(" ")[0];
    const mensagem =
      `Olá, ${primeiro}! Aqui é do Instituto SOW.\n\n` +
      `Este é o seu link para cadastrar as crianças da ${c.grupo} no ${c.edicao}:\n${link}\n\n` +
      `Para abrir, digite os 4 últimos números do seu celular. O link é só seu, não repasse.\n` +
      `Prazo para enviar a lista: ${c.prazo}. Depois disso o link fecha.`;
    revalidatePath("/dash-a", "layout");
    return { link, mensagem };
  });
}

const Prorrogar = z.object({
  id: Id,
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a nova data."),
  motivo: z.string().trim().min(5, "Escreva o motivo.").max(300),
});

/** Prorroga o prazo de uma célula (e do link ativo dela). Só master, sempre com motivo registrado. */
export async function prorrogarPrazo(_: RetornoLink, form: FormData): Promise<RetornoLink> {
  const sessao = await exigir("master");
  const p = Prorrogar.safeParse({ id: form.get("grupo_edicao_id"), data: form.get("data"), motivo: form.get("motivo") });
  if (!p.success) return { erro: p.error.issues[0].message };

  return comAcesso(identidade(sessao), async (tx): Promise<RetornoLink> => {
    await tx`select set_config('app.motivo', ${"Prazo prorrogado: " + p.data.motivo}, true)`;
    // O prazo vale até o fim do dia escolhido, no horário de Cuiabá, e não pode passar do dia do evento.
    const [r] = await tx`
      update grupo_edicao ge
         set prazo_insercao = (${p.data.data}::date + interval '1 day' - interval '1 minute') at time zone 'America/Cuiaba'
        from edicao e
       where ge.id = ${p.data.id} and e.id = ge.edicao_id
         and ${p.data.data}::date >= current_date and ${p.data.data}::date < e.data_evento
       returning ge.prazo_insercao, to_char(ge.prazo_insercao at time zone 'America/Cuiaba', 'DD/MM "às" HH24:MI') as prazo`;
    if (!r) return { erro: "A nova data precisa ser de hoje em diante e antes do dia do evento." };
    await tx`update acesso_insercao set valido_ate = ${r.prazo_insercao} where grupo_edicao_id = ${p.data.id} and status = 'ativo'`;
    revalidatePath("/dash-a", "layout");
    return { ok: `Prazo prorrogado até ${r.prazo}.` };
  });
}
