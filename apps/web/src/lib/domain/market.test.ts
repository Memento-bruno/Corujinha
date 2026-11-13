import { describe, expect, it } from "vitest";
import { aboveLow52, asOfLabel, todayBR, belowHigh52, movers, periodChangePct, screenDividendDips, sectorTrends, yield12m, type Quote } from "./market";

const q = (ticker: string, extra: Partial<Quote>): Quote => ({ ticker, name: ticker, price: 1000, dayChangePct: 0, type: "stock", ...extra });

describe("aba Ações: regras do mercado", () => {
  it("dividendos dos últimos 12 meses sobre o preço; sem dado, sem número", () => {
    expect(yield12m({ dividends12m: 80, price: 1000 })).toBe(8);
    expect(yield12m({ dividends12m: undefined, price: 1000 })).toBeUndefined();
    expect(belowHigh52({ high52: 2000, price: 1500 })).toBe(25);
    expect(belowHigh52({ high52: undefined, price: 1500 })).toBeUndefined();
    expect(aboveLow52({ low52: 1000, price: 1200 })).toBeCloseTo(20);
    expect(periodChangePct([1000, 1100])).toBeCloseTo(10);
    expect(periodChangePct([1000])).toBeUndefined();
  });

  it("filtro 'paga dividendos e está em baixa': só quem bate as duas regras, P/L baixo pontua a mais", () => {
    const list = [
      q("A", { dividends12m: 70, high52: 1400, pe: 8 }), // 7% e 28% abaixo, P/L 8 → 3 pontos
      q("B", { dividends12m: 90, high52: 1250 }), // 9% e 20% abaixo → 2 pontos
      q("C", { dividends12m: 30, high52: 1400 }), // paga pouco
      q("D", { dividends12m: 90, high52: 1050 }), // perto da máxima
      q("E", { dividends12m: undefined, high52: 1400 }), // sem dado de dividendos: fora
    ];
    const r = screenDividendDips(list);
    expect(r.map((x) => x.quote.ticker)).toEqual(["A", "B"]);
    expect(r[0].reasons).toHaveLength(3);
    expect(r[1].reasons).toHaveLength(2);
  });

  it("rótulo da data da cotação: hoje no pregão, 'fech. dd/mm' fora dele", () => {
    const now = new Date("2026-11-08T02:00:00Z"); // sábado de madrugada em Brasília ainda é sexta 07/11 23h
    expect(todayBR(now)).toBe("2026-11-07");
    expect(asOfLabel("2026-11-07", now)).toBe("hoje");
    expect(asOfLabel("2026-11-06", now)).toBe("fech. 06/11");
    expect(asOfLabel(undefined, now)).toBe("hoje");
  });

  it("tendência por setor e maiores altas/baixas", () => {
    const list = [
      q("A", { sector: "Bancos", dayChangePct: 2 }),
      q("B", { sector: "Bancos", dayChangePct: 0 }),
      q("C", { sector: "Energia", dayChangePct: -3 }),
      q("D", { sector: "Energia", dayChangePct: -1 }),
      q("E", { sector: "Solo", dayChangePct: 9 }),
    ];
    expect(sectorTrends(list)).toEqual([
      { sector: "Bancos", avgChangePct: 1, count: 2 },
      { sector: "Energia", avgChangePct: -2, count: 2 },
    ]);
    const m = movers(list, 2);
    expect(m.up.map((x) => x.ticker)).toEqual(["E", "A"]);
    expect(m.down.map((x) => x.ticker)).toEqual(["C", "D"]);
  });
});
