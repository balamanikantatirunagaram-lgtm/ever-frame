// Upload policy helpers (orientation, size-drift check, stale upload detection).

export function orientDimensions(
  width: number,
  height: number,
  orientation?: number | null,
): { width: number; height: number } {
  if (typeof orientation === "number" && orientation >= 5 && orientation <= 8) {
    return { width: height, height: width };
  }
  return { width, height };
}

export const MAX_DECLARED_SIZE_DRIFT_BYTES = 64 * 1024;

export function isSizeMismatch(declared: number | string | null | undefined, actual: number): boolean {
  const declaredBytes = Number(declared ?? 0);
  if (!Number.isFinite(declaredBytes) || declaredBytes <= 0) return false;
  if (!Number.isFinite(actual) || actual <= 0) return true;
  return Math.abs(actual - declaredBytes) > MAX_DECLARED_SIZE_DRIFT_BYTES;
}

export const STALE_UPLOAD_MS = 60 * 60 * 1000;
