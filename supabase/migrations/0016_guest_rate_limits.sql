-- 0016: durable guest rate limits in Postgres across serverless instances.
create table if not exists public.guest_rate_limits (
  key text primary key,
  window_started_at timestamptz not null default now(),
  used integer not null default 0
);

alter table public.guest_rate_limits enable row level security;
revoke all on public.guest_rate_limits from public, anon, authenticated;

create or replace function public.guest_rate_limit_hit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table (allowed boolean, used integer, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_row public.guest_rate_limits;
begin
  insert into public.guest_rate_limits (key, window_started_at, used)
  values (p_key, v_now, 0)
  on conflict (key) do nothing;

  select * into v_row from public.guest_rate_limits where key = p_key for update;

  if v_row.window_started_at < v_now - make_interval(secs => p_window_seconds) then
    update public.guest_rate_limits
       set window_started_at = v_now, used = 1
     where key = p_key;
    return query select true, 1, 0;
    return;
  end if;

  if v_row.used >= p_limit then
    return query select
      false,
      v_row.used,
      greatest(1, ceil(extract(epoch from (v_row.window_started_at + make_interval(secs => p_window_seconds) - v_now))))::integer;
    return;
  end if;

  update public.guest_rate_limits set used = used + 1 where key = p_key;
  return query select true, v_row.used + 1, 0;
end;
$$;

revoke execute on function public.guest_rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.guest_rate_limit_hit(text, integer, integer) to service_role;
