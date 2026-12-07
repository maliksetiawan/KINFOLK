-- Akun game KINFOLK (menu Karakter): ID pemain + karakter yang disimpan.
-- Jalankan sekali di Supabase: Dashboard → SQL Editor → New query → tempel → Run.
--
-- Alur: daftar (ID + email + password) → email aktivasi → klik link → login (pakai ID atau email)
-- → studio karakter. Tiap akun bisa menyimpan beberapa karakter (maks. 12).

-- ------------------------------------------------------------------ Profil (ID pemain)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "baca profil sendiri" on public.profiles;
create policy "baca profil sendiri"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

-- Profil dibuat otomatis saat daftar, dari ID yang diisi di formulir (metadata "username").
create or replace function public.handle_new_player()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, lower(new.raw_user_meta_data ->> 'username'));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_player on auth.users;
create trigger on_auth_user_created_player
  after insert on auth.users
  for each row
  when (new.raw_user_meta_data ? 'username')
  execute function public.handle_new_player();

-- Cek ID masih tersedia sebelum daftar (hanya ya/tidak — tidak membocorkan data lain).
create or replace function public.username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.profiles where username = lower(p_username));
$$;

-- Login pakai ID: email baru dikembalikan bila password-nya BENAR, jadi ID tidak bisa dipakai
-- untuk mengintip email orang lain. Login sesungguhnya tetap lewat Supabase Auth.
create or replace function public.email_for_login(p_username text, p_password text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.username = lower(p_username)
    and u.encrypted_password = extensions.crypt(p_password, u.encrypted_password)
  limit 1;
$$;

revoke all on function public.username_available(text) from public;
revoke all on function public.email_for_login(text, text) from public;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.email_for_login(text, text) to anon, authenticated;

-- ------------------------------------------------------------------ Karakter tersimpan
create table if not exists public.saved_characters (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Kode konfigurasi studio (sama dengan ?c= di link), mis. "00003000.Ashura".
  code text not null check (char_length(code) between 4 and 120),
  label text not null default '' check (char_length(label) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists saved_characters_user_idx on public.saved_characters (user_id, updated_at desc);

alter table public.saved_characters enable row level security;

drop policy if exists "karakter milik sendiri: baca" on public.saved_characters;
create policy "karakter milik sendiri: baca"
  on public.saved_characters for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "karakter milik sendiri: tambah" on public.saved_characters;
create policy "karakter milik sendiri: tambah"
  on public.saved_characters for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "karakter milik sendiri: ubah" on public.saved_characters;
create policy "karakter milik sendiri: ubah"
  on public.saved_characters for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "karakter milik sendiri: hapus" on public.saved_characters;
create policy "karakter milik sendiri: hapus"
  on public.saved_characters for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Maksimal 12 karakter per akun.
create or replace function public.limit_saved_characters()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.saved_characters where user_id = new.user_id) >= 12 then
    raise exception 'Maksimal 12 karakter per akun';
  end if;
  return new;
end;
$$;

drop trigger if exists saved_characters_limit on public.saved_characters;
create trigger saved_characters_limit
  before insert on public.saved_characters
  for each row execute function public.limit_saved_characters();
