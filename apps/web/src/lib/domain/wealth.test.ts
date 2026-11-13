import { describe, expect, it } from "vitest";
import { demoWealth, fakeWealth, groupStocks, investmentGroup, mapAccount, mapInvestment, positionResult, sumResults, wealthTotals, type StockCosts } from "./wealth";

const ctx = { itemId: "item-1", owner: "USER_A" as const, institution: "Nubank" };

describe("aba Saldos: contas e investimentos", () => {
  it("conta corrente vira item em Contas; dinheiro guardado automático vira cofrinho", () => {
    const r = mapAccount({ id: "a1", type: "BANK", subtype: "CHECKING_ACCOUNT", number: "12345-6", balance: 1843.5, bankData: { automaticallyInvestedBalance: 500 } }, ctx);
    // O "guardado automático" da conta não entra na soma (seria contado de novo pelas caixinhas).
    expect(r.items.map((i) => [i.group, i.balance])).toEqual([["CONTA", 184350]]);
    expect(r.items[0].detail).toBe("final 3456");
    expect(r.card).toBeUndefined();
  });

  it("poupança entra em cofrinhos; cartão vira limite", () => {
    expect(mapAccount({ id: "a2", type: "BANK", subtype: "SAVINGS_ACCOUNT", balance: 10 }, ctx).items[0].group).toBe("COFRINHO");
    const c = mapAccount({ id: "a3", type: "CREDIT", name: "Nubank", number: "****8812", creditData: { creditLimit: 12000, availableCreditLimit: 7300 } }, ctx).card;
    expect(c).toMatchObject({ name: "Nubank •8812", limit: 1200000, available: 730000 });
    expect(mapAccount({ id: "a4", type: "BANK", balance: 10, currencyCode: "USD" }, ctx).items).toEqual([]);
  });

  it("agrupa investimentos: caixinha pelo nome, CDB em renda fixa, previdência, fundos", () => {
    expect(investmentGroup({ name: "Caixinha Viagem", type: "FIXED_INCOME", subtype: "RDB" })).toBe("COFRINHO");
    expect(investmentGroup({ name: "Cofrinho PicPay", type: "FIXED_INCOME", subtype: "CDB" })).toBe("COFRINHO");
    expect(investmentGroup({ name: "CDB Banco X", type: "FIXED_INCOME", subtype: "CDB" })).toBe("RENDA_FIXA");
    expect(investmentGroup({ name: "Tesouro Selic", type: "FIXED_INCOME", subtype: "TREASURY" })).toBe("RENDA_FIXA");
    expect(investmentGroup({ name: "XP Previdência", type: "SECURITY", subtype: "RETIREMENT" })).toBe("PREVIDENCIA");
    expect(investmentGroup({ name: "Trend DI", type: "MUTUAL_FUND" })).toBe("FUNDOS");
    expect(investmentGroup({ name: "PETR4", type: "EQUITY", subtype: "STOCK" })).toBe("ACOES");
  });

  it("investimento: detalhe com tipo, taxa e vencimento; resgatado ou zerado some", () => {
    const i = mapInvestment({ id: "i1", name: "CDB Pré", type: "FIXED_INCOME", subtype: "CDB", balance: 10842.1, amountProfit: 842.1, rate: 120, rateType: "CDI", dueDate: "2028-03-15T00:00:00Z" }, ctx);
    expect(i).toMatchObject({ group: "RENDA_FIXA", balance: 1084210, profit: 84210, detail: "CDB · 120% do CDI · vence 03/2028" });
    expect(mapInvestment({ id: "i2", name: "x", type: "FIXED_INCOME", balance: 10, status: "TOTAL_WITHDRAWAL" }, ctx)).toBeNull();
    expect(mapInvestment({ id: "i3", name: "x", type: "FIXED_INCOME", balance: 0 }, ctx)).toBeNull();
  });

  it("ação: só o que o banco mandou (quantidade, preço, quanto pagou); nada é calculado", () => {
    const a = mapInvestment({ id: "s1", name: "PETROBRAS PN", code: "PETR4", type: "EQUITY", subtype: "STOCK", balance: 3650, quantity: 100, value: 36.5, amountOriginal: 3435, amountProfit: 215 }, ctx);
    expect(a).toMatchObject({ group: "ACOES", name: "PETR4", ticker: "PETR4", quantity: 100, unitPrice: 3650, paid: 343500, balance: 365000, profit: 21500, detail: "Ação · PETROBRAS PN" });
    const f = mapInvestment({ id: "s2", name: "HGLG11", code: "HGLG11", type: "EQUITY", subtype: "REAL_ESTATE_FUND", balance: 3180, quantity: 20 }, ctx);
    expect(f).toMatchObject({ group: "ACOES", name: "HGLG11", detail: "Fundo imobiliário" });
    expect(f?.unitPrice).toBeUndefined();
    expect(f?.paid).toBeUndefined();
    expect(f?.profit).toBeUndefined();
  });

  it("saldo bruto é o principal; o líquido aparece à parte quando o banco manda diferente", () => {
    const i = mapInvestment({ id: "n1", name: "CDB", type: "FIXED_INCOME", subtype: "CDB", balance: 1000, amount: 980 }, ctx);
    expect(i).toMatchObject({ balance: 100000, net: 98000 });
    expect(mapInvestment({ id: "n2", name: "CDB", type: "FIXED_INCOME", balance: 1000, amount: 1000 }, ctx)?.net).toBeUndefined();
  });

  it("a mesma ação dos dois vira uma linha só, com a parte de cada um", () => {
    const b = { ...ctx, owner: "USER_B" as const };
    const a1 = mapInvestment({ id: "p1", code: "PETR4", name: "PETROBRAS PN", type: "EQUITY", subtype: "STOCK", balance: 3650, quantity: 100, value: 36.5, amountOriginal: 3435 }, ctx)!;
    const a2 = mapInvestment({ id: "p2", code: "PETR4", name: "PETROBRAS PN", type: "EQUITY", subtype: "STOCK", balance: 1825, quantity: 50, value: 36.5, amountOriginal: 1763 }, b)!;
    const h = mapInvestment({ id: "p3", code: "HGLG11", name: "HGLG11", type: "EQUITY", subtype: "REAL_ESTATE_FUND", balance: 3180, quantity: 20 }, ctx)!;
    const groups = groupStocks([a1, a2, h]);
    expect(groups.map((g) => g.name)).toEqual(["PETR4", "HGLG11"]);
    expect(groups[0]).toMatchObject({ balance: 547500, quantity: 150, unitPrice: 3650, paid: 519800 });
    expect(groups[0].positions.map((p) => p.owner)).toEqual(["USER_A", "USER_B"]);
    // Faltou o dado em uma das posições: o total não é inventado.
    expect(groupStocks([a1, { ...a2, paid: undefined }])[0].paid).toBeUndefined();
    expect(groups[1].unitPrice).toBeUndefined();
  });

  it("totais por grupo e por pessoa; valores fictícios mudam os números mas não os itens", () => {
    const demo = demoWealth();
    const t = wealthTotals(demo.items);
    expect(t.total).toBe(demo.items.reduce((s, i) => s + i.balance, 0));
    expect(t.byOwner.USER_A + t.byOwner.USER_B).toBe(t.total);
    const fake = fakeWealth(42, demo);
    expect(fake.items.map((i) => i.id)).toEqual(demo.items.map((i) => i.id));
    expect(fake.items.some((i, k) => i.balance !== demo.items[k].balance)).toBe(true);
    expect(fake.items.every((i) => i.balance > 0)).toBe(true);
    expect(fake.cards.every((c) => c.available <= c.limit)).toBe(true);
    expect(fakeWealth(0, demo)).toBe(demo);
  });
});

describe("preço médio cadastrado pelo casal", () => {
  const costs: StockCosts = { PETR4: { USER_A: { avgPrice: 3435, updatedAt: "x" } } };
  it("lucro = vale hoje (banco) − preço médio × quantidade (banco); sem um dos dois, nada", () => {
    expect(positionResult({ owner: "USER_A", ticker: "PETR4", name: "PETR4", quantity: 100, balance: 365000 }, costs)).toEqual({ avgPrice: 3435, cost: 343500, profit: 21500, profitPct: (100 * 21500) / 343500 });
    expect(positionResult({ owner: "USER_B", ticker: "PETR4", name: "PETR4", quantity: 50, balance: 182500 }, costs)).toEqual({});
    expect(positionResult({ owner: "USER_A", ticker: "PETR4", name: "PETR4", balance: 365000 }, costs)).toEqual({ avgPrice: 3435 });
    expect(positionResult({ owner: "USER_A", ticker: "PETR4", name: "PETR4", quantity: 1, balance: 1 }, undefined)).toEqual({});
  });
  it("soma só quando todas as posições têm o cálculo", () => {
    const a = positionResult({ owner: "USER_A", ticker: "PETR4", name: "PETR4", quantity: 100, balance: 365000 }, costs);
    expect(sumResults([a, a])).toEqual({ cost: 687000, profit: 43000, profitPct: (100 * 43000) / 687000 });
    expect(sumResults([a, {}])).toEqual({});
    expect(sumResults([])).toEqual({});
  });
});
