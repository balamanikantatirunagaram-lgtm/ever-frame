-- SQL aggregate RPCs for fast studio dashboard & analytics queries.
-- Replaces pulling thousands of photo/analytics rows into Node.js.
-- Locked down to service_role only.

create or replace function public.get_studio_event_counts(p_owner_id uuid)
returns table (
  event_id uuid,
  photo_count bigint,
  visit_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    e.id as event_id,
    coalesce(p.cnt, 0) as photo_count,
    coalesce(a.cnt, 0) as visit_count
  from public.events e
  left join (
    select event_id, count(*)::bigint as cnt
    from public.photos
    where status <> 'removed'
    group by event_id
  ) p on p.event_id = e.id
  left join (
    select event_id, count(*)::bigint as cnt
    from public.analytics_events
    where event_type in ('qr_visit', 'page_view')
    group by event_id
  ) a on a.event_id = e.id
  where e.owner_id = p_owner_id;
$$;

create or replace function public.get_studio_analytics_summary(p_owner_id uuid)
returns table (
  event_id uuid,
  title text,
  event_date date,
  status text,
  qr_visits bigint,
  downloads bigint,
  selfie_searches bigint,
  unique_sessions bigint,
  total_unique_sessions bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with owner_events as (
    select id, title, event_date, status, created_at
    from public.events
    where owner_id = p_owner_id
  ),
  per_event as (
    select
      a.event_id,
      count(*) filter (where a.event_type = 'qr_visit')::bigint as qr_visits,
      count(*) filter (where a.event_type = 'download_request')::bigint as downloads,
      count(*) filter (where a.event_type = 'selfie_attempt')::bigint as selfie_searches,
      count(distinct a.session_id)::bigint as unique_sessions
    from public.analytics_events a
    join owner_events e on e.id = a.event_id
    group by a.event_id
  ),
  overall as (
    select count(distinct a.session_id)::bigint as total_unique_sessions
    from public.analytics_events a
    join owner_events e on e.id = a.event_id
  )
  select
    e.id as event_id,
    e.title,
    e.event_date,
    e.status,
    coalesce(pe.qr_visits, 0) as qr_visits,
    coalesce(pe.downloads, 0) as downloads,
    coalesce(pe.selfie_searches, 0) as selfie_searches,
    coalesce(pe.unique_sessions, 0) as unique_sessions,
    coalesce(o.total_unique_sessions, 0) as total_unique_sessions
  from owner_events e
  left join per_event pe on pe.event_id = e.id
  cross join overall o
  order by e.created_at desc;
$$;

create or replace function public.get_event_analytics_summary(p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'qr_visits', count(*) filter (where event_type = 'qr_visit'),
    'estimated_unique_sessions', count(distinct session_id),
    'page_views', count(*) filter (where event_type = 'page_view'),
    'gallery_opens', count(*) filter (where event_type = 'gallery_open'),
    'photo_views', count(*) filter (where event_type = 'photo_view'),
    'download_requests', count(*) filter (where event_type = 'download_request'),
    'download_completes', count(*) filter (where event_type = 'download_complete'),
    'selfie_attempts', count(*) filter (where event_type = 'selfie_attempt'),
    'selfie_completes', count(*) filter (where event_type = 'selfie_complete'),
    'selfie_zero_matches', count(*) filter (where event_type = 'selfie_zero_match')
  )
  from public.analytics_events
  where event_id = p_event_id;
$$;

-- Helpful covering indexes for event/analytics lookups
create index if not exists idx_photos_event_active
  on public.photos (event_id)
  where status <> 'removed';

create index if not exists idx_analytics_event_type_session
  on public.analytics_events (event_id, event_type, session_id);

-- Strict service_role-only execution
revoke all on function public.get_studio_event_counts(uuid) from public, anon, authenticated;
revoke all on function public.get_studio_analytics_summary(uuid) from public, anon, authenticated;
revoke all on function public.get_event_analytics_summary(uuid) from public, anon, authenticated;
grant execute on function public.get_studio_event_counts(uuid) to service_role;
grant execute on function public.get_studio_analytics_summary(uuid) to service_role;
grant execute on function public.get_event_analytics_summary(uuid) to service_role;
