-- Skema Supabase untuk Ownership Digital.
-- Jalankan seluruh file ini di Supabase Dashboard -> SQL Editor -> New query -> Run.

create table if not exists public.app_state (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.app_state is
  'Penyimpanan bersama Ownership Digital: agentOverrides:<SITE> dan coHistory:<SITE>.';

alter table public.app_state enable row level security;

-- Aplikasi memakai anon key tanpa login Supabase (login admin masih di sisi
-- aplikasi), jadi anon perlu izin baca dan tulis pada tabel ini.
drop policy if exists "app_state read" on public.app_state;
create policy "app_state read"
  on public.app_state for select
  to anon, authenticated
  using (true);

drop policy if exists "app_state insert" on public.app_state;
create policy "app_state insert"
  on public.app_state for insert
  to anon, authenticated
  with check (true);

drop policy if exists "app_state update" on public.app_state;
create policy "app_state update"
  on public.app_state for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "app_state delete" on public.app_state;
create policy "app_state delete"
  on public.app_state for delete
  to anon, authenticated
  using (true);

-- Baris yang dipakai aplikasi (dibuat otomatis saat pertama kali menyimpan):
--   agentOverrides:JAKARTA
--   agentOverrides:JOGJA
--   coHistory:JAKARTA
--   coHistory:JOGJA
