/**
 * Timeline kegiatan KINFOLK (data asli).
 *
 * Foto setiap kegiatan diambil dari Supabase Storage, bucket "kegiatan":
 *   kegiatan/<tahun>/<folder>/foto.jpg
 * `folder` harus sama persis dengan nama folder di Supabase. Kegiatan yang belum
 * punya foto disembunyikan dulu, dan otomatis muncul begitu fotonya di-upload.
 *
 * Folder di Supabase yang tidak tercantum di sini tetap tampil sebagai album —
 * judulnya diambil dari nama folder ("10-07 Mini Gath 2" → "Mini Gath 2").
 */
export interface TimelineActivity {
  /** Tanggal ISO, mis. "2023-04-08". */
  date: string;
  title: string;
  /** Caption kegiatan — boleh beberapa paragraf (pisahkan dengan \n\n). */
  description: string;
  /** Lokasi (opsional) — hanya bila diketahui. */
  location?: string;
  /** Nama folder di kegiatan/<tahun>/ — awali dengan "BB-HH " agar urut. */
  folder: string;
  /** Opsional: nama file foto yang dijadikan sampul kartu (mis. "foto-03.jpg"). */
  cover?: string;
}

/**
 * Folder di Supabase yang TIDAK ditampilkan (mis. folder lama/dobel yang belum
 * sempat dihapus dari dashboard). Format: "<tahun>/<folder>".
 */
export const hiddenActivityFolders: string[] = ["2024/03-23 Joyful Feast & Bukber 2"];

export const activityTimeline: TimelineActivity[] = [
  // ------------------------------------------------------------------ 2023
  {
    date: "2023-04-08",
    title: "Bukber di Bandar Jakarta",
    description: "Iftar plans: Bandar Jakarta.\nAfter plans: Camden.\nSelf-control: Nowhere to be found. 😭\n\nBukber dulu, urusan duniawi menyusul. 🤝",
    location: "Bandar Jakarta",
    folder: "04-08 Bukber Bandar Jakarta",
  },
  {
    date: "2023-04-13",
    title: "Karaoke di Lime Light",
    description: "First but not our last karaoke, 6 against the world~",
    location: "Lime Light",
    folder: "04-13 Karaoke Lime Light",
  },
  {
    date: "2023-05-18",
    title: "Movie Date Pertama",
    description: "Movie date pertama Scarlett. 🥺🫶🏻",
    location: "Central Park",
    folder: "05-18 Movie Date 1",
  },
  {
    date: "2023-05-28",
    title: "Ngopi di Tanatap",
    description: "Aww, look at all those babies!",
    location: "Tanatap",
    folder: "05-28 Ngopi Tanatap",
  },
  {
    date: "2023-06-02",
    title: "Mini Gathering Pertama · Bandung",
    description: "First mini gathering in Bandung, and our first-ever sleepover together! 🏡\n\nFrom online lobbies to sharing one roof. Turns out, Scarlett House hits different offline. Same people, new memories, questionable sleep schedules. 😖😖",
    location: "Bandung",
    folder: "06-02 Mini Gath Bandung",
  },
  {
    date: "2023-06-24",
    title: "Pouter Cempaka Putih",
    description: "Kopi kopi kopi, kopi terus, asal tetap di jalan yang lurus.",
    location: "Cempaka Putih",
    folder: "06-24 Pouter Cempaka Putih",
  },
  {
    date: "2023-07-15",
    title: "Movie Date Kedua",
    description: "Insidious, movie serious, member misterious. 😱😱",
    folder: "07-15 Movie Date 2",
  },
  {
    date: "2023-07-30",
    title: "Surprise untuk Dido · Depok",
    description: "Happy birthday to uri Bendahara, semoga kamu tak pernah lelah menghitung uang yang tak seberapa itu. 🤗🤗",
    location: "Depok",
    folder: "07-30 Surprise Dido",
  },
  {
    date: "2023-09-09",
    title: "Scarlett Jigu Tempur",
    description: "Cihuyyyy, Tanjung Duren digoyang, Supernova jadi saksi keyboard melayang~ 🤫🤫",
    location: "Supernova, Tanjung Duren",
    folder: "09-09 Scarlett Jigu Tempur",
  },
  {
    date: "2023-09-27",
    title: "Nobar Konser TWICE",
    description: "POV: the house decided to become ONCE for a day. 😭💗\n\nTWICE in Jakarta, Scarlett House in full fan mode. No regrets, just good music and sore voices.",
    folder: "09-27 Nobar Konser TWICE",
  },
  {
    date: "2023-09-30",
    title: "Arung Jeram Lembang",
    description: "Arung jeram, atau pulang keram? But it's still fun tho. 🤔🤔",
    location: "Lembang",
    folder: "09-30 Arung Jeram Lembang",
  },
  {
    date: "2023-10-07",
    title: "Mini Gathering Kedua · Bogor",
    description: "Second mini gath: Bogor edition! 🏡\n\nPadank OT, Ncek OT, Coco OT, plus a little fashion disaster featuring sarongs & dasters.\n\nNot your average weekend with Scarlett House. 😳😳",
    location: "Bogor",
    folder: "10-07 Mini Gath 2",
  },
  {
    date: "2023-12-02",
    title: "Event OTS Pertama · Bekasi",
    description: "So proud, first event from Scarlett House~ We came for the event, stayed for the plot. 🤭",
    location: "Bekasi",
    folder: "12-02 Event OTS Bekasi",
  },
  {
    date: "2023-12-23",
    title: "Tiba-Tiba Cepurnya Scarlett × Bopakaca",
    description: "Modal receh, nyali harus gede! Ceban Tempur by Scarlett's House!",
    folder: "12-23 Scarlett x Bopakaca",
  },
  {
    date: "2023-12-31",
    title: "Tahun Baru Scarlett di Bandung",
    description: "2023 ➡️ 2024: Starting the year on the sweetest note at Scarlett's House Bandung! 🤍✨",
    location: "Bandung",
    folder: "12-31 Tahun Baru Bandung",
  },
  // ------------------------------------------------------------------ 2024
  {
    date: "2024-01-06",
    title: "Ngopi Pertama di 2024",
    description: "Another city, another chapter.\n\nFirst coffee @depok, bringing together three open tests and memories that deserve their own camera roll.",
    location: "Depok",
    folder: "01-06 Ngopi Pertama 2024",
  },
  {
    date: "2024-01-27",
    title: "Ngopi OT",
    description: "Another ngopi OT bos bos, OT apa jualan parfum?",
    folder: "01-27 Ngopi OT",
  },
  {
    date: "2024-02-10",
    title: "Study Tour Scarlett",
    description: "Studytour? More than that!",
    folder: "02-10 Study Tour",
  },
  {
    date: "2024-03-10",
    title: "Grand Opening Café Fathur",
    description: "Grand Opening Fathur's Café, congratulations!",
    folder: "03-10 Grand Opening Cafe Fathur",
  },
  {
    date: "2024-03-12",
    title: "Scarlett Trial SOTR",
    description: "Trial SOTR, ini sengaja kan? 😤😤",
    folder: "03-12 Trial SOTR",
  },
  {
    date: "2024-03-23",
    title: "Scarlett's Joyful Feast",
    description: "Scarlett Joyful Feast! Scarlett House never does things halfway. 🤫🤫",
    folder: "03-23 Joyful Feast",
  },
  {
    date: "2024-03-23",
    title: "Bukber Kedua Scarlett",
    description: "Scarlett's 2nd Bukber — masih di hari yang sama dengan Joyful Feast! 🤫🤫",
    folder: "03-23 Bukber 2",
  },
  {
    date: "2024-04-20",
    title: "Tepok Bulu Vol. 1",
    description: "Pok pok pok, Tepok Bulu Vol.01 — a night well spent with the Scarlett House crew. 🏃🏾‍♀️🏃🏾‍➡️",
    folder: "04-20 Tepok Bulu 1",
  },
  {
    date: "2024-06-22",
    title: "OT Tasya di Nako Monas",
    description: "Mari kita sambut biduan kita, welcome to Scarlett House Tasya~\n\nps: kalau mau VT bisa japri. 🧑🏿‍🩰",
    location: "Nako, Monas",
    folder: "06-22 OT Tasya Nako Monas",
  },
  {
    date: "2024-07-14",
    title: "Ngopi di Menanti Senja",
    description: "Welcome to Scarlett House Kris~\n\nps: ini OT ya, bukan bullying. 💆🏿‍♂️",
    location: "Menanti Senja",
    folder: "07-14 Ngopi Menanti Senja",
  },
  {
    date: "2024-08-03",
    title: "Gathering Pertama · Puncak",
    description: "FIRST GATH OMGGGGGGG, not just a gathering, it's a whole fashion statement. 💅\n\nFirst Bogor gathering, where everyone came dressed to impress. Classy, pretty, and effortlessly Scarlett. 💁🏻‍♀️💁🏻",
    location: "Puncak, Bogor",
    folder: "08-03 Gath Puncak",
  },
  {
    date: "2024-08-31",
    title: "Tiba-Tiba Futsal",
    description: "Out of nowhere, onto the field.\n\nScarlett House vs. Twenty Three, an unexpected match worth remembering. ⚽",
    folder: "08-31 Tiba Tiba Futsal",
  },
  {
    date: "2024-09-07",
    title: "Jipoer SH Bogor",
    description: "JIPOERRRRRRRRRRRRR, Bogor lagi Bogor lagi! Congrats to the winners 🙇🏻‍♀️🙇🏻",
    location: "Bogor",
    folder: "09-07 Jipoer SH Bogor",
  },
  {
    date: "2024-10-05",
    title: "Tepok Bulu Vol. 2",
    description: "Tepok Bulu Vol.02, kan kan ada yang ke-2 🧚🏻‍♀️",
    folder: "10-05 Tepok Bulu 2",
  },
  {
    date: "2024-10-26",
    title: "Aqua Games Bogor",
    description: "A little competition never hurt anybody… right? 🧜🏿‍♀️🧜🏿‍♂️\n\nAqua Games Bogor, bringing out the competitive side of Scarlett House, one game at a time.",
    location: "Bogor",
    folder: "10-26 Aqua Games Bogor",
  },
  {
    date: "2024-12-21",
    title: "Duelin Ajah 2vs2",
    description: "Et et et, time to duel! 🤺\nIt's not personal, it's just 2v2. 😭\n\nA little friendly fire, a lot of competitive energy. Scarlett House came to play!",
    folder: "12-21 Duelin Ajah 2vs2",
  },
  {
    date: "2024-12-31",
    title: "Tahun Baruan di Rumah Epi",
    description: "A little midnight magic with our favorite people. ✨\n\nScarlett House, Epi's house, and the memories that came with welcoming 2025 together.",
    folder: "12-31 Tahun Baru Rumah Epi",
    cover: "tahun-baru-rumah-epi-03.jpg",
  },
];
