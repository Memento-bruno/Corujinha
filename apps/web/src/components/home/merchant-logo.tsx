import { cn } from "@/lib/utils";

const PALETTE = ["#002941", "#2d7faa", "#0b0b0b", "#5aa9cf", "#145c84", "#4d4944", "#0a4566", "#71717a"];

/** Bloco com a inicial do estabelecimento (não usamos logos de marcas). */
export function MerchantLogo({ name, className }: { name: string; className?: string }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const color = PALETTE[h % PALETTE.length];
  return (
    <span
      className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-2xl border border-slate-100 text-sm font-bold", className)}
      style={{ background: `${color}14`, color }}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
