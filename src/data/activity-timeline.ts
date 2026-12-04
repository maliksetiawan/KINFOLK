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
}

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
];
