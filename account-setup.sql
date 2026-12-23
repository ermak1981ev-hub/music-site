-- Run once in Supabase Dashboard -> SQL Editor.
-- Favorite lists are private: each signed-in user can read and change only their own rows.
create table if not exists public.favorite_tracks (
  user_id uuid not null references auth.users(id) on delete cascade,
  track_id text not null check (length(track_id) between 1 and 128),
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);

create index if not exists favorite_tracks_user_created_idx
  on public.favorite_tracks (user_id, created_at desc);

alter table public.favorite_tracks enable row level security;

revoke all on public.favorite_tracks from anon, authenticated;
grant select, insert, delete on public.favorite_tracks to authenticated;

drop policy if exists "Users can read their own favorites" on public.favorite_tracks;
create policy "Users can read their own favorites"
  on public.favorite_tracks for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can add their own favorites" on public.favorite_tracks;
create policy "Users can add their own favorites"
  on public.favorite_tracks for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove their own favorites" on public.favorite_tracks;
create policy "Users can remove their own favorites"
  on public.favorite_tracks for delete to authenticated
  using (auth.uid() = user_id);
