import { describe, expect, it } from "vitest";
import { afterAttempt, canReset, checkUnlockToken, hashPassword, lockedUntil, MAX_FAILS, unlockToken, verifyPassword, type VaultFile } from "./vault";

process.env.AUTH_SECRET ??= "teste-teste-teste-teste-teste-teste";

const base: VaultFile = { schemaVersion: 1, passwordHash: hashPassword("1234"), setBy: "USER_A", setAt: "2026-11-07T00:00:00Z", failed: 0 };

describe("senha da aba Saldos", () => {
  it("confere a senha e recusa as outras (hash com sal, nunca a senha)", () => {
    expect(base.passwordHash.startsWith("scrypt$")).toBe(true);
    expect(base.passwordHash).not.toContain("1234");
    expect(verifyPassword("1234", base.passwordHash)).toBe(true);
    expect(verifyPassword("1235", base.passwordHash)).toBe(false);
    expect(hashPassword("1234")).not.toBe(base.passwordHash);
  });

  it("cookie vale para a pessoa, dentro do prazo e enquanto a senha for a mesma", () => {
    const now = Date.parse("2026-11-07T12:00:00Z");
    const t = unlockToken("USER_A", base.passwordHash, now);
    expect(checkUnlockToken(t.value, "USER_A", base.passwordHash, now + 60_000)).toBe(t.expiresAt);
    expect(checkUnlockToken(t.value, "USER_B", base.passwordHash, now)).toBeNull();
    expect(checkUnlockToken(t.value, "USER_A", base.passwordHash, now + 11 * 60_000)).toBeNull();
    expect(checkUnlockToken(t.value, "USER_A", hashPassword("outra"), now)).toBeNull();
    expect(checkUnlockToken(t.value.slice(0, -2) + "xx", "USER_A", base.passwordHash, now)).toBeNull();
    expect(checkUnlockToken(undefined, "USER_A", base.passwordHash, now)).toBeNull();
  });

  it("trava depois de 5 erros seguidos e zera ao acertar", () => {
    const now = Date.parse("2026-11-07T12:00:00Z");
    let v = base;
    for (let i = 0; i < MAX_FAILS - 1; i++) v = afterAttempt(v, false, now);
    expect(v.failed).toBe(MAX_FAILS - 1);
    expect(lockedUntil(v, now)).toBeNull();
    v = afterAttempt(v, false, now);
    expect(lockedUntil(v, now)).toBe(new Date(now + 15 * 60_000).toISOString());
    expect(lockedUntil(v, now + 16 * 60_000)).toBeNull();
    expect(afterAttempt({ ...base, failed: 3 }, true, now)).toMatchObject({ failed: 0, lockedUntil: undefined });
  });

  it("'esqueci a senha' só logo depois de entrar com o Google", () => {
    const now = Date.parse("2026-11-07T12:00:00Z");
    expect(canReset(now / 1000 - 60, now, false)).toBe(true);
    expect(canReset(now / 1000 - 11 * 60, now, false)).toBe(false);
    expect(canReset(undefined, now, false)).toBe(false);
    expect(canReset(undefined, now, true)).toBe(true);
  });
});
