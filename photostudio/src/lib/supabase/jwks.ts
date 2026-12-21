export interface JwkKey {
  alg?: string;
  crv?: string;
  ext?: boolean;
  key_ops?: string[];
  kid?: string;
  kty: string;
  n?: string;
  e?: string;
  x?: string;
  y?: string;
  use?: string;
}

export interface JwksPayload {
  keys: JwkKey[];
}

const JWKS_TTL_MS = 10 * 60 * 1000;
let cachedJwks: { url: string; data: JwksPayload; expiresAt: number } | null = null;
let inflight: Promise<JwksPayload | null> | null = null;

/**
 * Fetches and caches the Supabase project's public JWKS so JWT signatures can
 * be verified locally with WebCrypto without a network round trip per request.
 */
export async function getCachedJwks(supabaseUrl: string): Promise<JwksPayload | null> {
  const jwksUrl =
    process.env.SUPABASE_JWKS_URL ||
    `${supabaseUrl.replace(/\/$/, "")}/auth/v1/.well-known/jwks.json`;

  const now = Date.now();
  if (cachedJwks && cachedJwks.url === jwksUrl && cachedJwks.expiresAt > now) {
    return cachedJwks.data;
  }

  if (inflight) return inflight;

  inflight = fetch(jwksUrl, { cache: "force-cache", next: { revalidate: 600 } })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as JwksPayload;
      if (!data?.keys?.length) return null;
      cachedJwks = { url: jwksUrl, data, expiresAt: Date.now() + JWKS_TTL_MS };
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJsonPart<T>(part: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(part);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

export interface VerifiedJwtClaims {
  sub?: string;
  email?: string;
  exp?: number;
  role?: string;
  [key: string]: unknown;
}

/**
 * Verifies an asymmetric (ES256/RS256) Supabase JWT completely locally against
 * the cached public JWKS. Returns null if expired, malformed, HS*, or invalid.
 */
export async function verifyJwtLocally(
  token: string,
  supabaseUrl: string,
  minTtlSeconds = 0,
): Promise<VerifiedJwtClaims | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const header = decodeJsonPart<{ alg?: string; kid?: string }>(parts[0]);
  const payload = decodeJsonPart<VerifiedJwtClaims>(parts[1]);
  if (!header?.alg || !header.kid || !payload?.exp) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSec + minTtlSeconds) return null;

  if (header.alg !== "ES256" && header.alg !== "RS256") return null;

  const jwks = await getCachedJwks(supabaseUrl);
  const jwk = jwks?.keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;

  try {
    const importAlg =
      header.alg === "ES256"
        ? { name: "ECDSA", namedCurve: "P-256" }
        : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const verifyAlg =
      header.alg === "ES256"
        ? { name: "ECDSA", hash: "SHA-256" }
        : { name: "RSASSA-PKCS1-v1_5" };

    const key = await crypto.subtle.importKey(
      "jwk",
      jwk as JsonWebKey,
      importAlg,
      false,
      ["verify"],
    );

    const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const sig = base64UrlToUint8Array(parts[2]);
    const valid = await crypto.subtle.verify(verifyAlg, key, sig.buffer as ArrayBuffer, data);
    return valid ? payload : null;
  } catch {
    return null;
  }
}
