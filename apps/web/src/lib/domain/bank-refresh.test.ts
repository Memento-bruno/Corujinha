import { describe, expect, it } from "vitest";
import { AUTO_BANK_SYNC_EVERY_MS, isBankSyncDue } from "./bank-refresh";

const now = Date.parse("2026-11-07T18:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();

describe("isBankSyncDue", () => {
  it("busca quando nunca sincronizou ou a data está estragada", () => {
    expect(isBankSyncDue(undefined, now)).toBe(true);
    expect(isBankSyncDue("", now)).toBe(true);
    expect(isBankSyncDue("ontem", now)).toBe(true);
  });
  it("não busca de novo antes do intervalo", () => {
    expect(isBankSyncDue(ago(60_000), now)).toBe(false);
    expect(isBankSyncDue(ago(AUTO_BANK_SYNC_EVERY_MS - 1), now)).toBe(false);
  });
  it("busca depois do intervalo", () => {
    expect(isBankSyncDue(ago(AUTO_BANK_SYNC_EVERY_MS), now)).toBe(true);
    expect(isBankSyncDue(ago(3 * 86_400_000), now)).toBe(true);
  });
  it("relógio adiantado: pouco no futuro é recente, muito no futuro não trava", () => {
    expect(isBankSyncDue(ago(-60_000), now)).toBe(false);
    expect(isBankSyncDue(ago(-2 * AUTO_BANK_SYNC_EVERY_MS), now)).toBe(true);
  });
});
