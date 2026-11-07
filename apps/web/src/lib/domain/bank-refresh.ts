/** De quanto em quanto tempo, no máximo, o app busca a fatura no banco sozinho (ao abrir ou voltar ao app). */
export const AUTO_BANK_SYNC_EVERY_MS = 15 * 60_000;

/**
 * Já está na hora de buscar no banco de novo?
 * Data ausente ou estragada conta como "sim". Uma data um pouco no futuro (relógio do aparelho
 * adiantado/atrasado) conta como recente; muito no futuro (mais que o intervalo) conta como "sim",
 * para um relógio errado nunca travar a atualização.
 */
export function isBankSyncDue(lastSyncAt: string | undefined, now = Date.now(), every = AUTO_BANK_SYNC_EVERY_MS): boolean {
  if (!lastSyncAt) return true;
  const t = Date.parse(lastSyncAt);
  if (!Number.isFinite(t)) return true;
  const age = now - t;
  return age >= every || age <= -every;
}
