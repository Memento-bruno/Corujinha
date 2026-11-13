import "server-only";
import type { MarketSnapshot, Quote } from "../domain/market";
import { BrapiError, getIbov, getQuotes, isBrapiConfigured, listTop } from "./brapi";

/**
 * Quantos papéis da bolsa observamos para tendências, altas/baixas e os filtros.
 * 80 maiores por valor de mercado = 4 chamadas de cotação a cada 15 minutos (cache), para caber no plano da brapi.
 */
const UNIVERSE = 80;

/**
 * Mercado: Ibovespa, cotações dos papéis da carteira e das maiores empresas da bolsa.
 * Só leitura; nada é gravado. Sem BRAPI_TOKEN, devolve "não configurado" e a aba mostra só a carteira.
 */
export async function fetchMarket(heldTickers: string[]): Promise<MarketSnapshot> {
  const snap: MarketSnapshot = { fetchedAt: new Date().toISOString(), configured: isBrapiConfigured(), held: [], universe: [] };
  if (!snap.configured) return snap;
  try {
    const [ibov, top] = await Promise.all([getIbov(), listTop(UNIVERSE)]);
    if (ibov) snap.ibov = { name: "Ibovespa", ...ibov };
    const meta = new Map(top.map((t) => [t.stock.toUpperCase(), { sector: t.sector, type: t.type }]));
    const universeTickers = top.map((t) => t.stock.toUpperCase());
    const held = [...new Set(heldTickers.map((t) => t.toUpperCase()))];
    const all = [...new Set([...universeTickers, ...held])];
    const quotes = await getQuotes(all, meta);
    const byTicker = new Map<string, Quote>(quotes.map((q) => [q.ticker, q]));
    snap.universe = universeTickers.map((t) => byTicker.get(t)).filter((q): q is Quote => Boolean(q));
    snap.held = held.map((t) => byTicker.get(t)).filter((q): q is Quote => Boolean(q));
  } catch (e) {
    snap.error = e instanceof BrapiError ? e.message : "Não consegui buscar as cotações agora.";
  }
  return snap;
}
