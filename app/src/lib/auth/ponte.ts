import "server-only";
import crypto from "node:crypto";

/**
 * Passe de entrada do sistema principal para o ambiente de demonstração.
 * O login vai cifrado e autenticado (AES-256-GCM) com um segredo que só os dois servidores conhecem,
 * vale por 60 segundos e só pode ser usado uma vez (o ambiente de demonstração guarda o número de uso).
 */
const VALIDADE_MS = 60_000;

function chave(): Buffer | null {
  const s = process.env.SOW_PONTE_SEGREDO;
  if (!s || s.length < 32) return null;
  return crypto.createHash("sha256").update(s).digest();
}

/** Endereço de entrada no ambiente de demonstração, ou null se ele não estiver configurado. */
export function urlPonte(login: string): string | null {
  const k = chave();
  const destino = process.env.SOW_DEMO_URL;
  if (!k || !destino) return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", k, iv);
  const dados = JSON.stringify({ l: login, e: Date.now() + VALIDADE_MS, n: crypto.randomBytes(16).toString("base64url") });
  const cifrado = Buffer.concat([c.update(dados, "utf8"), c.final()]);
  const passe = Buffer.concat([iv, c.getAuthTag(), cifrado]).toString("base64url");
  return `${destino.replace(/\/$/, "")}/entrar/ponte?p=${passe}`;
}

/** Abre o passe. Devolve null se for inválido, adulterado ou vencido. */
export function abrirPasse(passe: string): { login: string; nonce: string } | null {
  const k = chave();
  if (!k || !/^[\w-]{40,600}$/.test(passe)) return null;
  try {
    const b = Buffer.from(passe, "base64url");
    const d = crypto.createDecipheriv("aes-256-gcm", k, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    const texto = Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
    const { l, e, n } = JSON.parse(texto) as { l: unknown; e: unknown; n: unknown };
    if (typeof l !== "string" || typeof n !== "string" || typeof e !== "number" || e < Date.now()) return null;
    return { login: l, nonce: n };
  } catch {
    return null;
  }
}
