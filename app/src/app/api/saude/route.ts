import { sql } from "@/lib/db";

// Teste de saúde do container: responde 200 só se o banco também responder.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await sql`select 1`;
    return new Response("ok", { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response("banco indisponível", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
