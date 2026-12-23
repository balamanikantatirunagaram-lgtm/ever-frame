-- 0017: Postgres aggregate RPCs for Admin (avoids PostgREST 1,000-row cap).
create or replace function public.event_metrics(p_event_ids uuid[])
returns table (
  event_id uuid,
  photo_count bigint,
  storage_bytes bigint,
  visits bigint,
  qr_visits bigint,
  selfie_searches bigint,
  downloads bigint,
  unique_guests bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with photo_totals as (
    select ph.event_id,
           count(*)::bigint as photo_count,
           coalesce(sum(ph.file_size_bytes), 0)::bigint as storage_bytes
    from public.photos ph
    where ph.event_id = any(p_event_ids)
      and ph.status <> 'removed'
    group by ph.event_id
  ),
  analytics_totals as (
    select a.event_id,
           count(*) filter (where a.event_type in ('qr_visit', 'page_view'))::bigint as visits,
           count(*) filter (where a.event_type = 'qr_visit')::bigint as qr_visits,
           count(*) filter (where a.event_type = 'selfie_attempt')::bigint as selfie_searches,
           count(*) filter (where a.event_type = 'download_request')::bigint as downloads,
           count(distinct a.session_id)::bigint as unique_guests
    from public.analytics_events a
    where a.event_id = any(p_event_ids)
    group by a.event_id
  )
  select ids.event_id,
         coalesce(p.photo_count, 0),
         coalesce(p.storage_bytes, 0),
         coalesce(a.visits, 0),
         coalesce(a.qr_visits, 0),
         coalesce(a.selfie_searches, 0),
         coalesce(a.downloads, 0),
         coalesce(a.unique_guests, 0)
  from unnest(p_event_ids) as ids(event_id)
  left join photo_totals p on p.event_id = ids.event_id
  left join analytics_totals a on a.event_id = ids.event_id;
$$;

create or replace function public.owner_metrics(p_owner_ids uuid[])
returns table (
  owner_id uuid,
  event_count bigint,
  published_events bigint,
  photo_count bigint,
  storage_bytes bigint,
  visits bigint,
  selfie_searches bigint,
  downloads bigint,
  unique_guests bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with event_totals as (
    select e.owner_id,
           count(*)::bigint as event_count,
           count(*) filter (where e.status = 'published')::bigint as published_events
    from public.events e
    where e.owner_id = any(p_owner_ids)
    group by e.owner_id
  ),
  photo_totals as (
    select ph.owner_id,
           count(*)::bigint as photo_count,
           coalesce(sum(ph.file_size_bytes), 0)::bigint as storage_bytes
    from public.photos ph
    where ph.owner_id = any(p_owner_ids)
      and ph.status <> 'removed'
    group by ph.owner_id
  ),
  analytics_totals as (
    select e.owner_id,
           count(*) filter (where a.event_type in ('qr_visit', 'page_view'))::bigint as visits,
           count(*) filter (where a.event_type = 'selfie_attempt')::bigint as selfie_searches,
           count(*) filter (where a.event_type = 'download_request')::bigint as downloads,
           count(distinct a.session_id)::bigint as unique_guests
    from public.analytics_events a
    join public.events e on e.id = a.event_id
    where e.owner_id = any(p_owner_ids)
    group by e.owner_id
  )
  select ids.owner_id,
         coalesce(ev.event_count, 0),
         coalesce(ev.published_events, 0),
         coalesce(p.photo_count, 0),
         coalesce(p.storage_bytes, 0),
         coalesce(a.visits, 0),
         coalesce(a.selfie_searches, 0),
         coalesce(a.downloads, 0),
         coalesce(a.unique_guests, 0)
  from unnest(p_owner_ids) as ids(owner_id)
  left join event_totals ev on ev.owner_id = ids.owner_id
  left join photo_totals p on p.owner_id = ids.owner_id
  left join analytics_totals a on a.owner_id = ids.owner_id;
$$;

create or replace function public.platform_totals()
returns table (
  total_photographers bigint,
  active_photographers bigint,
  pending_photographers bigint,
  total_events bigint,
  live_events bigint,
  archived_events bigint,
  total_photos bigint,
  storage_used_bytes bigint,
  failed_jobs bigint,
  queued_jobs bigint,
  visits bigint,
  qr_visits bigint,
  selfie_searches bigint,
  downloads bigint,
  unique_guests bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.profiles where role = 'photographer')::bigint,
    (select count(*) from public.profiles where role = 'photographer' and status = 'active')::bigint,
    (select count(*) from public.profiles where status = 'pending')::bigint,
    (select count(*) from public.events)::bigint,
    (select count(*) from public.events where status = 'published')::bigint,
    (select count(*) from public.events where status = 'archived')::bigint,
    (select count(*) from public.photos where status <> 'removed')::bigint,
    (select coalesce(sum(file_size_bytes), 0) from public.photos where status <> 'removed')::bigint,
    (select count(*) from public.ingest_jobs where state in ('failed', 'dead_letter'))::bigint,
    (select count(*) from public.ingest_jobs where state in ('queued', 'running'))::bigint,
    (select count(*) from public.analytics_events where event_type in ('qr_visit', 'page_view'))::bigint,
    (select count(*) from public.analytics_events where event_type = 'qr_visit')::bigint,
    (select count(*) from public.analytics_events where event_type = 'selfie_attempt')::bigint,
    (select count(*) from public.analytics_events where event_type = 'download_request')::bigint,
    (select count(distinct session_id) from public.analytics_events)::bigint;
$$;

revoke all on function public.event_metrics(uuid[]) from public, anon, authenticated;
revoke all on function public.owner_metrics(uuid[]) from public, anon, authenticated;
revoke all on function public.platform_totals() from public, anon, authenticated;
grant execute on function public.event_metrics(uuid[]) to service_role;
grant execute on function public.owner_metrics(uuid[]) to service_role;
grant execute on function public.platform_totals() to service_role;
