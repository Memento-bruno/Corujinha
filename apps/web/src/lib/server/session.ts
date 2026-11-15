import "server-only";
import { auth } from "@/auth";
import type { UserId } from "../domain/types";
import { isDemoMode, isLockedDeployment, userIdForEmail } from "./env";

export interface Viewer {
  userId: UserId;
  email: string | null;
  image: string | null;
  demo: boolean;
  /** Quando entrou com o Google pela última vez (segundos). Sessões antigas não têm. */
  signedInAt?: number;
}

/** Quem está usando o app. No modo demo (sem credenciais), é sempre o USER_A. */
export async function getViewer(): Promise<Viewer | null> {
  if (isDemoMode()) return { userId: "USER_A", email: null, image: null, demo: true };
  if (isLockedDeployment()) return null;
  const session = await auth();
  const email = session?.user?.email ?? null;
  const userId = userIdForEmail(email);
  if (!userId) return null;
  const signedInAt = (session as { signedInAt?: number } | null)?.signedInAt;
  return { userId, email, image: session?.user?.image ?? null, demo: false, signedInAt };
}

export class UnauthorizedError extends Error {
  constructor() {
    super("Não autorizado");
  }
}

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) throw new UnauthorizedError();
  return v;
}
