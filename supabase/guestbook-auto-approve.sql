-- Migrasi: ubah Buku Tamu dari "menunggu moderasi" menjadi "langsung tampil".
-- Jalankan SEKALI di Supabase: SQL Editor → New query → tempel → Run.

-- 1. Pesan baru otomatis berstatus tampil.
alter table public.guestbook alter column approved set default true;

-- 2. Izinkan pengunjung mengirim pesan yang langsung tampil.
drop policy if exists "kirim pesan menunggu moderasi" on public.guestbook;
drop policy if exists "kirim pesan langsung tampil" on public.guestbook;
create policy "kirim pesan langsung tampil"
  on public.guestbook for insert
  to anon
  with check (approved = true);

-- 3. (Opsional) Tampilkan juga pesan lama yang masih menunggu.
--    Hapus tanda "--" di baris bawah bila ingin semuanya ikut tampil.
-- update public.guestbook set approved = true where approved = false;
