"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CandlestickChart, Check, CreditCard, Download, Eye, EyeOff, KeyRound, Loader2, Lock, LockOpen, Pencil, Percent, RefreshCw, Sparkles, TrendingDown, TrendingUp, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDerived, useFmt } from "@/lib/client/derived";
import { api, useStore } from "@/lib/client/store";
import type { Cents, UserId } from "@/lib/domain/types";
import { fakeStockCosts, fakeWealth, groupStocks, positionResult, sumResults, wealthTotals, type StockCosts, type StockGroup, type WealthSnapshot } from "@/lib/domain/wealth";
import { asOfLabel, belowHigh52, movers, periodChangePct, screenDividendDips, screenGrowthDips, sectorTrends, withYearHistory, yield12m, type MarketSnapshot, type Quote } from "@/lib/domain/market";
import { parseMoneyToCents } from "@/lib/domain/money";
import { cn } from "@/lib/utils";
import { PERSON } from "../home/colors";
import { Card, CardHeader } from "../ui/card";
import { IconBox } from "../ui/icon-box";

type Data = WealthSnapshot & { market: MarketSnapshot; costs: StockCosts };

interface VaultStatus {
  hasPassword: boolean;
  unlockedUntil: string | null;
  lockedUntil: string | null;
  canReset: boolean;
  setBy?: UserId;
}

const pillBtn =
  "inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 disabled:opacity-60";
const darkBtn = "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-zinc-900 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60";
const inputCls = "h-12 w-full rounded-2xl border border-zinc-200 bg-white px-4 pr-12 text-base text-zinc-900 outline-none focus:border-zinc-900";

function ago(iso?: string): string | null {
  if (!iso) return null;
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dd = Math.round(h / 24);
  return `há ${dd} dia${dd === 1 ? "" : "s"}`;
}

function minutesLeft(iso: string): number {
  return Math.max(1, Math.ceil((Date.parse(iso) - Date.now()) / 60_000));
}

/** Aba Ações: entra com senha; mostra a carteira de ações do casal e o mercado (só leitura). */
export function AcoesView() {
  const { toast } = useStore();
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unlocked = Boolean(status?.unlockedUntil && Date.parse(status.unlockedUntil) > Date.now());

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await api<VaultStatus>("/api/patrimonio/status"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api<Data>("/api/patrimonio"));
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === "LOCKED") {
        setData(null);
        void loadStatus();
      } else setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [loadStatus]);

  useEffect(() => void loadStatus(), [loadStatus]);
  useEffect(() => {
    if (unlocked && !data && !loading) void loadData();
  }, [unlocked, data, loading, loadData]);

  // Quando os 10 minutos acabam, a aba tranca sozinha (sem esperar uma chamada falhar).
  useEffect(() => {
    if (!status?.unlockedUntil) return;
    const ms = Date.parse(status.unlockedUntil) - Date.now();
    if (ms <= 0) return;
    const t = setTimeout(() => {
      setData(null);
      void loadStatus();
    }, ms + 500);
    return () => clearTimeout(t);
  }, [status?.unlockedUntil, loadStatus]);

  const lock = async () => {
    try {
      await api("/api/patrimonio/sair", { method: "POST" });
    } catch {
      /* o cookie vence sozinho */
    }
    setData(null);
    setStatus((s) => (s ? { ...s, unlockedUntil: null } : s));
  };

  if (!status && !error) {
    return (
      <div className="flex items-center justify-center py-24 text-zinc-500">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  if (!status) {
    return <Card className="text-sm text-rose-700">{error}</Card>;
  }

  if (!unlocked) {
    return (
      <Gate
        status={status}
        onUnlocked={(s) => {
          setStatus(s);
          setData(null);
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 pt-1">
        <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
          <LockOpen className="size-4 text-emerald-600" />
          Ações e mercado
        </h2>
        <div className="flex items-center gap-2">
          <button type="button" className={pillBtn} onClick={() => void loadData()} disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            Atualizar
          </button>
          <a className={pillBtn} href="/api/patrimonio/exportar" title="Baixa o que o banco enviou, para conferir os valores">
            <Download className="size-4" />
            Conferir
          </a>
          <button type="button" className={pillBtn} onClick={() => void lock()}>
            <Lock className="size-4" />
            Trancar
          </button>
        </div>
      </div>
      {error && (
        <Card className="flex items-start gap-3 border-rose-100 bg-rose-50 text-sm text-rose-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            {error}
            <button type="button" className="ml-2 underline" onClick={() => void loadData()}>
              Tentar de novo
            </button>
          </div>
        </Card>
      )}
      {!data && loading && (
        <Card className="flex items-center gap-3 text-sm text-zinc-500">
          <Loader2 className="size-4 animate-spin" />
          Buscando a carteira e as cotações… (pode levar alguns segundos)
        </Card>
      )}
      {data && <Stocks data={data} onToast={toast} onCosts={(costs) => setData((d) => (d ? { ...d, costs } : d))} />}
      <p className="px-1 text-xs text-zinc-400">
        A aba tranca sozinha {status.unlockedUntil ? `às ${new Date(status.unlockedUntil).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "em 10 minutos"}. Só leitura: o Corujinha não movimenta nada.
      </p>
    </div>
  );
}

/** Tela de senha: cria (primeira vez), entra, ou redefine logo depois de entrar com o Google. */
function Gate({ status, onUnlocked }: { status: VaultStatus; onUnlocked: (s: VaultStatus) => void }) {
  const d = useDerived();
  const [mode, setMode] = useState<"enter" | "create" | "reset">(status.hasPassword ? "enter" : "create");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [locked, setLocked] = useState(status.lockedUntil);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), [mode]);
  useEffect(() => {
    if (!locked) return;
    const t = setInterval(() => {
      if (Date.parse(locked) <= Date.now()) setLocked(null);
    }, 10_000);
    return () => clearInterval(t);
  }, [locked]);

  const creating = mode !== "enter";
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (creating) {
      if (pw.length < 4) return setMsg("Use pelo menos 4 caracteres.");
      if (pw !== pw2) return setMsg("As duas senhas não são iguais.");
    }
    setBusy(true);
    try {
      const s = creating
        ? await api<VaultStatus>("/api/patrimonio/senha", { method: "POST", body: JSON.stringify({ password: pw }) })
        : await api<VaultStatus>("/api/patrimonio/entrar", { method: "POST", body: JSON.stringify({ password: pw }) });
      setPw("");
      setPw2("");
      onUnlocked(s);
    } catch (err) {
      setMsg((err as Error).message);
      setPw("");
      setPw2("");
      // Pode ter travado agora: pergunta de novo a situação.
      try {
        const s = await api<VaultStatus>("/api/patrimonio/status");
        setLocked(s.lockedUntil);
      } catch {
        /* ignora */
      }
    } finally {
      setBusy(false);
    }
  };

  const setByName = status.setBy ? d.users[status.setBy].name.split(" ")[0] : null;

  return (
    <div className="mx-auto max-w-[440px] pt-6">
      <Card className="relative overflow-hidden p-6 text-center sm:p-8">
        <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-gradient-to-br from-brand-100 to-emerald-100 opacity-70 blur-2xl" />
        <div className="relative">
          <IconBox className="mx-auto size-14 rounded-2xl [&_svg]:size-7">{locked ? <Lock /> : creating ? <KeyRound /> : <Lock />}</IconBox>
          <h2 className="mt-4 text-lg font-bold text-zinc-900">
            {locked ? "Aba travada" : mode === "create" ? "Crie a senha da aba Ações" : mode === "reset" ? "Nova senha para a aba Ações" : "Aba Ações"}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            {locked
              ? `Muitas tentativas erradas. Tente de novo em ${minutesLeft(locked)} min.`
              : mode === "create"
                ? "Uma senha só para o casal. Ela protege a carteira de ações de quem pegar o celular desbloqueado."
                : mode === "reset"
                  ? "Você acabou de entrar com o Google, então pode criar uma senha nova. A antiga deixa de valer."
                  : `Digite a senha do casal para ver as ações e o mercado.${setByName ? ` (criada por ${setByName})` : ""}`}
          </p>
          {!locked && (
            <form className="mt-6 space-y-3 text-left" onSubmit={submit}>
              <div className="relative">
                <input
                  ref={inputRef}
                  type={show ? "text" : "password"}
                  inputMode="text"
                  autoComplete={creating ? "new-password" : "current-password"}
                  placeholder={creating ? "Nova senha" : "Senha"}
                  className={inputCls}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  maxLength={64}
                  required
                />
                <button
                  type="button"
                  aria-label={show ? "Esconder senha" : "Mostrar senha"}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-zinc-500"
                  onClick={() => setShow((v) => !v)}
                >
                  {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
              {creating && (
                <input
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Repita a senha"
                  className={inputCls}
                  value={pw2}
                  onChange={(e) => setPw2(e.target.value)}
                  maxLength={64}
                  required
                />
              )}
              {msg && <p className="rounded-2xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{msg}</p>}
              <button type="submit" className={darkBtn} disabled={busy || !pw}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : creating ? <KeyRound className="size-4" /> : <LockOpen className="size-4" />}
                {creating ? "Salvar senha e entrar" : "Entrar"}
              </button>
            </form>
          )}
          {mode === "enter" && !locked && (
            <p className="mt-4 text-xs text-zinc-500">
              Esqueceu?{" "}
              {status.canReset ? (
                <button type="button" className="font-semibold text-zinc-900 underline" onClick={() => { setMode("reset"); setMsg(null); }}>
                  Criar uma senha nova
                </button>
              ) : (
                <>Saia do app (Configurações → Sair) e entre de novo com o Google: aí dá para criar uma senha nova.</>
              )}
            </p>
          )}
          {mode === "reset" && (
            <button type="button" className="mt-4 text-xs font-semibold text-zinc-900 underline" onClick={() => { setMode("enter"); setMsg(null); }}>
              Lembrei, voltar
            </button>
          )}
        </div>
      </Card>
    </div>
  );
}


const pct = (v: number, digits = 1) => `${v > 0 ? "+" : ""}${v.toFixed(digits).replace(".", ",")}%`;
const tone = (v: number) => (v > 0 ? "text-emerald-600" : v < 0 ? "text-rose-600" : "text-zinc-500");
const qty = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 4 })} ${n === 1 ? "papel" : "papéis"}`;

/** Linha fininha com os fechamentos (anima desenhando). */
function Spark({ values, className }: { values?: number[]; className?: string }) {
  if (!values || values.length < 2) return null;
  const w = 120;
  const h = 32;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - ((v - min) / span) * (h - 4) - 2).toFixed(1)}`).join(" ");
  const up = values[values.length - 1] >= values[0];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-8 w-[120px]", className)} aria-hidden>
      <motion.polyline
        fill="none"
        stroke={up ? "#059669" : "#e11d48"}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
      />
    </svg>
  );
}

function Logo({ q, size = "size-9" }: { q: Quote; size?: string }) {
  return q.logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={q.logo} alt="" className={cn(size, "shrink-0 rounded-xl bg-white object-contain ring-1 ring-zinc-100")} />
  ) : (
    <span className={cn(size, "flex shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-[11px] font-bold text-zinc-600")}>{q.ticker.slice(0, 4)}</span>
  );
}

function Stocks({ data: raw, onToast, onCosts }: { data: Data; onToast: (m: string, tone?: "error") => void; onCosts: (c: StockCosts) => void }) {
  const { view, fakeSeed } = useStore();
  const d = useDerived();
  const data = useMemo(() => (fakeSeed ? { ...fakeWealth(fakeSeed, raw), market: raw.market, costs: fakeStockCosts(fakeSeed, raw.costs) } : raw), [raw, fakeSeed]);
  const costs = data.costs;
  const saveCost = async (ticker: string, owner: UserId, avgPrice: number | null) => {
    if (fakeSeed) {
      onToast("Desligue os valores fictícios para cadastrar o preço de compra.", "error");
      return false;
    }
    try {
      const r = await api<{ costs: StockCosts }>("/api/patrimonio/compras", { method: "PUT", body: JSON.stringify({ ticker, owner, avgPrice }) });
      onCosts(r.costs);
      return true;
    } catch (e) {
      onToast((e as Error).message, "error");
      return false;
    }
  };
  const market = data.market;
  const items = useMemo(() => data.items.filter((i) => view === "COUPLE" || i.owner === view), [data.items, view]);
  const cards = useMemo(() => data.cards.filter((c) => view === "COUPLE" || c.owner === view), [data.cards, view]);
  const totals = useMemo(() => wealthTotals(items), [items]);
  const groups = useMemo(() => groupStocks(items), [items]);
  const results = useMemo(() => sumResults(items.map((p) => positionResult(p, costs))), [items, costs]);
  const fmt = useFmt(totals.total);
  const first = (u: UserId) => d.users[u].name.split(" ")[0];
  const quoteOf = useMemo(() => new Map([...market.held, ...market.universe].map((q) => [q.ticker, q])), [market]);
  const withErrors = data.institutions.filter((i) => i.error);
  // Quanto pagamos, só se o banco informou em todas as posições.
  const paidAll = groups.every((g) => g.paid !== undefined) && groups.length ? groups.reduce((s, g) => s + (g.paid ?? 0), 0) : undefined;
  const profitAll = groups.every((g) => g.profit !== undefined) && groups.length ? groups.reduce((s, g) => s + (g.profit ?? 0), 0) : undefined;
  const heldTickers = new Set(groups.map((g) => g.key));
  const screened = useMemo(() => screenDividendDips([...market.universe, ...market.held.filter((q) => !market.universe.some((u) => u.ticker === q.ticker))]), [market]);
  const watched = useMemo(() => [...market.universe, ...market.held.filter((q) => !market.universe.some((u) => u.ticker === q.ticker))], [market]);
  const growthDips = useMemo(() => screenGrowthDips(watched), [watched]);
  const yearCovered = useMemo(() => withYearHistory(watched), [watched]);
  const trends = useMemo(() => sectorTrends(market.universe), [market.universe]);
  const mv = useMemo(() => movers(market.universe, 4), [market.universe]);

  useEffect(() => {
    if (data.demo) onToast("Modo demonstração: carteira e cotações de exemplo.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.demo]);

  return (
    <>
      {withErrors.length > 0 && (
        <Card className="flex items-start gap-3 border-amber-100 bg-amber-50 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            {withErrors.map((i) => (
              <p key={i.itemId}>
                <b>{i.name}</b> ({first(i.owner)}): {i.error}
              </p>
            ))}
          </div>
        </Card>
      )}
      {market.error && (
        <Card className="flex items-start gap-3 border-amber-100 bg-amber-50 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>Cotações indisponíveis agora: {market.error}</p>
        </Card>
      )}

      {/* Resumo */}
      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <Card className="relative overflow-hidden">
          <div className="pointer-events-none absolute -top-10 -right-10 size-44 rounded-full bg-gradient-to-br from-brand-100 via-sky-100 to-emerald-100 opacity-80 blur-2xl" />
          <div className="relative">
            <p className="text-xs text-zinc-500">Investido em ações {view === "COUPLE" ? "pelo casal" : `por ${first(view)}`}</p>
            <motion.p key={totals.total} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-1 text-4xl font-bold tracking-tight text-zinc-900">
              {fmt.privacy ? "100%" : fmt.money(totals.total)}
            </motion.p>
            <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <Stat
                label="Compramos por"
                value={results.cost !== undefined ? fmt.money(results.cost) : paidAll !== undefined ? fmt.money(paidAll) : "cadastre abaixo"}
                muted={results.cost === undefined && paidAll === undefined}
              />
              <Stat
                label={results.profit !== undefined ? "Lucro ou prejuízo" : profitAll !== undefined ? "Rendimento (banco)" : "Lucro ou prejuízo"}
                value={
                  results.profit !== undefined
                    ? `${fmt.money(results.profit, undefined, { signed: true })}${results.profitPct !== undefined && !fmt.privacy ? ` (${pct(results.profitPct)})` : ""}`
                    : profitAll !== undefined
                      ? fmt.money(profitAll, undefined, { signed: true })
                      : "falta o preço de compra"
                }
                tone={results.profit !== undefined ? tone(results.profit) : profitAll !== undefined ? tone(profitAll) : undefined}
                muted={results.profit === undefined && profitAll === undefined}
              />
              <Stat label="Papéis diferentes" value={String(groups.length)} />
            </div>
            {results.cost === undefined && groups.length > 0 && (
              <p className="mt-2 text-[11px] text-zinc-500">Para ver o lucro de tudo, cadastre o preço médio de compra de cada ação (lápis em cada linha).</p>
            )}
            {view === "COUPLE" && totals.total > 0 && (
              <div className="mt-5">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-zinc-100">
                  {(["USER_A", "USER_B"] as UserId[]).map((u) => (
                    <motion.div key={u} initial={{ width: 0 }} animate={{ width: `${(100 * totals.byOwner[u]) / totals.total}%` }} transition={{ duration: 0.6, ease: "easeOut" }} style={{ background: PERSON[u].bg }} />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-xs text-zinc-600">
                  {(["USER_A", "USER_B"] as UserId[]).map((u) => (
                    <span key={u} className="flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ background: PERSON[u].bg }} />
                      {first(u)} · {fmt.pct((100 * totals.byOwner[u]) / totals.total)}
                      {!fmt.privacy && <span className="text-zinc-400">({fmt.money(totals.byOwner[u])})</span>}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title={asOfLabel(market.ibov?.asOf) === "hoje" ? "Bolsa hoje" : "Bolsa (último fechamento)"} subtitle={market.configured ? "Ibovespa, últimos 3 meses" : "Cotações desligadas"} />
          {market.ibov ? (
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-2xl font-bold text-zinc-900">{market.ibov.value.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</p>
                <p className={cn("text-sm font-semibold", tone(market.ibov.dayChangePct))}>{pct(market.ibov.dayChangePct, 2)} {asOfLabel(market.ibov.asOf)}</p>
                {periodChangePct(market.ibov.closes) !== undefined && (
                  <p className="text-xs text-zinc-500">{pct(periodChangePct(market.ibov.closes)!)} em 3 meses</p>
                )}
              </div>
              <Spark values={market.ibov.closes} className="h-12 w-[140px]" />
            </div>
          ) : (
            <p className="text-sm text-zinc-500">
              {market.configured ? "Sem dados do Ibovespa agora." : "Para ver cotações, dividendos e tendências, configure a variável BRAPI_TOKEN (token gratuito em brapi.dev)."}
            </p>
          )}
          {trends.length > 0 && (
            <ul className="mt-3 space-y-1.5 border-t border-zinc-100 pt-3">
              {[...trends.slice(0, 2), ...trends.slice(-2)].filter((t, i, a) => a.indexOf(t) === i).map((t) => (
                <li key={t.sector} className="flex items-center justify-between text-xs">
                  <span className="truncate text-zinc-600">{t.sector}</span>
                  <span className={cn("font-semibold", tone(t.avgChangePct))}>{pct(t.avgChangePct)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Carteira */}
      <Card>
        <CardHeader
          icon={<IconBox><CandlestickChart /></IconBox>}
          title="Nossa carteira"
          subtitle={groups.length ? `${groups.length} ${groups.length === 1 ? "papel" : "papéis"} · o que o banco informou` : "Nada por enquanto"}
          action={groups.length ? <span className="text-sm font-bold text-zinc-900">{fmt.money(totals.total)}</span> : undefined}
        />
        {groups.length ? (
          <ul className="divide-y divide-zinc-100">
            {groups.map((g) => (
              <HoldingRow key={g.key} group={g} quote={quoteOf.get(g.key)} costs={costs} onSave={saveCost} money={fmt.money} privacy={fmt.privacy} couple={view === "COUPLE"} nameOf={first} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">Nenhuma ação, FII ou ETF veio pelas conexões. Se a corretora não enviar pelo Open Finance, eles não aparecem aqui.</p>
        )}
      </Card>

      {/* Filtro de oportunidades */}
      {market.configured && (
        <Card>
          <CardHeader
            icon={<IconBox><Sparkles /></IconBox>}
            title="Pagam dividendos e estão em baixa"
            subtitle={`Filtro por regras: dividendos ≥ 6% em 12 meses e preço ≥ 15% abaixo da máxima do ano · ${market.universe.length} maiores da bolsa`}
          />
          {screened.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {screened.slice(0, 8).map(({ quote: q, yieldPct, belowHighPct, reasons }) => (
                <li key={q.ticker} className="rounded-2xl border border-zinc-100 p-3">
                  <div className="flex items-center gap-3">
                    <Logo q={q} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                        {q.ticker}
                        {heldTickers.has(q.ticker) && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">na carteira</span>}
                      </p>
                      <p className="truncate text-xs text-zinc-500">{q.name}{q.sector ? ` · ${q.sector}` : ""}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-zinc-900">{fmt.privacy ? "•••" : fmt.money(q.price)}</p>
                      <p className={cn("text-xs font-semibold", tone(q.dayChangePct))}>{pct(q.dayChangePct)} {asOfLabel(q.asOf)}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"><Percent className="size-3" />{yieldPct.toFixed(1).replace(".", ",")}% dividendos</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700"><TrendingDown className="size-3" />{belowHighPct.toFixed(0)}% da máxima</span>
                    <Spark values={q.closes} className="ml-auto h-6 w-[80px]" />
                  </div>
                  <ul className="mt-2 list-disc pl-4 text-[11px] text-zinc-500">
                    {reasons.map((r) => <li key={r}>{r}</li>)}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-zinc-500">{market.universe.length ? "Nenhum papel das maiores empresas bate as duas regras hoje." : "Sem cotações agora."}</p>
          )}
          <p className="mt-3 text-[11px] text-zinc-400">É só um filtro com números da bolsa, não é recomendação. Antes de investir, olhe a empresa com calma.</p>
        </Card>
      )}

      {/* Filtro do Bruno: cresceu no ano, caiu no mês */}
      {market.configured && (
        <Card>
          <CardHeader
            icon={<IconBox><TrendingUp /></IconBox>}
            title="Cresceram no ano, mas caíram no mês"
            subtitle={`Filtro por regras: preço acima do de 12 meses atrás e pelo menos 15% abaixo do de 30 dias atrás · ${market.universe.length} maiores da bolsa + nossa carteira`}
          />
          {growthDips.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {growthDips.map(({ quote: q, change12mPct, change1mPct, reasons }) => (
                <li key={q.ticker} className="rounded-2xl border border-zinc-100 p-3">
                  <div className="flex items-center gap-3">
                    <Logo q={q} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                        {q.ticker}
                        {heldTickers.has(q.ticker) && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">na carteira</span>}
                      </p>
                      <p className="truncate text-xs text-zinc-500">{q.name}{q.sector ? ` · ${q.sector}` : ""}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-zinc-900">{fmt.privacy ? "•••" : fmt.money(q.price)}</p>
                      <p className={cn("text-xs font-semibold", tone(q.dayChangePct))}>{pct(q.dayChangePct)} {asOfLabel(q.asOf)}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"><TrendingUp className="size-3" />{pct(change12mPct)} em 12 meses</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700"><TrendingDown className="size-3" />{pct(change1mPct)} em 30 dias</span>
                    <Spark values={q.closes} className="ml-auto h-6 w-[80px]" />
                  </div>
                  <ul className="mt-2 list-disc pl-4 text-[11px] text-zinc-500">
                    {reasons.map((r) => <li key={r}>{r}</li>)}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-zinc-500">
              {!watched.length
                ? "Sem cotações agora."
                : !yearCovered
                  ? "A bolsa não mandou 1 ano de histórico para estes papéis, então não dá para aplicar o filtro."
                  : "Nenhum papel observado bate as duas regras hoje."}
            </p>
          )}
          {yearCovered > 0 && yearCovered < watched.length && (
            <p className="mt-2 text-[11px] text-zinc-400">{watched.length - yearCovered} papel(is) sem 1 ano de histórico ficaram de fora.</p>
          )}
          <p className="mt-3 text-[11px] text-zinc-400">É só um filtro com números da bolsa, não é recomendação. Antes de investir, olhe a empresa com calma.</p>
        </Card>
      )}

      {/* Altas e baixas */}
      {market.universe.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {[
            { title: "Maiores altas do dia", list: mv.up, icon: <ArrowUpRight /> },
            { title: "Maiores baixas do dia", list: mv.down, icon: <ArrowDownRight /> },
          ].map(({ title, list, icon }) => (
            <Card key={title}>
              <CardHeader icon={<IconBox>{icon}</IconBox>} title={title} subtitle="Entre as maiores da bolsa" />
              <ul className="divide-y divide-zinc-100">
                {list.map((q) => (
                  <li key={q.ticker} className="flex items-center gap-3 py-2">
                    <Logo q={q} size="size-8" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-zinc-900">{q.ticker}{heldTickers.has(q.ticker) ? <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">na carteira</span> : null}</p>
                      <p className="truncate text-xs text-zinc-500">{q.name}</p>
                    </div>
                    <span className={cn("text-sm font-bold", tone(q.dayChangePct))}>{pct(q.dayChangePct)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {/* Limites dos cartões */}
      {cards.length > 0 && (
        <Card>
          <CardHeader icon={<IconBox><CreditCard /></IconBox>} title="Limite dos cartões" subtitle="Quanto ainda dá para usar" />
          <ul className="grid gap-3 sm:grid-cols-2">
            {cards.map((c) => {
              const used = Math.max(0, c.limit - c.available);
              const p = Math.min(100, (100 * used) / Math.max(1, c.limit));
              return (
                <li key={c.id} className="rounded-2xl border border-zinc-100 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-semibold text-zinc-900">
                      <span className="size-2 rounded-full" style={{ background: PERSON[c.owner].bg }} />
                      {c.name}
                    </span>
                    <span className="text-zinc-500">{fmt.pct(p)} usado</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-100">
                    <motion.div className={cn("h-full rounded-full", p > 80 ? "bg-rose-500" : p > 50 ? "bg-amber-400" : "bg-emerald-500")} initial={{ width: 0 }} animate={{ width: `${p}%` }} transition={{ duration: 0.5, ease: "easeOut" }} />
                  </div>
                  {!fmt.privacy && (
                    <p className="mt-1.5 text-xs text-zinc-500">
                      Disponível <b className="text-zinc-800">{fmt.money(c.available)}</b> de {fmt.money(c.limit)}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <p className="px-1 text-xs text-zinc-400">
        {data.demo ? "Dados de exemplo (modo demonstração)." : `Carteira: ${data.institutions.map((i) => i.name).join(", ")} via Open Finance.`}
        {market.configured && !data.demo ? " Cotações: brapi.dev (B3), com até 15 min de atraso; à noite e no fim de semana vale o último fechamento." : ""} Só o preço de compra que vocês cadastram fica salvo (criptografado, junto com a senha da aba).
      </p>
    </>
  );
}

function Stat({ label, value, tone: t, muted }: { label: string; value: string; tone?: string; muted?: boolean }) {
  return (
    <div className="rounded-2xl bg-zinc-50 px-3 py-2">
      <p className="text-[11px] text-zinc-500">{label}</p>
      <p className={cn("truncate text-sm font-bold text-zinc-900", t, muted && "text-zinc-400 font-semibold")}>{value}</p>
    </div>
  );
}

/**
 * Um papel da carteira: o que o banco informou (quantidade, quanto pagamos, quanto vale) e,
 * ao lado, a cotação da bolsa (preço agora, variação do dia, dividendos, distância da máxima).
 * O que o banco não informou aparece como "não informado", nunca é calculado.
 */
function HoldingRow({
  group: g,
  quote: q,
  costs,
  onSave,
  money,
  privacy,
  couple,
  nameOf,
}: {
  group: StockGroup;
  quote?: Quote;
  costs: StockCosts;
  onSave: (ticker: string, owner: UserId, avgPrice: number | null) => Promise<boolean>;
  money: (c: number, b?: number, o?: { signed?: boolean }) => string;
  privacy: boolean;
  couple: boolean;
  nameOf: (u: UserId) => string;
}) {
  const owners = new Set(g.positions.map((p) => p.owner));
  const shared = couple && owners.size > 1;
  const res = g.positions.map((p) => positionResult(p, costs));
  const total = sumResults(res);
  const y = q ? yield12m(q) : undefined;
  const b = q ? belowHigh52(q) : undefined;
  const cell = (label: string, v?: Cents, opts?: { signed?: boolean; tone?: string }) => (
    <div className="rounded-xl bg-zinc-50 px-2.5 py-1.5">
      <p className="text-[10px] text-zinc-500">{label}</p>
      <p className={cn("text-xs font-semibold", v === undefined ? "text-zinc-400" : (opts?.tone ?? "text-zinc-900"))}>
        {v === undefined ? "não informado" : privacy ? "•••" : money(v, undefined, opts?.signed ? { signed: true } : undefined)}
      </p>
    </div>
  );
  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        {q ? <Logo q={q} /> : <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-[11px] font-bold text-zinc-600">{g.name.slice(0, 4)}</span>}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-zinc-900">
            {g.name}
            {g.quantity !== undefined && <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-600">{qty(g.quantity)}</span>}
            {shared ? (
              <span className="flex -space-x-1">
                <span className="size-2.5 rounded-full ring-2 ring-white" style={{ background: PERSON.USER_A.bg }} />
                <span className="size-2.5 rounded-full ring-2 ring-white" style={{ background: PERSON.USER_B.bg }} />
              </span>
            ) : (
              <span className="size-2.5 rounded-full" style={{ background: PERSON[g.positions[0].owner].bg }} />
            )}
          </p>
          <p className="truncate text-xs text-zinc-500">
            {q?.name ?? g.detail ?? ""}
            {couple && !shared ? ` · ${nameOf(g.positions[0].owner)}` : shared ? " · os dois" : ""}
            {q?.sector ? ` · ${q.sector}` : ""}
          </p>
        </div>
        <Spark values={q?.closes} className="hidden sm:block" />
        <div className="text-right">
          <p className="text-sm font-semibold text-zinc-900">{money(g.balance)}</p>
          {q && <p className={cn("text-xs font-semibold", tone(q.dayChangePct))}>{pct(q.dayChangePct)} {asOfLabel(q.asOf)}</p>}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 pl-12 sm:grid-cols-4">
        {cell(total.cost !== undefined ? "Compramos por (cadastrado)" : "Compramos por (banco)", total.cost ?? g.paid)}
        {cell("Vale hoje (banco)", g.balance)}
        {total.profit !== undefined ? (
          <div className="rounded-xl bg-zinc-50 px-2.5 py-1.5">
            <p className="text-[10px] text-zinc-500">Lucro ou prejuízo</p>
            <p className={cn("text-xs font-semibold", tone(total.profit))}>
              {privacy ? "•••" : `${money(total.profit, undefined, { signed: true })}${total.profitPct !== undefined ? ` (${pct(total.profitPct)})` : ""}`}
            </p>
          </div>
        ) : (
          cell("Preço de cada (banco)", g.unitPrice)
        )}
        {cell(q && asOfLabel(q.asOf) !== "hoje" ? `Bolsa (${asOfLabel(q.asOf)})` : "Preço na bolsa agora", q?.price)}
      </div>
      {q && (
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-12 text-[11px]">
          {y !== undefined && y > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700"><Percent className="size-3" />{y.toFixed(1).replace(".", ",")}% em dividendos (12 meses)</span>
          ) : y === 0 ? (
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-500">sem dividendos nos últimos 12 meses</span>
          ) : (
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-500">dividendos não informados</span>
          )}
          {b !== undefined && (
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold", b >= 15 ? "bg-rose-50 text-rose-700" : "bg-zinc-100 text-zinc-600")}>
              {b >= 15 ? <TrendingDown className="size-3" /> : <TrendingUp className="size-3" />}
              {b.toFixed(0)}% abaixo da máxima do ano
            </span>
          )}
          {q.pe !== undefined && <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">P/L {q.pe.toFixed(1).replace(".", ",")}</span>}
          {q.lastDividendAt && <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">último dividendo {q.lastDividendAt.split("-").reverse().join("/")}</span>}
        </div>
      )}
      <ul className="mt-2 space-y-1.5 pl-12">
        {g.positions.map((p, i) => (
          <PositionLine key={p.id} ticker={g.key} owner={p.owner} name={nameOf(p.owner)} quantity={p.quantity} balance={p.balance} bankPaid={p.paid} result={res[i]} onSave={onSave} money={money} privacy={privacy} />
        ))}
      </ul>
    </li>
  );
}

/** Uma pessoa dentro do papel: quantidade, preço médio que ela cadastrou (editável) e o lucro. */
function PositionLine({
  ticker,
  owner,
  name,
  quantity,
  balance,
  bankPaid,
  result,
  onSave,
  money,
  privacy,
}: {
  ticker: string;
  owner: UserId;
  name: string;
  quantity?: number;
  balance: Cents;
  bankPaid?: Cents;
  result: ReturnType<typeof positionResult>;
  onSave: (ticker: string, owner: UserId, avgPrice: number | null) => Promise<boolean>;
  money: (c: number, b?: number, o?: { signed?: boolean }) => string;
  privacy: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const open = () => {
    setRaw(result.avgPrice !== undefined ? (result.avgPrice / 100).toFixed(2).replace(".", ",") : "");
    setEditing(true);
  };
  const save = async () => {
    const v = raw.trim() === "" ? null : parseMoneyToCents(raw);
    if (v !== null && (v === null || v <= 0)) return;
    setBusy(true);
    const ok = await onSave(ticker, owner, v);
    setBusy(false);
    if (ok) setEditing(false);
  };
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600">
      <span className="size-2 rounded-full" style={{ background: PERSON[owner].bg }} />
      <span className="font-medium text-zinc-800">{name}</span>
      {quantity !== undefined && <span>· {qty(quantity)}</span>}
      {editing ? (
        <span className="inline-flex items-center gap-1">
          <span>· preço médio R$</span>
          <input
            autoFocus
            inputMode="decimal"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void save();
              if (e.key === "Escape") setEditing(false);
            }}
            placeholder="0,00"
            className="h-7 w-24 rounded-lg border border-zinc-300 px-2 text-xs text-zinc-900 outline-none focus:border-zinc-900"
            aria-label={`Preço médio de compra de ${ticker} (${name})`}
          />
          <button type="button" aria-label="Salvar" className="inline-flex size-7 items-center justify-center rounded-full bg-zinc-900 text-white disabled:opacity-60" disabled={busy} onClick={() => void save()}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          </button>
          <button type="button" aria-label="Cancelar" className="inline-flex size-7 items-center justify-center rounded-full border border-zinc-300 text-zinc-600" onClick={() => setEditing(false)}>
            <X className="size-3.5" />
          </button>
        </span>
      ) : (
        <button type="button" className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700 hover:bg-zinc-200" onClick={open} title="Cadastrar o preço médio pago por papel">
          <Pencil className="size-3" />
          {result.avgPrice !== undefined ? (privacy ? "preço médio •••" : `preço médio ${money(result.avgPrice)}`) : "cadastrar preço de compra"}
        </button>
      )}
      {!editing && result.avgPrice === undefined && bankPaid !== undefined && !privacy && <span className="text-zinc-400">(banco: comprou por {money(bankPaid)})</span>}
      {!editing && result.avgPrice !== undefined && quantity === undefined && <span className="text-zinc-400">(sem a quantidade do banco, não dá para calcular o lucro)</span>}
      <span className="ml-auto text-right">
        <span className="font-semibold text-zinc-800">{money(balance)}</span>
        {result.profit !== undefined && (
          <span className={cn("ml-2 font-semibold", tone(result.profit))}>
            {privacy ? "" : `${money(result.profit, undefined, { signed: true })}${result.profitPct !== undefined ? ` (${pct(result.profitPct)})` : ""}`}
          </span>
        )}
      </span>
    </li>
  );
}
