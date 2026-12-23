-- 0015: expirable claim timestamp for Drive syncs so webhook/reconcile/manual don't collide.
alter table public.drive_connections
  add column if not exists syncing_at timestamptz;

update public.drive_connections
set status = 'connected',
    syncing_at = null,
    last_error = coalesce(last_error, 'The previous import was interrupted; it will resume on the next reconcile.')
where status = 'syncing'
  and (syncing_at is null or syncing_at < now() - interval '10 minutes');
