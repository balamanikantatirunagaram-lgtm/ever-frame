import { cache } from "react";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv } from "@/lib/env";
import { verifyJwtLocally } from "@/lib/supabase/jwks";
import type { Profile } from "@/lib/types";

/**
 * Verifies the current user's JWT locally (ES256 via cached JWKS) with zero
 * Supabase Auth network round trips when valid. Falls back to `getUser()` only
 * for symmetric tokens or invalid/missing JWKS. Memoized per request via cache().
 */
export const getSessionUserId = cache(async (): Promise<string | null> => {
  const supabase = await createServerSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const token = session?.access_token;
  if (!token) return null;

  const env = getServerEnv();
  const claims = await verifyJwtLocally(token, env.supabaseUrl);
  if (claims?.sub && typeof claims.sub === "string") {
    return claims.sub;
  }

  // Fallback for HS* or unverified/rotated keys
  const {
    data: { user },
  } = await supabase.auth.getUser(token);
  return user?.id ?? null;
});

/**
 * Fetches the authenticated user's profile at most once per request across
 * layout + page + nested server components (shared via React cache()).
 * Result: 1 Supabase DB round trip per signed-in page navigation.
 */
export const getSessionProfile = cache(async (): Promise<Profile | null> => {
  const userId = await getSessionUserId();
  if (!userId) return null;

  const service = createServiceSupabase();
  const { data: profile } = await service
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  return (profile as Profile) ?? null;
});

/**
 * Enforces signed-in, non-suspended studio access. Accepts an optional profile
 * when already loaded by a caller to avoid even touching the cache lookup.
 */
export async function requireStudioPage(existingProfile?: Profile | null): Promise<Profile> {
  const profile = existingProfile !== undefined ? existingProfile : await getSessionProfile();
  if (!profile) {
    redirect("/login");
  }
  if (profile.status === "suspended") {
    redirect("/login?error=suspended");
  }
  return profile;
}

export async function requireStudioApi(): Promise<
  { profile: Profile; errorResponse?: undefined } | { profile?: undefined; errorResponse: NextResponse }
> {
  const profile = await getSessionProfile();
  if (!profile) {
    return {
      errorResponse: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  if (profile.status === "suspended") {
    return {
      errorResponse: NextResponse.json({ error: "Account suspended" }, { status: 403 }),
    };
  }
  if (profile.status === "pending") {
    return {
      errorResponse: NextResponse.json({ error: "Account pending admin approval" }, { status: 403 }),
    };
  }
  return { profile };
}
