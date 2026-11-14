import "server-only";
import { changeSince, todayBR, type DatedClose, type Quote } from "../domain/market";
import { env } from "../server/env";

/**
 * Cliente SOMENTE LEITURA da brapi.dev (cotações da B3). Só GETs públicos de cotação;
 * o token nunca sai do servidor. As respostas ficam em cache por 15 minutos no servidor,
 * para a aba não gastar o limite do plano gratuito a cada abertura.
 */
const BASE = "https://brapi.dev/api";
const TTL_MS = 15 * 60_000;
const cache = new Map<string, { at: number; value: unknown }>();

export class BrapiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "BrapiError";
  }
}

export function isBrapiConfigured(): boolean {
  return Boolean(env.brapiToken);
}

async function get<T>(path: string, params: Record<string, string | undefined>): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  const key = url.toString();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T;
  // O token vai no cabeçalho, nunca na URL (não fica em log).
  let res: Response;
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${env.brapiToken}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new BrapiError(0, "Não consegui falar com a brapi (cotações). Tente de novo em instantes.");
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const hint = res.status === 401 || res.status === 403 ? " Confira o BRAPI_TOKEN." : res.status === 429 ? " Limite de consultas do plano atingido; tente mais tarde." : "";
    throw new BrapiError(res.status, `brapi ${res.status} em ${url.pathname}.${hint} ${text.slice(0, 120)}`.trim());
  }
  const body = (await res.json()) as T;
  cache.set(key, { at: Date.now(), value: body });
  return body;
}

interface RawQuote {
  symbol: string;
  shortName?: string | null;
  longName?: string | null;
  logourl?: string | null;
  regularMarketPrice?: number | null;
  regularMarketChangePercent?: number | null;
  regularMarketTime?: string | null;
  regularMarketPreviousClose?: number | null;
  fiftyTwoWeekLow?: number | null;
  fiftyTwoWeekHigh?: number | null;
  priceEarnings?: number | null;
  historicalDataPrice?: { date: number; close?: number | null }[] | null;
  dividendsData?: { cashDividends?: { rate?: number | null; paymentDate?: string | null }[] | null } | null;
}

interface RawListItem {
  stock: string;
  name?: string | null;
  close?: number | null;
  change?: number | null;
  volume?: number | null;
  market_cap?: number | null;
  logo?: string | null;
  sector?: string | null;
  type?: string | null;
}

const cents = (v: number | null | undefined): number => Math.round((v ?? 0) * 100);

export function tickerType(t: string): Quote["type"] {
  if (/^[A-Z]{4}11$/.test(t)) return "fund";
  if (/^[A-Z]{4}3[1-5]$/.test(t)) return "bdr";
  if (/^[A-Z]{4}(3|4|5|6|7|8)$/.test(t)) return "stock";
  return "other";
}

/** Converte a cotação da brapi para o formato do app. Dividendos: soma dos pagos nos últimos 12 meses. */
export function toQuote(r: RawQuote, extra?: { sector?: string | null; type?: string | null }, now = new Date()): Quote | null {
  const hist = (r.historicalDataPrice ?? []).filter((h) => typeof h.close === "number").sort((a, b) => a.date - b.date);
  const last = hist[hist.length - 1];
  // À noite e no fim de semana a bolsa às vezes não manda o preço corrente: vale o último fechamento informado.
  const price = cents(r.regularMarketPrice) || (last ? cents(last.close) : 0);
  if (!price) return null;
  const asOf = r.regularMarketPrice && r.regularMarketTime ? todayBR(new Date(r.regularMarketTime)) : last ? todayBR(new Date(last.date * 1000)) : undefined;
  const since = new Date(now.getTime() - 365 * 86_400_000).toISOString().slice(0, 10);
  const divs = (r.dividendsData?.cashDividends ?? []).filter((d) => d.paymentDate && d.paymentDate.slice(0, 10) >= since && d.paymentDate.slice(0, 10) <= now.toISOString().slice(0, 10));
  const hasDivData = Array.isArray(r.dividendsData?.cashDividends);
  const dated: DatedClose[] = hist.map((h) => ({ date: todayBR(new Date(h.date * 1000)), close: cents(h.close) }));
  // Gráfico: só os últimos ~3 meses, para a resposta não ficar pesada.
  const closes = dated.slice(-65).map((h) => h.close);
  const t = extra?.type?.toLowerCase();
  return {
    ticker: r.symbol.toUpperCase(),
    name: (r.longName || r.shortName || r.symbol).trim(),
    logo: r.logourl ?? undefined,
    sector: extra?.sector ?? undefined,
    price,
    dayChangePct: r.regularMarketChangePercent ?? 0,
    asOf,
    low52: r.fiftyTwoWeekLow ? cents(r.fiftyTwoWeekLow) : undefined,
    high52: r.fiftyTwoWeekHigh ? cents(r.fiftyTwoWeekHigh) : undefined,
    pe: typeof r.priceEarnings === "number" ? r.priceEarnings : undefined,
    dividends12m: hasDivData ? divs.reduce((s, d) => s + cents(d.rate), 0) : undefined,
    lastDividendAt: divs.map((d) => d.paymentDate!.slice(0, 10)).sort().pop(),
    closes: closes.length ? closes : undefined,
    change1mPct: changeSince(dated, price, 30, now),
    change12mPct: changeSince(dated, price, 365, now),
    type: t === "stock" || t === "fund" || t === "bdr" ? t : tickerType(r.symbol.toUpperCase()),
  };
}

/** Até 20 papéis por chamada, com dividendos e 1 ano de histórico. Se o plano negar 1 ano, tenta 3 meses. */
async function quoteChunk(chunk: string[]): Promise<RawQuote[]> {
  const path = `/quote/${chunk.map(encodeURIComponent).join(",")}`;
  const params = { interval: "1d", fundamental: "true", dividends: "true" };
  try {
    return (await get<{ results?: RawQuote[] }>(path, { ...params, range: "1y" })).results ?? [];
  } catch (e) {
    if (!(e instanceof BrapiError) || ![400, 402, 403].includes(e.status)) throw e;
    return (await get<{ results?: RawQuote[] }>(path, { ...params, range: "3mo" })).results ?? [];
  }
}

/** Cotações completas (com dividendos e histórico) de até 20 papéis por chamada. */
export async function getQuotes(tickers: string[], meta: Map<string, { sector?: string | null; type?: string | null }> = new Map()): Promise<Quote[]> {
  const out: Quote[] = [];
  const list = [...new Set(tickers.map((t) => t.toUpperCase()))];
  for (let i = 0; i < list.length; i += 20) {
    const chunk = list.slice(i, i + 20);
    const r = { results: await quoteChunk(chunk) };
    for (const raw of r.results ?? []) {
      const q = toQuote(raw, meta.get(raw.symbol.toUpperCase()));
      if (q) out.push(q);
    }
  }
  return out;
}

/** Maiores empresas da bolsa (por valor de mercado), com setor. */
export async function listTop(limit = 60, type: "stock" | "fund" = "stock"): Promise<RawListItem[]> {
  const r = await get<{ stocks?: RawListItem[] }>("/quote/list", { sortBy: "market_cap_basic", sortOrder: "desc", limit: String(limit), type });
  return r.stocks ?? [];
}

/** Ibovespa: valor e variação do dia, com 3 meses de histórico. */
export async function getIbov(): Promise<{ value: number; dayChangePct: number; asOf?: string; closes?: number[] } | null> {
  const r = await get<{ results?: RawQuote[] }>("/quote/%5EBVSP", { range: "3mo", interval: "1d" });
  const raw = r.results?.[0];
  if (!raw) return null;
  const hist = (raw.historicalDataPrice ?? []).filter((h) => typeof h.close === "number").sort((a, b) => a.date - b.date);
  const last = hist[hist.length - 1];
  const value = raw.regularMarketPrice || (last?.close ?? 0);
  if (!value) return null;
  const asOf = raw.regularMarketPrice && raw.regularMarketTime ? todayBR(new Date(raw.regularMarketTime)) : last ? todayBR(new Date(last.date * 1000)) : undefined;
  return { value, dayChangePct: raw.regularMarketChangePercent ?? 0, asOf, closes: hist.length ? hist.map((h) => h.close as number) : undefined };
}
