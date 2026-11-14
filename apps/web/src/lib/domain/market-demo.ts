/** Mercado de exemplo para o modo demonstração (sem BRAPI_TOKEN). Números inventados só aqui. */
import type { MarketSnapshot, Quote } from "./market";

function walk(start: number, n: number, drift: number, seed: number): number[] {
  const out: number[] = [];
  let v = start;
  let s = seed;
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) % 2147483648;
    v = Math.max(1, Math.round(v * (1 + drift + ((s / 2147483648) - 0.5) * 0.03)));
    out.push(v);
  }
  return out;
}

const q = (ticker: string, name: string, sector: string, price: number, day: number, low: number, high: number, div: number, pe: number | undefined, type: Quote["type"], seed: number, trend?: [number, number]): Quote => ({
  ticker,
  name,
  sector,
  price,
  dayChangePct: day,
  low52: low,
  high52: high,
  dividends12m: div,
  pe,
  type,
  closes: walk(price * 0.92, 60, 0.0015, seed),
  change12mPct: trend?.[0],
  change1mPct: trend?.[1],
});

export function demoMarket(): MarketSnapshot {
  const universe: Quote[] = [
    q("PETR4", "Petrobras PN", "Petróleo e gás", 3_650, 1.2, 3_120, 4_280, 410, 4.1, "stock", 1, [9, -4]),
    q("VALE3", "Vale ON", "Mineração", 6_120, -0.8, 5_310, 7_480, 520, 6.3, "stock", 2),
    q("ITUB4", "Itaú Unibanco PN", "Bancos", 3_480, 0.4, 2_790, 3_610, 190, 9.2, "stock", 3),
    q("BBAS3", "Banco do Brasil ON", "Bancos", 2_210, -2.1, 2_050, 3_190, 260, 4.6, "stock", 4, [-18, -9]),
    q("BBDC4", "Bradesco PN", "Bancos", 1_540, 0.9, 1_190, 1_690, 90, 8.8, "stock", 5),
    q("TAEE11", "Taesa UNT", "Energia elétrica", 3_420, 0.2, 3_210, 3_890, 330, 10.4, "stock", 6),
    q("CMIG4", "Cemig PN", "Energia elétrica", 1_060, -0.5, 960, 1_320, 150, 5.9, "stock", 7),
    q("WEGE3", "WEG ON", "Bens industriais", 5_380, 1.6, 3_610, 5_690, 60, 32.0, "stock", 8, [31, -17]),
    q("ABEV3", "Ambev ON", "Bebidas", 1_290, -0.3, 1_090, 1_460, 80, 14.1, "stock", 9),
    q("CPLE6", "Copel PNB", "Energia elétrica", 1_010, -1.4, 820, 1_280, 110, 7.7, "stock", 10),
    q("KLBN11", "Klabin UNT", "Papel e celulose", 2_050, -1.9, 1_880, 2_490, 160, 11.2, "stock", 11, [12, -19]),
    q("EGIE3", "Engie Brasil ON", "Energia elétrica", 4_010, 0.7, 3_720, 4_390, 300, 9.9, "stock", 12),
    q("HGLG11", "CSHG Logística", "Fundos imobiliários", 15_900, -0.6, 15_100, 17_800, 1_320, undefined, "fund", 13),
    q("MXRF11", "Maxi Renda", "Fundos imobiliários", 940, 0.1, 900, 1_070, 110, undefined, "fund", 14),
    q("IVVB11", "iShares S&P 500", "ETF", 29_400, 0.5, 23_800, 30_100, 0, undefined, "fund", 15),
  ];
  const held = universe.filter((x) => ["PETR4", "HGLG11", "IVVB11"].includes(x.ticker));
  return {
    fetchedAt: new Date().toISOString(),
    configured: true,
    ibov: { name: "Ibovespa", value: 131_420, dayChangePct: 0.35, closes: walk(126_000, 60, 0.0008, 99) },
    held,
    universe,
  };
}
