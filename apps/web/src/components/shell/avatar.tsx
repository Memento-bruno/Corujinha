import type { UserProfile } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { PERSON } from "@/components/home/colors";

export function Avatar({ user, size = 36, className, image }: { user: UserProfile; size?: number; className?: string; image?: string | null }) {
  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  // Cores da paleta do app (iguais às bolinhas de Bruno/parceira nos gráficos), não a cor salva antiga.
  const c = PERSON[user.id] ?? PERSON.USER_A;
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl font-bold ring-2 ring-white", className)}
      style={{ width: size, height: size, background: c.bg, color: c.fg, fontSize: size * 0.36 }}
      title={user.name}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt={user.name} className="size-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        initials
      )}
    </span>
  );
}
