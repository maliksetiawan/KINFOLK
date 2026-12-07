-- Nama karakter unik antar pemain (tanpa membedakan huruf besar/kecil).
-- Jalankan SEKALI di Supabase → SQL Editor (aman dijalankan ulang).
-- Satu pemain boleh memakai nama yang sama di beberapa simpanannya sendiri,
-- tapi nama yang sudah dipakai pemain lain ditolak.

alter table public.saved_characters add column if not exists name text not null default '';

create or replace function public.check_character_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  if new.name ~ '[0-9]' then
    raise exception 'Nama karakter tidak boleh mengandung angka';
  end if;
  if new.name <> '' and exists (
    select 1 from public.saved_characters s
    where lower(s.name) = lower(new.name) and s.user_id <> new.user_id
  ) then
    raise exception 'Nama karakter sudah dipakai pemain lain';
  end if;
  return new;
end;
$$;

drop trigger if exists check_character_name on public.saved_characters;
create trigger check_character_name
  before insert or update on public.saved_characters
  for each row execute function public.check_character_name();

create index if not exists saved_characters_name_lower on public.saved_characters (lower(name));

-- Cek ketersediaan nama dari studio (hanya mengembalikan ya/tidak, tidak membocorkan pemiliknya).
create or replace function public.character_name_available(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.saved_characters s
    where lower(s.name) = lower(btrim(p_name))
      and s.user_id is distinct from auth.uid()
  );
$$;

revoke all on function public.character_name_available(text) from public;
grant execute on function public.character_name_available(text) to anon, authenticated;
