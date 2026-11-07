import { handle } from "@/lib/server/http";
import { requireViewer } from "@/lib/server/session";
import { vaultStatus } from "@/lib/server/vault-http";

export const dynamic = "force-dynamic";

/** Situação da aba Saldos: tem senha? está destrancada? está travada? */
export async function GET() {
  return handle(async () => (await vaultStatus(await requireViewer())).status);
}
