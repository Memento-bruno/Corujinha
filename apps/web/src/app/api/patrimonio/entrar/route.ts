import { cookies } from "next/headers";
import { z } from "zod";
import { getDatabase } from "@/lib/server/database";
import { BadRequestError, handle } from "@/lib/server/http";
import { requireViewer } from "@/lib/server/session";
import { afterAttempt, COOKIE, cookieOptions, lockedUntil, LOCK_MINUTES, MAX_FAILS, unlockToken, updateVault, verifyPassword } from "@/lib/server/vault";
import { vaultStatus } from "@/lib/server/vault-http";

export const dynamic = "force-dynamic";

/** Entra na aba Saldos com a senha. Certa: cookie de 10 minutos. Errada 5 vezes: trava 15 minutos. */
export async function POST(req: Request) {
  return handle(async () => {
    const viewer = await requireViewer();
    const { password } = z.object({ password: z.string().min(1).max(64) }).parse(await req.json());
    const db = await getDatabase();
    const cur = (await vaultStatus(viewer)).vault;
    if (!cur) throw new BadRequestError("Ainda não existe senha. Crie uma primeiro.");
    const until = lockedUntil(cur);
    if (until) throw new BadRequestError(`Muitas tentativas erradas. Tente de novo em ${minutesLeft(until)} min.`);
    const ok = verifyPassword(password, cur.passwordHash);
    const next = await updateVault(db, (v) => (v ? afterAttempt(v, ok) : v));
    if (!ok) {
      const lockedNow = lockedUntil(next);
      if (lockedNow) throw new BadRequestError(`Senha errada ${MAX_FAILS} vezes. A aba ficou travada por ${LOCK_MINUTES} minutos.`);
      const left = MAX_FAILS - (next?.failed ?? 0);
      throw new BadRequestError(`Senha errada. ${left === 1 ? "Última tentativa" : `Mais ${left} tentativas`} antes de travar.`);
    }
    const token = unlockToken(viewer.userId, cur.passwordHash);
    (await cookies()).set(COOKIE, token.value, cookieOptions(token.expiresAt));
    return (await vaultStatus(viewer)).status;
  });
}

function minutesLeft(iso: string): number {
  return Math.max(1, Math.ceil((Date.parse(iso) - Date.now()) / 60_000));
}
