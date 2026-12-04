"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { comAcesso } from "@/lib/db";
import { exigir, identidade } from "@/lib/auth/sessao";

export type RetornoForm = { erro?: string; campos?: Record<string, string>; valores?: Record<string, string> } | undefined;

const valoresDe = (form: FormData) =>
  Object.fromEntries([...form.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
const so = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
const DATA = /^\d{4}-\d{2}-\d{2}$/;

function errosDe(issues: z.core.$ZodIssue[]) {
  const campos: Record<string, string> = {};
  for (const i of issues) campos[String(i.path[0])] ??= i.message;
  return campos;
}

const Edicao = z
  .object({
    ano: z.coerce.number().int().min(2026).max(2100),
    nome: z.string().min(5, "Dê um nome à edição.").max(120),
    data: z.string().regex(DATA, "Escolha a data do evento."),
    hora: z.string().regex(/^(\d{2}:\d{2})?$/, "Hora inválida."),
    local: z.string().max(300),
    prazo: z.string().regex(DATA, "Escolha o prazo das líderes."),
    idadeMin: z.coerce.number().int().min(0).max(25),
    idadeMax: z.coerce.number().int().min(0).max(25),
  })
  .refine((d) => d.idadeMin <= d.idadeMax, { path: ["idadeMax"], message: "A idade máxima precisa ser maior que a mínima." })
  .refine((d) => d.prazo <= d.data, { path: ["prazo"], message: "O prazo das líderes precisa ser antes do evento." })
  .refine((d) => d.data.slice(0, 4) === String(d.ano), { path: ["data"], message: "A data precisa ser do mesmo ano da edição." });

/** Cria a edição do ano. Opcionalmente já traz as células da edição anterior, em rascunho e sem crianças. */
export async function criarEdicao(_: RetornoForm, form: FormData): Promise<RetornoForm> {
  const sessao = await exigir("master");
  const p = Edicao.safeParse({
    ano: so(form.get("ano")), nome: so(form.get("nome")), data: so(form.get("data")), hora: so(form.get("hora")),
    local: so(form.get("local")), prazo: so(form.get("prazo")), idadeMin: so(form.get("idade_min")), idadeMax: so(form.get("idade_max")),
  });
  if (!p.success) return { erro: "Confira os campos marcados.", campos: errosDe(p.error.issues), valores: valoresDe(form) };
  const d = p.data;
  const trazer = form.get("trazer_celulas") === "on";

  const erro = await comAcesso(identidade(sessao), async (tx) => {
    await tx`select set_config('app.motivo', ${"Edição criada: " + d.nome}, true)`;
    const [existe] = await tx`select 1 from edicao where ano = ${d.ano}`;
    if (existe) return `Já existe uma edição de ${d.ano}.`;
    if (d.prazo < new Date().toISOString().slice(0, 10)) return "O prazo das líderes já passou. Escolha uma data de hoje em diante.";
    const [e] = await tx`
      insert into edicao (ano, nome, data_evento, hora_inicio, local_descricao, idade_minima, idade_maxima, exige_nascimento,
                          inscricoes_inicio, inscricoes_ate, status)
      values (${d.ano}, ${d.nome}, ${d.data}, ${d.hora || null}, ${d.local || null}, ${d.idadeMin}, ${d.idadeMax}, true,
              current_date, ${d.prazo}, 'inscricoes_abertas')
      returning id`;
    if (trazer) {
      // Líder atual de cada célula (a da liderança vigente; se não houver, a responsável do ano anterior).
      await tx`
        insert into grupo_edicao (edicao_id, grupo_id, responsavel_id, ponto_embarque_id, prazo_insercao, status)
        select ${e.id}, ge.grupo_id,
               coalesce((select gl.pessoa_id from grupo_lideranca gl where gl.grupo_id = ge.grupo_id and gl.funcao = 'lider'
                         and gl.fim is null order by gl.inicio desc limit 1), ge.responsavel_id),
               ge.ponto_embarque_id,
               (${d.prazo}::date + interval '1 day' - interval '1 minute') at time zone 'America/Cuiaba',
               'rascunho'
        from grupo_edicao ge join grupo g on g.id = ge.grupo_id
        where ge.edicao_id = (select id from edicao where ano < ${d.ano} order by ano desc limit 1)
          and ge.status <> 'rejeitado' and g.ativo
        order by g.codigo`;
    }
    return null;
  });
  if (erro) return { erro, valores: valoresDe(form) };
  revalidatePath("/dash-a", "layout");
  redirect("/dash-a?ok=edicao");
}

const Celula = z.object({
  nome: z.string().min(3, "Dê um nome à célula.").max(80),
  faixa: z.enum(["infantil", "juvenil", "mista"]),
  lider: z.string().min(5, "Escreva o nome completo da líder.").max(120).refine((n) => n.includes(" "), "Escreva nome e sobrenome."),
  telefone: z.string().regex(/^\d{10,11}$/, "Celular com DDD, só números. É por ele que a líder confirma o link."),
  cidade: z.string().min(2, "Informe a cidade.").max(80),
  bairro: z.string().min(2, "Informe o bairro.").max(80),
  ponto: z.string().min(5, "Descreva onde o ônibus busca as crianças.").max(300),
  reuniao: z.string().max(60),
});

/** Cadastra uma célula nova e já a coloca na edição atual, em rascunho. */
export async function criarCelula(_: RetornoForm, form: FormData): Promise<RetornoForm> {
  const sessao = await exigir("master");
  const p = Celula.safeParse({
    nome: so(form.get("nome")), faixa: so(form.get("faixa")) || "infantil", lider: so(form.get("lider")),
    telefone: (so(form.get("telefone")) || "").replace(/\D/g, ""), cidade: so(form.get("cidade")), bairro: so(form.get("bairro")),
    ponto: so(form.get("ponto")), reuniao: so(form.get("reuniao")),
  });
  if (!p.success) return { erro: "Confira os campos marcados.", campos: errosDe(p.error.issues), valores: valoresDe(form) };
  const d = p.data;

  const r = await comAcesso(identidade(sessao), async (tx) => {
    await tx`select set_config('app.motivo', ${"Célula criada: " + d.nome}, true)`;
    const [e] = await tx`select id, inscricoes_ate from edicao where status not in ('encerrada','arquivada')
                         and data_evento >= current_date order by ano desc limit 1`;
    if (!e) return { erro: "Não há edição aberta. Crie a edição do ano antes de cadastrar células." };
    const [m] = await tx`insert into municipio (nome, uf) values (${d.cidade}, 'MT')
                         on conflict (nome, uf) do update set nome = excluded.nome returning id`;
    const [b] = await tx`insert into bairro (municipio_id, nome) values (${m.id}, ${d.bairro})
                         on conflict (municipio_id, nome) do update set nome = excluded.nome returning id`;
    const [l] = await tx`insert into pessoa (nome, telefone) values (${d.lider}, ${d.telefone}) returning id`;
    const [pe] = await tx`insert into ponto_embarque (nome, bairro_id, referencia)
                          values (${"Ponto da " + d.nome}, ${b.id}, ${d.ponto}) returning id`;
    const [{ prox }] = await tx`select coalesce(max(nullif(regexp_replace(codigo, '\\D', '', 'g'), '')::int), 0) + 1 as prox from grupo`;
    const [g] = await tx`insert into grupo (codigo, nome, faixa, bairro_id, dia_reuniao)
                         values (${"CEL-" + String(prox).padStart(2, "0")}, ${d.nome}, ${d.faixa}, ${b.id}, ${d.reuniao || null}) returning id`;
    await tx`insert into grupo_lideranca (grupo_id, pessoa_id, funcao) values (${g.id}, ${l.id}, 'lider')`;
    const [ge] = await tx`
      insert into grupo_edicao (edicao_id, grupo_id, responsavel_id, ponto_embarque_id, prazo_insercao, status)
      values (${e.id}, ${g.id}, ${l.id}, ${pe.id},
              (${e.inscricoes_ate}::date + interval '1 day' - interval '1 minute') at time zone 'America/Cuiaba', 'rascunho')
      returning id`;
    return { id: ge.id as string };
  });
  if ("erro" in r) return { erro: r.erro, valores: valoresDe(form) };
  revalidatePath("/dash-a", "layout");
  redirect(`/dash-a/celulas/${r.id}?ok=nova`);
}
