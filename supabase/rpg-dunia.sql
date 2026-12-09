-- KINFOLK RPG — Tahap 2–6: koin & shards (per akun), level, EXP & atribut (per karakter), quest harian, arena, toko & lemari.
-- Jalankan SEKALI di Supabase → SQL Editor → New query → tempel → Run (aman dijalankan ulang).
-- Butuh: karakter-akun.sql & rpg-karakter.sql sudah dijalankan.
--
-- Prinsip: koin, EXP, level, item & quest HANYA bisa diubah lewat fungsi di file ini (security definer).
-- Pemain tidak bisa menulis langsung ke tabel-tabel itu.

-- ------------------------------------------------------------------ Level & EXP karakter
alter table public.game_characters add column if not exists level int not null default 1;
alter table public.game_characters add column if not exists exp int not null default 0;
-- Alokasi Attribute Points (AP): {"str":0,"vit":0,"agi":0,"int":0,"per":0}. Diubah HANYA lewat game_assign_stats().
alter table public.game_characters add column if not exists stat_alloc jsonb not null default '{}'::jsonb;
-- Skill tree & loadout: {"unlocked":["melee.crimson_dash",…],"equip":{"E":…,"R":…,"Q":…,"P":…}}. Diubah HANYA lewat game_set_skills().
alter table public.game_characters add column if not exists skill_build jsonb not null default '{}'::jsonb;

-- Pemain hanya boleh mengisi/mengubah slot, nama & tampilan — bukan level/EXP.
revoke insert, update on public.game_characters from authenticated, anon;
grant insert (slot, name, code) on public.game_characters to authenticated;
grant update (slot, name, code) on public.game_characters to authenticated;

-- ------------------------------------------------------------------ Dompet koin (per akun)
create table if not exists public.game_wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  coins int not null default 100 check (coins >= 0),
  updated_at timestamptz not null default now()
);
-- Shards: mata uang langka (monster elite & naik level).
alter table public.game_wallets add column if not exists shards int not null default 0 check (shards >= 0);
-- Enhancement Shards: bahan enhance gear (drop monster lapangan).
alter table public.game_wallets add column if not exists enh_shards int not null default 0 check (enh_shards >= 0);
alter table public.game_wallets enable row level security;
drop policy if exists "baca dompet sendiri" on public.game_wallets;
create policy "baca dompet sendiri" on public.game_wallets for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.game_wallets from authenticated, anon;

-- ------------------------------------------------------------------ Lemari (item yang sudah dibeli, per akun)
create table if not exists public.game_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  item text not null,
  bought_at timestamptz not null default now(),
  primary key (user_id, item)
);
alter table public.game_items enable row level security;
drop policy if exists "baca item sendiri" on public.game_items;
create policy "baca item sendiri" on public.game_items for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.game_items from authenticated, anon;

-- ------------------------------------------------------------------ Gear / Equipment (inventory per karakter)
-- equipped: null (di tas) atau slot 'weapon' | 'subWeapon' | 'helmet' | 'armor' | 'gloves' | 'accessory'. Diubah HANYA lewat RPC gear di bawah.
create table if not exists public.game_gear (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  character_id bigint not null references public.game_characters (id) on delete cascade,
  item text not null,
  level int not null default 1 check (level between 1 and 20),
  equipped text check (equipped in ('weapon', 'subWeapon', 'helmet', 'armor', 'gloves', 'accessory')),
  created_at timestamptz not null default now()
);
-- Tabel lama (4 slot) → perluas cek slot ke 6.
alter table public.game_gear drop constraint if exists game_gear_equipped_check;
alter table public.game_gear add constraint game_gear_equipped_check check (equipped in ('weapon', 'subWeapon', 'helmet', 'armor', 'gloves', 'accessory'));
create index if not exists game_gear_character on public.game_gear (character_id);
create unique index if not exists game_gear_one_per_slot on public.game_gear (character_id, equipped) where equipped is not null;
alter table public.game_gear enable row level security;
drop policy if exists "baca gear sendiri" on public.game_gear;
create policy "baca gear sendiri" on public.game_gear for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.game_gear from authenticated, anon;

-- ------------------------------------------------------------------ Quest harian (satu per akun per hari)
create table if not exists public.game_quests (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  quest text not null,
  progress int not null default 0,
  target int not null,
  reward int not null,
  claimed boolean not null default false,
  primary key (user_id, day)
);
alter table public.game_quests enable row level security;
drop policy if exists "baca quest sendiri" on public.game_quests;
create policy "baca quest sendiri" on public.game_quests for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.game_quests from authenticated, anon;

-- ------------------------------------------------------------------ Riwayat battle (untuk batas waktu)
create table if not exists public.game_battles (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  character_id bigint not null references public.game_characters (id) on delete cascade,
  enemy text not null,
  won boolean not null,
  coins int not null default 0,
  exp int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists game_battles_user_time on public.game_battles (user_id, created_at desc);
alter table public.game_battles enable row level security;
drop policy if exists "baca battle sendiri" on public.game_battles;
create policy "baca battle sendiri" on public.game_battles for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.game_battles from authenticated, anon;

-- ------------------------------------------------------------------ Helper
-- Hari game mengikuti WIB.
create or replace function public.game_today() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Jakarta')::date;
$$;

create or replace function public.game_ensure_wallet(p_user uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.game_wallets (user_id) values (p_user) on conflict (user_id) do nothing;
$$;
revoke all on function public.game_ensure_wallet(uuid) from public, anon, authenticated;

-- Level: maksimal 60. EXP ke level berikutnya = floor(100 × level^1.35) — HARUS sama dengan
-- expToNext() di src/lib/character/config.ts. Di level 60 EXP berhenti (selalu 0).
create or replace function public.game_exp_to_next(p_level int) returns int language sql immutable set search_path = '' as $$
  select case when p_level >= 60 then 0 else floor(100 * power(greatest(p_level, 1)::numeric, 1.35))::int end;
$$;

-- Naikkan level dari EXP yang terkumpul (dipakai battle & monster lapangan).
create or replace function public.game_apply_exp(p_level int, p_exp int, out new_level int, out new_exp int, out leveled boolean)
language plpgsql immutable set search_path = '' as $$
begin
  new_level := least(greatest(p_level, 1), 60);
  new_exp := greatest(p_exp, 0);
  leveled := false;
  while new_level < 60 and new_exp >= public.game_exp_to_next(new_level) loop
    new_exp := new_exp - public.game_exp_to_next(new_level);
    new_level := new_level + 1;
    leveled := true;
  end loop;
  if new_level >= 60 then new_exp := 0; end if;
end;
$$;
revoke all on function public.game_apply_exp(int, int) from public, anon, authenticated;

-- Karakter lama di atas batas (dulu maks 50 dengan rumus lama) tetap sah; jepit ke 60.
update public.game_characters set level = 60, exp = 0 where level > 60;

-- Harga item toko — HARUS sama dengan SHOP_PRICES di src/lib/character/config.ts.
-- Total AP yang didapat sampai level tertentu — HARUS sama dengan totalAP() di src/lib/character/progression.ts.
-- Lv 2–20: +3/level, Lv 21–40: +4/level, Lv 41–60: +5/level (total 237 di Lv 60).
create or replace function public.game_total_ap(p_level int) returns int language sql immutable set search_path = '' as $$
  select (least(greatest(p_level, 1), 20) - 1) * 3
       + greatest(0, least(p_level, 40) - 20) * 4
       + greatest(0, least(p_level, 60) - 40) * 5;
$$;

create or replace function public.game_item_price(p_item text) returns int language sql immutable set search_path = '' as $$
  select case p_item
    when 'top:ranger' then 120 when 'bottom:ranger' then 90 when 'shoes:ranger' then 80
    when 'extra:hood' then 60 when 'extra:pauldron' then 100
    when 'hair:buns' then 50 when 'hair:buzzsoft' then 50
    when 'hairColor:platinum' then 40 when 'hairColor:silver' then 40 when 'hairColor:red' then 40
    when 'hairColor:pink' then 40 when 'hairColor:blue' then 40 when 'hairColor:green' then 40 when 'hairColor:violet' then 40
    when 'topColor:varian' then 35 when 'topColor:ungu' then 30 when 'topColor:kuning' then 30 when 'topColor:hitam' then 30 when 'topColor:putih' then 30
    when 'bottomColor:varian' then 35 when 'bottomColor:ungu' then 30 when 'bottomColor:kuning' then 30 when 'bottomColor:hitam' then 30 when 'bottomColor:putih' then 30
    when 'shoeColor:varian' then 35 when 'shoeColor:hitam' then 30 when 'shoeColor:putih' then 30
    else null end;
$$;

-- ------------------------------------------------------------------ Katalog gear (SAMA dengan GEAR_CATALOG di src/lib/character/gear.ts)
-- role: Vanguard | Arcanist | Ranger | All. price null = hanya dari drop / Mystery Chest.
create or replace function public.game_gear_catalog() returns table (id text, slot text, role text, rarity text, price int) language sql immutable set search_path = '' as $$
  values
    ('rusty_dagger', 'weapon', 'Vanguard', 'Common', 400),
    ('notched_shortsword', 'weapon', 'Vanguard', 'Common', 400),
    ('iron_broadsword', 'weapon', 'Vanguard', 'Common', 400),
    ('recruit_saber', 'weapon', 'Vanguard', 'Common', 400),
    ('runic_steel_longsword', 'weapon', 'Vanguard', 'R', 1400),
    ('aegis_warhammer', 'weapon', 'Vanguard', 'R', 1400),
    ('serrated_cleaver', 'weapon', 'Vanguard', 'R', 1400),
    ('frostbite_battleaxe', 'weapon', 'Vanguard', 'R', 1400),
    ('crimson_greatsword', 'weapon', 'Vanguard', 'SR', 5000),
    ('bloodreaver_twin_axe', 'weapon', 'Vanguard', 'SR', 5000),
    ('hellfire_halberd', 'weapon', 'Vanguard', 'SR', 5000),
    ('obsidian_cleaver', 'weapon', 'Vanguard', 'SR', 5000),
    ('stormbringer_claymore', 'weapon', 'Vanguard', 'SSR', null),
    ('celestial_astral_blade', 'weapon', 'Vanguard', 'SSR', null),
    ('demonic_shadow_blade', 'weapon', 'Vanguard', 'SSR', null),
    ('sovereign_eclipse_greatsword', 'weapon', 'Vanguard', 'SSR', null),
    ('oak_apprentice_wand', 'weapon', 'Arcanist', 'Common', 400),
    ('gnarled_wood_staff', 'weapon', 'Arcanist', 'Common', 400),
    ('bone_totem_branch', 'weapon', 'Arcanist', 'Common', 400),
    ('amber_root_rod', 'weapon', 'Arcanist', 'Common', 400),
    ('sapphire_channeling_wand', 'weapon', 'Arcanist', 'R', 1400),
    ('glacier_crystal_staff', 'weapon', 'Arcanist', 'R', 1400),
    ('tome_of_mana', 'weapon', 'Arcanist', 'R', 1400),
    ('frostspire_runestaff', 'weapon', 'Arcanist', 'R', 1400),
    ('void_crystal_orb', 'weapon', 'Arcanist', 'SR', 5000),
    ('amethyst_trident_staff', 'weapon', 'Arcanist', 'SR', 5000),
    ('shadow_vortex_sceptre', 'weapon', 'Arcanist', 'SR', 5000),
    ('necronomicon_grimoire', 'weapon', 'Arcanist', 'SR', 5000),
    ('abyssal_shadow_scythe', 'weapon', 'Arcanist', 'SSR', null),
    ('nebula_astral_staff', 'weapon', 'Arcanist', 'SSR', null),
    ('soul_reaper_void_scythe', 'weapon', 'Arcanist', 'SSR', null),
    ('singularity_eclipse_sceptre', 'weapon', 'Arcanist', 'SSR', null),
    ('wooden_shortbow', 'weapon', 'Ranger', 'Common', 400),
    ('reinforced_recurve_bow', 'weapon', 'Ranger', 'Common', 400),
    ('scout_hand_crossbow', 'weapon', 'Ranger', 'Common', 400),
    ('heavy_iron_crossbow', 'weapon', 'Ranger', 'Common', 400),
    ('hunter_cyan_longbow', 'weapon', 'Ranger', 'R', 1400),
    ('compound_energy_bow', 'weapon', 'Ranger', 'R', 1400),
    ('tactical_pulse_rifle', 'weapon', 'Ranger', 'R', 1400),
    ('volt_bolt_crossbow', 'weapon', 'Ranger', 'R', 1400),
    ('phantom_violet_bow', 'weapon', 'Ranger', 'SR', 5000),
    ('cyber_rail_repeater', 'weapon', 'Ranger', 'SR', 5000),
    ('plasma_twin_crossbow', 'weapon', 'Ranger', 'SR', 5000),
    ('void_piercer_arbalest', 'weapon', 'Ranger', 'SR', 5000),
    ('starfall_eclipse_bow', 'weapon', 'Ranger', 'SSR', null),
    ('celestial_orbit_longbow', 'weapon', 'Ranger', 'SSR', null),
    ('astral_singularity_railgun', 'weapon', 'Ranger', 'SSR', null),
    ('aurelia_cosmic_crossbow', 'weapon', 'Ranger', 'SSR', null),
    ('leather_jerkin', 'armor', 'All', 'Common', 350),
    ('tattered_scout_cloak', 'subWeapon', 'All', 'Common', 300),
    ('copper_band', 'accessory', 'All', 'Common', 300),
    ('raw_earth_shard', 'accessory', 'All', 'Common', 300),
    ('traveler_leather_coat', 'armor', 'All', 'R', 1200),
    ('sapphire_hooded_cloak', 'subWeapon', 'All', 'R', 1000),
    ('azure_signet_ring', 'accessory', 'All', 'R', 1100),
    ('astral_compass_amulet', 'accessory', 'All', 'R', 1100),
    ('royal_violet_tunic', 'armor', 'All', 'SR', 4500),
    ('monarch_astral_cloak', 'armor', 'All', 'SR', 4500),
    ('runic_obsidian_gauntlet', 'subWeapon', 'All', 'SR', 4000),
    ('gyroscope_void_core', 'accessory', 'All', 'SR', 4500),
    ('sovereign_eclipse_plate', 'armor', 'All', 'SSR', null),
    ('void_heart_core_ring', 'accessory', 'All', 'SSR', null),
    ('crown_of_the_astral_king', 'subWeapon', 'All', 'SSR', null),
    ('seraphim_shadow_wings', 'accessory', 'All', 'SSR', null),
    ('scout_hood', 'helmet', 'All', 'Common', 300),
    ('runic_knight_helm', 'helmet', 'All', 'R', 1000),
    ('amethyst_arcane_crown', 'helmet', 'All', 'SR', 4000),
    ('shadow_monarch_helm', 'helmet', 'All', 'SSR', null),
    ('padded_tunic', 'armor', 'All', 'Common', 350),
    ('azure_steel_breastplate', 'armor', 'All', 'R', 1200),
    ('void_weaver_robe', 'armor', 'All', 'SR', 4500),
    ('celestial_eclipse_plate', 'armor', 'All', 'SSR', null),
    ('leather_gloves', 'gloves', 'All', 'Common', 300),
    ('frost_rune_greaves', 'gloves', 'All', 'R', 1000),
    ('crimson_gauntlets', 'gloves', 'All', 'SR', 4000),
    ('astral_sovereign_boots', 'gloves', 'All', 'SSR', null),
    ('runed_copper_band', 'accessory', 'All', 'Common', 300),
    ('sapphire_mana_pendant', 'accessory', 'All', 'R', 1100),
    ('void_rift_shield', 'subWeapon', 'All', 'SR', 4000),
    ('sovereign_galaxy_core_ring', 'accessory', 'All', 'SSR', null)
$$;
revoke all on function public.game_gear_catalog() from public, anon;

-- Biaya enhance dari level p_level ke p_level + 1 (SAMA dengan enhanceCost() di gear.ts).
create or replace function public.game_enhance_cost(p_rarity text, p_level int, out coins int, out shards int) language sql immutable set search_path = '' as $$
  select (case p_rarity when 'SSR' then 110 when 'SR' then 60 when 'R' then 30 else 20 end) * p_level,
         (case p_rarity when 'SSR' then 7 when 'SR' then 4 when 'R' then 2 else 1 end) * (1 + p_level / 5);
$$;
revoke all on function public.game_enhance_cost(text, int) from public, anon;

-- Kelas karakter (dari klien: melee | mage | ranged) → nama role gear.
create or replace function public.game_gear_role(p_role text) returns text language sql immutable set search_path = '' as $$
  select case p_role when 'melee' then 'Vanguard' when 'mage' then 'Arcanist' when 'ranged' then 'Ranger' else null end;
$$;

-- Undian rarity: peluang SSR & SR, sisanya R.
create or replace function public.game_roll_rarity(p_ssr numeric, p_sr numeric) returns text language plpgsql volatile set search_path = '' as $$
declare r numeric := random();
begin
  if r < p_ssr then return 'SSR'; end if;
  if r < p_ssr + p_sr then return 'SR'; end if;
  return 'R';
end;
$$;

-- Beri satu gear acak (rarity tertentu, cocok kelas atau 'All') ke karakter. Tas penuh (200) → null.
create or replace function public.game_grant_gear(p_user uuid, p_character bigint, p_rarity text, p_role text) returns text language plpgsql volatile set search_path = '' as $$
declare
  pick text;
  grole text := public.game_gear_role(p_role);
begin
  if (select count(*) from public.game_gear where character_id = p_character) >= 200 then return null; end if;
  select c.id into pick from public.game_gear_catalog() c
    where c.rarity = p_rarity and (c.role = 'All' or grole is null or c.role = grole)
    order by random() limit 1;
  if pick is null then return null; end if;
  insert into public.game_gear (user_id, character_id, item) values (p_user, p_character, pick);
  return pick;
end;
$$;
revoke all on function public.game_gear_role(text) from public, anon;
revoke all on function public.game_roll_rarity(numeric, numeric) from public, anon, authenticated;
revoke all on function public.game_grant_gear(uuid, bigint, text, text) from public, anon, authenticated;

-- Daftar gear karakter (dipakai game_state & RPC gear).
create or replace function public.game_gear_list(p_character bigint) returns json language sql stable set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', g.id, 'item', g.item, 'level', g.level, 'equipped', g.equipped) order by g.id), '[]'::json)
  from public.game_gear g where g.character_id = p_character;
$$;
revoke all on function public.game_gear_list(bigint) from public, anon, authenticated;

-- ------------------------------------------------------------------ RPC: status pemain
-- Koin, item, level/EXP karakter, quest hari ini (null bila belum diambil).
create or replace function public.game_state(p_character bigint) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  res json;
begin
  if uid is null then raise exception 'Belum login'; end if;
  perform public.game_ensure_wallet(uid);
  select json_build_object(
    'coins', (select coins from public.game_wallets where user_id = uid),
    'shards', (select shards from public.game_wallets where user_id = uid),
    'enh', (select enh_shards from public.game_wallets where user_id = uid),
    'gear', public.game_gear_list(c.id),
    'alloc', c.stat_alloc,
    'build', c.skill_build,
    'items', coalesce((select json_agg(item) from public.game_items where user_id = uid), '[]'::json),
    'level', c.level,
    'exp', c.exp,
    'quest', (select row_to_json(q) from (select quest, progress, target, reward, claimed from public.game_quests where user_id = uid and day = public.game_today()) q)
  ) into res
  from public.game_characters c where c.id = p_character and c.user_id = uid;
  if res is null then raise exception 'Karakter tidak ditemukan'; end if;
  return res;
end;
$$;

-- ------------------------------------------------------------------ RPC: ambil quest harian
create or replace function public.game_take_quest() returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pick int;
  q record;
begin
  if uid is null then raise exception 'Belum login'; end if;
  pick := abs(hashtext(uid::text || public.game_today()::text)) % 3;
  insert into public.game_quests (user_id, day, quest, target, reward)
  values (uid, public.game_today(),
    case pick when 0 then 'menang1' when 1 then 'menang3' else 'battle2' end,
    case pick when 0 then 5 when 1 then 15 else 10 end,
    case pick when 0 then 60 when 1 then 150 else 100 end)
  on conflict (user_id, day) do nothing;
  select quest, progress, target, reward, claimed into q from public.game_quests where user_id = uid and day = public.game_today();
  return row_to_json(q);
end;
$$;

-- ------------------------------------------------------------------ RPC: selesai battle di Arena
-- Hadiah ditentukan server per musuh. Batas: 1 battle per 20 detik, 60 battle per hari.
create or replace function public.game_finish_battle(p_character bigint, p_enemy text, p_won boolean) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  gain_coins int := 0;
  gain_exp int := 0;
  new_level int;
  new_exp int;
  leveled boolean := false;
begin
  if uid is null then raise exception 'Belum login'; end if;
  select id, level, exp into c from public.game_characters where id = p_character and user_id = uid for update;
  if c.id is null then raise exception 'Karakter tidak ditemukan'; end if;
  if p_enemy not in ('slime', 'wolf', 'golem') then raise exception 'Musuh tidak dikenal'; end if;
  if exists (select 1 from public.game_battles where user_id = uid and created_at > now() - interval '20 seconds') then
    raise exception 'Istirahat dulu sebentar sebelum battle lagi';
  end if;
  if (select count(*) from public.game_battles where user_id = uid and created_at > now() - interval '1 day') >= 60 then
    raise exception 'Batas battle hari ini sudah tercapai';
  end if;

  if p_won then
    gain_coins := case p_enemy when 'slime' then 20 when 'wolf' then 30 else 45 end;
    gain_exp := case p_enemy when 'slime' then 25 when 'wolf' then 35 else 50 end;
  else
    gain_exp := 5;
  end if;

  select x.new_level, x.new_exp, x.leveled into new_level, new_exp, leveled from public.game_apply_exp(c.level, c.exp + gain_exp) x;
  update public.game_characters set level = new_level, exp = new_exp where id = c.id;

  perform public.game_ensure_wallet(uid);
  update public.game_wallets set coins = coins + gain_coins, updated_at = now() where user_id = uid;
  insert into public.game_battles (user_id, character_id, enemy, won, coins, exp) values (uid, c.id, p_enemy, p_won, gain_coins, gain_exp);

  -- Progres quest hari ini.
  update public.game_quests
    set progress = least(target, progress + 1)
    where user_id = uid and day = public.game_today() and not claimed
      and ((quest in ('menang1', 'menang3') and p_won) or quest = 'battle2');

  return json_build_object('coins', gain_coins, 'exp', gain_exp, 'level', new_level, 'levelExp', new_exp, 'leveledUp', leveled,
    'wallet', (select coins from public.game_wallets where user_id = uid));
end;
$$;

-- ------------------------------------------------------------------ RPC: hadiah monster lapangan
-- Klien mengirim jumlah kill per jenis tiap ±10 detik, mis. {"slime":3,"bat":1}. Hadiah per kill ditentukan server
-- (SAMA dengan FOES di src/lib/character/arena.ts). Batas: 1 kiriman per 8 detik, maks 16 kill per kiriman
-- (per jenis maks 10, monster besar maks 3), maksimal 1500 koin dari monster per hari.
drop function if exists public.game_field_loot(bigint, int, int, int);
drop function if exists public.game_field_loot(bigint, jsonb);
-- p_role (melee | mage | ranged) hanya memilih jenis gear drop yang cocok kelasnya; peluang & rarity tetap dari server.
create or replace function public.game_field_loot(p_character bigint, p_kills jsonb, p_role text default null) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  r record;
  n int;
  kills int := 0;
  gain_coins int := 0;
  gain_exp int := 0;
  gain_shards int := 0;
  gain_enh numeric := 0;
  drops text[] := '{}';
  got text;
  rar text;
  i int;
  small int := 0;
  today_coins int;
  new_level int;
  new_exp int;
  leveled boolean := false;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if jsonb_typeof(p_kills) is distinct from 'object' then raise exception 'Data kill tidak valid'; end if;
  select id, level, exp into c from public.game_characters where id = p_character and user_id = uid for update;
  if c.id is null then raise exception 'Karakter tidak ditemukan'; end if;
  if exists (select 1 from public.game_battles where user_id = uid and enemy = 'field' and created_at > now() - interval '8 seconds') then
    raise exception 'Terlalu cepat, coba lagi sebentar';
  end if;
  select coalesce(sum(coins), 0) into today_coins from public.game_battles
    where user_id = uid and enemy = 'field' and created_at > now() - interval '1 day';
  if today_coins >= 1500 then raise exception 'Batas hadiah monster hari ini sudah tercapai'; end if;

  -- Jenis: koin, EXP, batas per kiriman, Shards, Enhancement Shards per kill, peluang peti gear, peluang SSR & SR di peti.
  for r in select * from (values
      ('mushroom', 3, 6, 10, 0, 0.5, 0.0, 0.0, 0.0), ('slime', 4, 8, 10, 0, 0.5, 0, 0, 0), ('bat', 5, 10, 10, 0, 0.5, 0, 0, 0), ('wisp', 6, 12, 8, 0, 0.5, 0, 0, 0),
      ('wolf', 7, 13, 8, 0, 0.5, 0, 0, 0), ('boar', 7, 14, 6, 0, 0.5, 0, 0, 0), ('golem', 15, 28, 3, 1, 3, 0.15, 0, 0.25), ('treant', 22, 40, 3, 2, 4, 0.2, 0, 0.4),
      ('skel_minion', 6, 11, 8, 0, 0.5, 0, 0, 0), ('skel_rogue', 7, 13, 6, 0, 0.5, 0, 0, 0), ('skel_mage', 9, 17, 6, 0, 0.5, 0, 0, 0), ('skel_warrior', 13, 24, 3, 1, 3, 0.15, 0, 0.25)
    ) as t(id, coins, exp, cap, shards, enh, chest, ssr, sr)
  loop
    n := 0;
    if jsonb_typeof(p_kills -> r.id) = 'number' then n := greatest(0, least((p_kills ->> r.id)::numeric::int, r.cap)); end if;
    n := least(n, 16 - kills);
    exit when n < 0;
    kills := kills + n;
    gain_coins := gain_coins + n * r.coins;
    gain_exp := gain_exp + n * r.exp;
    gain_shards := gain_shards + n * r.shards;
    gain_enh := gain_enh + n * r.enh;
    if r.chest = 0 then small := small + n; end if;
    -- Elite (golem, skel_warrior): R/SR. Bos treant: R/SR, atau SR/SSR bila karakter Lv ≥ 43.
    for i in 1..n loop
      if random() < r.chest then
        if r.id = 'treant' and c.level >= 43 then rar := public.game_roll_rarity(0.25, 0.75);
        else rar := public.game_roll_rarity(r.ssr, r.sr); end if;
        got := public.game_grant_gear(uid, c.id, rar, p_role);
        if got is not null then drops := drops || got; end if;
      end if;
    end loop;
  end loop;
  -- Monster biasa: 4% peluang gear Common/R bila ≥5 kill dalam satu kiriman.
  if small >= 5 and random() < 0.04 then
    got := public.game_grant_gear(uid, c.id, case when random() < 0.5 then 'Common' else 'R' end, p_role);
    if got is not null then drops := drops || got; end if;
  end if;
  if kills = 0 then raise exception 'Tidak ada monster yang dikalahkan'; end if;
  gain_coins := least(1500 - today_coins, gain_coins);

  select x.new_level, x.new_exp, x.leveled into new_level, new_exp, leveled from public.game_apply_exp(c.level, c.exp + gain_exp) x;
  update public.game_characters set level = new_level, exp = new_exp where id = c.id;
  -- +3 Shards tiap naik level.
  gain_shards := gain_shards + greatest(0, new_level - c.level) * 3;

  perform public.game_ensure_wallet(uid);
  update public.game_wallets set coins = coins + gain_coins, shards = shards + gain_shards, enh_shards = enh_shards + floor(gain_enh)::int, updated_at = now() where user_id = uid;
  insert into public.game_battles (user_id, character_id, enemy, won, coins, exp) values (uid, c.id, 'field', true, gain_coins, gain_exp);

  -- Semua quest harian = mengalahkan sejumlah monster.
  update public.game_quests
    set progress = least(target, progress + kills)
    where user_id = uid and day = public.game_today() and not claimed;

  return json_build_object('coins', gain_coins, 'exp', gain_exp, 'level', new_level, 'levelExp', new_exp, 'leveledUp', leveled,
    'shards', gain_shards,
    'enh', floor(gain_enh)::int,
    'drops', to_json(drops),
    'wallet', (select coins from public.game_wallets where user_id = uid),
    'walletShards', (select shards from public.game_wallets where user_id = uid),
    'walletEnh', (select enh_shards from public.game_wallets where user_id = uid));
end;
$$;

-- ------------------------------------------------------------------ RPC: klaim hadiah quest
create or replace function public.game_claim_quest() returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  q record;
begin
  if uid is null then raise exception 'Belum login'; end if;
  select * into q from public.game_quests where user_id = uid and day = public.game_today() for update;
  if q.user_id is null then raise exception 'Belum ada quest hari ini'; end if;
  if q.claimed then raise exception 'Hadiah quest sudah diklaim'; end if;
  if q.progress < q.target then raise exception 'Quest belum selesai'; end if;
  update public.game_quests set claimed = true where user_id = uid and day = q.day;
  perform public.game_ensure_wallet(uid);
  update public.game_wallets set coins = coins + q.reward, updated_at = now() where user_id = uid;
  return json_build_object('reward', q.reward, 'wallet', (select coins from public.game_wallets where user_id = uid));
end;
$$;

-- ------------------------------------------------------------------ RPC: beli item di Merchant Market
create or replace function public.game_buy_item(p_item text) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  price int := public.game_item_price(p_item);
  have int;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if price is null then raise exception 'Item tidak dijual'; end if;
  if exists (select 1 from public.game_items where user_id = uid and item = p_item) then raise exception 'Item sudah kamu punya'; end if;
  perform public.game_ensure_wallet(uid);
  select coins into have from public.game_wallets where user_id = uid for update;
  if have < price then raise exception 'Koin tidak cukup'; end if;
  update public.game_wallets set coins = coins - price, updated_at = now() where user_id = uid;
  insert into public.game_items (user_id, item) values (uid, p_item);
  return json_build_object('wallet', have - price, 'item', p_item);
end;
$$;

-- ------------------------------------------------------------------ RPC: gear (beli, Mystery Chest, enhance, pasang)
create or replace function public.game_buy_gear(p_character bigint, p_item text) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  price int;
  have int;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  select c.price into price from public.game_gear_catalog() c where c.id = p_item;
  if price is null then raise exception 'Gear ini tidak dijual'; end if;
  if (select count(*) from public.game_gear where character_id = p_character) >= 200 then raise exception 'Tas gear penuh'; end if;
  perform public.game_ensure_wallet(uid);
  select coins into have from public.game_wallets where user_id = uid for update;
  if have < price then raise exception 'Koin tidak cukup'; end if;
  update public.game_wallets set coins = coins - price, updated_at = now() where user_id = uid;
  insert into public.game_gear (user_id, character_id, item) values (uid, p_character, p_item);
  return json_build_object('wallet', have - price, 'item', p_item, 'gear', public.game_gear_list(p_character));
end;
$$;

-- Mystery Chest: 1500 koin → SSR 8% · SR 32% · R 60% (SAMA dengan CHEST di gear.ts).
create or replace function public.game_open_chest(p_character bigint, p_role text) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  have int;
  got text;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  if (select count(*) from public.game_gear where character_id = p_character) >= 200 then raise exception 'Tas gear penuh'; end if;
  perform public.game_ensure_wallet(uid);
  select coins into have from public.game_wallets where user_id = uid for update;
  if have < 1500 then raise exception 'Koin tidak cukup'; end if;
  got := public.game_grant_gear(uid, p_character, public.game_roll_rarity(0.08, 0.32), p_role);
  if got is null then raise exception 'Gagal membuka peti, coba lagi'; end if;
  update public.game_wallets set coins = coins - 1500, updated_at = now() where user_id = uid;
  return json_build_object('wallet', have - 1500, 'item', got, 'gear', public.game_gear_list(p_character));
end;
$$;

create or replace function public.game_enhance_gear(p_gear bigint) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g record;
  rar text;
  cost record;
  w record;
begin
  if uid is null then raise exception 'Belum login'; end if;
  select * into g from public.game_gear where id = p_gear and user_id = uid for update;
  if g.id is null then raise exception 'Gear tidak ditemukan'; end if;
  if g.level >= 20 then raise exception 'Gear sudah level maksimal'; end if;
  select c.rarity into rar from public.game_gear_catalog() c where c.id = g.item;
  select * into cost from public.game_enhance_cost(rar, g.level);
  perform public.game_ensure_wallet(uid);
  select coins, enh_shards into w from public.game_wallets where user_id = uid for update;
  if w.coins < cost.coins then raise exception 'Koin tidak cukup'; end if;
  if w.enh_shards < cost.shards then raise exception 'Enhancement Shards tidak cukup'; end if;
  update public.game_wallets set coins = coins - cost.coins, enh_shards = enh_shards - cost.shards, updated_at = now() where user_id = uid;
  update public.game_gear set level = level + 1 where id = g.id;
  return json_build_object('wallet', w.coins - cost.coins, 'enh', w.enh_shards - cost.shards, 'gear', public.game_gear_list(g.character_id));
end;
$$;

-- Pasang gear ke slotnya (p_gear) atau kosongkan slot (p_gear null). Kecocokan kelas dicek klien (stat gear lain kelas diabaikan).
create or replace function public.game_equip_gear(p_character bigint, p_gear bigint, p_slot text) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  gslot text;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if p_slot not in ('weapon', 'subWeapon', 'helmet', 'armor', 'gloves', 'accessory') then raise exception 'Slot tidak valid'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  if p_gear is not null then
    select c.slot into gslot from public.game_gear g join public.game_gear_catalog() c on c.id = g.item
      where g.id = p_gear and g.character_id = p_character and g.user_id = uid;
    if gslot is null then raise exception 'Gear tidak ditemukan'; end if;
    if gslot <> p_slot then raise exception 'Gear tidak cocok dengan slot ini'; end if;
  end if;
  update public.game_gear set equipped = null where character_id = p_character and equipped = p_slot;
  if p_gear is not null then update public.game_gear set equipped = p_slot where id = p_gear; end if;
  return json_build_object('gear', public.game_gear_list(p_character));
end;
$$;

revoke all on function public.game_buy_gear(bigint, text) from public, anon;
revoke all on function public.game_open_chest(bigint, text) from public, anon;
revoke all on function public.game_enhance_gear(bigint) from public, anon;
revoke all on function public.game_equip_gear(bigint, bigint, text) from public, anon;
grant execute on function public.game_buy_gear(bigint, text) to authenticated;
grant execute on function public.game_open_chest(bigint, text) to authenticated;
grant execute on function public.game_enhance_gear(bigint) to authenticated;
grant execute on function public.game_equip_gear(bigint, bigint, text) to authenticated;

-- ------------------------------------------------------------------ Skill tree (SAMA dengan src/lib/character/skills.ts)
-- SP: 1 tiap kelipatan 5 level (12 di Lv 60), dihitung per kelas. Biaya: active 1, passive 2, ultimate 3.
create or replace function public.game_skill_nodes() returns table (id text, kind text, req int, cost int, parent text) language sql immutable set search_path = '' as $$
  values
    ('melee.crimson_dash', 'active', 10, 1, null),
    ('melee.bloodlust', 'passive', 25, 2, 'melee.crimson_dash'),
    ('melee.ragnarok', 'ult', 45, 3, 'melee.bloodlust'),
    ('melee.aegis_bash', 'active', 10, 1, null),
    ('melee.stone_skin', 'passive', 25, 2, 'melee.aegis_bash'),
    ('melee.earthshatter', 'ult', 45, 3, 'melee.stone_skin'),
    ('ranged.piercing_rail', 'active', 10, 1, null),
    ('ranged.eagle_eye', 'passive', 25, 2, 'ranged.piercing_rail'),
    ('ranged.orbital_snipe', 'ult', 45, 3, 'ranged.eagle_eye'),
    ('ranged.backflip_trap', 'active', 10, 1, null),
    ('ranged.quickstep', 'passive', 25, 2, 'ranged.backflip_trap'),
    ('ranged.starfall', 'ult', 45, 3, 'ranged.quickstep'),
    ('mage.void_nova', 'active', 10, 1, null),
    ('mage.arcane_overload', 'passive', 25, 2, 'mage.void_nova'),
    ('mage.eclipse', 'ult', 45, 3, 'mage.arcane_overload'),
    ('mage.shadow_chains', 'active', 10, 1, null),
    ('mage.soul_siphon', 'passive', 25, 2, 'mage.shadow_chains'),
    ('mage.astral_meteor', 'ult', 45, 3, 'mage.soul_siphon')
$$;

create or replace function public.game_set_skills(p_character bigint, p_build jsonb) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  ids text[];
  sp int;
  slot text;
  v text;
  k text;
  equip jsonb := '{}'::jsonb;
  result jsonb;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if jsonb_typeof(p_build) is distinct from 'object' or jsonb_typeof(p_build -> 'unlocked') is distinct from 'array' then
    raise exception 'Data skill tidak valid';
  end if;
  select g.id, g.level into c from public.game_characters g where g.id = p_character and g.user_id = uid for update;
  if c.id is null then raise exception 'Karakter tidak ditemukan'; end if;
  sp := floor(least(greatest(c.level, 1), 60) / 5);

  select coalesce(array_agg(distinct x), '{}') into ids from jsonb_array_elements_text(p_build -> 'unlocked') x;
  if exists (select 1 from unnest(ids) x where not exists (select 1 from public.game_skill_nodes() n where n.id = x)) then
    raise exception 'Skill tidak dikenal';
  end if;
  if exists (select 1 from public.game_skill_nodes() n where n.id = any(ids) and n.req > c.level) then
    raise exception 'Level belum cukup untuk skill ini';
  end if;
  if exists (select 1 from public.game_skill_nodes() n where n.id = any(ids) and n.parent is not null and not (n.parent = any(ids))) then
    raise exception 'Buka skill sebelumnya di cabang ini dulu';
  end if;
  if exists (select 1 from public.game_skill_nodes() n where n.id = any(ids) group by split_part(n.id, '.', 1) having sum(n.cost) > sp) then
    raise exception 'Skill Points tidak cukup';
  end if;

  foreach slot in array array['E', 'R', 'Q', 'P'] loop
    v := p_build -> 'equip' ->> slot;
    if v is not null then
      select n.kind into k from public.game_skill_nodes() n where n.id = v;
      if not (v = any(ids)) or k is distinct from (case slot when 'Q' then 'ult' when 'P' then 'passive' else 'active' end) then
        raise exception 'Slot skill tidak valid';
      end if;
      equip := equip || jsonb_build_object(slot, v);
    end if;
  end loop;

  result := jsonb_build_object('unlocked', to_jsonb(ids), 'equip', equip);
  update public.game_characters set skill_build = result where id = c.id;
  return result;
end;
$$;

revoke all on function public.game_set_skills(bigint, jsonb) from public, anon;
grant execute on function public.game_set_skills(bigint, jsonb) to authenticated;
revoke all on function public.game_skill_nodes() from public, anon;

-- ------------------------------------------------------------------ RPC: alokasi Attribute Points
-- Menyimpan alokasi lengkap (bukan selisih): bebas diatur ulang, asal total ≤ AP dari level karakter.
create or replace function public.game_assign_stats(p_character bigint, p_alloc jsonb) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  k text;
  v int;
  total int := 0;
  clean jsonb := '{}'::jsonb;
  cap int;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if jsonb_typeof(p_alloc) is distinct from 'object' then raise exception 'Data atribut tidak valid'; end if;
  select id, level into c from public.game_characters where id = p_character and user_id = uid for update;
  if c.id is null then raise exception 'Karakter tidak ditemukan'; end if;
  cap := public.game_total_ap(c.level);
  foreach k in array array['str', 'vit', 'agi', 'int', 'per'] loop
    v := 0;
    if jsonb_typeof(p_alloc -> k) = 'number' then v := (p_alloc ->> k)::numeric::int; end if;
    if v < 0 or v > cap then raise exception 'Poin atribut tidak valid'; end if;
    total := total + v;
    clean := clean || jsonb_build_object(k, v);
  end loop;
  if total > cap then raise exception 'Poin atribut melebihi AP yang dimiliki'; end if;
  update public.game_characters set stat_alloc = clean where id = c.id;
  return json_build_object('alloc', clean, 'unspent', cap - total);
end;
$$;

revoke all on function public.game_assign_stats(bigint, jsonb) from public, anon;
grant execute on function public.game_assign_stats(bigint, jsonb) to authenticated;
revoke all on function public.game_total_ap(int) from public, anon;

revoke all on function public.game_state(bigint) from public, anon;
revoke all on function public.game_take_quest() from public, anon;
revoke all on function public.game_finish_battle(bigint, text, boolean) from public, anon;
revoke all on function public.game_field_loot(bigint, jsonb, text) from public, anon;
revoke all on function public.game_claim_quest() from public, anon;
revoke all on function public.game_buy_item(text) from public, anon;
grant execute on function public.game_state(bigint) to authenticated;
grant execute on function public.game_take_quest() to authenticated;
grant execute on function public.game_finish_battle(bigint, text, boolean) to authenticated;
grant execute on function public.game_field_loot(bigint, jsonb, text) to authenticated;
grant execute on function public.game_claim_quest() to authenticated;
grant execute on function public.game_buy_item(text) to authenticated;
