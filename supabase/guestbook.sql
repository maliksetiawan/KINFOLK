-- Buku Tamu KINFOLK
-- Jalankan sekali di Supabase: Dashboard → SQL Editor → New query → tempel → Run.
--
-- Alur: pesan baru LANGSUNG TAMPIL (approved = true). Untuk menyembunyikan pesan
-- yang melanggar Kin Code: Table Editor → tabel "guestbook" → ubah "approved" jadi FALSE.

create table if not exists public.guestbook (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 40),
  message text not null check (char_length(message) between 3 and 400),
  approved boolean not null default true
);

alter table public.guestbook enable row level security;

-- Pengunjung hanya bisa membaca pesan yang sudah disetujui.
drop policy if exists "baca pesan yang disetujui" on public.guestbook;
create policy "baca pesan yang disetujui"
  on public.guestbook for select
  to anon
  using (approved = true);

-- Pengunjung bisa mengirim pesan yang langsung tampil.
drop policy if exists "kirim pesan menunggu moderasi" on public.guestbook;
drop policy if exists "kirim pesan langsung tampil" on public.guestbook;
create policy "kirim pesan langsung tampil"
  on public.guestbook for insert
  to anon
  with check (approved = true);
