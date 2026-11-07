import "server-only";
import type { HouseholdConfig } from "../domain/types";
import { mapAccount, mapInvestment, type WealthSnapshot } from "../domain/wealth";
import { getAllAccounts, getInvestments, getItem, PluggyError } from "./pluggy-client";

/**
 * Aba Ações: as ações/FIIs/ETFs de todas as conexões Open Finance e o limite dos cartões.
 * Só leitura e só na hora (nada é gravado no Drive). Contas e outros investimentos ficam de fora
 * (Bruno, 2026-11-07: os saldos do banco não batiam; a aba é só de ações e mercado).
 */
export async function fetchWealth(cfg: HouseholdConfig): Promise<WealthSnapshot> {
  const snap: WealthSnapshot = { fetchedAt: new Date().toISOString(), demo: false, institutions: [], items: [], cards: [] };
  const seen = new Set<string>();
  /** Conexões que trouxeram alguma coisa (uma reconexão duplicada fica vazia e sai da lista). */
  const used = new Set<string>();
  const results = await Promise.all(
    (cfg.pluggyItems ?? []).map(async (link) => {
      try {
        const [item, accounts, investments] = await Promise.all([getItem(link.itemId), getAllAccounts(link.itemId), getInvestments(link.itemId)]);
        return { link, item, accounts, investments };
      } catch (e) {
        return { link, error: e instanceof PluggyError ? e.message : "erro inesperado" };
      }
    }),
  );
  for (const r of results) {
    const name = r.item?.connector?.name?.trim() || "Banco";
    snap.institutions.push({
      itemId: r.link.itemId,
      owner: r.link.owner,
      name,
      color: r.item?.connector?.primaryColor ? `#${r.item.connector.primaryColor.replace(/^#/, "")}` : undefined,
      updatedAt: r.item?.lastUpdatedAt ?? undefined,
      error: "error" in r ? r.error : undefined,
    });
    if (!("accounts" in r)) continue;
    const ctx = { itemId: r.link.itemId, owner: r.link.owner, institution: name };
    // A mesma conta conectada duas vezes (ex.: PicPay reconectado): conta uma vez só.
    for (const acc of r.accounts ?? []) {
      if (seen.has(`a:${acc.id}`)) continue;
      seen.add(`a:${acc.id}`);
      const m = mapAccount(acc, ctx);
      // Só o limite dos cartões; contas e poupança não entram na aba.
      if (m.card) {
        used.add(r.link.itemId);
        snap.cards.push(m.card);
      }
    }
    for (const inv of r.investments ?? []) {
      if (seen.has(`i:${inv.id}`)) continue;
      seen.add(`i:${inv.id}`);
      const item = mapInvestment(inv, ctx);
      if (item && item.group === "ACOES") {
        used.add(r.link.itemId);
        snap.items.push(item);
      }
    }
  }
  // Conexão duplicada sem nada novo: some da lista de bancos.
  snap.institutions = snap.institutions.filter(
    (i) => i.error || used.has(i.itemId) || !snap.institutions.some((o) => o !== i && o.name === i.name && used.has(o.itemId)),
  );
  return snap;
}
