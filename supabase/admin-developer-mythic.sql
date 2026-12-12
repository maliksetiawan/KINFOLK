-- ADMIN (jalankan sekali di Supabase → SQL Editor, SETELAH rpg-dunia.sql terbaru):
-- Beri "Crimson Sovereign Dual Daggers" (MYTHIC, Lv 30) ke karakter bernama DEVELOPER & langsung dipasang.
-- Aman dijalankan ulang (tidak menggandakan senjata).

-- 1) Lepas senjata utama DEVELOPER yang sedang dipakai.
update public.game_gear g set equipped = null
from public.game_characters c
where g.character_id = c.id and upper(c.name) = 'DEVELOPER' and g.equipped = 'weapon'
  and g.item <> 'crimson_sovereign_daggers';

-- 2) Masukkan belati ke inventory (bila belum punya).
insert into public.game_gear (user_id, character_id, item, level)
select c.user_id, c.id, 'crimson_sovereign_daggers', 30
from public.game_characters c
where upper(c.name) = 'DEVELOPER'
  and not exists (select 1 from public.game_gear g where g.character_id = c.id and g.item = 'crimson_sovereign_daggers');

-- 3) Pasang di slot senjata utama, Lv 30.
update public.game_gear g set equipped = 'weapon', level = 30
from public.game_characters c
where g.character_id = c.id and upper(c.name) = 'DEVELOPER' and g.item = 'crimson_sovereign_daggers'
  and g.id = (select min(x.id) from public.game_gear x where x.character_id = c.id and x.item = 'crimson_sovereign_daggers');

-- Cek hasil:
select c.name, g.item, g.level, g.equipped
from public.game_gear g join public.game_characters c on c.id = g.character_id
where upper(c.name) = 'DEVELOPER' and g.equipped is not null;
