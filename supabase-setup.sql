-- Run this file in Supabase Dashboard > SQL Editor.
create table if not exists public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  artist text not null default 'Неизвестный исполнитель',
  genre text not null default '',
  duration integer not null default 0 check (duration >= 0),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

alter table public.music_tracks enable row level security;

drop policy if exists "Anyone can read published tracks" on public.music_tracks;
create policy "Anyone can read published tracks"
on public.music_tracks for select
to anon, authenticated
using (true);

drop policy if exists "Admins can add tracks" on public.music_tracks;
create policy "Admins can add tracks"
on public.music_tracks for insert
to authenticated
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can edit tracks" on public.music_tracks;
create policy "Admins can edit tracks"
on public.music_tracks for update
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can delete tracks" on public.music_tracks;
create policy "Admins can delete tracks"
on public.music_tracks for delete
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('music', 'music', true, 52428800, array['audio/mpeg','audio/mp3','audio/wav','audio/ogg','audio/mp4','audio/aac','audio/flac','image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
set public = true,
    file_size_limit = 52428800,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can listen to music files" on storage.objects;
create policy "Anyone can listen to music files"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'music');

drop policy if exists "Admins can upload music files" on storage.objects;
create policy "Admins can upload music files"
on storage.objects for insert
to authenticated
with check (bucket_id = 'music' and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can update music files" on storage.objects;
create policy "Admins can update music files"
on storage.objects for update
to authenticated
using (bucket_id = 'music' and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check (bucket_id = 'music' and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can delete music files" on storage.objects;
create policy "Admins can delete music files"
on storage.objects for delete
to authenticated
using (bucket_id = 'music' and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
