import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { decryptSecret } from "@/lib/security";
import { PHOTOS_TOKEN_COOKIE, getPickerSession } from "@/lib/google-photos";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await params;
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (!sessionId) {
    return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });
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
      { error: "Google Photos session expired. Please reconnect." },
      { status: 401 },
    );
  }

  try {
    const accessToken = decryptSecret(encrypted);
    const session = await getPickerSession(accessToken, sessionId);
    return NextResponse.json({
      id: session.id,
      pickerUri: session.pickerUri,
      mediaItemsSet: Boolean(session.mediaItemsSet),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to check Picker session" },
      { status: 500 },
    );
  }
}
