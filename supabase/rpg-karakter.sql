-- KINFOLK RPG — Tahap 1: karakter modular, maksimal 3 slot per akun.
-- Jalankan SEKALI di Supabase → SQL Editor → New query → tempel → Run (aman dijalankan ulang).
-- Butuh tabel profiles dari karakter-akun.sql (sudah dijalankan sebelumnya).
--
-- Karakter lama (saved_characters, model Grab3D) tidak dipakai lagi & tidak dipindahkan.

create table if not exists public.game_characters (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slot smallint not null check (slot between 1 and 3),
  -- Nama karakter: wajib, unik antar SEMUA pemain (huruf besar/kecil dianggap sama), tanpa angka.
  name text not null check (char_length(btrim(name)) between 2 and 24 and name !~ '[0-9]'),
  -- Kode tampilan dari pembuat karakter (sama dengan ?c= di link), mis. "m0120….Ashura".
  code text not null check (char_length(code) between 4 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slot)
);

create unique index if not exists game_characters_name_unique on public.game_characters (lower(btrim(name)));

alter table public.game_characters enable row level security;

drop policy if exists "baca karakter sendiri" on public.game_characters;
create policy "baca karakter sendiri" on public.game_characters
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "buat karakter sendiri" on public.game_characters;
create policy "buat karakter sendiri" on public.game_characters
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "ubah karakter sendiri" on public.game_characters;
create policy "ubah karakter sendiri" on public.game_characters
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "hapus karakter sendiri" on public.game_characters;
create policy "hapus karakter sendiri" on public.game_characters
  for delete to authenticated using (user_id = (select auth.uid()));

-- Rapikan nama + perbarui waktu ubah. Pesan error dipakai aplikasi (bahasa Indonesia).
create or replace function public.game_character_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.name := regexp_replace(btrim(new.name), '\s+', ' ', 'g');
  if new.name ~ '[0-9]' then
    raise exception 'Nama karakter tidak boleh mengandung angka';
  end if;
  if exists (
    select 1 from public.game_characters g
    where lower(btrim(g.name)) = lower(new.name) and g.id is distinct from new.id
  ) then
    raise exception 'Nama karakter sudah dipakai pemain lain';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists game_character_before_write on public.game_characters;
create trigger game_character_before_write
  before insert or update on public.game_characters
  for each row execute function public.game_character_before_write();

-- Cek nama dari pembuat karakter (hanya ya/tidak). p_except = id karakter sendiri yang sedang diedit.
create or replace function public.game_name_available(p_name text, p_except bigint default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.game_characters g
    where lower(btrim(g.name)) = lower(regexp_replace(btrim(p_name), '\s+', ' ', 'g'))
      and g.id is distinct from p_except
  );
$$;

revoke all on function public.game_name_available(text, bigint) from public;
grant execute on function public.game_name_available(text, bigint) to anon, authenticated;
