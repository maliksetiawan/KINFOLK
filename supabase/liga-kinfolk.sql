-- LIGA KINFOLK — pendaftaran peserta turnamen (2vs2, liga 1 putaran + playoff).
-- Jalankan SEKALI di Supabase → SQL Editor → New query → tempel → Run (aman dijalankan ulang).
-- Butuh: karakter-akun.sql (akun login KINFOLK) sudah dijalankan.
--
-- Peserta daftar perorangan (nama + nickname) setelah login.
-- Aturan (dicek di server, tidak bisa diakali dari browser):
--   • satu akun hanya bisa daftar SEKALI, dan data tidak bisa diubah sesudahnya;
--   • satu orang hanya sekali: nama (tanpa beda huruf besar/kecil & spasi) dan nickname harus unik per musim;
--   • pendaftaran ditutup otomatis setelah batas waktu (liga_pengaturan.tutup) atau kuota penuh (liga_pengaturan.kuota).
-- Tim 2vs2 dipasangkan panitia setelah pendaftaran ditutup.
--
-- Ganti batas waktu / kuota kapan saja (contoh):
--   update public.liga_pengaturan set tutup = '2027-01-17 23:59+07', kuota = 20 where musim = 'Musim 1';

create table if not exists public.liga_peserta (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nama text not null check (char_length(btrim(nama)) between 2 and 40),
  nickname text not null check (char_length(btrim(nickname)) between 2 and 20),
  musim text not null default 'Musim 1',
  created_at timestamptz not null default now()
);
create unique index if not exists liga_peserta_nickname_unique on public.liga_peserta (musim, lower(btrim(nickname)));
create unique index if not exists liga_peserta_nama_unique on public.liga_peserta (musim, lower(regexp_replace(btrim(nama), '\s+', ' ', 'g')));
alter table public.liga_peserta enable row level security;
drop policy if exists "baca pendaftaran sendiri" on public.liga_peserta;
create policy "baca pendaftaran sendiri" on public.liga_peserta for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.liga_peserta from authenticated, anon;

-- Pengaturan per musim: batas waktu & kuota pendaftaran.
create table if not exists public.liga_pengaturan (
  musim text primary key,
  tutup timestamptz not null,
  kuota int check (kuota is null or kuota > 0)
);
insert into public.liga_pengaturan (musim, tutup, kuota) values ('Musim 1', '2027-01-17 23:59+07', 20)
  on conflict (musim) do nothing;
alter table public.liga_pengaturan enable row level security;
revoke all on public.liga_pengaturan from anon, authenticated;

-- Daftar (sekali saja per akun & per orang, sebelum batas waktu dan selama kuota masih ada).
create or replace function public.liga_daftar(p_nama text, p_nickname text) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  n text := regexp_replace(btrim(coalesce(p_nama, '')), '\s+', ' ', 'g');
  k text := btrim(coalesce(p_nickname, ''));
  cfg public.liga_pengaturan;
  jml int;
begin
  if uid is null then raise exception 'Login dulu untuk mendaftar'; end if;
  select * into cfg from public.liga_pengaturan where musim = 'Musim 1';
  if cfg.musim is null then raise exception 'Pendaftaran belum dibuka'; end if;
  if now() > cfg.tutup then raise exception 'Pendaftaran sudah ditutup'; end if;
  if char_length(n) < 2 or char_length(n) > 40 then raise exception 'Nama harus 2–40 karakter'; end if;
  if char_length(k) < 2 or char_length(k) > 20 then raise exception 'Nickname harus 2–20 karakter'; end if;
  -- Kunci per musim supaya cek kuota & nama/nickname tidak balapan dengan pendaftar lain.
  perform pg_advisory_xact_lock(hashtext('liga:Musim 1'));
  if exists (select 1 from public.liga_peserta where user_id = uid) then
    raise exception 'Akun ini sudah terdaftar — satu akun hanya bisa daftar sekali';
  end if;
  select count(*) into jml from public.liga_peserta where musim = 'Musim 1';
  if cfg.kuota is not null and jml >= cfg.kuota then raise exception 'Kuota peserta sudah penuh'; end if;
  if exists (select 1 from public.liga_peserta where musim = 'Musim 1' and lower(regexp_replace(btrim(nama), '\s+', ' ', 'g')) = lower(n)) then
    raise exception 'Nama ini sudah terdaftar — satu orang hanya bisa daftar sekali';
  end if;
  if exists (select 1 from public.liga_peserta where musim = 'Musim 1' and lower(btrim(nickname)) = lower(k)) then
    raise exception 'Nickname sudah dipakai peserta lain';
  end if;
  insert into public.liga_peserta (user_id, nama, nickname) values (uid, n, k);
  return (select json_build_object('nama', nama, 'nickname', nickname, 'created_at', created_at) from public.liga_peserta where user_id = uid);
end;
$$;

-- Jumlah peserta terdaftar (boleh dilihat siapa saja).
create or replace function public.liga_jumlah() returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.liga_peserta where musim = 'Musim 1';
$$;

-- Info pendaftaran untuk halaman: jumlah peserta, batas waktu, kuota, dan apakah masih buka.
create or replace function public.liga_info() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'jumlah', (select count(*)::int from public.liga_peserta where musim = 'Musim 1'),
    'tutup', p.tutup,
    'kuota', p.kuota,
    'buka', now() <= p.tutup and (p.kuota is null or (select count(*) from public.liga_peserta where musim = 'Musim 1') < p.kuota)
  ) from public.liga_pengaturan p where p.musim = 'Musim 1';
$$;

revoke all on function public.liga_daftar(text, text) from public, anon;
grant execute on function public.liga_daftar(text, text) to authenticated;
revoke all on function public.liga_jumlah() from public;
grant execute on function public.liga_jumlah() to anon, authenticated;
revoke all on function public.liga_info() from public;
grant execute on function public.liga_info() to anon, authenticated;
