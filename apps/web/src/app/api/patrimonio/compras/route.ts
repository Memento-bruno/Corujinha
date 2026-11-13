import { z } from "zod";
import type { StockCostsFile } from "@/lib/domain/wealth";
import { ConflictError } from "@/lib/server/blob-store";
import { getDatabase } from "@/lib/server/database";
import { handle } from "@/lib/server/http";
import { requireViewer, UnauthorizedError } from "@/lib/server/session";
import { vaultStatus } from "@/lib/server/vault-http";

export const dynamic = "force-dynamic";

const body = z.object({
  ticker: z.string().trim().min(2).max(12).transform((t) => t.toUpperCase()),
  owner: z.enum(["USER_A", "USER_B"]),
  /** Preço médio pago por papel, em centavos. null apaga. */
  avgPrice: z.number().int().min(1).max(100_000_000).nullable(),
});

/** Cadastra (ou apaga) o preço médio de compra de uma ação para uma pessoa. Só com a aba Ações destrancada. */
export async function PUT(req: Request) {
  return handle(async () => {
    const viewer = await requireViewer();
    if (!(await vaultStatus(viewer)).status.unlockedUntil) throw new UnauthorizedError();
    const { ticker, owner, avgPrice } = body.parse(await req.json());
    const db = await getDatabase();
    for (let attempt = 0; ; attempt++) {
      const cur = await db.getStockCosts<StockCostsFile>();
      const costs = structuredClone(cur.data?.costs ?? {});
      if (avgPrice === null) {
        if (costs[ticker]) delete costs[ticker][owner];
        if (costs[ticker] && Object.keys(costs[ticker]).length === 0) delete costs[ticker];
      } else {
        costs[ticker] = { ...costs[ticker], [owner]: { avgPrice, updatedAt: new Date().toISOString() } };
      }
      const next: StockCostsFile = { schemaVersion: 1, costs, updatedAt: new Date().toISOString() };
      try {
        await db.saveStockCosts(next, cur.etag);
        return { costs };
      } catch (e) {
        if (!(e instanceof ConflictError) || attempt >= 2) throw e;
      }
    }
  });
}
