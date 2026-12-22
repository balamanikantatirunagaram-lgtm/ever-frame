import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { decryptSecret } from "@/lib/security";
import { PHOTOS_TOKEN_COOKIE, importPickedPhotosToEvent } from "@/lib/google-photos";

export const maxDuration = 60;

const bodySchema = z.object({
  sessionId: z.string().min(4).max(300),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid sessionId" }, { status: 400 });
  }

  const service = createServiceSupabase();
  const { data: event } = await service
    .from("events")
    .select("id")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();
  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const cookieStore = await cookies();
  const encrypted = cookieStore.get(PHOTOS_TOKEN_COOKIE)?.value;
  if (!encrypted) {
    return NextResponse.json(
      { error: "Google Photos authorization expired. Please click Import from Google Photos again." },
      { status: 401 },
    );
  }

  try {
    const accessToken = decryptSecret(encrypted);
    const summary = await importPickedPhotosToEvent({
      eventId: id,
      ownerId: auth.profile.id,
      accessToken,
      sessionId: parsed.data.sessionId,
    });

    const res = NextResponse.json({ summary });
    res.cookies.set(PHOTOS_TOKEN_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import photos" },
      { status: 500 },
    );
  }
}
