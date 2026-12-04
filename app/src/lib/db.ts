import "server-only";
import postgres from "postgres";

const g = globalThis as unknown as { __sowSql?: postgres.Sql };

export const sql: postgres.Sql =
  g.__sowSql ??
  (g.__sowSql = postgres(process.env.DATABASE_URL!, { max: 10, idle_timeout: 30, onnotice: () => {} }));

export type Identidade = { usuarioId?: string; acessoId?: string };
export type Tx = postgres.TransactionSql;

/**
 * Toda leitura e gravação de dados passa por aqui: abre uma transação e informa ao banco
 * quem está acessando. As regras de acesso (RLS) decidem o que essa identidade enxerga.
 */
export function comAcesso<T>(ident: Identidade, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx`select set_config('app.usuario_id', ${ident.usuarioId ?? ""}, true),
                    set_config('app.acesso_id', ${ident.acessoId ?? ""}, true)`;
    return fn(tx);
  }) as Promise<T>;
}
