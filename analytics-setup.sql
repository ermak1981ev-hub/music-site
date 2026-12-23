-- Run this script once in Supabase Dashboard -> SQL Editor.
create table if not exists public.site_events (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in ('page_view', 'play', 'download')),
  visitor_id text not null,
  track_id text,
  track_title text,
  page_path text,
  created_at timestamptz not null default now(),
  constraint site_events_visitor_id_length check (length(visitor_id) between 1 and 64),
  constraint site_events_track_title_length check (track_title is null or length(track_title) <= 120),
  constraint site_events_page_path_length check (page_path is null or length(page_path) <= 255)
);

create index if not exists site_events_created_at_idx on public.site_events (created_at desc);
create index if not exists site_events_event_type_idx on public.site_events (event_type);

alter table public.site_events enable row level security;

revoke all on public.site_events from anon, authenticated;
grant insert (event_type, visitor_id, track_id, track_title, page_path) on public.site_events to anon, authenticated;
grant select on public.site_events to authenticated;

drop policy if exists "Visitors can record analytics events" on public.site_events;
create policy "Visitors can record analytics events"
on public.site_events for insert to anon, authenticated
with check (
  event_type in ('page_view', 'play', 'download')
  and length(visitor_id) between 1 and 64
  and (track_title is null or length(track_title) <= 120)
  and (page_path is null or length(page_path) <= 255)
);

drop policy if exists "Admins can read analytics events" on public.site_events;
create policy "Admins can read analytics events"
on public.site_events for select to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
