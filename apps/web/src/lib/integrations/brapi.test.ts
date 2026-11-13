import { describe, expect, it } from "vitest";
import { tickerType, toQuote } from "./brapi";

describe("brapi → cotação do app", () => {
  it("soma só os dividendos pagos nos últimos 12 meses e converte para centavos", () => {
    const now = new Date("2026-11-07T12:00:00Z");
    const q = toQuote(
      {
        symbol: "petr4",
        longName: "Petróleo Brasileiro S.A.",
        regularMarketPrice: 36.5,
        regularMarketChangePercent: 1.23,
        fiftyTwoWeekLow: 31.2,
        fiftyTwoWeekHigh: 42.8,
        priceEarnings: 4.1,
        historicalDataPrice: [
          { date: 2, close: 36 },
          { date: 1, close: 35 },
        ],
        dividendsData: {
          cashDividends: [
            { rate: 1.1, paymentDate: "2026-08-20T00:00:00.000Z" },
            { rate: 0.9, paymentDate: "2025-12-01T00:00:00.000Z" },
            { rate: 5, paymentDate: "2025-10-01T00:00:00.000Z" }, // mais de 12 meses: fora
            { rate: 3, paymentDate: "2026-12-15T00:00:00.000Z" }, // ainda não pago: fora
          ],
        },
      },
      { sector: "Petróleo", type: "stock" },
      now,
    );
    expect(q).toMatchObject({ ticker: "PETR4", price: 3650, dayChangePct: 1.23, low52: 3120, high52: 4280, pe: 4.1, dividends12m: 200, lastDividendAt: "2026-08-20", closes: [3500, 3600], sector: "Petróleo", type: "stock" });
  });

  it("sem histórico de dividendos, o campo fica vazio (não vira zero)", () => {
    const q = toQuote({ symbol: "IVVB11", regularMarketPrice: 294 });
    expect(q?.dividends12m).toBeUndefined();
    expect(q?.type).toBe("fund");
    expect(toQuote({ symbol: "X", regularMarketPrice: 0 })).toBeNull();
  });

  it("à noite/fim de semana sem preço corrente, vale o último fechamento informado, com a data dele", () => {
    const q = toQuote({
      symbol: "PETR4",
      regularMarketPrice: null,
      historicalDataPrice: [
        { date: Date.parse("2026-11-06T21:00:00Z") / 1000, close: 36.1 },
        { date: Date.parse("2026-11-07T21:00:00Z") / 1000, close: 36.5 },
      ],
    });
    expect(q).toMatchObject({ price: 3650, asOf: "2026-11-07" });
    const live = toQuote({ symbol: "PETR4", regularMarketPrice: 37, regularMarketTime: "2026-11-09T14:30:00.000Z" });
    expect(live?.asOf).toBe("2026-11-09");
  });

  it("com 1 ano de histórico, calcula a variação de 30 dias e de 12 meses; gráfico fica com os últimos fechamentos", () => {
    const now = new Date("2026-11-13T15:00:00Z");
    const day = (iso: string) => Date.parse(`${iso}T21:00:00Z`) / 1000;
    const hist = [
      { date: day("2025-11-10"), close: 20 },
      { date: day("2026-10-10"), close: 30 },
      { date: day("2026-11-12"), close: 24 },
    ];
    const q = toQuote({ symbol: "ABCD3", regularMarketPrice: 24, historicalDataPrice: hist }, undefined, now);
    expect(q?.change12mPct).toBeCloseTo(20);
    expect(q?.change1mPct).toBeCloseTo(-20);
    const short = toQuote({ symbol: "ABCD3", regularMarketPrice: 24, historicalDataPrice: hist.slice(1) }, undefined, now);
    expect(short?.change12mPct).toBeUndefined();
    expect(short?.change1mPct).toBeCloseTo(-20);
  });

  it("tipo pelo código", () => {
    expect(tickerType("PETR4")).toBe("stock");
    expect(tickerType("HGLG11")).toBe("fund");
    expect(tickerType("AAPL34")).toBe("bdr");
  });
});
