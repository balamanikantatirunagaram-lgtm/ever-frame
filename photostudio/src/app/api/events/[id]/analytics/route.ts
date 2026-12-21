import { NextResponse } from "next/server";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { csvEscape } from "@/lib/security";
import { getEventAnalyticsSummary } from "@/lib/studio-data";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const service = createServiceSupabase();
  const { data: event } = await service
    .from("events")
    .select("id, title, slug")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const format = new URL(request.url).searchParams.get("format");
  if (format === "csv") {
    const { data: rows } = await service
      .from("analytics_events")
      .select("event_type, session_id, source_attribution, photo_id, created_at")
      .eq("event_id", id)
      .order("created_at", { ascending: false })
      .limit(10000);

    const headers = ["timestamp", "event_type", "source_attribution", "photo_id"];
    const lines = [
      headers.join(","),
      ...(rows ?? []).map((r) =>
        [r.created_at, r.event_type, r.source_attribution, r.photo_id ?? ""].map(csvEscape).join(","),
      ),
    ];
    return new NextResponse(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="everframe-analytics-${event.slug}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const summary = await getEventAnalyticsSummary(id);
  return NextResponse.json({ event, summary });
}
