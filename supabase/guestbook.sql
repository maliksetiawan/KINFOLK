-- Buku Tamu KINFOLK
-- Jalankan sekali di Supabase: Dashboard → SQL Editor → New query → tempel → Run.
--
-- Alur moderasi: pesan baru masuk dengan approved = false. Ministers menyetujui
-- lewat Table Editor → tabel "guestbook" → centang kolom "approved".

create table if not exists public.guestbook (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 40),
  message text not null check (char_length(message) between 3 and 400),
  approved boolean not null default false
);

alter table public.guestbook enable row level security;

-- Pengunjung hanya bisa membaca pesan yang sudah disetujui.
drop policy if exists "baca pesan yang disetujui" on public.guestbook;
create policy "baca pesan yang disetujui"
  on public.guestbook for select
  to anon
  using (approved = true);

-- Pengunjung bisa mengirim pesan, tapi selalu berstatus menunggu moderasi.
drop policy if exists "kirim pesan menunggu moderasi" on public.guestbook;
create policy "kirim pesan menunggu moderasi"
  on public.guestbook for insert
  to anon
  with check (approved = false);
