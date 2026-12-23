import { createServiceSupabase } from "@/lib/supabase/server";
import { getR2ObjectBuffer, putR2Object } from "@/lib/r2";
import { renderWatermarkDerivative } from "@/lib/images";
import { watermarkLabelFor } from "@/lib/watermark-policy";

type ServiceClient = ReturnType<typeof createServiceSupabase>;

export const WATERMARK_JOB_TYPE = "watermark";
export const WATERMARK_JOBS_PER_REQUEST = 6;

export async function enqueueWatermarkRerender(
  service: ServiceClient,
  eventId: string,
): Promise<number> {
  const { data: photos, error } = await service
    .from("photos")
    .select("id")
    .eq("event_id", eventId)
    .in("status", ["visible", "indexing", "searchable"])
    .is("watermark_key", null)
    .limit(5000);

  if (error) throw new Error(error.message);

  const rows = (photos ?? []).map((p: { id: string }) => ({
    event_id: eventId,
    photo_id: p.id,
    job_type: WATERMARK_JOB_TYPE,
    source: "system",
    idempotency_key: `watermark:${p.id}`,
    state: "queued",
    payload: {},
  }));

  if (rows.length === 0) return 0;

  const { error: upsertErr } = await service
    .from("ingest_jobs")
    .upsert(rows, { onConflict: "idempotency_key" });

  if (upsertErr) throw new Error(upsertErr.message);
  return rows.length;
}

export type WatermarkDrainResult = {
  processed: number;
  failed: number;
  remaining: number;
};

export async function drainWatermarkJobs(
  service: ServiceClient,
  eventId: string,
  limit: number = WATERMARK_JOBS_PER_REQUEST,
): Promise<WatermarkDrainResult> {
  const { data: event } = await service
    .from("events")
    .select("id, title, studio_name")
    .eq("id", eventId)
    .maybeSingle();

  if (!event) return { processed: 0, failed: 0, remaining: 0 };
  const label = watermarkLabelFor(event);

  const { data: jobs } = await service
    .from("ingest_jobs")
    .select("id, photo_id, attempts, max_attempts")
    .eq("event_id", eventId)
    .eq("job_type", WATERMARK_JOB_TYPE)
    .eq("state", "queued")
    .order("created_at", { ascending: true })
    .limit(limit);

  let processed = 0;
  let failed = 0;

  for (const job of jobs ?? []) {
    if (!job.photo_id) continue;

    const { data: claimed } = await service
      .from("ingest_jobs")
      .update({ state: "running", attempts: (job.attempts ?? 0) + 1 })
      .eq("id", job.id)
      .eq("state", "queued")
      .select("id");

    if (!claimed || claimed.length === 0) continue;

    try {
      const { data: photo } = await service
        .from("photos")
        .select("id, original_key, thumb_1280_key, watermark_key")
        .eq("id", job.photo_id)
        .eq("event_id", eventId)
        .maybeSingle();

      if (!photo) {
        await finishJob(service, job.id, "failed", "photo no longer exists");
        failed += 1;
        continue;
      }

      if (photo.watermark_key) {
        await finishJob(service, job.id, "completed", null);
        processed += 1;
        continue;
      }

      const sourceKey: string | null = photo.original_key ?? photo.thumb_1280_key ?? null;
      if (!sourceKey) {
        await finishJob(service, job.id, "failed", "no source object for this photo");
        failed += 1;
        continue;
      }

      const bytes = await getR2ObjectBuffer(sourceKey);
      const derivative = await renderWatermarkDerivative(bytes, label);
      const key = `events/${eventId}/watermarks/${photo.id}-1280.webp`;
      await putR2Object(key, derivative, "image/webp");

      const { error: updateErr } = await service
        .from("photos")
        .update({ watermark_key: key })
        .eq("id", photo.id);

      if (updateErr) throw new Error(updateErr.message);

      await finishJob(service, job.id, "completed", null);
      processed += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : "watermark render failed";
      const attempts = (job.attempts ?? 0) + 1;
      const maxAttempts = job.max_attempts ?? 3;
      await finishJob(
        service,
        job.id,
        attempts >= maxAttempts ? "failed" : "queued",
        message.slice(0, 300),
      );
      failed += 1;
    }
  }

  const { count } = await service
    .from("ingest_jobs")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("job_type", WATERMARK_JOB_TYPE)
    .eq("state", "queued");

  return { processed, failed, remaining: count ?? 0 };
}

async function finishJob(
  service: ServiceClient,
  jobId: string,
  state: "queued" | "completed" | "failed",
  error: string | null,
): Promise<void> {
  await service
    .from("ingest_jobs")
    .update({ state, sanitized_error: error, updated_at: new Date().toISOString() })
    .eq("id", jobId);
}
