export type RateLimitRule = { limit: number; windowSeconds: number };

export const RATE_LIMITS = {
  accessCodeFailures: { limit: 50, windowSeconds: 15 * 60 },
  selfieSearch: { limit: 20, windowSeconds: 5 * 60 },
  download: { limit: 60, windowSeconds: 60 * 60 },
  report: { limit: 10, windowSeconds: 60 * 60 },
} satisfies Record<string, RateLimitRule>;

export function rateLimitKey(scope: string, id: string, discriminator: string): string {
  return `${scope}:${id}:${discriminator}`;
}

export function parseGuestCursor(raw: string | null): { createdAt: string; id: string | null } | null {
  if (!raw) return null;
  const [createdAt, id] = raw.split("|");
  if (!createdAt) return null;
  return { createdAt, id: id && id.length > 0 ? id : null };
}

export function formatGuestCursor(createdAt: string, id: string): string {
  return `${createdAt}|${id}`;
}
