import { cookies } from "next/headers";
import { handle } from "@/lib/server/http";
import { requireViewer } from "@/lib/server/session";
import { COOKIE, COOKIE_PATH } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

/** Tranca a aba Saldos neste aparelho. */
export async function POST() {
  return handle(async () => {
    await requireViewer();
    (await cookies()).set(COOKIE, "", { path: COOKIE_PATH, maxAge: 0 });
    return { ok: true };
  });
}
