-- PERBAIKAN SEKALI JALAN (Supabase → SQL Editor, SETELAH rpg-dunia.sql terbaru):
-- Versi migrasi sebelumnya menyalin kostum yang dibeli per akun ke SEMUA karakter akun itu,
-- sehingga set yang dibeli/dipakai satu karakter (mis. Jubaidah) ikut dimiliki karakter lain.
-- Skrip ini menyisakan salinan itu hanya di SATU karakter: yang sedang memakainya, kalau tidak ada → slot paling awal.
-- Kostum yang dibeli per karakter setelah sistem baru (dan set eksklusif Umbral) TIDAK disentuh. Aman dijalankan ulang.

with copies as (
  select cc.character_id, cc.costume,
    row_number() over (
      partition by cc.user_id, cc.costume
      order by exists (
        select 1 from jsonb_each_text(case when jsonb_typeof(c.costume -> 'equip') = 'object' then c.costume -> 'equip' else '{}'::jsonb end) e
        where e.value = cc.costume
      ) desc, c.slot, c.id
    ) as rn
  from public.game_character_costumes cc
  join public.game_characters c on c.id = cc.character_id
  join public.game_costumes gc on gc.user_id = cc.user_id and gc.costume = cc.costume and gc.bought_at = cc.bought_at
)
delete from public.game_character_costumes d
using copies
where d.character_id = copies.character_id and d.costume = copies.costume and copies.rn > 1;

-- Lepas kostum yang sudah tidak dimiliki karakter itu (tampilan kembali ke baju aslinya).
update public.game_characters c
set costume = jsonb_set(c.costume, '{equip}', coalesce((
  select jsonb_object_agg(e.key, e.value)
  from jsonb_each(c.costume -> 'equip') e
  where exists (select 1 from public.game_character_costumes cc where cc.character_id = c.id and cc.costume = e.value #>> '{}')
), '{}'::jsonb))
where jsonb_typeof(c.costume -> 'equip') = 'object';

-- Cek hasil: kostum per karakter.
select c.name, c.slot, coalesce(string_agg(cc.costume, ', ' order by cc.costume), '-') as kostum, c.costume -> 'equip' as dipakai
from public.game_characters c left join public.game_character_costumes cc on cc.character_id = c.id
group by c.id, c.name, c.slot, c.costume
order by c.name;
