-- Foto kegiatan KINFOLK — jalankan sekali di Supabase: SQL Editor → New query → Run.
--
-- Membuat bucket publik "kegiatan". Setelah itu, upload foto lewat Storage →
-- kegiatan → buat folder per tahun (2023, 2024, 2025, 2026, …) → Upload files.
-- Website (halaman Galeri) otomatis menampilkan isi setiap folder tahun.
-- Keterangan foto diambil dari nama file, mis. "gath bandung.jpg" → "Gath Bandung".

-- 1. Bucket publik: foto bisa ditampilkan lewat URL publik.
insert into storage.buckets (id, name, public)
values ('kegiatan', 'kegiatan', true)
on conflict (id) do update set public = true;

-- 2. Izinkan website MELIHAT DAFTAR file di bucket ini (hanya baca).
--    Upload/hapus tetap hanya lewat dashboard Supabase.
drop policy if exists "Daftar foto kegiatan bisa dilihat publik" on storage.objects;
create policy "Daftar foto kegiatan bisa dilihat publik"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'kegiatan');
