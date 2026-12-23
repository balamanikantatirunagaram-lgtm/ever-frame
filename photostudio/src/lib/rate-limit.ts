import { createServiceSupabase } from "@/lib/supabase/server";
import type { RateLimitRule } from "@/lib/guest-limits";

type ServiceClient = ReturnType<typeof createServiceSupabase>;

export { RATE_LIMITS, formatGuestCursor, parseGuestCursor, rateLimitKey } from "@/lib/guest-limits";

export async function hitRateLimit(
  service: ServiceClient,
  key: string,
  rule: RateLimitRule,
): Promise<{ allowed: boolean; used: number; retryAfterSeconds: number }> {
  const { data, error } = await service.rpc("guest_rate_limit_hit", {
    p_key: key,
    p_limit: rule.limit,
    p_window_seconds: rule.windowSeconds,
  });

  if (error) return { allowed: true, used: 0, retryAfterSeconds: 0 };

  const row = ((data ?? []) as { allowed: boolean; used: number; retry_after_seconds: number }[])[0];
  if (!row) return { allowed: true, used: 0, retryAfterSeconds: 0 };

  return {
    allowed: Boolean(row.allowed),
    used: Number(row.used ?? 0),
    retryAfterSeconds: Number(row.retry_after_seconds ?? 0),
  };
}
