"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CandlestickChart, CreditCard, Download, Eye, EyeOff, KeyRound, Landmark, Loader2, Lock, LockOpen, PiggyBank, RefreshCw, TrendingUp, Wallet } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDerived, useFmt } from "@/lib/client/derived";
import { api, useStore } from "@/lib/client/store";
import type { Cents, UserId } from "@/lib/domain/types";
import { fakeWealth, GROUP_LABEL, GROUP_ORDER, GROUPS_ALWAYS, groupStocks, wealthTotals, type StockGroup, type WealthGroup, type WealthItem, type WealthSnapshot } from "@/lib/domain/wealth";
import { cn } from "@/lib/utils";
import { PERSON } from "../home/colors";
import { Card, CardHeader } from "../ui/card";
import { IconBox } from "../ui/icon-box";

interface VaultStatus {
  hasPassword: boolean;
  unlockedUntil: string | null;
  lockedUntil: string | null;
  canReset: boolean;
  setBy?: UserId;
}

const GROUP_ICON: Record<WealthGroup, React.ReactNode> = {
  CONTA: <Wallet />,
  COFRINHO: <PiggyBank />,
  RENDA_FIXA: <Landmark />,
  FUNDOS: <TrendingUp />,
  ACOES: <CandlestickChart />,
  PREVIDENCIA: <Landmark />,
  OUTROS: <Wallet />,
};

const EMPTY: Partial<Record<WealthGroup, string>> = {
  CONTA: "Nenhuma conta corrente ou poupança nas conexões.",
  COFRINHO: "Nenhum cofrinho ou caixinha encontrado nas conexões.",
  RENDA_FIXA: "Nenhum CDB, Tesouro ou outro título de renda fixa nas conexões.",
  ACOES: "Nenhuma ação, FII ou ETF nas conexões. Se a corretora não enviar pelo Open Finance, eles não aparecem aqui.",
};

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

/** Aba Saldos: entra com senha; mostra contas, cofrinhos e investimentos do casal (só leitura). */
export function SaldosView() {
  const { toast } = useStore();
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [data, setData] = useState<WealthSnapshot | null>(null);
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
      setData(await api<WealthSnapshot>("/api/patrimonio"));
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
          Saldos e investimentos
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
          Buscando os saldos nos bancos… (pode levar alguns segundos)
        </Card>
      )}
      {data && <Wealth data={data} onLock={lock} onToast={toast} />}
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
            {locked ? "Aba travada" : mode === "create" ? "Crie a senha da aba Saldos" : mode === "reset" ? "Nova senha para a aba Saldos" : "Aba Saldos"}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            {locked
              ? `Muitas tentativas erradas. Tente de novo em ${minutesLeft(locked)} min.`
              : mode === "create"
                ? "Uma senha só para o casal. Ela protege os saldos, cofrinhos e investimentos de quem pegar o celular desbloqueado."
                : mode === "reset"
                  ? "Você acabou de entrar com o Google, então pode criar uma senha nova. A antiga deixa de valer."
                  : `Digite a senha do casal para ver saldos, cofrinhos e investimentos.${setByName ? ` (criada por ${setByName})` : ""}`}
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

function Wealth({ data: raw, onToast }: { data: WealthSnapshot; onLock: () => void; onToast: (m: string) => void }) {
  const { view, fakeSeed } = useStore();
  const d = useDerived();
  const data = useMemo(() => (fakeSeed ? fakeWealth(fakeSeed, raw) : raw), [raw, fakeSeed]);
  const items = useMemo(() => data.items.filter((i) => view === "COUPLE" || i.owner === view), [data.items, view]);
  const cards = useMemo(() => data.cards.filter((c) => view === "COUPLE" || c.owner === view), [data.cards, view]);
  const totals = useMemo(() => wealthTotals(items), [items]);
  const fmt = useFmt(totals.total);
  const first = (u: UserId) => d.users[u].name.split(" ")[0];
  const invested = totals.total - totals.byGroup.CONTA;
  const profit = items.reduce((s, i) => s + (i.profit ?? 0), 0);
  const withErrors = data.institutions.filter((i) => i.error);
  const groups = GROUP_ORDER.map((g) => ({ g, list: items.filter((i) => i.group === g).sort((a, b) => b.balance - a.balance) })).filter(
    (x) => x.list.length || GROUPS_ALWAYS.includes(x.g),
  );
  const updated = data.institutions.map((i) => i.updatedAt).filter(Boolean).sort()[0];

  useEffect(() => {
    if (data.demo) onToast("Modo demonstração: saldos de exemplo.");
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

      {/* Resumo */}
      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <Card className="relative overflow-hidden">
          <div className="pointer-events-none absolute -top-10 -right-10 size-44 rounded-full bg-gradient-to-br from-brand-100 via-sky-100 to-emerald-100 opacity-80 blur-2xl" />
          <div className="relative">
            <p className="text-xs text-zinc-500">Patrimônio {view === "COUPLE" ? "do casal" : `de ${first(view)}`}</p>
            <motion.p key={totals.total} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-1 text-4xl font-bold tracking-tight text-zinc-900">
              {fmt.privacy ? "100%" : fmt.money(totals.total)}
            </motion.p>
            <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <Stat label="Nas contas" value={fmt.money(totals.byGroup.CONTA)} />
              <Stat label="Guardado e investido" value={fmt.money(invested)} />
              <Stat label="Rendimento" value={profit ? fmt.money(profit, undefined, { signed: true }) : "—"} tone={profit > 0 ? "text-emerald-600" : undefined} />
            </div>
            {view === "COUPLE" && totals.total > 0 && (
              <div className="mt-5">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-zinc-100">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${(100 * totals.byOwner.USER_A) / totals.total}%` }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    style={{ background: PERSON.USER_A.bg }}
                  />
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${(100 * totals.byOwner.USER_B) / totals.total}%` }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    style={{ background: PERSON.USER_B.bg }}
                  />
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
          <CardHeader title="Onde está" subtitle="Por tipo" />
          <ul className="space-y-2.5">
            {GROUP_ORDER.filter((g) => totals.byGroup[g] > 0).map((g, i) => {
              const pct = (100 * totals.byGroup[g]) / Math.max(1, totals.total);
              return (
                <li key={g}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-zinc-700">{GROUP_LABEL[g]}</span>
                    <span className="font-semibold text-zinc-900">{fmt.privacy ? fmt.pct(pct) : fmt.money(totals.byGroup[g])}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-100">
                    <motion.div
                      className="h-full rounded-full bg-zinc-900"
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.5, delay: 0.05 * i, ease: "easeOut" }}
                    />
                  </div>
                </li>
              );
            })}
            {totals.total === 0 && <li className="text-sm text-zinc-500">Nenhum saldo encontrado nas conexões.</li>}
          </ul>
        </Card>
      </div>

      {/* Grupos */}
      <AnimatePresence initial={false}>
        {groups.map(({ g, list }) => (
          <motion.div key={g} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Card>
              <CardHeader
                icon={<IconBox>{GROUP_ICON[g]}</IconBox>}
                title={GROUP_LABEL[g]}
                subtitle={(() => {
                  const n = g === "ACOES" ? groupStocks(list).length : list.length;
                  return n ? `${n} ${n === 1 ? "item" : "itens"}` : "Nada por enquanto";
                })()}
                action={list.length ? <span className="text-sm font-bold text-zinc-900">{fmt.money(totals.byGroup[g])}</span> : undefined}
              />
              {list.length && g === "ACOES" ? (
                <ul className="divide-y divide-zinc-100">
                  {groupStocks(list).map((sg) => (
                    <StockRow key={sg.key} group={sg} money={fmt.money} privacy={fmt.privacy} couple={view === "COUPLE"} nameOf={first} />
                  ))}
                </ul>
              ) : list.length ? (
                <ul className="divide-y divide-zinc-100">
                  {list.map((i) => (
                    <Row key={i.id} item={i} money={fmt.money} privacy={fmt.privacy} showOwner={view === "COUPLE"} ownerName={first(i.owner)} />
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-zinc-500">{EMPTY[g]}</p>
              )}
            </Card>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Limites dos cartões */}
      {cards.length > 0 && (
        <Card>
          <CardHeader icon={<IconBox><CreditCard /></IconBox>} title="Limite dos cartões" subtitle="Quanto ainda dá para usar" />
          <ul className="grid gap-3 sm:grid-cols-2">
            {cards.map((c) => {
              const used = Math.max(0, c.limit - c.available);
              const pct = Math.min(100, (100 * used) / Math.max(1, c.limit));
              return (
                <li key={c.id} className="rounded-2xl border border-zinc-100 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-semibold text-zinc-900">
                      <span className="size-2 rounded-full" style={{ background: PERSON[c.owner].bg }} />
                      {c.name}
                    </span>
                    <span className="text-zinc-500">{fmt.pct(pct)} usado</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-100">
                    <motion.div
                      className={cn("h-full rounded-full", pct > 80 ? "bg-rose-500" : pct > 50 ? "bg-amber-400" : "bg-emerald-500")}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.5, ease: "easeOut" }}
                    />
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
        {data.demo ? "Dados de exemplo (modo demonstração)." : `Bancos: ${data.institutions.map((i) => i.name).join(", ")}.`}
        {updated && !data.demo ? ` Última leitura do banco ${ago(updated)}.` : ""} Nada daqui fica salvo no Corujinha.
      </p>
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl bg-zinc-50 px-3 py-2">
      <p className="text-[11px] text-zinc-500">{label}</p>
      <p className={cn("truncate text-sm font-bold text-zinc-900", tone)}>{value}</p>
    </div>
  );
}

function Row({
  item,
  money,
  privacy,
  showOwner,
  ownerName,
}: {
  item: WealthItem;
  money: (c: number, b?: number, o?: { signed?: boolean }) => string;
  privacy: boolean;
  showOwner: boolean;
  ownerName: string;
}) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: PERSON[item.owner].bg }} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-zinc-900">{item.name}</p>
        <p className="truncate text-xs text-zinc-500">
          {item.institution}
          {showOwner ? ` · ${ownerName}` : ""}
          {item.detail ? ` · ${item.detail}` : ""}
        </p>
      </div>
      <div className="text-right">
        <p className="text-sm font-semibold text-zinc-900">{money(item.balance)}</p>
        {item.profit !== undefined && <p className={cn("text-xs", item.profit >= 0 ? "text-emerald-600" : "text-rose-600")}>{money(item.profit, undefined, { signed: true })}</p>}
        {item.net !== undefined && !privacy && <p className="text-[11px] text-zinc-400">líquido {money(item.net)}</p>}
      </div>
    </li>
  );
}

const qty = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 4 })} ${n === 1 ? "papel" : "papéis"}`;

/**
 * Uma ação/FII: total do casal, por quanto compramos e quanto está hoje, e a parte de cada um.
 * Tudo vem do banco; o que ele não informou aparece como "não informado", nunca é calculado.
 */
function StockRow({
  group: g,
  money,
  privacy,
  couple,
  nameOf,
}: {
  group: StockGroup;
  money: (c: number, b?: number, o?: { signed?: boolean }) => string;
  privacy: boolean;
  couple: boolean;
  nameOf: (u: UserId) => string;
}) {
  const owners = new Set(g.positions.map((p) => p.owner));
  const shared = couple && owners.size > 1;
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
        {!shared && <span className="size-2.5 shrink-0 rounded-full" style={{ background: PERSON[g.positions[0].owner].bg }} />}
        {shared && (
          <span className="flex shrink-0 -space-x-1">
            <span className="size-2.5 rounded-full ring-2 ring-white" style={{ background: PERSON.USER_A.bg }} />
            <span className="size-2.5 rounded-full ring-2 ring-white" style={{ background: PERSON.USER_B.bg }} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-zinc-900">
            {g.name}
            {g.quantity !== undefined && <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-600">{qty(g.quantity)}</span>}
          </p>
          <p className="truncate text-xs text-zinc-500">
            {[...new Set(g.positions.map((p) => p.institution))].join(", ")}
            {couple && !shared ? ` · ${nameOf(g.positions[0].owner)}` : shared ? " · os dois" : ""}
            {g.detail ? ` · ${g.detail}` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold text-zinc-900">{money(g.balance)}</p>
          {g.profit !== undefined && <p className={cn("text-xs", g.profit >= 0 ? "text-emerald-600" : "text-rose-600")}>{money(g.profit, undefined, { signed: true })}</p>}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 pl-5">
        {cell("Compramos por", g.paid)}
        {cell("Vale hoje", g.balance)}
        {cell("Preço de cada", g.unitPrice)}
      </div>
      {shared && (
        <ul className="mt-2 space-y-1 pl-5">
          {g.positions.map((p) => (
            <li key={p.id} className="flex items-center gap-2 text-xs text-zinc-600">
              <span className="size-2 rounded-full" style={{ background: PERSON[p.owner].bg }} />
              <span className="flex-1">
                {nameOf(p.owner)}
                {p.quantity !== undefined ? ` · ${qty(p.quantity)}` : ""}
                {p.paid !== undefined && !privacy ? ` · comprou por ${money(p.paid)}` : ""}
              </span>
              <span className="font-semibold text-zinc-800">{money(p.balance)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
