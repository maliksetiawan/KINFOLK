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
-- Kostum (vanity) yang dipakai: {"show":true,"equip":{"wings":"seraphim_white_wings"}}. Diubah HANYA lewat game_set_costume().
alter table public.game_characters add column if not exists costume jsonb not null default '{}'::jsonb;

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
-- Skill Scrolls: bahan upgrade level skill (drop bos & Merchant).
alter table public.game_wallets add column if not exists skill_scrolls int not null default 0 check (skill_scrolls >= 0);
alter table public.game_wallets add column if not exists hp_potions int not null default 0 check (hp_potions >= 0);
alter table public.game_wallets add column if not exists mp_potions int not null default 0 check (mp_potions >= 0);
-- Abyssal Core: material eksklusif Abyssal Demon Realm (Demon Overlord) — wajib untuk enhance gear MYTHIC di atas +20.
alter table public.game_wallets add column if not exists abyss_cores int not null default 0 check (abyss_cores >= 0);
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

-- ------------------------------------------------------------------ Kostum yang dimiliki (per akun; tampilan saja, tanpa stat)
create table if not exists public.game_costumes (
  user_id uuid not null references auth.users (id) on delete cascade,
  costume text not null,
  bought_at timestamptz not null default now(),
  primary key (user_id, costume)
);
alter table public.game_costumes enable row level security;
drop policy if exists "baca kostum sendiri" on public.game_costumes;
create policy "baca kostum sendiri" on public.game_costumes for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.game_costumes from authenticated, anon;

-- Kostum dimiliki PER KARAKTER (bukan per akun). Pembelian lama (per akun) diberikan ke SATU karakter saja:
-- yang sedang memakainya, kalau tidak ada → slot paling awal. Tidak menyalin ulang bila sudah dimiliki karakter mana pun.
create table if not exists public.game_character_costumes (
  character_id bigint not null references public.game_characters (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  costume text not null,
  bought_at timestamptz not null default now(),
  primary key (character_id, costume)
);
alter table public.game_character_costumes enable row level security;
drop policy if exists "baca kostum karakter sendiri" on public.game_character_costumes;
create policy "baca kostum karakter sendiri" on public.game_character_costumes for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.game_character_costumes from authenticated, anon;
insert into public.game_character_costumes (character_id, user_id, costume, bought_at)
select distinct on (gc.user_id, gc.costume) c.id, gc.user_id, gc.costume, gc.bought_at
from public.game_costumes gc join public.game_characters c on c.user_id = gc.user_id
where not exists (
  select 1 from public.game_character_costumes x
  where x.user_id = gc.user_id and x.costume = gc.costume
)
order by gc.user_id, gc.costume,
  exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(c.costume -> 'equip') = 'object' then c.costume -> 'equip' else '{}'::jsonb end) e
    where e.value = gc.costume
  ) desc,
  c.slot, c.id
on conflict (character_id, costume) do nothing;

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
-- Level enhance: umum maks 20, MYTHIC maks 30 (batas per rarity dicek di game_enhance_gear).
alter table public.game_gear drop constraint if exists game_gear_level_check;
alter table public.game_gear add constraint game_gear_level_check check (level between 1 and 30);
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
-- role: Vanguard | Arcanist | Ranger | All. price null = hanya dari drop / Mystery Chest. Rarity: Common < R < SR < SSR < MYTHIC.
create or replace function public.game_gear_catalog() returns table (id text, slot text, role text, rarity text, price int) language sql immutable set search_path = '' as $$
  values
    ('crimson_sovereign_daggers', 'weapon', 'Vanguard', 'MYTHIC', null),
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
  select (case p_rarity when 'MYTHIC' then 200 when 'SSR' then 110 when 'SR' then 60 when 'R' then 30 else 20 end) * p_level,
         (case p_rarity when 'MYTHIC' then 12 when 'SSR' then 7 when 'SR' then 4 when 'R' then 2 else 1 end) * (1 + p_level / 5);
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
    'scrolls', (select skill_scrolls from public.game_wallets where user_id = uid),
    'cores', (select abyss_cores from public.game_wallets where user_id = uid),
    'potions', (select json_build_object('hp', hp_potions, 'mp', mp_potions) from public.game_wallets where user_id = uid),
    'costumes', coalesce((select json_agg(cc.costume) from public.game_character_costumes cc where cc.character_id = c.id), '[]'::json),
    'costume', c.costume,
    'gear', public.game_gear_list(c.id),
    'alloc', c.stat_alloc,
    'build', c.skill_build,
    'story', c.story,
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
  gain_scrolls int := 0;
  gain_cores int := 0;
  drops text[] := '{}';
  -- Kill yang dihitung (setelah batas) → progres Main Story.
  counted jsonb := '{}'::jsonb;
  story jsonb;
  -- Party: pembagian EXP & koin ke anggota yang dekat.
  me_m record;
  pm record;
  party_n int := 1;
  share_c int;
  share_e int;
  o_level int;
  o_exp int;
  o_today int;
  o_gain int;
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
    where user_id = uid and enemy in ('field', 'party') and created_at > now() - interval '1 day';
  if today_coins >= 1500 then raise exception 'Batas hadiah monster hari ini sudah tercapai'; end if;

  -- Jenis: koin, EXP, batas per kiriman, Shards, Enhancement Shards per kill, peluang peti gear, peluang SSR & SR di peti,
  -- Abyssal Core per kill (pecahan = peluang). Id lama tetap diterima (klien lama).
  -- 6 dunia: Woods Lv 1–15 (Common/R) · Ruins 16–30 (R/SR) · Frostpeak 31–45 (SR/SSR) · Ignis 46–55 (SSR + Enhance tinggi)
  -- · Abyssal Demon Realm 56–60 (SSR + Abyssal Core untuk MYTHIC).
  for r in select * from (values
      ('mushroom', 3, 6, 10, 0, 0.5, 0.0, 0.0, 0.0, 0.0), ('slime', 4, 8, 10, 0, 0.5, 0, 0, 0, 0), ('bat', 5, 10, 10, 0, 0.5, 0, 0, 0, 0), ('wisp', 6, 12, 8, 0, 0.5, 0, 0, 0, 0),
      ('wolf', 7, 13, 8, 0, 0.5, 0, 0, 0, 0), ('boar', 7, 14, 6, 0, 0.5, 0, 0, 0, 0), ('golem', 15, 28, 3, 1, 3, 0.15, 0, 0.25, 0), ('treant', 22, 40, 3, 2, 4, 0.2, 0, 0.4, 0),
      ('skel_minion', 6, 11, 8, 0, 0.5, 0, 0, 0, 0), ('skel_rogue', 7, 13, 6, 0, 0.5, 0, 0, 0, 0), ('skel_mage', 9, 17, 6, 0, 0.5, 0, 0, 0, 0), ('skel_warrior', 13, 24, 3, 1, 3, 0.15, 0, 0.25, 0),
      ('forest_slime', 4, 9, 10, 0, 0.5, 0, 0, 0, 0), ('dire_wolf', 7, 16, 8, 0, 0.6, 0, 0, 0, 0), ('goblin_scout', 9, 22, 8, 0, 0.8, 0.03, 0, 0, 0),
      ('cursed_skeleton', 11, 30, 8, 0, 1, 0, 0, 0, 0), ('stone_golem', 18, 55, 4, 1, 2.5, 0.12, 0, 0.35, 0), ('fallen_paladin', 24, 75, 3, 1, 3, 0.2, 0, 0.5, 0),
      ('frost_wolf', 15, 48, 8, 0, 1.2, 0, 0, 0, 0), ('ice_golem', 26, 95, 4, 1, 3.5, 0.15, 0.12, 0.88, 0), ('glacier_valkyrie', 70, 450, 2, 3, 8, 0.8, 0.35, 0.65, 0),
      ('fire_salamander', 19, 70, 8, 0, 2, 0, 0, 0, 0), ('magma_brute', 32, 140, 4, 1, 5, 0.2, 0.35, 0.65, 0), ('inferno_drake', 90, 650, 2, 4, 15, 1, 0.6, 0.4, 0),
      ('shadow_fiend', 24, 100, 8, 0, 2.5, 0, 0, 0, 0.02), ('demon_knight', 42, 200, 4, 2, 6, 0.25, 0.6, 0.4, 0.1), ('demon_overlord', 250, 3000, 1, 10, 25, 1, 1, 0, 3)
    ) as t(id, coins, exp, cap, shards, enh, chest, ssr, sr, cores)
  loop
    n := 0;
    if jsonb_typeof(p_kills -> r.id) = 'number' then n := greatest(0, least((p_kills ->> r.id)::numeric::int, r.cap)); end if;
    n := least(n, 16 - kills);
    exit when n < 0;
    kills := kills + n;
    if n > 0 then counted := counted || jsonb_build_object(r.id, n); end if;
    gain_coins := gain_coins + n * r.coins;
    gain_exp := gain_exp + n * r.exp;
    gain_shards := gain_shards + n * r.shards;
    gain_enh := gain_enh + n * r.enh;
    -- Abyssal Core: bagian bulat pasti, pecahan = peluang per kill.
    for i in 1..n loop
      gain_cores := gain_cores + floor(r.cores)::int + (case when random() < r.cores - floor(r.cores) then 1 else 0 end);
    end loop;
    if r.chest = 0 then small := small + n; end if;
    -- Bos & elite: 30% peluang Skill Scroll per kill.
    if r.chest > 0 then
      for i in 1..n loop
        if random() < 0.3 then gain_scrolls := gain_scrolls + 1; end if;
      end loop;
    end if;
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

  -- Party: EXP & koin dibagi rata ke anggota yang dekat (±40 m, peta sama, online & hidup, selisih level ≤ 15)
  -- + bonus 10% per anggota tambahan. Drop gear, Shards, Enhancement Shards, Scroll & Core tetap milik pembunuh.
  select m.* into me_m from public.game_party_members m where m.character_id = c.id;
  if me_m.party_id is not null and me_m.last_map is not null then
    select 1 + count(*) into party_n
      from public.game_party_members m join public.game_characters g on g.id = m.character_id
      where m.party_id = me_m.party_id and m.character_id <> c.id and m.alive and m.last_seen > now() - interval '15 seconds'
        and m.last_map = me_m.last_map and sqrt(power(m.last_x - me_m.last_x, 2) + power(m.last_z - me_m.last_z, 2)) <= 40
        and abs(g.level - c.level) <= 15 and m.user_id <> uid;
    if party_n > 1 then
      share_c := floor(gain_coins * (1 + 0.1 * (party_n - 1)) / party_n);
      share_e := floor(gain_exp * (1 + 0.1 * (party_n - 1)) / party_n);
      gain_coins := share_c;
      gain_exp := share_e;
      for pm in
        select m.character_id, m.user_id from public.game_party_members m join public.game_characters g on g.id = m.character_id
        where m.party_id = me_m.party_id and m.character_id <> c.id and m.alive and m.last_seen > now() - interval '15 seconds'
          and m.last_map = me_m.last_map and sqrt(power(m.last_x - me_m.last_x, 2) + power(m.last_z - me_m.last_z, 2)) <= 40
          and abs(g.level - c.level) <= 15 and m.user_id <> uid
      loop
        select level, exp into o_level, o_exp from public.game_characters where id = pm.character_id for update;
        select coalesce(sum(coins), 0) into o_today from public.game_battles
          where user_id = pm.user_id and enemy in ('field', 'party') and created_at > now() - interval '1 day';
        o_gain := greatest(0, least(1500 - o_today, share_c));
        select x.new_level, x.new_exp into new_level, new_exp from public.game_apply_exp(o_level, o_exp + share_e) x;
        update public.game_characters set level = new_level, exp = new_exp where id = pm.character_id;
        perform public.game_ensure_wallet(pm.user_id);
        update public.game_wallets set coins = coins + o_gain, shards = shards + greatest(0, new_level - o_level) * 3, updated_at = now() where user_id = pm.user_id;
        insert into public.game_battles (user_id, character_id, enemy, won, coins, exp) values (pm.user_id, pm.character_id, 'party', true, o_gain, share_e);
      end loop;
    end if;
  end if;
  gain_coins := least(1500 - today_coins, gain_coins);

  select x.new_level, x.new_exp, x.leveled into new_level, new_exp, leveled from public.game_apply_exp(c.level, c.exp + gain_exp) x;
  update public.game_characters set level = new_level, exp = new_exp where id = c.id;
  -- +3 Shards tiap naik level.
  gain_shards := gain_shards + greatest(0, new_level - c.level) * 3;

  perform public.game_ensure_wallet(uid);
  update public.game_wallets set coins = coins + gain_coins, shards = shards + gain_shards, enh_shards = enh_shards + floor(gain_enh)::int, skill_scrolls = skill_scrolls + gain_scrolls, abyss_cores = abyss_cores + gain_cores, updated_at = now() where user_id = uid;
  insert into public.game_battles (user_id, character_id, enemy, won, coins, exp) values (uid, c.id, 'field', true, gain_coins, gain_exp);

  -- Semua quest harian = mengalahkan sejumlah monster.
  update public.game_quests
    set progress = least(target, progress + kills)
    where user_id = uid and day = public.game_today() and not claimed;
  -- Main Story: hitung kill untuk objektif bab aktif.
  story := public.game_story_apply(c.id, counted);

  return json_build_object('coins', gain_coins, 'exp', gain_exp, 'level', new_level, 'levelExp', new_exp, 'leveledUp', leveled,
    'story', story,
    'shards', gain_shards,
    'enh', floor(gain_enh)::int,
    'scrolls', gain_scrolls,
    'cores', gain_cores,
    'party', party_n,
    'drops', to_json(drops),
    'wallet', (select coins from public.game_wallets where user_id = uid),
    'walletShards', (select shards from public.game_wallets where user_id = uid),
    'walletEnh', (select enh_shards from public.game_wallets where user_id = uid),
    'walletScrolls', (select skill_scrolls from public.game_wallets where user_id = uid),
    'walletCores', (select abyss_cores from public.game_wallets where user_id = uid));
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
  need_cores int;
begin
  if uid is null then raise exception 'Belum login'; end if;
  select * into g from public.game_gear where id = p_gear and user_id = uid for update;
  if g.id is null then raise exception 'Gear tidak ditemukan'; end if;
  select c.rarity into rar from public.game_gear_catalog() c where c.id = g.item;
  if g.level >= (case when rar = 'MYTHIC' then 30 else 20 end) then raise exception 'Gear sudah level maksimal'; end if;
  select * into cost from public.game_enhance_cost(rar, g.level);
  perform public.game_ensure_wallet(uid);
  select coins, enh_shards, abyss_cores into w from public.game_wallets where user_id = uid for update;
  if w.coins < cost.coins then raise exception 'Koin tidak cukup'; end if;
  if w.enh_shards < cost.shards then raise exception 'Enhancement Shards tidak cukup'; end if;
  -- MYTHIC +20 → +30: tiap langkah butuh 1 Abyssal Core (drop Demon Overlord, Abyssal Demon Realm).
  need_cores := case when rar = 'MYTHIC' and g.level >= 20 then 1 else 0 end;
  if w.abyss_cores < need_cores then raise exception 'Butuh 1 Abyssal Core (drop Demon Overlord di Abyssal Demon Realm)'; end if;
  update public.game_wallets set coins = coins - cost.coins, enh_shards = enh_shards - cost.shards, abyss_cores = abyss_cores - need_cores, updated_at = now() where user_id = uid;
  update public.game_gear set level = level + 1 where id = g.id;
  return json_build_object('wallet', w.coins - cost.coins, 'enh', w.enh_shards - cost.shards, 'cores', w.abyss_cores - need_cores, 'gear', public.game_gear_list(g.character_id));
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
    ('mage.astral_meteor', 'ult', 45, 3, 'mage.soul_siphon'),
    -- Cabang C (Awakening): Lv 30 / 40 / 55.
    ('melee.phantom_blink', 'active', 30, 1, null),
    ('melee.lethal_tempo', 'passive', 40, 2, 'melee.phantom_blink'),
    ('melee.monarch_domain', 'ult', 55, 3, 'melee.lethal_tempo'),
    ('ranged.auto_turret', 'active', 30, 1, null),
    ('ranged.overcharged_rounds', 'passive', 40, 2, 'ranged.auto_turret'),
    ('ranged.hyperion_cannon', 'ult', 55, 3, 'ranged.overcharged_rounds'),
    ('mage.time_dilation', 'active', 30, 1, null),
    ('mage.temporal_echo', 'passive', 40, 2, 'mage.time_dilation'),
    ('mage.supernova_genesis', 'ult', 55, 3, 'mage.temporal_echo')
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
  pk text;
  equip jsonb := '{}'::jsonb;
  presets jsonb := '{}'::jsonb;
  pre jsonb;
  result jsonb;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if jsonb_typeof(p_build) is distinct from 'object' or jsonb_typeof(p_build -> 'unlocked') is distinct from 'array' then
    raise exception 'Data skill tidak valid';
  end if;
  select g.id, g.level, g.skill_build into c from public.game_characters g where g.id = p_character and g.user_id = uid for update;
  if c.id is null then raise exception 'Karakter tidak ditemukan'; end if;
  -- + bonusSP (hanya diisi admin lewat SQL, mis. karakter developer; klien tidak bisa mengubahnya).
  sp := floor(least(greatest(c.level, 1), 60) / 5) + greatest(0, least(99, coalesce((c.skill_build ->> 'bonusSP')::int, 0)));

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

  -- Preset A/B: tiap slot hanya boleh skill yang jenisnya cocok (skill tak dikenal dibuang).
  foreach pk in array array['A', 'B'] loop
    if jsonb_typeof(p_build -> 'presets' -> pk) = 'object' then
      pre := '{}'::jsonb;
      foreach slot in array array['E', 'R', 'Q', 'P'] loop
        v := p_build -> 'presets' -> pk ->> slot;
        if v is not null and exists (select 1 from public.game_skill_nodes() n where n.id = v and n.kind = (case slot when 'Q' then 'ult' when 'P' then 'passive' else 'active' end)) then
          pre := pre || jsonb_build_object(slot, v);
        end if;
      end loop;
      presets := presets || jsonb_build_object(pk, pre);
    end if;
  end loop;

  -- Level skill hanya diubah lewat game_upgrade_skill(); tetap tersimpan walau pohon di-reset.
  result := jsonb_build_object('unlocked', to_jsonb(ids), 'equip', equip, 'presets', presets,
    'levels', coalesce(c.skill_build -> 'levels', '{}'::jsonb),
    'bonusSP', coalesce((c.skill_build ->> 'bonusSP')::int, 0));
  update public.game_characters set skill_build = result where id = c.id;
  return result;
end;
$$;

-- Biaya naik level skill dari Lv p_level ke p_level + 1 (SAMA dengan skillUpgradeCost() di skills.ts).
create or replace function public.game_skill_upgrade_cost(p_level int, out coins int, out scrolls int) language sql immutable set search_path = '' as $$
  select (array[600, 1500, 3200, 6500])[p_level], (array[1, 2, 3, 5])[p_level];
$$;
revoke all on function public.game_skill_upgrade_cost(int) from public, anon, authenticated;

-- Naikkan level satu skill yang sudah terbuka (maks Lv 5) dengan koin + Skill Scroll.
create or replace function public.game_upgrade_skill(p_character bigint, p_skill text) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  lv int;
  cost record;
  w record;
  build jsonb;
begin
  if uid is null then raise exception 'Belum login'; end if;
  select g.id, g.skill_build into c from public.game_characters g where g.id = p_character and g.user_id = uid for update;
  if c.id is null then raise exception 'Karakter tidak ditemukan'; end if;
  if not exists (select 1 from public.game_skill_nodes() n where n.id = p_skill and n.kind in ('active', 'ult')) then raise exception 'Hanya skill aktif & ultimate yang bisa di-upgrade'; end if;
  if not coalesce(c.skill_build -> 'unlocked', '[]'::jsonb) ? p_skill then raise exception 'Buka skill ini dulu'; end if;
  lv := coalesce((c.skill_build -> 'levels' ->> p_skill)::int, 1);
  if lv >= 5 then raise exception 'Skill sudah level maksimal (Awakened)'; end if;
  select * into cost from public.game_skill_upgrade_cost(lv);
  perform public.game_ensure_wallet(uid);
  select coins, skill_scrolls into w from public.game_wallets where user_id = uid for update;
  if w.coins < cost.coins then raise exception 'Koin tidak cukup'; end if;
  if w.skill_scrolls < cost.scrolls then raise exception 'Skill Scroll tidak cukup'; end if;
  update public.game_wallets set coins = coins - cost.coins, skill_scrolls = skill_scrolls - cost.scrolls, updated_at = now() where user_id = uid;
  build := jsonb_set(coalesce(c.skill_build, '{}'::jsonb), '{levels}', coalesce(c.skill_build -> 'levels', '{}'::jsonb) || jsonb_build_object(p_skill, lv + 1));
  update public.game_characters set skill_build = build where id = c.id;
  return json_build_object('build', build, 'wallet', w.coins - cost.coins, 'scrolls', w.skill_scrolls - cost.scrolls);
end;
$$;

-- Beli Skill Scroll di Merchant: 900 koin per buah (SAMA dengan SCROLL_PRICE di skills.ts).
create or replace function public.game_buy_scrolls(p_qty int) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  have int;
  q int := greatest(1, least(coalesce(p_qty, 1), 10));
begin
  if uid is null then raise exception 'Belum login'; end if;
  perform public.game_ensure_wallet(uid);
  select coins into have from public.game_wallets where user_id = uid for update;
  if have < 900 * q then raise exception 'Koin tidak cukup'; end if;
  update public.game_wallets set coins = coins - 900 * q, skill_scrolls = skill_scrolls + q, updated_at = now() where user_id = uid;
  return json_build_object('wallet', have - 900 * q, 'scrolls', (select skill_scrolls from public.game_wallets where user_id = uid));
end;
$$;
-- Potion HP/MP (slot [1] & [2] di action bar). Harga SAMA dengan POTION_PRICE di GearPanel.tsx.
create or replace function public.game_buy_potions(p_kind text, p_qty int) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  have int;
  q int := greatest(1, least(coalesce(p_qty, 1), 20));
  price int := 60;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if p_kind not in ('hp', 'mp') then raise exception 'Potion tidak dikenal'; end if;
  perform public.game_ensure_wallet(uid);
  select coins into have from public.game_wallets where user_id = uid for update;
  if have < price * q then raise exception 'Koin tidak cukup'; end if;
  update public.game_wallets
    set coins = coins - price * q,
        hp_potions = hp_potions + case when p_kind = 'hp' then q else 0 end,
        mp_potions = mp_potions + case when p_kind = 'mp' then q else 0 end,
        updated_at = now()
    where user_id = uid;
  return (select json_build_object('wallet', coins, 'potions', json_build_object('hp', hp_potions, 'mp', mp_potions)) from public.game_wallets where user_id = uid);
end;
$$;

create or replace function public.game_use_potion(p_kind text) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  w record;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if p_kind not in ('hp', 'mp') then raise exception 'Potion tidak dikenal'; end if;
  perform public.game_ensure_wallet(uid);
  select hp_potions, mp_potions into w from public.game_wallets where user_id = uid for update;
  if (p_kind = 'hp' and w.hp_potions < 1) or (p_kind = 'mp' and w.mp_potions < 1) then raise exception 'Potion habis'; end if;
  update public.game_wallets
    set hp_potions = hp_potions - case when p_kind = 'hp' then 1 else 0 end,
        mp_potions = mp_potions - case when p_kind = 'mp' then 1 else 0 end,
        updated_at = now()
    where user_id = uid;
  return (select json_build_object('hp', hp_potions, 'mp', mp_potions) from public.game_wallets where user_id = uid);
end;
$$;
revoke all on function public.game_buy_potions(text, int) from public, anon;
revoke all on function public.game_use_potion(text) from public, anon;
grant execute on function public.game_buy_potions(text, int) to authenticated;
grant execute on function public.game_use_potion(text) to authenticated;

revoke all on function public.game_upgrade_skill(bigint, text) from public, anon;
revoke all on function public.game_buy_scrolls(int) from public, anon;
grant execute on function public.game_upgrade_skill(bigint, text) to authenticated;
grant execute on function public.game_buy_scrolls(int) to authenticated;

revoke all on function public.game_set_skills(bigint, jsonb) from public, anon;
grant execute on function public.game_set_skills(bigint, jsonb) to authenticated;
revoke all on function public.game_skill_nodes() from public, anon;

-- ------------------------------------------------------------------ Costume Boutique (SAMA dengan COSTUME_CATALOG di src/lib/character/costumes.ts)
-- price null = eksklusif (tidak bisa dibeli; game_buy_costume menolak), diberikan admin.
create or replace function public.game_costume_catalog() returns table (id text, slot text, price int) language sql immutable set search_path = '' as $$
  values
    ('noble_tuxedo', 'outfit', 7000),
    ('seraphim_commander', 'outfit', 11000),
    ('cyber_phantom', 'outfit', 6500),
    ('crimson_aristocrat', 'outfit', 10000),
    ('astral_robe', 'outfit', 7500),
    ('shadow_ronin', 'outfit', 7500),
    ('frost_valkyrie', 'outfit', 11000),
    ('sun_emperor', 'outfit', 12000),
    ('umbral_coat', 'outfit', null), -- eksklusif: hanya lewat admin (admin-exclusive-umbral.sql)
    ('umbral_hair', 'headwear', null), -- eksklusif
    ('noble_anime_hair', 'headwear', 3000),
    ('silver_wolf_hair', 'headwear', 5000),
    ('cyber_visor', 'headwear', 4500),
    ('celestial_halo', 'headwear', 9000),
    ('monarch_hair', 'headwear', 4000),
    ('empress_hair', 'headwear', 4000),
    ('seraphim_white_wings', 'wings', 6000),
    ('abyssal_demon_wings', 'wings', 10000),
    ('mecha_thruster_wings', 'wings', 7500),
    ('astral_butterfly_wings', 'wings', 7500),
    ('crystal_rapier', 'weaponSkin', 6000),
    ('excalibur_solar', 'weaponSkin', 10000),
    ('neon_katana', 'weaponSkin', 6500),
    ('crimson_reaver', 'weaponSkin', 10000),
    -- Pewarna Rambut Kostum (SAMA dengan HAIR_DYES di costumes.ts): dimiliki per karakter, dipakai ke rambut kostum.
    ('dye_white', 'dye', 1500),
    ('dye_black', 'dye', 1500),
    ('dye_red', 'dye', 1500),
    ('dye_pink', 'dye', 1500),
    ('dye_blue', 'dye', 1500),
    ('dye_violet', 'dye', 1500),
    ('dye_green', 'dye', 1500),
    ('dye_blonde', 'dye', 1500),
    ('dye_silver', 'dye', 1500)
$$;
revoke all on function public.game_costume_catalog() from public, anon;

drop function if exists public.game_buy_costume(text);
create or replace function public.game_buy_costume(p_character bigint, p_costume text) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  price int;
  have int;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  select c.price into price from public.game_costume_catalog() c where c.id = p_costume;
  if price is null then raise exception 'Kostum tidak dijual'; end if;
  if exists (select 1 from public.game_character_costumes where character_id = p_character and costume = p_costume) then raise exception 'Karakter ini sudah punya kostum ini'; end if;
  perform public.game_ensure_wallet(uid);
  select coins into have from public.game_wallets where user_id = uid for update;
  if have < price then raise exception 'Koin tidak cukup'; end if;
  update public.game_wallets set coins = coins - price, updated_at = now() where user_id = uid;
  insert into public.game_character_costumes (character_id, user_id, costume) values (p_character, uid, p_costume);
  return json_build_object('wallet', have - price, 'costumes', (select json_agg(costume) from public.game_character_costumes where character_id = p_character));
end;
$$;

-- Simpan kostum yang dipakai karakter: hanya kostum milik akun & slot yang cocok; sisanya dibuang.
create or replace function public.game_set_costume(p_character bigint, p_costume jsonb) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sl text;
  v text;
  equip jsonb := '{}'::jsonb;
  result jsonb;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if jsonb_typeof(p_costume) is distinct from 'object' then raise exception 'Data kostum tidak valid'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  foreach sl in array array['outfit', 'headwear', 'wings', 'weaponSkin'] loop
    v := p_costume -> 'equip' ->> sl;
    if v is not null then
      if not exists (select 1 from public.game_costume_catalog() c where c.id = v and c.slot = sl) then raise exception 'Kostum tidak cocok dengan slot ini'; end if;
      if not exists (select 1 from public.game_character_costumes where character_id = p_character and costume = v) then raise exception 'Karakter ini belum punya kostum ini'; end if;
      equip := equip || jsonb_build_object(sl, v);
    end if;
  end loop;
  result := jsonb_build_object('show', coalesce((p_costume ->> 'show')::boolean, true), 'equip', equip);
  -- Warna rambut kostum (Monarch/Empress): hitam, atau ikut warna rambut karakter bila tidak diisi.
  if p_costume -> 'hairBlack' = 'true'::jsonb then result := result || '{"hairBlack": true}'::jsonb; end if;
  -- Pewarna rambut: hanya yang dimiliki karakter ini.
  v := p_costume ->> 'hairDye';
  if v is not null and exists (select 1 from public.game_costume_catalog() c where c.id = v and c.slot = 'dye')
     and exists (select 1 from public.game_character_costumes where character_id = p_character and costume = v) then
    result := result || jsonb_build_object('hairDye', v);
  end if;
  update public.game_characters set costume = result where id = p_character;
  return result;
end;
$$;
revoke all on function public.game_buy_costume(bigint, text) from public, anon;
revoke all on function public.game_set_costume(bigint, jsonb) from public, anon;
grant execute on function public.game_buy_costume(bigint, text) to authenticated;
grant execute on function public.game_set_costume(bigint, jsonb) to authenticated;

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

-- ------------------------------------------------------------------ Fog of War: eksplorasi peta per karakter
-- explore = { "<peta>": base64 512 byte (grid 64×64, 1 bit per sel) }. Selalu digabung OR → progres tidak pernah mundur.
alter table public.game_characters add column if not exists explore jsonb not null default '{}'::jsonb;

create table if not exists public.game_explore_claims (
  character_id bigint not null references public.game_characters (id) on delete cascade,
  map text not null,
  claimed_at timestamptz not null default now(),
  primary key (character_id, map)
);
-- 6 dunia (frost & ignis baru) — perbarui cek peta pada tabel lama.
alter table public.game_explore_claims drop constraint if exists game_explore_claims_map_check;
alter table public.game_explore_claims add constraint game_explore_claims_map_check check (map in ('plaza', 'woods', 'ruins', 'frost', 'ignis', 'crater'));
alter table public.game_explore_claims enable row level security;
revoke all on public.game_explore_claims from anon, authenticated;

create or replace function public.game_explore_merge(p_old jsonb, p_new jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  res jsonb := coalesce(p_old, '{}'::jsonb);
  k text;
  v text;
  a bytea;
  b bytea;
  i int;
begin
  if p_new is null or jsonb_typeof(p_new) <> 'object' then return res; end if;
  for k, v in select e.key, e.value from jsonb_each_text(p_new) e loop
    if k not in ('plaza', 'woods', 'ruins', 'frost', 'ignis', 'crater') then continue; end if;
    begin
      b := decode(v, 'base64');
    exception when others then
      continue;
    end;
    if b is null or length(b) <> 512 then continue; end if;
    a := null;
    if res ? k then
      begin
        a := decode(res ->> k, 'base64');
      exception when others then
        a := null;
      end;
    end if;
    if a is not null and length(a) = 512 then
      for i in 0..511 loop
        b := set_byte(b, i, get_byte(a, i) | get_byte(b, i));
      end loop;
    end if;
    res := res || jsonb_build_object(k, translate(encode(b, 'base64'), E'\n', ''));
  end loop;
  return res;
end;
$$;

-- RPC: ambil progres eksplorasi + zona yang hadiahnya sudah diklaim.
create or replace function public.game_explore_get(p_character bigint) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  e jsonb;
begin
  if uid is null then raise exception 'Belum login'; end if;
  select explore into e from public.game_characters where id = p_character and user_id = uid;
  if not found then raise exception 'Karakter tidak ditemukan'; end if;
  return json_build_object(
    'maps', coalesce(e, '{}'::jsonb),
    'claimed', coalesce((select json_agg(map) from public.game_explore_claims where character_id = p_character), '[]'::json)
  );
end;
$$;

-- RPC: simpan (gabung) progres eksplorasi.
create or replace function public.game_explore_save(p_character bigint, p_maps jsonb) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Belum login'; end if;
  if length(coalesce(p_maps, '{}'::jsonb)::text) > 6000 then raise exception 'Data eksplorasi terlalu besar'; end if;
  update public.game_characters set explore = public.game_explore_merge(explore, p_maps) where id = p_character and user_id = uid;
  if not found then raise exception 'Karakter tidak ditemukan'; end if;
  return json_build_object('ok', true);
end;
$$;

-- RPC: klaim hadiah zona terjelajahi (≥ 95%): +5.000 koin & +5 shards, sekali per zona per karakter.
create or replace function public.game_explore_claim(p_character bigint, p_map text, p_maps jsonb) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  e jsonb;
  bits int;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if p_map not in ('plaza', 'woods', 'ruins', 'frost', 'ignis', 'crater') then raise exception 'Peta tidak dikenal'; end if;
  if length(coalesce(p_maps, '{}'::jsonb)::text) > 6000 then raise exception 'Data eksplorasi terlalu besar'; end if;
  update public.game_characters set explore = public.game_explore_merge(explore, p_maps) where id = p_character and user_id = uid returning explore into e;
  if not found then raise exception 'Karakter tidak ditemukan'; end if;
  if exists (select 1 from public.game_explore_claims where character_id = p_character and map = p_map) then raise exception 'Hadiah eksplorasi zona ini sudah diklaim'; end if;
  -- Lingkaran jelajah ±1.570–1.860 sel; 95% ≥ ±1.490 → batas longgar 1.400 sel terbuka.
  bits := coalesce(bit_count(decode(e ->> p_map, 'base64')), 0);
  if bits < 1400 then raise exception 'Zona belum terjelajahi'; end if;
  insert into public.game_explore_claims (character_id, map) values (p_character, p_map);
  perform public.game_ensure_wallet(uid);
  update public.game_wallets set coins = coins + 5000, shards = shards + 5, updated_at = now() where user_id = uid;
  return json_build_object(
    'coins', 5000,
    'shards', 5,
    'wallet', (select coins from public.game_wallets where user_id = uid),
    'walletShards', (select shards from public.game_wallets where user_id = uid)
  );
end;
$$;

revoke all on function public.game_explore_merge(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.game_explore_get(bigint) from public, anon;
revoke all on function public.game_explore_save(bigint, jsonb) from public, anon;
revoke all on function public.game_explore_claim(bigint, text, jsonb) from public, anon;
grant execute on function public.game_explore_get(bigint) to authenticated;
grant execute on function public.game_explore_save(bigint, jsonb) to authenticated;
grant execute on function public.game_explore_claim(bigint, text, jsonb) to authenticated;

-- ------------------------------------------------------------------ Party (maks 4 karakter)
-- Anggota mengirim "detak" (peta, posisi, hidup) tiap ±3 detik lewat game_party_beat → dipakai game_field_loot untuk
-- membagi EXP & koin ke anggota yang dekat. Tidak ada tulis langsung dari klien.
create table if not exists public.game_parties (
  id bigint generated always as identity primary key,
  leader bigint not null references public.game_characters (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.game_party_members (
  character_id bigint primary key references public.game_characters (id) on delete cascade,
  party_id bigint not null references public.game_parties (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_map text,
  last_x real,
  last_z real,
  alive boolean not null default true,
  last_seen timestamptz
);
create index if not exists game_party_members_party on public.game_party_members (party_id);
create table if not exists public.game_party_invites (
  id bigint generated always as identity primary key,
  party_id bigint not null references public.game_parties (id) on delete cascade,
  from_character bigint not null references public.game_characters (id) on delete cascade,
  to_character bigint not null references public.game_characters (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (party_id, to_character)
);
alter table public.game_parties enable row level security;
alter table public.game_party_members enable row level security;
alter table public.game_party_invites enable row level security;
revoke all on public.game_parties, public.game_party_members, public.game_party_invites from anon, authenticated;

-- Status party untuk satu karakter (anggota + undangan masuk yang masih berlaku 60 detik).
create or replace function public.game_party_view(p_character bigint) returns json language sql stable set search_path = '' as $$
  select json_build_object(
    'party', (
      select json_build_object(
        'id', p.id,
        'leader', p.leader,
        'members', (
          select coalesce(json_agg(json_build_object(
            'id', m.character_id, 'name', g.name, 'level', g.level, 'map', m.last_map, 'alive', m.alive,
            'online', coalesce(m.last_seen > now() - interval '15 seconds', false)
          ) order by m.joined_at), '[]'::json)
          from public.game_party_members m join public.game_characters g on g.id = m.character_id
          where m.party_id = p.id
        )
      )
      from public.game_party_members me join public.game_parties p on p.id = me.party_id
      where me.character_id = p_character
    ),
    'invites', (
      select coalesce(json_agg(json_build_object('id', i.id, 'from', g.name, 'fromId', i.from_character, 'size',
        (select count(*) from public.game_party_members x where x.party_id = i.party_id)) order by i.created_at desc), '[]'::json)
      from public.game_party_invites i join public.game_characters g on g.id = i.from_character
      where i.to_character = p_character and i.created_at > now() - interval '60 seconds'
    )
  );
$$;
revoke all on function public.game_party_view(bigint) from public, anon, authenticated;

-- Detak: simpan peta/posisi/hidup karakter ini (bila anggota party) lalu kembalikan status party.
create or replace function public.game_party_beat(p_character bigint, p_map text, p_x real, p_z real, p_alive boolean) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Belum login'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  update public.game_party_members
    set last_map = left(p_map, 16), last_x = p_x, last_z = p_z, alive = coalesce(p_alive, true), last_seen = now()
    where character_id = p_character;
  delete from public.game_party_invites where created_at < now() - interval '5 minutes';
  return public.game_party_view(p_character);
end;
$$;

-- Undang karakter lain (dari daftar pemain di peta yang sama). Party dibuat otomatis bila belum punya.
create or replace function public.game_party_invite(p_character bigint, p_target bigint) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pid bigint;
  tgt record;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  select id, user_id, name into tgt from public.game_characters where id = p_target;
  if tgt.id is null then raise exception 'Pemain tidak ditemukan'; end if;
  if tgt.user_id = uid then raise exception 'Tidak bisa mengundang karaktermu sendiri'; end if;
  if exists (select 1 from public.game_party_members where character_id = p_target) then raise exception '% sudah punya party', tgt.name; end if;
  select party_id into pid from public.game_party_members where character_id = p_character;
  if pid is null then
    insert into public.game_parties (leader) values (p_character) returning id into pid;
    insert into public.game_party_members (character_id, party_id, user_id, last_seen) values (p_character, pid, uid, now());
  end if;
  if (select count(*) from public.game_party_members where party_id = pid) >= 4 then raise exception 'Party sudah penuh (maks 4)'; end if;
  insert into public.game_party_invites (party_id, from_character, to_character) values (pid, p_character, p_target)
    on conflict (party_id, to_character) do update set created_at = now(), from_character = excluded.from_character;
  return public.game_party_view(p_character);
end;
$$;

-- Terima / tolak undangan.
create or replace function public.game_party_respond(p_character bigint, p_invite bigint, p_accept boolean) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  inv record;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  select * into inv from public.game_party_invites where id = p_invite and to_character = p_character;
  if inv.id is null then raise exception 'Undangan tidak ditemukan'; end if;
  delete from public.game_party_invites where id = inv.id;
  if p_accept then
    if inv.created_at < now() - interval '60 seconds' then raise exception 'Undangan sudah kedaluwarsa'; end if;
    if exists (select 1 from public.game_party_members where character_id = p_character) then raise exception 'Keluar dulu dari party-mu sekarang'; end if;
    if not exists (select 1 from public.game_parties where id = inv.party_id) then raise exception 'Party sudah bubar'; end if;
    if (select count(*) from public.game_party_members where party_id = inv.party_id) >= 4 then raise exception 'Party sudah penuh (maks 4)'; end if;
    insert into public.game_party_members (character_id, party_id, user_id, last_seen) values (p_character, inv.party_id, uid, now());
  end if;
  return public.game_party_view(p_character);
end;
$$;

-- Keluar party (atau keluarkan anggota bila kamu ketua). Ketua keluar → ketua pindah; sisa 1 orang → party bubar.
create or replace function public.game_party_leave(p_character bigint, p_target bigint default null) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pid bigint;
  who bigint := coalesce(p_target, p_character);
begin
  if uid is null then raise exception 'Belum login'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  select party_id into pid from public.game_party_members where character_id = p_character;
  if pid is null then return public.game_party_view(p_character); end if;
  if who <> p_character and not exists (select 1 from public.game_parties where id = pid and leader = p_character) then raise exception 'Hanya ketua party yang bisa mengeluarkan anggota'; end if;
  delete from public.game_party_members where character_id = who and party_id = pid;
  if (select count(*) from public.game_party_members where party_id = pid) <= 1 then
    delete from public.game_parties where id = pid;
  elsif not exists (select 1 from public.game_party_members m join public.game_parties p on p.id = m.party_id and p.leader = m.character_id where p.id = pid) then
    update public.game_parties set leader = (select character_id from public.game_party_members where party_id = pid order by joined_at limit 1) where id = pid;
  end if;
  return public.game_party_view(p_character);
end;
$$;

revoke all on function public.game_party_beat(bigint, text, real, real, boolean) from public, anon;
revoke all on function public.game_party_invite(bigint, bigint) from public, anon;
revoke all on function public.game_party_respond(bigint, bigint, boolean) from public, anon;
revoke all on function public.game_party_leave(bigint, bigint) from public, anon;
grant execute on function public.game_party_beat(bigint, text, real, real, boolean) to authenticated;
grant execute on function public.game_party_invite(bigint, bigint) to authenticated;
grant execute on function public.game_party_respond(bigint, bigint, boolean) to authenticated;
grant execute on function public.game_party_leave(bigint, bigint) to authenticated;

-- ------------------------------------------------------------------ World Boss bersama (berjadwal)
-- Demon Overlord muncul di Abyssal Demon Realm tiap hari 12.00 & 20.00 WIB selama 30 menit dengan HP BERSAMA
-- (60 juta, sama untuk semua pemain). Tiap pemain yang menyumbang ≥ 5% HP bos dapat hadiah PENUH (tidak dibagi).
create table if not exists public.game_world_boss (
  id bigint generated always as identity primary key,
  boss text not null default 'demon_overlord',
  map text not null default 'crater',
  starts_at timestamptz not null unique,
  ends_at timestamptz not null,
  max_hp bigint not null,
  hp bigint not null,
  killed_at timestamptz
);
create table if not exists public.game_world_boss_hits (
  event_id bigint not null references public.game_world_boss (id) on delete cascade,
  character_id bigint not null references public.game_characters (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  damage bigint not null default 0,
  last_hit timestamptz not null default now(),
  claimed boolean not null default false,
  primary key (event_id, character_id)
);
alter table public.game_world_boss enable row level security;
alter table public.game_world_boss_hits enable row level security;
revoke all on public.game_world_boss, public.game_world_boss_hits from anon, authenticated;

-- Event aktif sekarang (dibuat otomatis saat jadwal tiba); null bila di luar jadwal.
create or replace function public.game_world_boss_tick() returns bigint language plpgsql security definer set search_path = '' as $$
declare
  wib timestamp := now() at time zone 'Asia/Jakarta';
  slot timestamp;
  st timestamptz;
  eid bigint;
begin
  select id into eid from public.game_world_boss where now() between starts_at and ends_at order by starts_at desc limit 1;
  if eid is not null then return eid; end if;
  foreach slot in array array[date_trunc('day', wib) + interval '12 hours', date_trunc('day', wib) + interval '20 hours'] loop
    if wib >= slot and wib < slot + interval '30 minutes' then
      st := slot at time zone 'Asia/Jakarta';
      insert into public.game_world_boss (starts_at, ends_at, max_hp, hp) values (st, st + interval '30 minutes', 60000000, 60000000)
        on conflict (starts_at) do nothing;
      select id into eid from public.game_world_boss where starts_at = st;
      return eid;
    end if;
  end loop;
  return null;
end;
$$;
revoke all on function public.game_world_boss_tick() from public, anon, authenticated;

-- Status World Boss: event aktif (atau terakhir, ≤ 2 jam, untuk klaim) + jadwal berikutnya + 5 penyumbang terbesar.
create or replace function public.game_boss_state(p_character bigint) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  eid bigint;
  e record;
  wib timestamp := now() at time zone 'Asia/Jakarta';
  nxt timestamptz;
begin
  if uid is null then raise exception 'Belum login'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  eid := public.game_world_boss_tick();
  if eid is null then
    select id into eid from public.game_world_boss where ends_at > now() - interval '2 hours' order by starts_at desc limit 1;
  end if;
  select min(t) at time zone 'Asia/Jakarta' into nxt from unnest(array[
    date_trunc('day', wib) + interval '12 hours', date_trunc('day', wib) + interval '20 hours',
    date_trunc('day', wib) + interval '36 hours', date_trunc('day', wib) + interval '44 hours'
  ]) t where t > wib;
  select * into e from public.game_world_boss where id = eid;
  return json_build_object(
    'next', nxt,
    'event', case when e.id is null then null else json_build_object(
      'id', e.id, 'boss', e.boss, 'map', e.map, 'hp', e.hp, 'max', e.max_hp, 'endsAt', e.ends_at, 'startsAt', e.starts_at,
      'active', now() between e.starts_at and e.ends_at and e.hp > 0,
      'killed', e.killed_at is not null,
      'mine', coalesce((select damage from public.game_world_boss_hits where event_id = e.id and character_id = p_character), 0),
      'claimed', coalesce((select claimed from public.game_world_boss_hits where event_id = e.id and character_id = p_character), false),
      'top', (select coalesce(json_agg(json_build_object('name', g.name, 'damage', h.damage) order by h.damage desc), '[]'::json)
              from (select * from public.game_world_boss_hits where event_id = e.id order by damage desc limit 5) h
              join public.game_characters g on g.id = h.character_id)
    ) end
  );
end;
$$;

-- Kirim damage ke World Boss (dikumpulkan klien ±2 detik). Dibatasi: min 1 detik antar kiriman, maks 4% HP per detik,
-- karakter harus Lv ≥ 56 (atau DEVELOPER) — sama dengan syarat masuk Abyssal Demon Realm.
create or replace function public.game_boss_hit(p_character bigint, p_event bigint, p_damage bigint) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  e record;
  h record;
  d bigint;
begin
  if uid is null then raise exception 'Belum login'; end if;
  select id, level, name into c from public.game_characters where id = p_character and user_id = uid;
  if c.id is null then raise exception 'Karakter tidak ditemukan'; end if;
  if c.level < 56 and upper(btrim(c.name)) <> 'DEVELOPER' then raise exception 'Butuh Lv. 56 untuk melawan World Boss'; end if;
  select * into e from public.game_world_boss where id = p_event for update;
  if e.id is null then raise exception 'Event tidak ditemukan'; end if;
  if now() > e.ends_at or e.hp <= 0 then
    return json_build_object('hp', e.hp, 'max', e.max_hp, 'killed', e.killed_at is not null);
  end if;
  select * into h from public.game_world_boss_hits where event_id = e.id and character_id = c.id;
  if h.event_id is not null and h.last_hit > now() - interval '0.8 second' then
    return json_build_object('hp', e.hp, 'max', e.max_hp, 'killed', false);
  end if;
  -- Batas damage sebanding waktu sejak kiriman terakhir: 4% HP bos per detik (maks 3 detik → 12%).
  d := greatest(0, least(coalesce(p_damage, 0),
    (e.max_hp * 4 / 100) * least(3.0, greatest(1.0, extract(epoch from now() - coalesce(h.last_hit, now() - interval '2 seconds'))))::bigint));
  update public.game_world_boss set hp = greatest(0, hp - d), killed_at = case when hp - d <= 0 then now() else killed_at end
    where id = e.id returning * into e;
  insert into public.game_world_boss_hits (event_id, character_id, user_id, damage, last_hit) values (e.id, c.id, uid, d, now())
    on conflict (event_id, character_id) do update set damage = public.game_world_boss_hits.damage + excluded.damage, last_hit = now();
  return json_build_object('hp', e.hp, 'max', e.max_hp, 'killed', e.killed_at is not null);
end;
$$;

-- Klaim hadiah World Boss (bos tumbang & damage-mu ≥ 5% HP bos): hadiah penuh untuk tiap penyumbang.
create or replace function public.game_boss_claim(p_character bigint, p_event bigint, p_role text default null) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  e record;
  h record;
  got text;
  new_level int;
  new_exp int;
  leveled boolean;
begin
  if uid is null then raise exception 'Belum login'; end if;
  select id, level, exp into c from public.game_characters where id = p_character and user_id = uid for update;
  if c.id is null then raise exception 'Karakter tidak ditemukan'; end if;
  select * into e from public.game_world_boss where id = p_event;
  if e.id is null or e.killed_at is null then raise exception 'World Boss belum tumbang'; end if;
  select * into h from public.game_world_boss_hits where event_id = e.id and character_id = c.id for update;
  if h.event_id is null or h.damage * 20 < e.max_hp then raise exception 'Damage-mu belum mencapai 5%% HP World Boss'; end if;
  if h.claimed then raise exception 'Hadiah World Boss sudah diklaim'; end if;
  update public.game_world_boss_hits set claimed = true where event_id = e.id and character_id = c.id;
  perform public.game_story_apply(c.id, jsonb_build_object(e.boss, 1));
  select x.new_level, x.new_exp, x.leveled into new_level, new_exp, leveled from public.game_apply_exp(c.level, c.exp + 8000) x;
  update public.game_characters set level = new_level, exp = new_exp where id = c.id;
  got := public.game_grant_gear(uid, c.id, 'SSR', p_role);
  perform public.game_ensure_wallet(uid);
  update public.game_wallets set coins = coins + 3000, shards = shards + 15 + greatest(0, new_level - c.level) * 3,
    enh_shards = enh_shards + 30, abyss_cores = abyss_cores + 3, skill_scrolls = skill_scrolls + 2, updated_at = now() where user_id = uid;
  return (select json_build_object('coins', 3000, 'exp', 8000, 'shards', 15, 'enh', 30, 'cores', 3, 'scrolls', 2, 'drop', got,
    'level', new_level, 'levelExp', new_exp, 'leveledUp', leveled,
    'wallet', w.coins, 'walletShards', w.shards, 'walletEnh', w.enh_shards, 'walletCores', w.abyss_cores, 'walletScrolls', w.skill_scrolls)
    from public.game_wallets w where w.user_id = uid);
end;
$$;

-- DEVELOPER: panggil World Boss sekarang (30 menit) untuk uji coba di luar jadwal.
create or replace function public.game_boss_summon(p_character bigint) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Belum login'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid and upper(btrim(name)) = 'DEVELOPER') then
    raise exception 'Hanya DEVELOPER';
  end if;
  if not exists (select 1 from public.game_world_boss where now() between starts_at and ends_at and hp > 0) then
    insert into public.game_world_boss (starts_at, ends_at, max_hp, hp) values (now(), now() + interval '30 minutes', 60000000, 60000000);
  end if;
  return public.game_boss_state(p_character);
end;
$$;

revoke all on function public.game_boss_state(bigint) from public, anon;
revoke all on function public.game_boss_hit(bigint, bigint, bigint) from public, anon;
revoke all on function public.game_boss_claim(bigint, bigint, text) from public, anon;
revoke all on function public.game_boss_summon(bigint) from public, anon;
grant execute on function public.game_boss_state(bigint) to authenticated;
grant execute on function public.game_boss_hit(bigint, bigint, bigint) to authenticated;
grant execute on function public.game_boss_claim(bigint, bigint, text) to authenticated;
grant execute on function public.game_boss_summon(bigint) to authenticated;

-- ------------------------------------------------------------------ Main Story Campaign (5 Bab)
-- story = {"step": n, "a": x, "b": y, "claim": bab|null, "done": bool, "title": text}. Langkah SAMA dengan
-- MAIN_STORY_QUESTS di src/lib/character/story.ts. Kill dihitung dari game_field_loot & klaim World Boss.
alter table public.game_characters add column if not exists story jsonb not null default '{}'::jsonb;

create or replace function public.game_story_steps() returns table (step int, chapter int, kind text, npc text, ids1 text[], need1 int, ids2 text[], need2 int)
language sql immutable set search_path = '' as $$
  values
    (0, 1, 'talk', 'guard', null::text[], 0, null::text[], 0),
    (1, 1, 'kill', null, array['forest_slime', 'dire_wolf', 'goblin_scout'], 12, array['goblin_scout'], 3),
    (2, 2, 'kill', null, array['stone_golem'], 1, array['fallen_paladin'], 1),
    (3, 3, 'kill', null, array['glacier_valkyrie'], 1, null, 0),
    (4, 4, 'kill', null, array['inferno_drake'], 1, null, 0),
    (5, 4, 'talk', 'forge', null, 0, null, 0),
    (6, 5, 'kill', null, array['demon_overlord'], 1, null, 0)
$$;
revoke all on function public.game_story_steps() from public, anon, authenticated;

-- Normalisasi status cerita (default {} → langkah 0).
create or replace function public.game_story_norm(p jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'step', coalesce((p ->> 'step')::int, 0),
    'a', coalesce((p ->> 'a')::int, 0),
    'b', coalesce((p ->> 'b')::int, 0),
    'claim', case when jsonb_typeof(p -> 'claim') = 'number' then p -> 'claim' else 'null'::jsonb end,
    'done', coalesce((p ->> 'done')::boolean, false),
    'title', coalesce(p -> 'title', 'null'::jsonb)
  );
$$;
revoke all on function public.game_story_norm(jsonb) from public, anon, authenticated;

-- Majukan langkah aktif: kill (p_kills = {"id": n}) atau bicara (p_npc). Langkah terakhir bab → bab siap diklaim.
create or replace function public.game_story_advance(p_character bigint, p_kills jsonb, p_npc text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  st jsonb;
  cur record;
  nxt record;
  a int;
  b int;
  k text;
begin
  select public.game_story_norm(story) into st from public.game_characters where id = p_character for update;
  if st is null then return null; end if;
  if (st ->> 'done')::boolean or jsonb_typeof(st -> 'claim') = 'number' then return st; end if;
  select * into cur from public.game_story_steps() x where x.step = (st ->> 'step')::int;
  if cur.step is null then return st; end if;
  a := (st ->> 'a')::int;
  b := (st ->> 'b')::int;
  if cur.kind = 'kill' and p_kills is not null and jsonb_typeof(p_kills) = 'object' then
    for k in select jsonb_object_keys(p_kills) loop
      if jsonb_typeof(p_kills -> k) <> 'number' then continue; end if;
      if cur.ids1 is not null and k = any(cur.ids1) then a := a + greatest(0, (p_kills ->> k)::numeric::int); end if;
      if cur.ids2 is not null and k = any(cur.ids2) then b := b + greatest(0, (p_kills ->> k)::numeric::int); end if;
    end loop;
    a := least(a, cur.need1);
    b := least(b, cur.need2);
  elsif cur.kind = 'talk' and p_npc is not null and p_npc = cur.npc then
    a := 1;
  else
    return st;
  end if;
  if (cur.kind = 'talk' and a >= 1) or (cur.kind = 'kill' and a >= cur.need1 and b >= cur.need2) then
    select * into nxt from public.game_story_steps() x where x.step = cur.step + 1;
    if nxt.step is not null and nxt.chapter = cur.chapter then
      st := st || jsonb_build_object('step', nxt.step, 'a', 0, 'b', 0);
    else
      st := st || jsonb_build_object('a', a, 'b', b, 'claim', cur.chapter);
    end if;
  else
    st := st || jsonb_build_object('a', a, 'b', b);
  end if;
  update public.game_characters set story = st where id = p_character;
  return st;
end;
$$;
revoke all on function public.game_story_advance(bigint, jsonb, text) from public, anon, authenticated;

-- Dipakai game_field_loot & game_boss_claim (kill dari server).
create or replace function public.game_story_apply(p_character bigint, p_kills jsonb) returns jsonb language sql security definer set search_path = '' as $$
  select public.game_story_advance(p_character, p_kills, null);
$$;
revoke all on function public.game_story_apply(bigint, jsonb) from public, anon, authenticated;

-- RPC: status cerita.
create or replace function public.game_story_get(p_character bigint) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  st jsonb;
begin
  if uid is null then raise exception 'Belum login'; end if;
  select public.game_story_norm(story) into st from public.game_characters where id = p_character and user_id = uid;
  if st is null then raise exception 'Karakter tidak ditemukan'; end if;
  return st;
end;
$$;

-- RPC: bicara dengan NPC cerita (guard = Penjaga Sanctuary, forge = Blacksmith).
create or replace function public.game_story_talk(p_character bigint, p_npc text) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Belum login'; end if;
  if not exists (select 1 from public.game_characters where id = p_character and user_id = uid) then raise exception 'Karakter tidak ditemukan'; end if;
  if p_npc not in ('guard', 'forge') then raise exception 'NPC tidak dikenal'; end if;
  return public.game_story_advance(p_character, null, p_npc);
end;
$$;

-- RPC: klaim hadiah bab (semua langkah bab selesai). Hadiah SAMA dengan STORY_CHAPTERS.rewards di story.ts.
create or replace function public.game_story_claim(p_character bigint, p_role text default null) returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  st jsonb;
  ch int;
  nxt int;
  r_exp int := 0;
  r_coins int := 0;
  r_shards int := 0;
  r_enh int := 0;
  r_scrolls int := 0;
  r_cores int := 0;
  r_gear text := null;
  got text;
  new_level int;
  new_exp int;
  leveled boolean;
begin
  if uid is null then raise exception 'Belum login'; end if;
  select id, level, exp, story into c from public.game_characters where id = p_character and user_id = uid for update;
  if c.id is null then raise exception 'Karakter tidak ditemukan'; end if;
  st := public.game_story_norm(c.story);
  if jsonb_typeof(st -> 'claim') <> 'number' then raise exception 'Bab ini belum selesai'; end if;
  ch := (st ->> 'claim')::int;
  case ch
    when 1 then r_exp := 1500; r_coins := 2000; r_gear := 'R';
    when 2 then r_exp := 6000; r_enh := 30; r_scrolls := 3; r_gear := 'SR';
    when 3 then r_exp := 15000; r_shards := 10; r_gear := 'SSR';
    when 4 then r_exp := 25000; r_shards := 15; r_cores := 3;
    when 5 then r_coins := 50000; r_shards := 25; r_cores := 10; r_enh := 60;
    else raise exception 'Bab tidak dikenal';
  end case;
  select min(x.step) into nxt from public.game_story_steps() x where x.chapter > ch;
  if nxt is null then
    st := st || jsonb_build_object('step', (select max(x.step) + 1 from public.game_story_steps() x), 'a', 0, 'b', 0, 'claim', null, 'done', true, 'title', 'Savior of Kinfolk');
  else
    st := st || jsonb_build_object('step', nxt, 'a', 0, 'b', 0, 'claim', null);
  end if;
  select x.new_level, x.new_exp, x.leveled into new_level, new_exp, leveled from public.game_apply_exp(c.level, c.exp + r_exp) x;
  update public.game_characters set story = st, level = new_level, exp = new_exp where id = c.id;
  if r_gear is not null then got := public.game_grant_gear(uid, c.id, r_gear, p_role); end if;
  perform public.game_ensure_wallet(uid);
  update public.game_wallets set coins = coins + r_coins, shards = shards + r_shards + greatest(0, new_level - c.level) * 3,
    enh_shards = enh_shards + r_enh, skill_scrolls = skill_scrolls + r_scrolls, abyss_cores = abyss_cores + r_cores, updated_at = now()
    where user_id = uid;
  return (select json_build_object('chapter', ch, 'story', st, 'exp', r_exp, 'coins', r_coins, 'shards', r_shards, 'enh', r_enh, 'scrolls', r_scrolls,
    'cores', r_cores, 'drop', got, 'level', new_level, 'levelExp', new_exp, 'leveledUp', leveled,
    'wallet', w.coins, 'walletShards', w.shards, 'walletEnh', w.enh_shards, 'walletScrolls', w.skill_scrolls, 'walletCores', w.abyss_cores)
    from public.game_wallets w where w.user_id = uid);
end;
$$;

revoke all on function public.game_story_get(bigint) from public, anon;
revoke all on function public.game_story_talk(bigint, text) from public, anon;
revoke all on function public.game_story_claim(bigint, text) from public, anon;
grant execute on function public.game_story_get(bigint) to authenticated;
grant execute on function public.game_story_talk(bigint, text) to authenticated;
grant execute on function public.game_story_claim(bigint, text) to authenticated;
