import "server-only";
import { createHash, createHmac, hkdfSync, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { UserId } from "../domain/types";
import { ConflictError } from "./blob-store";
import type { DriveDatabaseService } from "./database";
import { env, isDemoMode } from "./env";
import { BadRequestError } from "./errors";

/**
 * Senha da aba Saldos (saldos, investimentos e cofrinhos).
 *
 * - Uma senha só para o casal, criada por quem abrir a aba primeiro.
 * - Guardamos só o hash (scrypt com sal aleatório), num arquivo próprio do Drive, criptografado
 *   como os outros. Ele nunca vai para o navegador e fica fora das cópias de segurança.
 * - Senha certa: o servidor devolve um cookie assinado (httpOnly, só para /api/patrimonio) que vale
 *   10 minutos. Trocar a senha invalida os cookies antigos.
 * - 5 erros seguidos travam a aba por 15 minutos (o contador fica no Drive: vale para todos os
 *   servidores da Vercel ao mesmo tempo).
 */

export interface VaultFile {
  schemaVersion: 1;
  /** "scrypt$N$r$p$sal$hash" (base64). */
  passwordHash: string;
  setBy: UserId;
  setAt: string;
  failed: number;
  lockedUntil?: string;
}

export const COOKIE = "corujinha_cofre";
export const COOKIE_PATH = "/api/patrimonio";
export const UNLOCK_MINUTES = 10;
export const MAX_FAILS = 5;
export const LOCK_MINUTES = 15;
/** "Esqueci a senha": vale até 10 minutos depois de entrar de novo com o Google. */
export const RESET_WINDOW_S = 10 * 60;

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function validatePassword(pw: string) {
  if (pw.length < 4) throw new BadRequestError("A senha precisa ter pelo menos 4 caracteres.");
  if (pw.length > 64) throw new BadRequestError("A senha pode ter no máximo 64 caracteres.");
}

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pw.normalize("NFC"), salt, 32, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [alg, n, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const got = scryptSync(pw.normalize("NFC"), Buffer.from(salt, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: 64 * 1024 * 1024,
  });
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** Impressão digital do hash: muda quando a senha muda (e derruba os cookies antigos). */
function fingerprint(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

function signingKey(): Buffer {
  const base = env.authSecret ?? env.encryptionSecret ?? (isDemoMode() ? "corujinha-demo-cofre" : undefined);
  if (!base) throw new Error("Configure AUTH_SECRET para usar a aba Saldos.");
  return Buffer.from(hkdfSync("sha256", base, "corujinha-cofre", "cookie-v1", 32));
}

function sign(payload: string): string {
  return createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

/** Valor do cookie de "aba destrancada" para esta pessoa e esta senha. */
export function unlockToken(userId: UserId, passwordHash: string, now = Date.now()): { value: string; expiresAt: number } {
  const expiresAt = now + UNLOCK_MINUTES * 60_000;
  const payload = `${userId}.${expiresAt}.${fingerprint(passwordHash)}`;
  return { value: `${payload}.${sign(payload)}`, expiresAt };
}

/** Confere o cookie: mesma pessoa, dentro do prazo, mesma senha e assinatura válida. Devolve quando vence. */
export function checkUnlockToken(value: string | undefined, userId: UserId, passwordHash: string, now = Date.now()): number | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  const [u, exp, fp, sig] = parts;
  const expected = sign(`${u}.${exp}.${fp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (u !== userId || fp !== fingerprint(passwordHash)) return null;
  const expiresAt = Number(exp);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return null;
  return expiresAt;
}

export function cookieOptions(expiresAt: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: COOKIE_PATH,
    expires: new Date(expiresAt),
  };
}

export async function readVault(db: DriveDatabaseService) {
  return db.getVault<VaultFile>();
}

/** Aplica `fn` na versão mais nova do arquivo da senha (relê se outro servidor gravou antes). */
export async function updateVault(db: DriveDatabaseService, fn: (v: VaultFile | null) => VaultFile | null): Promise<VaultFile | null> {
  for (let attempt = 0; ; attempt++) {
    const cur = await readVault(db);
    const next = fn(cur.data);
    if (!next) return cur.data;
    try {
      await db.saveVault(next, cur.etag);
      return next;
    } catch (e) {
      if (!(e instanceof ConflictError) || attempt >= 2) throw e;
    }
  }
}

export function lockedUntil(v: VaultFile | null, now = Date.now()): string | null {
  return v?.lockedUntil && Date.parse(v.lockedUntil) > now ? v.lockedUntil : null;
}

/** Resultado de uma tentativa de senha: atualiza o contador de erros e a trava. */
export function afterAttempt(v: VaultFile, ok: boolean, now = Date.now()): VaultFile {
  if (ok) return { ...v, failed: 0, lockedUntil: undefined };
  const failed = (v.failed ?? 0) + 1;
  if (failed >= MAX_FAILS) return { ...v, failed: 0, lockedUntil: new Date(now + LOCK_MINUTES * 60_000).toISOString() };
  return { ...v, failed };
}

/** Pode criar uma senha nova sem saber a antiga? Só logo depois de entrar de novo com o Google. */
export function canReset(signedInAt: number | undefined, now = Date.now(), demo = isDemoMode()): boolean {
  if (demo) return true;
  return typeof signedInAt === "number" && now / 1000 - signedInAt <= RESET_WINDOW_S;
}
