import "server-only";
import * as OTPAuth from "otpauth";

export const COOKIE_2FA = "sow_2fa";
export const EMISSOR = "Instituto SOW";

export function totp(segredoBase32: string, login: string) {
  return new OTPAuth.TOTP({
    issuer: EMISSOR, label: login, algorithm: "SHA1", digits: 6, period: 30,
    secret: OTPAuth.Secret.fromBase32(segredoBase32),
  });
}

export const novoSegredo = () => new OTPAuth.Secret({ size: 20 }).base32;
