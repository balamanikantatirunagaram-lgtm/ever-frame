import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceSupabase } from "@/lib/supabase/server";
import { generateOpaqueToken, hashIp, sha256Hex, verifyAccessCode } from "@/lib/security";
import { getGuestEventBySlug, isEventAccessible } from "@/lib/guest-auth";
import { RATE_LIMITS, hitRateLimit, rateLimitKey } from "@/lib/rate-limit";

const accessSchema = z.object({
  access_code: z.string().trim().min(1).max(64),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const event = await getGuestEventBySlug(slug);
  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }
  const available = isEventAccessible(event);
  if (!available.ok) {
    return NextResponse.json({ error: available.reason }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = accessSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter the event access code" }, { status: 400 });
  }

  const service = createServiceSupabase();
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const ipHash = hashIp(forwarded);

  // Check rate-limit lockout
  const { data: attempt } = await service
    .from("event_access_attempts")
    .select("*")
    .eq("event_id", event.id)
    .eq("ip_hash", ipHash)
    .maybeSingle();

  if (attempt?.locked_until && new Date(attempt.locked_until).getTime() > Date.now()) {
    return NextResponse.json(
      { error: "Too many incorrect attempts. Please try again in 15 minutes." },
      { status: 429 },
    );
  }

  // Fetch hash server-side
  const { data: secretRow } = await service
    .from("events")
    .select("access_code_hash")
    .eq("id", event.id)
    .single();

  const eventWide = await hitRateLimit(
    service,
    rateLimitKey("codefail", event.id, "all"),
    RATE_LIMITS.accessCodeFailures,
  );
  if (!eventWide.allowed) {
    return NextResponse.json(
      { error: "Too many incorrect attempts for this event. Please try again in 15 minutes." },
      { status: 429, headers: { "Retry-After": String(eventWide.retryAfterSeconds) } },
    );
  }

  const ok = verifyAccessCode(parsed.data.access_code, secretRow?.access_code_hash ?? null);
  if (!ok) {
    const nextFails = (attempt?.failed_count ?? 0) + 1;
    const lockedUntil = nextFails >= 5
      ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
      : null;

    await service.from("event_access_attempts").upsert(
      {
        event_id: event.id,
        ip_hash: ipHash,
        failed_count: nextFails,
        locked_until: lockedUntil,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "event_id,ip_hash" },
    );

    return NextResponse.json(
      { error: lockedUntil ? "Too many attempts. Locked for 15 minutes." : "Incorrect access code" },
      { status: lockedUntil ? 429 : 401 },
    );
  }

  // Reset failures & create session token tied to current access_version
  await service
    .from("event_access_attempts")
    .delete()
    .eq("event_id", event.id)
    .eq("ip_hash", ipHash);

  const sessionToken = generateOpaqueToken(24);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await service.from("event_access_sessions").insert({
    event_id: event.id,
    session_token_hash: sha256Hex(sessionToken),
    access_version: event.access_version,
    expires_at: expiresAt,
  });

  const response = NextResponse.json({ unlocked: true });
  response.cookies.set(`ef_ev_${event.slug}`, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24,
    path: "/",
  });
  return response;
}
