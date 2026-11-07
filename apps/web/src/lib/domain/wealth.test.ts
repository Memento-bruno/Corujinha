import { describe, expect, it } from "vitest";
import { demoWealth, fakeWealth, investmentGroup, mapAccount, mapInvestment, wealthTotals } from "./wealth";

const ctx = { itemId: "item-1", owner: "USER_A" as const, institution: "Nubank" };

describe("aba Saldos: contas e investimentos", () => {
  it("conta corrente vira item em Contas; dinheiro guardado automático vira cofrinho", () => {
    const r = mapAccount({ id: "a1", type: "BANK", subtype: "CHECKING_ACCOUNT", number: "12345-6", balance: 1843.5, bankData: { automaticallyInvestedBalance: 500 } }, ctx);
    expect(r.items.map((i) => [i.group, i.balance])).toEqual([
      ["CONTA", 184350],
      ["COFRINHO", 50000],
    ]);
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
