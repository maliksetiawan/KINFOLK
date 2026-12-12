File audio opsional untuk game Dunia Kinfolk. Kalau file tidak ada, game memakai suara prosedural bawaan.
Nama yang dikenali (.mp3 / .wav / .ogg / .m4a):

BGM (diulang otomatis):
  bgm-plaza      Sanctuary Plaza
  bgm-adventure  Whispering Woods & Shattered Ruins (atau bgm-woods / bgm-explore)
  bgm-combat     Abyssal Void Crater, pertarungan & world boss (atau bgm-battle)
  bgm-lobby      Layar Pilih Karakter (atau bgm-dance)

SFX:
  sfx-slash  sfx-dagger  sfx-heavy  sfx-scythe  sfx-bow-draw  sfx-bow  sfx-magic
  sfx-hit  sfx-arrow-hit  sfx-crit  sfx-hurt  sfx-kill  sfx-death  sfx-ult-magic  sfx-dash  sfx-skill  sfx-ult  sfx-awaken
  sfx-coin  sfx-shard  sfx-levelup  sfx-enhance  sfx-fail  sfx-click  sfx-open  sfx-close
  sfx-potion  sfx-chest

Daftar file dibaca saat build: setelah menambah file, jalankan ulang dev server / deploy ulang.

File yang sudah terpasang (diolah dari download pemain: dipotong, dinormalisasi −1 dB, mono 128 kbps):
  sfx-slash   pedang (sword-slash-metal-whoosh)
  sfx-dagger  belati — slash dinaikkan nadanya
  sfx-scythe  sabit — slash diturunkan nadanya
  sfx-heavy   palu/kapak (heavyrock)
  sfx-hit     pukulan kena monster (sound-basicattk)
  sfx-hurt    pemain terkena — hit diturunkan & diredam
  sfx-crit    hit kritikal (attckk)
  sfx-dash    dash/whoosh (attck)
  sfx-skill   skill — dentuman bass (soundattk)
  sfx-ult     ultimate — bagian ledakan (sound-attck 3,2–6,0 dtk)
  sfx-awaken  awakening — riser + ledakan penuh (sound-attck 1,8–6,8 dtk)
  sfx-coin    koin (coincollectgamechime, denting pertama)
  sfx-shard   shard — koin dinaikkan nadanya
  sfx-chest   buka peti — chime lengkap
  sfx-bow       tembak busur — thump lepas tali (Bow-Arrow) + desingan panah (arrow-effect)
  sfx-bow-draw  tarik busur — bagian awal Bow-Arrow
  sfx-arrow-hit panah kena musuh (Ranger) — arrow-berkalikali
  sfx-ult-magic ultimate Arcanist — magicultimate
  sfx-death     pemain pingsan — gamemati
  sfx-kill      monster mati — efek-mati
  sfx-magic     sihir — kilau attckk dinaikkan nadanya
  sfx-levelup   level up — chime lengkap, nada naik
  sfx-enhance   enhance berhasil — dua denting chime
  sfx-fail      enhance gagal — pukulan rendah teredam
  sfx-click / sfx-open / sfx-close   UI — denting pendek & whoosh pendek
  sfx-potion    minum potion — denting diturunkan (botol kaca)
Suara sintetis bawaan untuk efek DIMATIKAN (PROCEDURAL_SFX = false di audio.ts): efek tanpa file tidak berbunyi.
