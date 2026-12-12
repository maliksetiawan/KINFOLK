-- ADMIN (jalankan di Supabase → SQL Editor, SETELAH rpg-dunia.sql terbaru):
-- Beri set eksklusif "Umbral Sovereign" (mantel hitam + rambut & mata menyala, termasuk auranya)
-- ke karakter bernama DEVELOPER dan JUBAIDAH. Set ini tidak dijual di Costume Boutique.
-- Setelah itu pasang sendiri lewat Profil → Costume [I]. Aman dijalankan ulang.

insert into public.game_character_costumes (character_id, user_id, costume)
select c.id, c.user_id, x.costume
from public.game_characters c
cross join (values ('umbral_coat'), ('umbral_hair')) as x(costume)
where upper(c.name) in ('DEVELOPER', 'JUBAIDAH')
on conflict (character_id, costume) do nothing;

-- Cek hasil:
select c.name, cc.costume
from public.game_character_costumes cc join public.game_characters c on c.id = cc.character_id
where cc.costume like 'umbral_%'
order by c.name, cc.costume;
