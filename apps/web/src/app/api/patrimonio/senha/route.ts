import { cookies } from "next/headers";
import { z } from "zod";
import { getDatabase } from "@/lib/server/database";
import { BadRequestError, handle } from "@/lib/server/http";
import { requireViewer } from "@/lib/server/session";
import { canReset, COOKIE, cookieOptions, hashPassword, lockedUntil, unlockToken, updateVault, validatePassword, verifyPassword, type VaultFile } from "@/lib/server/vault";
import { vaultStatus } from "@/lib/server/vault-http";

export const dynamic = "force-dynamic";

/**
 * Cria ou troca a senha da aba Saldos.
 * - Sem senha ainda: qualquer um dos dois cria.
 * - Já existe: precisa da senha atual, OU de ter acabado de entrar com o Google ("esqueci a senha").
 * Trocar a senha derruba a aba destrancada nos outros aparelhos.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const viewer = await requireViewer();
    const body = z.object({ password: z.string().max(64), current: z.string().max(64).optional() }).parse(await req.json());
    validatePassword(body.password);
    const db = await getDatabase();
    const cur = (await vaultStatus(viewer)).vault;
    if (cur) {
      const until = lockedUntil(cur);
      if (until) throw new BadRequestError("A aba está travada por tentativas erradas. Espere alguns minutos.");
      const knowsCurrent = body.current ? verifyPassword(body.current, cur.passwordHash) : false;
      if (!knowsCurrent && !canReset(viewer.signedInAt)) {
        throw new BadRequestError(body.current ? "A senha atual não confere." : "Para trocar a senha sem saber a atual, saia e entre de novo com o Google.");
      }
    }
    const next: VaultFile = { schemaVersion: 1, passwordHash: hashPassword(body.password), setBy: viewer.userId, setAt: new Date().toISOString(), failed: 0 };
    await updateVault(db, () => next);
    const token = unlockToken(viewer.userId, next.passwordHash);
    (await cookies()).set(COOKIE, token.value, cookieOptions(token.expiresAt));
    return (await vaultStatus(viewer)).status;
  });
}
