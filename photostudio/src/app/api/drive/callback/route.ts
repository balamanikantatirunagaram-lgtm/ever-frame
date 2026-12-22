import { NextResponse, type NextRequest } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { encryptSecret, verifyOAuthState } from "@/lib/security";
import {
  exchangeDriveCode,
  fetchFolderMetadata,
  getStartPageToken,
  syncEventDrive,
} from "@/lib/drive";
import {
  PHOTOS_TOKEN_COOKIE,
  createPickerSession,
  exchangePhotosPickerCode,
} from "@/lib/google-photos";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const stateParam = searchParams.get("state");
  const googleError = searchParams.get("error");

  if (googleError) {
    return NextResponse.redirect(
      `${origin}/events?drive_error=${encodeURIComponent(googleError)}`,
      { status: 303 },
    );
  }

  if (!code || !stateParam) {
    return NextResponse.redirect(`${origin}/events?drive_error=missing_oauth_params`, {
      status: 303,
    });
  }

  const state = verifyOAuthState(stateParam);
  if (!state) {
    return NextResponse.redirect(`${origin}/events?drive_error=invalid_state`, {
      status: 303,
    });
  }

  const backToEvent = `${origin}/events/${state.eventId}?tab=drive`;
  const service = createServiceSupabase();

  // Official Google Photos Picker API flow (reuses the same Google OAuth redirect URI).
  if (state.purpose === "photos_picker") {
    try {
      const { data: event } = await service
        .from("events")
        .select("id")
        .eq("id", state.eventId)
        .eq("owner_id", state.userId)
        .maybeSingle();

      if (!event) {
        return NextResponse.redirect(`${backToEvent}&picker_error=event_not_found`, { status: 303 });
      }

      const tokens = await exchangePhotosPickerCode(code);
      const session = await createPickerSession(tokens.accessToken);
      const encryptedAccess = encryptSecret(tokens.accessToken);

      const res = NextResponse.redirect(
        `${backToEvent}&picker_session=${encodeURIComponent(session.id)}`,
        { status: 303 },
      );
      res.cookies.set(PHOTOS_TOKEN_COOKIE, encryptedAccess, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: Math.min(tokens.expiresIn || 3600, 1800),
      });
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "photos_picker_failed";
      return NextResponse.redirect(
        `${backToEvent}&picker_error=${encodeURIComponent(msg.slice(0, 140))}`,
        { status: 303 },
      );
    }
  }

  try {
    const [{ data: event }, { data: conn }] = await Promise.all([
      service
        .from("events")
        .select("id")
        .eq("id", state.eventId)
        .eq("owner_id", state.userId)
        .maybeSingle(),
      service
        .from("drive_connections")
        .select("folder_id, encrypted_refresh_token")
        .eq("event_id", state.eventId)
        .maybeSingle(),
    ]);

    if (!event || !conn?.folder_id) {
      return NextResponse.redirect(`${backToEvent}&drive_error=event_not_found`, { status: 303 });
    }

    const tokens = await exchangeDriveCode(code);
    // Verify the authorized account actually has read access to the folder
    await fetchFolderMetadata(tokens.accessToken, conn.folder_id);
    const startPageToken = await getStartPageToken(tokens.accessToken);

    const encryptedRefresh = tokens.refreshToken
      ? encryptSecret(tokens.refreshToken)
      : conn.encrypted_refresh_token;

    if (!encryptedRefresh) {
      return NextResponse.redirect(`${backToEvent}&drive_error=no_refresh_token`, { status: 303 });
    }

    await service
      .from("drive_connections")
      .update({
        encrypted_refresh_token: encryptedRefresh,
        change_page_token: startPageToken,
        status: "connected",
        last_error: null,
        next_reconcile_at: new Date().toISOString(),
      })
      .eq("event_id", state.eventId);

    // Run initial backfill right away (capped at 30 files per batch)
    await syncEventDrive(state.eventId, "backfill").catch(() => undefined);

    return NextResponse.redirect(`${backToEvent}&drive=connected`, { status: 303 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "oauth_failed";
    await service
      .from("drive_connections")
      .update({ status: "error", last_error: msg.slice(0, 240) })
      .eq("event_id", state.eventId);
    return NextResponse.redirect(
      `${backToEvent}&drive_error=${encodeURIComponent(msg.slice(0, 120))}`,
      { status: 303 },
    );
  }
}
