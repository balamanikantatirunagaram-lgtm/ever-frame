-- 0014: watermark re-render job type for toggling watermarks after upload.
alter table public.ingest_jobs drop constraint if exists ingest_jobs_job_type_check;

alter table public.ingest_jobs
  add constraint ingest_jobs_job_type_check check (
    job_type in (
      'direct_upload',
      'thumbnail',
      'drive_backfill',
      'drive_delta',
      'face_index',
      'purge',
      'watermark'
    )
  );

create index if not exists idx_ingest_jobs_watermark_queue
  on public.ingest_jobs (event_id, created_at)
  where job_type = 'watermark' and state = 'queued';
