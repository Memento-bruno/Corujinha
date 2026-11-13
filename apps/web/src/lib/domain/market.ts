/**
 * Aba Ações: regras do mercado (puras, sem rede). Tudo parte de dados reais da bolsa (brapi.dev);
 * as "oportunidades" são um FILTRO por regras simples e explicadas, nunca uma recomendação.
 */
import type { Cents } from "./types";

/** Cotação como a brapi devolve (reais), já no formato que o app usa. */
export interface Quote {
  ticker: string;
  name: string;
  logo?: string;
  sector?: string;
  /** Preço atual (centavos). */
  price: Cents;
  /** Variação do dia (%). */
  dayChangePct: number;
  /** Data do preço ("YYYY-MM-DD", horário de Brasília): hoje no pregão, ou o último fechamento à noite/fim de semana. */
  asOf?: string;
  /** Mínima e máxima de 52 semanas (centavos), se a bolsa informou. */
  low52?: Cents;
  high52?: Cents;
  /** Preço/lucro, se informado. */
  pe?: number;
  /** Dividendos pagos por ação nos últimos 12 meses (centavos), somados do histórico informado. */
  dividends12m?: Cents;
  /** Datas (ISO) dos últimos pagamentos. */
  lastDividendAt?: string;
  /** Fechamentos recentes (centavos), do mais antigo ao mais novo, para a linha do gráfico. */
  closes?: Cents[];
  /** Variação (%) do preço atual contra o fechamento de ~30 dias atrás, se o histórico cobriu o período. */
  change1mPct?: number;
  /** Variação (%) do preço atual contra o fechamento de ~12 meses atrás, se o histórico cobriu o período. */
  change12mPct?: number;
  type: "stock" | "fund" | "bdr" | "other";
}

/** Dividend yield dos últimos 12 meses (%): dividendos pagos / preço atual. */
export function yield12m(q: Pick<Quote, "dividends12m" | "price">): number | undefined {
  if (q.dividends12m === undefined || !q.price) return undefined;
  return (100 * q.dividends12m) / q.price;
}

/** Quanto o preço está abaixo da máxima de 52 semanas (%). 0 = na máxima. */
export function belowHigh52(q: Pick<Quote, "high52" | "price">): number | undefined {
  if (!q.high52 || !q.price) return undefined;
  return Math.max(0, (100 * (q.high52 - q.price)) / q.high52);
}

/** Quanto o preço está acima da mínima de 52 semanas (%). 0 = na mínima. */
export function aboveLow52(q: Pick<Quote, "low52" | "price">): number | undefined {
  if (!q.low52 || !q.price) return undefined;
  return Math.max(0, (100 * (q.price - q.low52)) / q.low52);
}

/** Variação no período dos fechamentos informados (%), do primeiro ao último. */
export function periodChangePct(closes?: Cents[]): number | undefined {
  if (!closes || closes.length < 2 || !closes[0]) return undefined;
  return (100 * (closes[closes.length - 1] - closes[0])) / closes[0];
}

/** Um fechamento datado ("YYYY-MM-DD", horário de Brasília) em centavos. */
export interface DatedClose {
  date: string;
  close: Cents;
}

/**
 * Variação (%) do preço atual contra o último fechamento de pelo menos `days` dias atrás.
 * Sem fechamento tão antigo no histórico, não há número (não estimamos).
 */
export function changeSince(history: DatedClose[] | undefined, price: Cents, days: number, now = new Date()): number | undefined {
  if (!history?.length || !price) return undefined;
  const cutoff = todayBR(new Date(now.getTime() - days * 86_400_000));
  const base = history.filter((h) => h.close > 0 && h.date <= cutoff).sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
  if (!base) return undefined;
  return (100 * (price - base.close)) / base.close;
}

export const RULES = {
  /** Paga bem: dividendos dos últimos 12 meses de pelo menos 6% do preço. */
  minYieldPct: 6,
  /** Em baixa: pelo menos 15% abaixo da máxima de 52 semanas. */
  minBelowHighPct: 15,
  /** Barata pelo lucro: P/L positivo e até 12 (quando informado). */
  maxPe: 12,
  /** "Cresceu no ano": preço acima do de 12 meses atrás. */
  minGrowth12mPct: 0,
  /** "Caiu no mês": pelo menos 15% abaixo do preço de 30 dias atrás. */
  minDrop1mPct: 15,
};

export interface Screened {
  quote: Quote;
  yieldPct: number;
  belowHighPct: number;
  /** Por que entrou no filtro, em palavras. */
  reasons: string[];
  /** Quantos critérios bateu (para ordenar). */
  score: number;
}

/**
 * Filtro "pagam dividendos e estão em baixa": só entra quem bate as duas regras principais
 * (dividendos ≥ 6% E ≥ 15% abaixo da máxima). P/L baixo é um ponto a mais, não obrigatório.
 */
export function screenDividendDips(quotes: Quote[]): Screened[] {
  const out: Screened[] = [];
  for (const q of quotes) {
    const y = yield12m(q);
    const b = belowHigh52(q);
    if (y === undefined || b === undefined) continue;
    if (y < RULES.minYieldPct || b < RULES.minBelowHighPct) continue;
    const reasons = [`pagou ${y.toFixed(1)}% em dividendos nos últimos 12 meses`, `está ${b.toFixed(0)}% abaixo da máxima do ano`];
    let score = 2;
    if (q.pe !== undefined && q.pe > 0 && q.pe <= RULES.maxPe) {
      reasons.push(`P/L de ${q.pe.toFixed(1)} (lucro alto para o preço)`);
      score++;
    }
    out.push({ quote: q, yieldPct: y, belowHighPct: b, reasons, score });
  }
  return out.sort((a, b) => b.score - a.score || b.yieldPct - a.yieldPct);
}

export interface GrowthDip {
  quote: Quote;
  change12mPct: number;
  change1mPct: number;
  reasons: string[];
}

/**
 * Filtro "cresceu no ano, caiu no mês" (critério do Bruno): preço acima do de 12 meses atrás
 * E pelo menos 15% abaixo do de 30 dias atrás. Quem não tem 1 ano de histórico fica de fora.
 * Ordem: maior queda do mês primeiro.
 */
export function screenGrowthDips(quotes: Quote[]): GrowthDip[] {
  const out: GrowthDip[] = [];
  for (const q of quotes) {
    if (q.change12mPct === undefined || q.change1mPct === undefined) continue;
    if (q.change12mPct <= RULES.minGrowth12mPct || q.change1mPct > -RULES.minDrop1mPct) continue;
    out.push({
      quote: q,
      change12mPct: q.change12mPct,
      change1mPct: q.change1mPct,
      reasons: [`subiu ${q.change12mPct.toFixed(0)}% em 12 meses`, `caiu ${Math.abs(q.change1mPct).toFixed(0)}% nos últimos 30 dias`],
    });
  }
  return out.sort((a, b) => a.change1mPct - b.change1mPct);
}

/** Quantos papéis do universo tinham histórico de 12 meses (para dizer na tela quando faltou). */
export function withYearHistory(quotes: Quote[]): number {
  return quotes.filter((q) => q.change12mPct !== undefined).length;
}

export interface SectorTrend {
  sector: string;
  /** Média da variação do dia das ações do setor (%). */
  avgChangePct: number;
  count: number;
}

/** Tendência por setor: média simples da variação do dia (só setores com 2+ ações). */
export function sectorTrends(quotes: Quote[]): SectorTrend[] {
  const by = new Map<string, number[]>();
  for (const q of quotes) if (q.sector) by.set(q.sector, [...(by.get(q.sector) ?? []), q.dayChangePct]);
  return [...by.entries()]
    .filter(([, l]) => l.length >= 2)
    .map(([sector, l]) => ({ sector, avgChangePct: l.reduce((s, x) => s + x, 0) / l.length, count: l.length }))
    .sort((a, b) => b.avgChangePct - a.avgChangePct);
}

/** Maiores altas e baixas do dia. */
export function movers(quotes: Quote[], n = 5): { up: Quote[]; down: Quote[] } {
  const sorted = [...quotes].sort((a, b) => b.dayChangePct - a.dayChangePct);
  return { up: sorted.slice(0, n), down: sorted.slice(-n).reverse() };
}

export interface IndexQuote {
  name: string;
  value: number;
  dayChangePct: number;
  asOf?: string;
  closes?: number[];
}

/** Dia de hoje em Brasília ("YYYY-MM-DD"). */
export function todayBR(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** "hoje" no pregão; fora dele, "fech. 07/11" (último fechamento). */
export function asOfLabel(asOf: string | undefined, now = new Date()): string {
  if (!asOf || asOf === todayBR(now)) return "hoje";
  const [, m, d] = asOf.split("-");
  return `fech. ${d}/${m}`;
}

export interface MarketSnapshot {
  fetchedAt: string;
  /** false = sem BRAPI_TOKEN: só a carteira aparece. */
  configured: boolean;
  ibov?: IndexQuote;
  /** Cotações dos papéis da carteira. */
  held: Quote[];
  /** Universo observado (maiores da bolsa), para tendências, altas/baixas e o filtro. */
  universe: Quote[];
  error?: string;
}
