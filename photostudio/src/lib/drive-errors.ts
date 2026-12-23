export type DriveErrorKind = "auth" | "rate_limit" | "other";

export type DriveErrorClassification = {
  kind: DriveErrorKind;
  reason: string | null;
  retryAfterMs: number | null;
};

const AUTH_REASONS = new Set([
  "authError",
  "invalid_grant",
  "insufficientPermissions",
  "appNotAuthorizedToFile",
  "unauthorized",
]);

const RATE_REASONS = new Set([
  "rateLimitExceeded",
  "userRateLimitExceeded",
  "dailyLimitExceeded",
  "quotaExceeded",
  "tooManyRequests",
]);

export function driveErrorReason(body: string): string | null {
  try {
    const parsed = JSON.parse(body) as {
      error?: { errors?: { reason?: string }[]; status?: string };
    };
    const first = parsed.error?.errors?.[0]?.reason;
    if (typeof first === "string" && first.length > 0) return first;
    const status = parsed.error?.status;
    if (typeof status === "string" && status.length > 0) return status;
    return null;
  } catch {
    return null;
  }
}

export function classifyDriveError(
  status: number,
  body: string,
  retryAfterHeader?: string | null,
): DriveErrorClassification {
  const reason = driveErrorReason(body);

  if (status === 401) {
    return { kind: "auth", reason, retryAfterMs: null };
  }

  if (status === 403) {
    if (reason && RATE_REASONS.has(reason)) {
      return { kind: "rate_limit", reason, retryAfterMs: retryAfterMs(retryAfterHeader) };
    }
    if (reason && AUTH_REASONS.has(reason)) {
      return { kind: "auth", reason, retryAfterMs: null };
    }
    return { kind: "other", reason, retryAfterMs: null };
  }

  if (status === 429) {
    return { kind: "rate_limit", reason, retryAfterMs: retryAfterMs(retryAfterHeader) };
  }

  return { kind: "other", reason, retryAfterMs: null };
}

export function backoffMs(attempt: number, baseMs = 2_000, capMs = 60_000): number {
  const exp = Math.min(capMs, baseMs * Math.pow(2, Math.max(0, attempt)));
  const jitter = Math.floor(Math.random() * Math.min(1_000, exp / 4));
  return exp + jitter;
}

function retryAfterMs(header?: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, 15 * 60 * 1000);
  const date = Date.parse(header);
  if (Number.isFinite(date)) {
    const delta = date - Date.now();
    return delta > 0 ? Math.min(delta, 15 * 60 * 1000) : null;
  }
  return null;
}
