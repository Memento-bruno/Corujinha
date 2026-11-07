import "server-only";
import { cookies } from "next/headers";
import type { Viewer } from "./session";
import { getDatabase } from "./database";
import { canReset, checkUnlockToken, COOKIE, lockedUntil, readVault, type VaultFile } from "./vault";

export interface VaultStatus {
  /** Já existe senha? Sem ela, a primeira pessoa que abrir a aba cria. */
  hasPassword: boolean;
  /** A aba está destrancada neste aparelho? Até quando (ISO). */
  unlockedUntil: string | null;
  /** Travada por erros seguidos até (ISO). */
  lockedUntil: string | null;
  /** Pode criar uma senha nova sem saber a antiga (acabou de entrar com o Google). */
  canReset: boolean;
  setBy?: VaultFile["setBy"];
}

export async function vaultStatus(viewer: Viewer): Promise<{ status: VaultStatus; vault: VaultFile | null }> {
  const db = await getDatabase();
  const { data: vault } = await readVault(db);
  const jar = await cookies();
  const exp = vault ? checkUnlockToken(jar.get(COOKIE)?.value, viewer.userId, vault.passwordHash) : null;
  return {
    vault,
    status: {
      hasPassword: Boolean(vault),
      unlockedUntil: exp ? new Date(exp).toISOString() : null,
      lockedUntil: lockedUntil(vault),
      canReset: canReset(viewer.signedInAt),
      setBy: vault?.setBy,
    },
  };
}
