import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { verifyJwtLocally } from "@/lib/supabase/jwks";

const AUTH_COOKIE_PREFIX = "sb-ef-studio-auth";

function readAccessTokenFromCookies(request: NextRequest): string | null {
  const all = request.cookies.getAll();
  const exact = all.find((c) => c.name === AUTH_COOKIE_PREFIX)?.value;
  let raw = exact ?? "";

  if (!raw) {
    const chunks = all
      .filter((c) => c.name.startsWith(`${AUTH_COOKIE_PREFIX}.`))
      .sort((a, b) => {
        const ai = Number(a.name.slice(AUTH_COOKIE_PREFIX.length + 1));
        const bi = Number(b.name.slice(AUTH_COOKIE_PREFIX.length + 1));
        return ai - bi;
      });
    if (chunks.length > 0) {
      raw = chunks.map((c) => c.value).join("");
    }
  }

  if (!raw) return null;

  try {
    let decoded = raw;
    if (raw.startsWith("base64-")) {
      const bin = atob(raw.slice(7).replace(/-/g, "+").replace(/_/g, "/"));
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      decoded = new TextDecoder().decode(bytes);
    }
    const parsed = JSON.parse(decoded) as { access_token?: string };
    return typeof parsed?.access_token === "string" ? parsed.access_token : null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  // Fast path 1: no studio auth cookie at all — skip Supabase completely (0 round trips)
  const hasAuthCookie = request.cookies
    .getAll()
    .some((c) => c.name === AUTH_COOKIE_PREFIX || c.name.startsWith(`${AUTH_COOKIE_PREFIX}.`));
  if (!hasAuthCookie) {
    return response;
  }

  // Fast path 2: verify ES256 JWT locally with cached JWKS. If valid for >60s,
  // no refresh or Supabase network call is needed.
  const token = readAccessTokenFromCookies(request);
  if (token) {
    const claims = await verifyJwtLocally(token, url, 60);
    if (claims?.sub) {
      // Redirect signed-in visitors from the static landing page straight to /events
      // without making / dynamic (keeps / edge-cached for anonymous traffic).
      if (request.nextUrl.pathname === "/") {
        return NextResponse.redirect(new URL("/events", request.url));
      }
      return response;
    }
  }

  // Slow path: access token missing or expiring within 60s — refresh session cookies.
  const supabase = createServerClient(url, key, {
    cookieOptions: { name: AUTH_COOKIE_PREFIX },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options as never),
        );
      },
    },
  });

  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|offline\\.html|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml|opengraph-image|api/health|face/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|onnx|wasm|mjs)$).*)",
  ],
};
