import { NextResponse } from "next/server";
import { demoMarket } from "@/lib/domain/market-demo";
import { demoWealth, type StockCostsFile } from "@/lib/domain/wealth";
import { fetchMarket } from "@/lib/integrations/market";
import { fetchWealth } from "@/lib/integrations/pluggy-wealth";
import { getDatabase } from "@/lib/server/database";
import { isPluggyConfigured } from "@/lib/server/env";
import { handle } from "@/lib/server/http";
import { requireViewer } from "@/lib/server/session";
import { vaultStatus } from "@/lib/server/vault-http";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Ações da carteira + mercado (só com a aba destrancada). Busca na hora; nada é gravado. */
export async function GET() {
  const viewer = await requireViewer().catch(() => null);
  if (!viewer) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const { status } = await vaultStatus(viewer);
  if (!status.unlockedUntil) return NextResponse.json({ error: "Aba trancada", code: "LOCKED", status }, { status: 403 });
  return handle(async () => {
    const db = await getDatabase();
    const costs = (await db.getStockCosts<StockCostsFile>()).data?.costs ?? {};
    if (!isPluggyConfigured()) {
      const portfolio = demoWealth();
      return { ...portfolio, market: demoMarket(), costs };
    }
    const cfg = (await db.getConfig()).data;
    const portfolio = await fetchWealth(cfg);
    const market = await fetchMarket(portfolio.items.map((i) => i.ticker ?? i.name));
    return { ...portfolio, market, costs };
  });
}
