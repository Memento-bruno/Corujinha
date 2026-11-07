/**
 * Aba Saldos: dinheiro parado nas contas, nos cofrinhos/caixinhas e nos investimentos.
 * Só leitura (Open Finance via Pluggy). Nada disso é gravado no Drive: é buscado na hora.
 */
import { itemFactor } from "./fake";
import type { Cents, UserId } from "./types";

/** Investimento como a Pluggy devolve (GET /investments). Valores em reais. */
export interface PluggyInvestment {
  id: string;
  name?: string | null;
  code?: string | null;
  type?: string | null; // FIXED_INCOME | MUTUAL_FUND | SECURITY | EQUITY | COE | ETF | OTHER
  subtype?: string | null; // CDB, LCI, LCA, TREASURY, RETIREMENT, STOCK…
  balance?: number | null;
  amount?: number | null;
  amountProfit?: number | null;
  issuer?: string | null;
  dueDate?: string | null;
  status?: string | null; // ACTIVE | PENDING | TOTAL_WITHDRAWAL
  rate?: number | null;
  rateType?: string | null;
  fixedAnnualRate?: number | null;
  currencyCode?: string | null;
  /** Ações/FIIs/ETFs: quantidade de papéis e preço de cada um. */
  quantity?: number | null;
  value?: number | null;
  amountOriginal?: number | null;
}

export type WealthGroup = "CONTA" | "COFRINHO" | "RENDA_FIXA" | "FUNDOS" | "ACOES" | "PREVIDENCIA" | "OUTROS";

export const GROUP_LABEL: Record<WealthGroup, string> = {
  CONTA: "Contas",
  COFRINHO: "Cofrinhos e caixinhas",
  RENDA_FIXA: "Renda fixa",
  FUNDOS: "Fundos",
  ACOES: "Ações e FIIs",
  PREVIDENCIA: "Previdência",
  OUTROS: "Outros",
};

export const GROUP_ORDER: WealthGroup[] = ["CONTA", "COFRINHO", "RENDA_FIXA", "FUNDOS", "ACOES", "PREVIDENCIA", "OUTROS"];
/** Grupos que aparecem sempre, mesmo vazios (o casal vê de cara onde ainda não tem nada). */
export const GROUPS_ALWAYS: WealthGroup[] = ["CONTA", "COFRINHO", "RENDA_FIXA", "ACOES"];

export interface WealthItem {
  id: string;
  itemId: string;
  owner: UserId;
  institution: string;
  name: string;
  group: WealthGroup;
  /** Detalhe curto: "Conta corrente", "CDB · vence 03/2028", "100% do CDI"… */
  detail?: string;
  balance: Cents;
  /** Rendimento informado pelo banco (só investimentos). */
  profit?: Cents;
  /** Valor líquido informado pelo banco quando é diferente do saldo bruto (centavos). */
  net?: Cents;
  /** Código de negociação (PETR4, HGLG11…), só ações/FIIs/ETFs. */
  ticker?: string;
  /** Quantidade de papéis e preço atual de cada um (centavos), só se o banco informou. */
  quantity?: number;
  unitPrice?: Cents;
  /** Quanto foi pago na compra (centavos), só se o banco informou. */
  paid?: Cents;
}

export interface WealthCard {
  id: string;
  owner: UserId;
  institution: string;
  name: string;
  limit: Cents;
  available: Cents;
}

export interface WealthInstitution {
  itemId: string;
  owner: UserId;
  name: string;
  color?: string;
  updatedAt?: string;
  error?: string;
}

export interface WealthSnapshot {
  fetchedAt: string;
  demo: boolean;
  institutions: WealthInstitution[];
  items: WealthItem[];
  cards: WealthCard[];
}

const COFRINHO = /cofrinho|caixinha|porquinho|cofre|guardad|reserva|objetivo|\bmeta\b|poupan/i;

const cents = (reais: number | null | undefined): Cents => Math.round((reais ?? 0) * 100);

/** Em que grupo o investimento entra. Cofrinho/caixinha pelo nome (cada banco chama de um jeito). */
export function investmentGroup(inv: Pick<PluggyInvestment, "name" | "type" | "subtype">): WealthGroup {
  const name = `${inv.name ?? ""}`;
  if (COFRINHO.test(name)) return "COFRINHO";
  const type = (inv.type ?? "").toUpperCase();
  const sub = (inv.subtype ?? "").toUpperCase();
  if (type === "SECURITY" || /RETIREMENT|PGBL|VGBL/.test(sub)) return "PREVIDENCIA";
  if (type === "FIXED_INCOME" || type === "COE") return "RENDA_FIXA";
  if (type === "MUTUAL_FUND") return "FUNDOS";
  if (type === "EQUITY" || type === "ETF") return "ACOES";
  return "OUTROS";
}

const SUBTYPE_LABEL: Record<string, string> = {
  CDB: "CDB",
  RDB: "RDB",
  LCI: "LCI",
  LCA: "LCA",
  LC: "LC",
  TREASURY: "Tesouro Direto",
  DEBENTURES: "Debênture",
  CRI: "CRI",
  CRA: "CRA",
  STOCK: "Ação",
  ETF: "ETF",
  REAL_ESTATE_FUND: "Fundo imobiliário",
  BDR: "BDR",
  PGBL: "PGBL",
  VGBL: "VGBL",
  RETIREMENT: "Previdência",
};

function dueLabel(iso?: string | null): string | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  return m ? `vence ${m[2]}/${m[1]}` : null;
}

function rateLabel(inv: PluggyInvestment): string | null {
  if (typeof inv.rate === "number" && inv.rate > 0 && inv.rateType) {
    const r = inv.rate.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
    return inv.rateType.toUpperCase() === "CDI" ? `${r}% do CDI` : `${r}% ${inv.rateType}`;
  }
  if (typeof inv.fixedAnnualRate === "number" && inv.fixedAnnualRate > 0) {
    return `${inv.fixedAnnualRate.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% ao ano`;
  }
  return null;
}

export function mapInvestment(inv: PluggyInvestment, ctx: { itemId: string; owner: UserId; institution: string }): WealthItem | null {
  if ((inv.status ?? "").toUpperCase() === "TOTAL_WITHDRAWAL") return null;
  if (inv.currencyCode && inv.currencyCode !== "BRL") return null;
  // Só o que o banco mandou: nada é estimado. `balance` é o saldo bruto; `amount` o líquido (quando vem).
  const balance = cents(inv.balance ?? inv.amount);
  if (balance <= 0) return null;
  const net = typeof inv.balance === "number" && typeof inv.amount === "number" && cents(inv.amount) !== balance ? cents(inv.amount) : undefined;
  const profit = typeof inv.amountProfit === "number" && inv.amountProfit !== 0 ? cents(inv.amountProfit) : undefined;
  const sub = SUBTYPE_LABEL[(inv.subtype ?? "").toUpperCase()];
  const group = investmentGroup(inv);
  if (group === "ACOES") {
    const ticker = (inv.code ?? "").trim().toUpperCase() || undefined;
    const quantity = typeof inv.quantity === "number" && inv.quantity > 0 ? inv.quantity : undefined;
    const unitPrice = typeof inv.value === "number" && inv.value > 0 ? cents(inv.value) : undefined;
    const paid = typeof inv.amountOriginal === "number" && inv.amountOriginal > 0 ? cents(inv.amountOriginal) : undefined;
    return {
      id: `inv-${inv.id}`,
      itemId: ctx.itemId,
      owner: ctx.owner,
      institution: ctx.institution,
      name: ticker ?? ((inv.name ?? "").trim() || sub || "Ação"),
      group,
      detail: [sub, ticker && inv.name && inv.name.trim().toUpperCase() !== ticker ? inv.name.trim() : null].filter(Boolean).join(" · ") || undefined,
      balance,
      net,
      profit,
      ticker,
      quantity,
      unitPrice,
      paid,
    };
  }
  const detail = [sub, rateLabel(inv), dueLabel(inv.dueDate)].filter(Boolean).join(" · ") || undefined;
  return {
    id: `inv-${inv.id}`,
    itemId: ctx.itemId,
    owner: ctx.owner,
    institution: ctx.institution,
    name: (inv.name ?? "").trim() || sub || "Investimento",
    group,
    detail,
    balance,
    net,
    profit,
  };
}

export interface RawAccount {
  id: string;
  type: string;
  subtype?: string;
  name?: string | null;
  marketingName?: string | null;
  number?: string | null;
  balance?: number | null;
  currencyCode?: string | null;
  creditData?: { creditLimit?: number | null; availableCreditLimit?: number | null } | null;
  bankData?: { automaticallyInvestedBalance?: number | null } | null;
}

const last4 = (n?: string | null) => (n ? n.replace(/\D/g, "").slice(-4) : "");

/**
 * Conta corrente/poupança vira um item. O "dinheiro guardado automaticamente" que o banco informa
 * na conta NÃO entra na soma (nos bancos digitais ele costuma ser as mesmas caixinhas que já vêm
 * como investimento); fica só como informação no detalhe da conta.
 */
export function mapAccount(acc: RawAccount, ctx: { itemId: string; owner: UserId; institution: string }): { items: WealthItem[]; card?: WealthCard } {
  if (acc.currencyCode && acc.currencyCode !== "BRL") return { items: [] };
  const end = last4(acc.number);
  const label = (acc.marketingName || acc.name || "").trim();
  if (acc.type === "CREDIT") {
    const limit = cents(acc.creditData?.creditLimit);
    if (limit <= 0) return { items: [] };
    return {
      items: [],
      card: {
        id: `card-${acc.id}`,
        owner: ctx.owner,
        institution: ctx.institution,
        name: `${label || "Cartão"}${end ? ` •${end}` : ""}`,
        limit,
        available: cents(acc.creditData?.availableCreditLimit),
      },
    };
  }
  const savings = (acc.subtype ?? "").toUpperCase() === "SAVINGS_ACCOUNT";
  const items: WealthItem[] = [
    {
      id: `acc-${acc.id}`,
      itemId: ctx.itemId,
      owner: ctx.owner,
      institution: ctx.institution,
      name: savings ? "Poupança" : "Conta corrente",
      group: savings ? "COFRINHO" : "CONTA",
      detail: [label && label.toLowerCase() !== ctx.institution.toLowerCase() ? label : null, end ? `final ${end}` : null].filter(Boolean).join(" · ") || undefined,
      balance: cents(acc.balance),
    },
  ];
  return { items };
}

export interface WealthTotals {
  total: Cents;
  byGroup: Record<WealthGroup, Cents>;
  byOwner: Record<UserId, Cents>;
}

export function wealthTotals(items: WealthItem[]): WealthTotals {
  const byGroup = Object.fromEntries(GROUP_ORDER.map((g) => [g, 0])) as Record<WealthGroup, Cents>;
  const byOwner: Record<UserId, Cents> = { USER_A: 0, USER_B: 0 };
  let total = 0;
  for (const i of items) {
    byGroup[i.group] += i.balance;
    byOwner[i.owner] += i.balance;
    total += i.balance;
  }
  return { total, byGroup, byOwner };
}

/** Valores fictícios (só na tela): cada item com o seu fator, como as compras. */
export function fakeWealth(seed: number, s: WealthSnapshot): WealthSnapshot {
  if (!seed) return s;
  const f = (key: string, v: Cents) => (v ? Math.max(1, Math.round(Math.abs(v) * itemFactor(seed, `w:${key}`))) * Math.sign(v) : v);
  return {
    ...s,
    items: s.items.map((i) => {
      const balance = f(i.id, i.balance);
      return {
        ...i,
        balance,
        profit: i.profit === undefined ? undefined : f(`${i.id}:p`, i.profit),
        net: i.net === undefined ? undefined : f(`${i.id}:n`, i.net),
        unitPrice: i.unitPrice === undefined ? undefined : f(`${i.id}:u`, i.unitPrice),
        paid: i.paid === undefined ? undefined : f(`${i.id}:c`, i.paid),
      };
    }),
    cards: s.cards.map((c) => {
      const limit = f(c.id, c.limit);
      return { ...c, limit, available: Math.min(limit, Math.round(c.available * (limit / Math.max(1, c.limit)))) };
    }),
  };
}

/** Exemplo para o modo demonstração (sem Open Finance configurado). */
export function demoWealth(now = new Date()): WealthSnapshot {
  const at = now.toISOString();
  const it = (id: string, owner: UserId, institution: string, name: string, group: WealthGroup, balance: Cents, detail?: string, profit?: Cents): WealthItem => ({
    id,
    itemId: `demo-${institution}`,
    owner,
    institution,
    name,
    group,
    balance,
    detail,
    profit,
  });
  return {
    fetchedAt: at,
    demo: true,
    institutions: [
      { itemId: "demo-Nubank", owner: "USER_A", name: "Nubank", color: "#820ad1", updatedAt: at },
      { itemId: "demo-Santander", owner: "USER_A", name: "Santander", color: "#ec0000", updatedAt: at },
      { itemId: "demo-PicPay", owner: "USER_B", name: "PicPay", color: "#11c76f", updatedAt: at },
      { itemId: "demo-XP", owner: "USER_B", name: "XP", color: "#18181b", updatedAt: at },
    ],
    items: [
      it("d1", "USER_A", "Nubank", "Conta corrente", "CONTA", 184_350, "final 4821"),
      it("d2", "USER_A", "Nubank", "Caixinha Viagem", "COFRINHO", 420_000, "RDB · 100% do CDI", 18_420),
      it("d3", "USER_A", "Nubank", "Caixinha Reserva de emergência", "COFRINHO", 1_250_000, "RDB · 100% do CDI", 61_230),
      it("d4", "USER_A", "Santander", "Conta corrente", "CONTA", 62_915, "final 0937"),
      it("d5", "USER_B", "PicPay", "Conta corrente", "CONTA", 35_480),
      it("d6", "USER_B", "PicPay", "Cofrinho Casamento", "COFRINHO", 380_000, "CDB · 102% do CDI", 9_870),
      it("d7", "USER_B", "XP", "CDB Pré 2028", "RENDA_FIXA", 1_000_000, "CDB · 120% do CDI · vence 03/2028", 84_210),
      it("d8", "USER_B", "XP", "Tesouro Selic 2029", "RENDA_FIXA", 560_000, "Tesouro Direto · vence 03/2029", 31_100),
      it("d9", "USER_B", "XP", "Trend DI", "FUNDOS", 215_000, undefined, 4_310),
      { ...it("d10", "USER_A", "XP", "PETR4", "ACOES", 365_000, "Ação · Petrobras PN", 21_500), ticker: "PETR4", quantity: 100, unitPrice: 3_650, paid: 343_500 },
      { ...it("d13", "USER_B", "XP", "PETR4", "ACOES", 182_500, "Ação · Petrobras PN", 6_200), ticker: "PETR4", quantity: 50, unitPrice: 3_650, paid: 176_300 },
      { ...it("d11", "USER_A", "XP", "HGLG11", "ACOES", 318_000, "Fundo imobiliário · CSHG Logística", -4_200), ticker: "HGLG11", quantity: 20, unitPrice: 15_900, paid: 322_200 },
      { ...it("d12", "USER_B", "XP", "IVVB11", "ACOES", 147_000, "ETF · iShares S&P 500", 12_300), ticker: "IVVB11", quantity: 5, unitPrice: 29_400 },
    ],
    cards: [
      { id: "dc1", owner: "USER_A", institution: "Nubank", name: "Nubank •8812", limit: 1_200_000, available: 730_000 },
      { id: "dc2", owner: "USER_B", institution: "PicPay", name: "PicPay •5058", limit: 600_000, available: 412_000 },
    ],
  };
}

/** Uma ação/FII vista pelo casal: as posições dos dois somadas, com a parte de cada um. */
export interface StockGroup {
  key: string;
  name: string;
  detail?: string;
  balance: Cents;
  /** Soma das quantidades, só se todas as posições informaram a quantidade. */
  quantity?: number;
  /** Preço atual de cada papel, só se o banco informou (igual para as duas posições). */
  unitPrice?: Cents;
  /** Quanto o casal pagou, só se o banco informou em TODAS as posições. */
  paid?: Cents;
  /** Rendimento informado pelo banco, só se veio em todas as posições. */
  profit?: Cents;
  positions: WealthItem[];
}

/** Agrupa as ações pelo código (ou pelo nome quando o banco não manda o código). */
export function groupStocks(items: WealthItem[]): StockGroup[] {
  const map = new Map<string, WealthItem[]>();
  for (const i of items) {
    const key = (i.ticker ?? i.name).toUpperCase();
    map.set(key, [...(map.get(key) ?? []), i]);
  }
  const all = <T>(list: (T | undefined)[]): T[] | null => (list.every((x) => x !== undefined) ? (list as T[]) : null);
  return [...map.entries()]
    .map(([key, positions]) => {
      const qty = all(positions.map((p) => p.quantity));
      const prices = all(positions.map((p) => p.unitPrice));
      const paid = all(positions.map((p) => p.paid));
      const profit = all(positions.map((p) => p.profit));
      return {
        key,
        name: positions[0].ticker ?? positions[0].name,
        detail: positions.find((p) => p.detail)?.detail,
        balance: positions.reduce((s, p) => s + p.balance, 0),
        quantity: qty ? qty.reduce((s, q) => s + q, 0) : undefined,
        // Preço de cada papel: só quando o banco informou para todas as posições e é o mesmo.
        unitPrice: prices && prices.every((p) => p === prices[0]) ? prices[0] : undefined,
        paid: paid ? paid.reduce((s, p) => s + p, 0) : undefined,
        profit: profit ? profit.reduce((s, p) => s + p, 0) : undefined,
        positions: [...positions].sort((a, b) => a.owner.localeCompare(b.owner)),
      };
    })
    .sort((a, b) => b.balance - a.balance);
}
