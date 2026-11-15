import { afterEach, describe, expect, it, vi } from "vitest";
import { isDemoMode, isLockedDeployment, userIdForEmail } from "./env";

const LOGIN = {
  AUTH_SECRET: "x",
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
  ALLOWED_USER_EMAIL_1: "a@exemplo.com",
  ALLOWED_USER_EMAIL_2: "b@exemplo.com",
};

function setEnv(vars: Record<string, string>) {
  for (const k of [...Object.keys(LOGIN), "VERCEL"]) vi.stubEnv(k, "");
  for (const [k, val] of Object.entries(vars)) vi.stubEnv(k, val);
}

afterEach(() => vi.unstubAllEnvs());

describe("app trancado para quem não é do casal", () => {
  it("no PC, sem login configurado, abre o modo demo", () => {
    setEnv({});
    expect(isDemoMode()).toBe(true);
    expect(isLockedDeployment()).toBe(false);
  });

  it("publicado na Vercel sem login configurado fica trancado, nunca em modo demo", () => {
    setEnv({ VERCEL: "1" });
    expect(isDemoMode()).toBe(false);
    expect(isLockedDeployment()).toBe(true);
  });

  it("publicado sem a lista de e-mails também fica trancado", () => {
    const { ALLOWED_USER_EMAIL_1: _a, ALLOWED_USER_EMAIL_2: _b, ...rest } = LOGIN;
    setEnv({ ...rest, VERCEL: "1" });
    expect(isLockedDeployment()).toBe(true);
  });

  it("publicado com login configurado: só os dois e-mails entram", () => {
    setEnv({ ...LOGIN, VERCEL: "1" });
    expect(isLockedDeployment()).toBe(false);
    expect(isDemoMode()).toBe(false);
    expect(userIdForEmail("A@Exemplo.com")).toBe("USER_A");
    expect(userIdForEmail("b@exemplo.com")).toBe("USER_B");
    expect(userIdForEmail("intruso@gmail.com")).toBeNull();
  });
});
