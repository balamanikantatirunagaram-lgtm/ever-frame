import { createServiceSupabase } from "@/lib/supabase/server";
import { deleteR2Objects } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";

type ServiceClient = ReturnType<typeof createServiceSupabase>;

export type RemovablePhoto = {
  id: string;
  event_id?: string | null;
  original_key?: string | null;
  thumb_320_key?: string | null;
  thumb_640_key?: string | null;
  thumb_1280_key?: string | null;
  watermark_key?: string | null;
};

export function storageKeysFor(photo: RemovablePhoto): string[] {
  return [
    photo.original_key,
    photo.thumb_320_key,
    photo.thumb_640_key,
    photo.thumb_1280_key,
    photo.watermark_key,
  ].filter((k): k is string => typeof k === "string" && k.length > 0);
}

/**
 * Unified photo removal helper: deletes R2 objects, removes face embeddings,
 * marks the photo row removed (preserving audit/storage trigger trails), and
 * records a purge job.
 */
export async function removePhotoCompletely(
  service: ServiceClient,
  photoId: string,
): Promise<{ removed: boolean; objectsDeleted: number }> {
  const { data: photo } = await service
    .from("photos")
    .select(
      "id, event_id, original_key, thumb_320_key, thumb_640_key, thumb_1280_key, watermark_key",
    )
    .eq("id", photoId)
    .maybeSingle();

  if (!photo) return { removed: false, objectsDeleted: 0 };

  const keys = storageKeysFor(photo as RemovablePhoto);
  if (isR2Configured() && keys.length > 0) {
    for (let i = 0; i < keys.length; i += 900) {
      await deleteR2Objects(keys.slice(i, i + 900)).catch(() => undefined);
    }
  }

  await service.from("face_embeddings").delete().eq("photo_id", photo.id);
  await service
    .from("photos")
    .update({ status: "removed", deleted_at: new Date().toISOString() })
    .eq("id", photo.id);

  if (photo.event_id) {
    await service.from("ingest_jobs").upsert(
      {
        event_id: photo.event_id,
        photo_id: photo.id,
        job_type: "purge",
        source: "system",
        idempotency_key: `purge:${photo.id}`,
        state: "completed",
        attempts: 1,
        payload: { objects_deleted: keys.length },
      },
      { onConflict: "idempotency_key" },
    );
  }

  return { removed: true, objectsDeleted: keys.length };
}
