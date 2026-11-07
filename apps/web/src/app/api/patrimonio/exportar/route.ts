import { NextResponse } from "next/server";
import { monthOf } from "@/lib/domain/months";
import { fetchWealth } from "@/lib/integrations/pluggy-wealth";
import { getAllAccounts, getInvestments, getItem, PluggyError } from "@/lib/integrations/pluggy-client";
import { getDatabase } from "@/lib/server/database";
import { isPluggyConfigured } from "@/lib/server/env";
import { getViewer } from "@/lib/server/session";
import { vaultStatus } from "@/lib/server/vault-http";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Baixa, como arquivo, o que o banco mandou para a aba Saldos (contas e investimentos, do jeito que
 * vieram) e o que o app mostrou a partir disso, para conferir os valores. Só com a aba destrancada.
 * Não inclui chaves nem tokens.
 */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return new NextResponse("Não autorizado", { status: 401 });
  const { status } = await vaultStatus(viewer);
  if (!status.unlockedUntil) return new NextResponse("Aba trancada", { status: 403 });
  if (!isPluggyConfigured()) return new NextResponse("Open Finance não configurado", { status: 400 });
  const cfg = (await (await getDatabase()).getConfig()).data;
  const items = [];
  for (const link of cfg.pluggyItems ?? []) {
    try {
      const [item, accounts, investments] = await Promise.all([getItem(link.itemId), getAllAccounts(link.itemId), getInvestments(link.itemId)]);
      items.push({ owner: link.owner, bank: item.connector?.name ?? null, status: item.status ?? null, lastUpdatedAt: item.lastUpdatedAt ?? null, accounts, investments });
    } catch (e) {
      items.push({ owner: link.owner, error: e instanceof PluggyError ? e.message : "erro inesperado" });
    }
  }
  const shown = await fetchWealth(cfg);
  const body = JSON.stringify({ exportedAt: new Date().toISOString(), banco: items, app: shown }, null, 1);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="corujinha-saldos-${monthOf(new Date())}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
