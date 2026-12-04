"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { SO_VISUALIZACAO, comAcesso } from "@/lib/db";
import { exigir, identidade } from "@/lib/auth/sessao";
import { minhaCelula } from "./lider";

export type RetornoForm = { erro?: string; campos?: Record<string, string>; valores?: Record<string, string> } | undefined;

const valoresDe = (form: FormData) =>
  Object.fromEntries([...form.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")).map(([k, v]) => [k, String(v)]));

const CAMISETAS = ["2", "4", "6", "8", "10", "12", "14", "16", "PP", "P", "M", "G", "GG"] as const;
const so = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
const digitos = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.replace(/\D/g, "") : "");

const Crianca = z.object({
  nome: z.string().min(5, "Escreva o nome completo.").max(120).refine((n) => n.includes(" "), "Escreva nome e sobrenome."),
  nascimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de nascimento.")
    .refine((d) => new Date(d) <= new Date() && new Date(d) > new Date("2000-01-01"), "Confira a data de nascimento."),
  sexo: z.enum(["M", "F"], "Escolha menino ou menina."),
  camiseta: z.enum(CAMISETAS, "Escolha o tamanho da camiseta."),
  responsavel: z.string().min(5, "Escreva o nome do pai, da mãe ou do responsável.").max(120),
  telefone: z.string().regex(/^\d{10,11}$/, "Celular com DDD, só números."),
  parentesco: z.enum(["mae", "pai", "avo", "tio", "irmao", "outro"]),
  apoio: z.string().max(500),
});

/** Erros do banco que a líder precisa entender; o resto sobe como erro inesperado. */
function traduzir(e: unknown): string | null {
  const c = (e as { code?: string }).code;
  if (c === "25006") return SO_VISUALIZACAO;
  if (c === "42501") return "O prazo terminou ou a célula já foi enviada. Fale com a equipe do Instituto SOW.";
  if (c === "23505") return "Esta criança já está inscrita nesta edição.";
  if (c === "23514") return (e as Error).message;
  return null;
}

export async function salvarCrianca(_: RetornoForm, form: FormData): Promise<RetornoForm> {
  const sessao = await exigir("lider");
  const inscricaoId = so(form.get("inscricao_id")) || null;
  const reaproveitar = so(form.get("reaproveitar")) || null;
  const p = Crianca.safeParse({
    nome: so(form.get("nome")), nascimento: so(form.get("nascimento")), sexo: so(form.get("sexo")),
    camiseta: so(form.get("camiseta")), responsavel: so(form.get("responsavel")), telefone: digitos(form.get("telefone")),
    parentesco: so(form.get("parentesco")) || "mae", apoio: so(form.get("apoio")),
  });
  if (!p.success) {
    const campos: Record<string, string> = {};
    for (const i of p.error.issues) campos[String(i.path[0])] ??= i.message;
    return { erro: "Confira os campos marcados.", campos, valores: valoresDe(form) };
  }
  const d = p.data;
  const fichaAssinada = form.get("ficha_assinada") === "on";
  const usoImagem = form.get("uso_imagem") === "on";

  try {
    await comAcesso(identidade(sessao), async (tx) => {
      const celula = await minhaCelula(tx);
      if (!celula?.aberta) throw Object.assign(new Error("fechada"), { code: "42501" });

      let criancaId: string;
      let insId: string;
      if (inscricaoId) {
        const [i] = await tx`select id, crianca_id from inscricao where id = ${inscricaoId} and status = 'rascunho'`;
        if (!i) throw Object.assign(new Error("fechada"), { code: "42501" });
        insId = i.id; criancaId = i.crianca_id;
        await tx`update pessoa set nome = ${d.nome}, data_nascimento = ${d.nascimento}, sexo = ${d.sexo} where id = ${criancaId}`;
      } else if (reaproveitar) {
        const [r] = await tx`select lider_reaproveitar(${reaproveitar}, ${d.nascimento}, ${d.sexo}) as id`;
        insId = r.id; criancaId = reaproveitar;
      } else {
        const [pes] = await tx`insert into pessoa (nome, data_nascimento, sexo) values (${d.nome}, ${d.nascimento}, ${d.sexo}) returning id`;
        criancaId = pes.id;
        await tx`insert into crianca (pessoa_id) values (${criancaId})`;
        const [i] = await tx`insert into inscricao (edicao_id, grupo_edicao_id, crianca_id)
          values (${celula.edicao_id}, ${celula.id}, ${criancaId}) returning id`;
        insId = i.id;
      }
      await tx`update inscricao set tamanho_camiseta = ${d.camiseta} where id = ${insId}`;

      // Responsável legal principal: atualiza o que já existe ou cria um novo.
      const [rl] = await tx`select id, responsavel_id from responsavel_legal where crianca_id = ${criancaId} order by principal desc limit 1`;
      let respId: string;
      if (rl) {
        respId = rl.responsavel_id;
        await tx`update pessoa set nome = ${d.responsavel}, telefone = ${d.telefone} where id = ${respId}`;
        await tx`update responsavel_legal set parentesco = ${d.parentesco}, principal = true where id = ${rl.id}`;
      } else {
        const [r] = await tx`insert into pessoa (nome, telefone) values (${d.responsavel}, ${d.telefone}) returning id`;
        respId = r.id;
        await tx`insert into responsavel_legal (crianca_id, responsavel_id, parentesco, principal)
          values (${criancaId}, ${respId}, ${d.parentesco}, true)`;
      }

      // Autorizações: com a ficha assinada em mãos, participação e transporte; uso de imagem conforme marcado.
      if (fichaAssinada) {
        for (const [tipo, concedida] of [["participacao", true], ["transporte", true], ["uso_imagem", usoImagem]] as const) {
          await tx`insert into autorizacao (inscricao_id, tipo, concedida, responsavel_id, forma, assinada_em)
            values (${insId}, ${tipo}, ${concedida}, ${respId}, 'papel', current_date)
            on conflict (inscricao_id, tipo) do update set concedida = excluded.concedida, responsavel_id = excluded.responsavel_id`;
        }
      } else {
        await tx`delete from autorizacao where inscricao_id = ${insId} and conferida_em is null`;
      }

      if (d.apoio) {
        await tx`insert into crianca_dados_sensiveis (pessoa_id, necessidade_apoio) values (${criancaId}, ${d.apoio})
          on conflict (pessoa_id) do update set necessidade_apoio = excluded.necessidade_apoio, atualizado_em = now()`;
      } else {
        await tx`delete from crianca_dados_sensiveis where pessoa_id = ${criancaId}`;
      }
    });
  } catch (e) {
    const msg = traduzir(e);
    if (msg) return { erro: msg, valores: valoresDe(form) };
    throw e;
  }
  revalidatePath("/dash-l");
  redirect("/dash-l?ok=crianca");
}

export async function removerCrianca(form: FormData) {
  const sessao = await exigir("lider");
  const id = so(form.get("inscricao_id"));
  if (!/^\d+$/.test(id)) return;
  try {
    // Apaga também o cadastro da criança (e do responsável) quando ele só existia por esta inscrição.
    await comAcesso(identidade(sessao), (tx) => tx`select lider_remover(${id})`);
  } catch (e) {
    if (!traduzir(e)) throw e;
    redirect("/dash-l");
  }
  revalidatePath("/dash-l");
  redirect("/dash-l?ok=removida");
}

const Celula = z.object({
  ponto: z.string().max(20),
  sugerido: z.string().max(200),
  criancas: z.coerce.number().int().min(0).max(300),
  adultos: z.coerce.number().int().min(0).max(50),
});

export async function salvarCelula(_: RetornoForm, form: FormData): Promise<RetornoForm> {
  const sessao = await exigir("lider");
  const p = Celula.safeParse({ ponto: so(form.get("ponto")), sugerido: so(form.get("sugerido")),
    criancas: so(form.get("criancas")) || "0", adultos: so(form.get("adultos")) || "0" });
  if (!p.success) return { erro: "Confira os números informados.", valores: valoresDe(form) };
  const d = p.data;
  const pontoId = /^\d+$/.test(d.ponto) ? d.ponto : null;
  if (!pontoId && d.sugerido.length < 5) return { erro: "Escolha um ponto de embarque ou descreva onde o ônibus deve parar.", campos: { sugerido: "Descreva o local." }, valores: valoresDe(form) };
  try {
    const r = await comAcesso(identidade(sessao), (tx) => tx`
      update grupo_edicao set ponto_embarque_id = ${pontoId}, ponto_embarque_sugerido = ${pontoId ? null : d.sugerido},
             criancas_estimadas = ${d.criancas}, adultos_estimados = ${d.adultos}
       where id = ctx_grupo_edicao_id()`);
    if (r.count === 0) return { erro: "O prazo terminou ou a célula já foi enviada. Fale com a equipe do Instituto SOW." };
  } catch (e) {
    const msg = traduzir(e);
    if (msg) return { erro: msg };
    throw e;
  }
  revalidatePath("/dash-l");
  redirect("/dash-l?ok=celula");
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- assinatura exigida pelo useActionState
export async function enviarCelula(_estado: RetornoForm): Promise<RetornoForm> {
  const sessao = await exigir("lider");
  try {
    const erro = await comAcesso(identidade(sessao), async (tx) => {
      const c = await minhaCelula(tx);
      if (!c?.aberta) return "O prazo terminou ou a célula já foi enviada.";
      if (!c.ponto_embarque_id && !c.ponto_embarque_sugerido) return "Antes de enviar, informe o ponto de embarque da célula.";
      const [{ n }] = await tx`select count(*)::int as n from inscricao where grupo_edicao_id = ${c.id}`;
      if (n === 0) return "Cadastre pelo menos uma criança antes de enviar.";
      await tx`update grupo_edicao set status = 'enviado' where id = ${c.id}`;
      return null;
    });
    if (erro) return { erro };
  } catch (e) {
    const msg = traduzir(e);
    if (msg) return { erro: msg };
    throw e;
  }
  revalidatePath("/dash-l");
  redirect("/dash-l?ok=enviado");
}
