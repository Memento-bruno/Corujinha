import type { UserId } from "@/lib/domain/types";

export const PERSON = {
  USER_A: { bg: "#002941", fg: "#fdefd6" },
  USER_B: { bg: "#b9e2f5", fg: "#002941" },
} satisfies Record<UserId, { bg: string; fg: string }>;
