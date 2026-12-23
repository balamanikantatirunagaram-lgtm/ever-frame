import { NextResponse } from "next/server";
import { requireAdminApi, writeAuditLog } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { removePhotoCompletely } from "@/lib/photo-removal";

const JOB_CONSUMERS: Record<string, { consumer: string; retryable: boolean }> = {
  face_index: { consumer: "the studio tab", retryable: true },
  drive_backfill: { consumer: "the scheduled Drive reconcile pass", retryable: true },
  drive_delta: { consumer: "the scheduled Drive reconcile pass", retryable: true },
  purge: { consumer: "this console (runs the removal inline)", retryable: true },
  thumbnail: { consumer: "none: re-run the upload from the studio app", retryable: false },
  direct_upload: { consumer: "none: re-run the upload from the studio app", retryable: false },
};

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const service = createServiceSupabase();
  const { data: job } = await service.from("ingest_jobs").select("*").eq("id", id).maybeSingle();
  if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });

  const plan = JOB_CONSUMERS[job.job_type] ?? { consumer: "none", retryable: false };
  if (!plan.retryable) {
    return NextResponse.json(
      {
        error: `No automatic retry for ${job.job_type} jobs. ${plan.consumer}`,
        consumer: plan.consumer,
      },
      { status: 409 },
    );
  }

  if (job.job_type === "purge") {
    if (!job.photo_id) {
      return NextResponse.json({ error: "This purge job has no photo to remove" }, { status: 400 });
    }
    const result = await removePhotoCompletely(service, job.photo_id);
    await service
      .from("ingest_jobs")
      .update({ state: "completed", sanitized_error: null, attempts: (job.attempts ?? 0) + 1 })
      .eq("id", id);

    await writeAuditLog({
      admin: auth.admin,
      action: "job.retried",
      targetType: "ingest_job",
      targetId: id,
      reason: `Purge re-run inline (${result.objectsDeleted} objects)`,
    });

    return NextResponse.json({ job: { ...job, state: "completed" }, ran_inline: true });
  }

  const { data: updated, error } = await service
    .from("ingest_jobs")
    .update({ state: "queued", sanitized_error: null })
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (job.job_type === "drive_backfill" || job.job_type === "drive_delta") {
    await service
      .from("drive_connections")
      .update({ next_reconcile_at: new Date().toISOString() })
      .eq("event_id", job.event_id);
  }

  await writeAuditLog({
    admin: auth.admin,
    action: "job.retried",
    targetType: "ingest_job",
    targetId: id,
    reason: `Re-queued for ${plan.consumer}`,
  });

  return NextResponse.json({ job: updated, consumer: plan.consumer });
}
