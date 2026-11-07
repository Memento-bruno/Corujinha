"use client";

import { ChevronDown, LayoutGrid, List } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Segmented } from "../ui/segmented";

export type SectionView = "lista" | "cards";

/**
 * Seção de Configurações que começa fechada (a lista cresce muito) e abre ao clicar no título
 * ou no atalho do topo (#id). Lembra, só neste aparelho, se a pessoa prefere ver em lista ou em cards.
 */
export function useCollapsibleSection(id: string, defaultView: SectionView) {
  const key = `corujinha:${id}-view`;
  const [open, setOpen] = useState(false);
  const [view, setViewState] = useState<SectionView>(defaultView);
  useEffect(() => {
    try {
      const v = localStorage.getItem(key);
      if (v === "lista" || v === "cards") setViewState(v);
    } catch {}
    const onHash = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    // Clicar de novo no atalho com o mesmo #id não dispara hashchange: escuta o clique também.
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.(`a[href="#${id}"]`)) setOpen(true);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, [id, key]);
  const setView = (v: SectionView) => {
    setViewState(v);
    try {
      localStorage.setItem(key, v);
    } catch {}
  };
  return { open, setOpen, view, setView };
}

/** Cabeçalho clicável: ícone, título, contador e "Mostrar/Ocultar". */
export function CollapsibleHeader({
  icon,
  title,
  subtitle,
  count,
  open,
  onToggle,
  controls,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  count?: number;
  open: boolean;
  onToggle: () => void;
  controls: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={controls}
        className="-m-2 flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl p-2 text-left hover:bg-zinc-50"
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-zinc-900">{title}</span>
          {subtitle && <span className="block truncate text-xs text-zinc-500">{subtitle}</span>}
        </span>
        {!!count && <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-600">{count}</span>}
        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-zinc-500">
          {open ? "Ocultar" : "Mostrar"}
          <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {action && <span className="ml-2 shrink-0">{action}</span>}
    </div>
  );
}

/** Botão Lista | Cards. */
export function ViewToggle({ value, onChange, className }: { value: SectionView; onChange: (v: SectionView) => void; className?: string }) {
  return (
    <Segmented
      size="sm"
      className={cn("shrink-0", className)}
      value={value}
      onChange={onChange}
      options={[
        {
          value: "lista",
          label: (
            <span className="flex items-center gap-1">
              <List className="size-3.5" />
              Lista
            </span>
          ),
        },
        {
          value: "cards",
          label: (
            <span className="flex items-center gap-1">
              <LayoutGrid className="size-3.5" />
              Cards
            </span>
          ),
        },
      ]}
    />
  );
}
