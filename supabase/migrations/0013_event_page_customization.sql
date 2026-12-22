-- Per-event guest landing page customization (themes, layouts, featured photos, sandboxed HTML/CSS).
alter table public.events
  add column if not exists page_config jsonb not null default '{}'::jsonb;
