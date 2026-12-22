import { NextResponse } from "next/server";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { isDriveOAuthConfigured } from "@/lib/env";
import { signOAuthState } from "@/lib/security";
import { buildPhotosPickerAuthUrl } from "@/lib/google-photos";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  if (!isDriveOAuthConfigured()) {
    return NextResponse.json(
      { error: "Google OAuth credentials are not configured." },
      { status: 503 },
    );
  }

  const { id } = await params;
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

  const state = signOAuthState({
    eventId: event.id,
    userId: auth.profile.id,
    purpose: "photos_picker",
  });
  return NextResponse.json({ auth_url: buildPhotosPickerAuthUrl(state) });
}
