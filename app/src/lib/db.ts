import "server-only";
import postgres from "postgres";

const g = globalThis as unknown as { __sowSql?: postgres.Sql };

export const sql: postgres.Sql =
  g.__sowSql ??
  (g.__sowSql = postgres(process.env.DATABASE_URL!, { max: 10, idle_timeout: 30, onnotice: () => {} }));

export type Identidade = {
  usuarioId?: string; acessoId?: string;
  /** "Mudar tipo": master que está visualizando e a célula escolhida para a visão de líder. */
  visaoUsuarioId?: string; visaoGrupoEdicaoId?: string;
  /** Transação que não grava nada (usada em "Mudar tipo"). */
  somenteLeitura?: boolean;
};
export type Tx = postgres.TransactionSql;

/** Mensagem para quem tenta gravar em "Mudar tipo" (o banco recusa com o código 25006). */
export const SO_VISUALIZACAO = "Esta é só uma visualização de outro perfil: nada pode ser alterado aqui.";

/**
 * Toda leitura e gravação de dados passa por aqui: abre uma transação e informa ao banco
 * quem está acessando. As regras de acesso (RLS) decidem o que essa identidade enxerga.
 */
export function comAcesso<T>(ident: Identidade, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return sql.begin(ident.somenteLeitura ? "read only" : "read write", async (tx) => {
    await tx`select set_config('app.usuario_id', ${ident.usuarioId ?? ""}, true),
                    set_config('app.acesso_id', ${ident.acessoId ?? ""}, true),
                    set_config('app.visao_usuario_id', ${ident.visaoUsuarioId ?? ""}, true),
                    set_config('app.visao_grupo_edicao_id', ${ident.visaoGrupoEdicaoId ?? ""}, true)`;
    return fn(tx);
  }) as Promise<T>;
}
