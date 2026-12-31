/**
 * Pusat data KINFOLK.
 *
 * Semua isi di file ini adalah data dummy sebagai template awal. Ganti nilai
 * di bawah dengan data asli komunitas — seluruh halaman akan ikut berubah.
 *
 * Foto: saat ini memakai placeholder dari picsum.photos. Untuk foto asli,
 * simpan file di /public/images/... lalu tulis path-nya, mis. "/images/kegiatan/kopdar-1.jpg".
 */

import soundtrackTracksJson from "./soundtrack-tracks.json";

/* -------------------------------------------------------------------------- */
/*                                   Types                                    */
/* -------------------------------------------------------------------------- */

export type MemberRole = "Founder" | "Minister" | "Member";

/** Kelompok anggota biasa — sesuai folder foto /public/memberboys & /public/membergirl. */
export type MemberGroup = "boys" | "girls";

export type SocialPlatform =
  | "instagram"
  | "facebook"
  | "x"
  | "discord"
  | "tiktok"
  | "steam"
  | "website";

export interface SocialLink {
  platform: SocialPlatform;
  /** Teks yang ditampilkan, mis. "@nadia.kf". */
  handle: string;
  url: string;
}

/** Titik fokus wajah pada foto, dalam persen (0–100) dari kiri & atas. */
export interface PhotoFocus {
  x: number;
  y: number;
}

export interface Member {
  id: string;
  name: string;
  /** Opsional — jika kosong, nama lengkap yang ditampilkan. */
  nickname?: string;
  role: MemberRole;
  /** Jabatan / posisi, mis. "Ketua Komunitas". Sama dengan role = tidak ditampilkan ulang. */
  position: string;
  /** Opsional — jika kosong, info "Bergabung" tidak ditampilkan. */
  joinedYear?: number;
  avatar: string;
  /** Untuk foto portrait/seluruh badan: titik wajah agar crop & zoom avatar pas. */
  avatarFocus?: PhotoFocus;
  /** Hanya untuk role "Member": masuk The Kinfolk Boys atau Girls. */
  group?: MemberGroup;
  /** Opsional — tanggal ulang tahun format "MM-DD" (mis. "08-17") untuk Pojok Ulang Tahun. */
  birthday?: string;
  bio?: string;
  /**
   * Opsional — satu fakta lucu/khas tentang anggota ini (mis. "Selalu telat 15 menit").
   * Diisi oleh admin dari cerita asli; kosong = tidak ditampilkan. Jangan diisi karangan.
   */
  funFact?: string;
  socials: SocialLink[];
}

export interface TimelineEvent {
  id: string;
  year: string;
  era: string;
  title: string;
  description: string;
  highlights: string[];
}

export type ActivityCategory = "Gathering" | "Meetup" | "Gaming";

export interface GalleryPhoto {
  src: string;
  alt: string;
  caption?: string;
}

export interface Activity {
  id: string;
  title: string;
  /** Tanggal dalam format ISO (YYYY-MM-DD). */
  date: string;
  /** Opsional — kegiatan asli belum tentu punya data lokasi/kategori/peserta. */
  location?: string;
  category?: ActivityCategory;
  summary: string;
  story: string;
  attendees?: number;
  /** Poin-poin momen penting, ditampilkan di lightbox. */
  highlights?: string[];
  coverImage: string;
  gallery: GalleryPhoto[];
}

export interface CommunityValue {
  title: string;
  description: string;
}

export interface CommunityStat {
  label: string;
  value: string;
}

export interface CommunityProfile {
  name: string;
  tagline: string;
  shortDescription: string;
  description: string;
  foundedYear: number;
  values: CommunityValue[];
  stats: CommunityStat[];
  socials: SocialLink[];
}

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const photo = (seed: string, width = 1200, height = 800): string =>
  `https://picsum.photos/seed/${seed}/${width}/${height}`;

const gallery = (
  prefix: string,
  captions: readonly string[],
): GalleryPhoto[] =>
  captions.map((caption, index) => ({
    src: photo(`${prefix}-${index + 1}`),
    alt: caption,
    caption,
  }));

/* -------------------------------------------------------------------------- */
/*                              Profil Komunitas                              */
/* -------------------------------------------------------------------------- */

export const communityProfile: CommunityProfile = {
  name: "KINFOLK",
  // Copy ditulis dengan suara anak-anaknya sendiri: santai, apa adanya, tanpa kalimat brosur.
  tagline: "Awalnya cuma mabar. Eh, keterusan jadi keluarga.",
  shortDescription:
    "Tempat nongkrong, mabar, dan begadang bareng orang-orang yang kebetulan cocok — sejak 2023.",
  description:
    "Dulu kami cuma segelintir teman lama yang sering ngumpul di Scarlett House. Lama-lama makin rame, makin jauh kotanya, dan akhirnya dikasih nama: KINFOLK. Logonya pohon karena kami tumbuh dari akar yang sama, ada kuncinya karena pintunya nggak pernah dikunci — siapa aja boleh pulang ke sini.",
  foundedYear: 2023,
  values: [
    {
      title: "Teman dulu, baru yang lain",
      description:
        "Semua di sini mulai dari pertemanan yang beneran. Nggak ada yang ikut cuma buat numpang nama.",
    },
    {
      title: "Nggak ada senior-junior",
      description:
        "Datang dengan niat baik? Langsung duduk, ambil minum. Yang lama sama yang baru sama-sama dipanggil saudara.",
    },
    {
      title: "Online rame, offline lebih rame",
      description:
        "Mabar sampai subuh di voice chat, terus ketemuan beneran lintas kota. Dua-duanya sama pentingnya.",
    },
  ],
  stats: [
    { label: "Tahun Bersama", value: "3+" },
    { label: "Anggota Aktif", value: "48" },
    { label: "Kegiatan Terlaksana", value: "20+" },
    { label: "Kota Terhubung", value: "9" },
  ],
  socials: [
    {
      platform: "instagram",
      handle: "@bykinfolk",
      url: "https://www.instagram.com/bykinfolk",
    },
    {
      platform: "facebook",
      handle: "thekinfolkarea",
      url: "https://www.facebook.com/thekinfolkarea",
    },
  ],
};

/* -------------------------------------------------------------------------- */
/*                                  Sejarah                                   */
/* -------------------------------------------------------------------------- */

export const timelineEvents: TimelineEvent[] = [
  {
    id: "2023-percikan",
    year: "2023",
    era: "Era Percikan",
    title: "Tujuh Teman, Satu Server",
    description:
      "Semuanya dimulai dari tujuh teman lama yang membuat server Discord untuk main game bareng setiap malam. Tanpa nama, tanpa aturan — hanya tawa dan voice chat sampai subuh.",
    highlights: [
      "Server pertama dibuat pada Januari 2023",
      "Mabar rutin setiap Jumat malam",
    ],
  },
  {
    id: "2023-nama",
    year: "2023",
    era: "Era Identitas",
    title: "Lahirnya Nama KINFOLK",
    description:
      "Server kecil itu cepat menjadi rumah kedua bagi banyak orang. Menjelang akhir tahun, nama KINFOLK — keluarga yang kita pilih — resmi dipakai bersama logo pohon dan kunci.",
    highlights: [
      "Anggota tumbuh dari 7 menjadi 60 orang",
      "Logo pohon & kunci resmi diperkenalkan",
      "Movie night online pertama",
    ],
  },
  {
    id: "2024-fondasi",
    year: "2024",
    era: "Era Fondasi",
    title: "Struktur & Turnamen Pertama",
    description:
      "Untuk menjaga suasana tetap hangat, para founder melantik jajaran Minister pertama dan menyusun pedoman komunitas. Pertengahan tahun, KINFOLK Cup pertama digelar dan diikuti 16 tim.",
    highlights: [
      "Para Minister pertama dilantik",
      "Pedoman Keluarga disahkan",
      "KINFOLK Cup #1 — 16 tim",
    ],
  },
  {
    id: "2024-kopdar",
    year: "2024",
    era: "Era Pertemuan",
    title: "Kopdar Akbar Pertama",
    description:
      "Setelah berbulan-bulan hanya mengenal suara dan avatar, 40 anggota akhirnya bertemu langsung di Jakarta. Momen yang membuktikan bahwa ikatan ini nyata.",
    highlights: [
      "40 anggota hadir di kopdar pertama",
      "Merchandise pertama dirilis",
    ],
  },
  {
    id: "2025-ekspansi",
    year: "2025",
    era: "Era Ekspansi",
    title: "Cabang di Berbagai Kota",
    description:
      "Anggota dari Bandung, Surabaya, dan Yogyakarta mulai rutin mengadakan meetup lokal. Liga gaming musiman pertama diluncurkan, dan tahun ditutup dengan retreat bersama di Puncak.",
    highlights: [
      "Meetup rutin di 4 kota",
      "KINFOLK League Season 1 dimulai",
      "Retreat Keluarga pertama di Puncak",
    ],
  },
  {
    id: "2026-sekarang",
    year: "2026 — Kini",
    era: "Era Sekarang",
    title: "Akar Semakin Dalam",
    description:
      "Lewat charity stream, liga musim keempat, dan perayaan ulang tahun ketiga yang dihadiri 150 anggota, KINFOLK terus tumbuh tanpa kehilangan kehangatan awalnya. Pintu kami tetap terbuka untuk saudara berikutnya.",
    highlights: [
      "48 anggota aktif di 9 kota",
      "Charity stream KINFOLK for Kids",
      "3rd Anniversary Gathering — 150 peserta",
    ],
  },
];

/* -------------------------------------------------------------------------- */
/*                                  Anggota                                   */
/* -------------------------------------------------------------------------- */

export const members: Member[] = [
  // ---------------------------------- Ministers
  // Foto dari /public/minister. Nama mengikuti nama file. Lengkapi `position`,
  // `joinedYear`, `bio`, dan `socials` bila datanya sudah ada.
  {
    id: "selvyana",
    name: "Selvyana",
    role: "Minister",
    position: "Minister",
    avatar: "/minister/selvyana.jpeg",
    avatarFocus: { x: 41, y: 33 },
    socials: [],
  },
  {
    id: "annastashya",
    name: "Annastashya",
    role: "Minister",
    position: "Minister",
    avatar: "/minister/annastashya.jpeg",
    avatarFocus: { x: 40, y: 48 },
    socials: [],
  },
  {
    id: "chevi",
    name: "Chevi",
    role: "Minister",
    position: "Minister",
    avatar: "/minister/chevi.jpeg",
    avatarFocus: { x: 50, y: 39 },
    socials: [],
  },
  {
    id: "fathya",
    name: "Fathya",
    role: "Minister",
    position: "Minister",
    avatar: "/minister/fathya.jpeg",
    avatarFocus: { x: 52, y: 41 },
    socials: [],
  },
  {
    id: "fauzan",
    name: "Fauzan",
    role: "Minister",
    position: "Minister",
    avatar: "/minister/fauzan.jpeg",
    avatarFocus: { x: 34, y: 33 },
    socials: [],
  },
  {
    id: "malik",
    name: "Malik",
    role: "Minister",
    position: "Minister",
    avatar: "/minister/malik.jpeg",
    avatarFocus: { x: 39, y: 40 },
    socials: [],
  },
  {
    id: "nadhila",
    name: "Nadhila",
    role: "Minister",
    position: "Minister",
    avatar: "/minister/nadhila.jpeg",
    avatarFocus: { x: 56, y: 38 },
    socials: [],
  },
  {
    id: "reza",
    name: "Reza",
    role: "Minister",
    position: "Minister",
    avatar: "/minister/reza.jpeg",
    avatarFocus: { x: 42, y: 36 },
    socials: [],
  },
  {
    id: "reza-adiatama",
    name: "Reza Adiatama",
    role: "Minister",
    position: "Minister",
    avatar: "/minister/reza adiatama.jpeg",
    avatarFocus: { x: 64, y: 31 },
    socials: [],
  },

  // ---------------------------------- The Kinfolk Boys
  // Foto dari /public/memberboys. Nama mengikuti nama file.
  {
    id: "boys-adhi",
    name: "Adhi",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Adhi.jpeg",
    avatarFocus: { x: 47, y: 27 },
    socials: [],
  },
  {
    id: "boys-aping",
    name: "Aping",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Aping.jpeg",
    avatarFocus: { x: 43, y: 26 },
    socials: [],
  },
  {
    id: "boys-bikul",
    name: "Bikul",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Bikul.jpeg",
    avatarFocus: { x: 50, y: 35 },
    socials: [],
  },
  {
    id: "boys-calvin",
    name: "Calvin",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Calvin.jpeg",
    avatarFocus: { x: 53, y: 31 },
    socials: [],
  },
  {
    id: "boys-candra",
    name: "Candra",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Candra.jpeg",
    avatarFocus: { x: 44, y: 24 },
    socials: [],
  },
  {
    id: "boys-denis-jawa",
    name: "Denis Jawa",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/DenisJawa.jpeg",
    avatarFocus: { x: 50, y: 33 },
    socials: [],
  },
  {
    id: "boys-fabow",
    name: "Fabow",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Fabow.jpeg",
    avatarFocus: { x: 48, y: 31 },
    socials: [],
  },
  {
    id: "boys-nopal",
    name: "Nopal",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Nopal.jpeg",
    avatarFocus: { x: 46, y: 24 },
    socials: [],
  },
  {
    id: "boys-raga",
    name: "Raga",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Raga.jpeg",
    avatarFocus: { x: 32, y: 33 },
    socials: [],
  },
  {
    id: "boys-riduwan",
    name: "Riduwan",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Riduwan.jpeg",
    avatarFocus: { x: 36, y: 36 },
    socials: [],
  },
  {
    id: "boys-tama",
    name: "Tama",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Tama.jpeg",
    avatarFocus: { x: 53, y: 33 },
    socials: [],
  },
  {
    id: "boys-tansa",
    name: "Tansa",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Tansa.jpeg",
    avatarFocus: { x: 56, y: 33 },
    socials: [],
  },
  {
    id: "boys-teguh",
    name: "Teguh",
    role: "Member",
    group: "boys",
    position: "Member",
    avatar: "/memberboys/Teguh.jpeg",
    avatarFocus: { x: 41, y: 38 },
    socials: [],
  },

  // ---------------------------------- The Kinfolk Girls
  // Foto dari /public/membergirl. Nama mengikuti nama file.
  {
    id: "girls-echa",
    name: "Echa",
    role: "Member",
    group: "girls",
    position: "Member",
    avatar: "/membergirl/Echa.jpeg",
    avatarFocus: { x: 46, y: 38 },
    socials: [],
  },
  {
    id: "girls-elvira",
    name: "Elvira",
    role: "Member",
    group: "girls",
    position: "Member",
    avatar: "/membergirl/Elvira.jpeg",
    avatarFocus: { x: 42, y: 24 },
    socials: [],
  },
  {
    id: "girls-nia",
    name: "Nia",
    role: "Member",
    group: "girls",
    position: "Member",
    avatar: "/membergirl/Nia.jpeg",
    avatarFocus: { x: 46, y: 33 },
    socials: [],
  },
  {
    id: "girls-reysa",
    name: "Reysa",
    role: "Member",
    group: "girls",
    position: "Member",
    avatar: "/membergirl/Reysa.jpeg",
    avatarFocus: { x: 46, y: 39 },
    socials: [],
  },
  {
    id: "girls-tasya",
    name: "Tasya",
    role: "Member",
    group: "girls",
    position: "Member",
    avatar: "/membergirl/Tasya.jpeg",
    avatarFocus: { x: 40, y: 36 },
    socials: [],
  },
  {
    id: "girls-zia",
    name: "Zia",
    role: "Member",
    group: "girls",
    position: "Member",
    avatar: "/membergirl/Zia.jpeg",
    avatarFocus: { x: 57, y: 34 },
    socials: [],
  },
];

/* -------------------------------------------------------------------------- */
/*                                  Kegiatan                                  */
/* -------------------------------------------------------------------------- */

export const activityCategoryLabels: Record<ActivityCategory, string> = {
  Gathering: "Gathering",
  Meetup: "Meetup",
  Gaming: "Gaming / Online Event",
};

export const activities: Activity[] = [
  {
    id: "anniversary-3",
    title: "KINFOLK 3rd Anniversary Gathering",
    date: "2026-11-14",
    location: "Rooftop Hall, Jakarta Selatan",
    category: "Gathering",
    summary:
      "Perayaan tiga tahun KINFOLK bersama 150 anggota dari 9 kota dalam satu malam penuh nostalgia.",
    story:
      "Malam itu dibuka dengan pemutaran video perjalanan KINFOLK sejak 2023, dilanjutkan penghargaan untuk anggota paling berdedikasi, live acoustic dari anggota sendiri, dan ditutup dengan foto bersama di bawah lampu kota. Banyak yang bilang ini malam terbaik sepanjang sejarah komunitas.",
    attendees: 150,
    highlights: [
      "Pemutaran video “Tiga Tahun Akar Kita”",
      "Penghargaan Anggota Teladan untuk 5 anggota",
      "Live acoustic & sesi foto bersama di rooftop",
    ],
    coverImage: photo("kinfolk-anniv7-cover"),
    gallery: gallery("kinfolk-anniv7", [
      "Pembukaan acara dan pemutaran video perjalanan",
      "Penghargaan Anggota Teladan",
      "Live acoustic dari anggota",
      "Makan malam bersama",
      "Foto bersama di rooftop",
    ]),
  },
  {
    id: "liga-s4-final",
    title: "KINFOLK League Season 4 — Grand Final",
    date: "2026-09-27",
    location: "Online — Discord & YouTube Live",
    category: "Gaming",
    summary:
      "Grand final liga musiman keempat yang ditonton lebih dari 600 penonton secara langsung.",
    story:
      "Setelah delapan minggu fase grup, dua tim terbaik bertemu di grand final best-of-five yang berlangsung hingga game penentuan. Siaran langsung dipandu caster dari anggota sendiri, lengkap dengan giveaway untuk penonton.",
    attendees: 64,
    highlights: [
      "64 pemain dari 16 tim bertanding selama 8 minggu",
      "Grand final best-of-five berakhir di game penentuan",
      "Lebih dari 600 penonton siaran langsung",
    ],
    coverImage: photo("kinfolk-league4-cover"),
    gallery: gallery("kinfolk-league4", [
      "Persiapan tim sebelum grand final",
      "Meja caster di studio rumahan",
      "Momen penentuan di game kelima",
      "Penyerahan trofi secara virtual",
    ]),
  },
  {
    id: "meetup-bandung-2026",
    title: "Kopi & Cerita: Meetup Bandung",
    date: "2026-08-09",
    location: "Kedai Kopi Braga, Bandung",
    category: "Meetup",
    summary:
      "Meetup santai chapter Bandung dengan board game, kopi, dan obrolan hingga sore.",
    story:
      "Sekitar 25 anggota berkumpul di salah satu kedai kopi legendaris di Braga. Ada sesi board game, tukar cerita, dan sesi perkenalan untuk anggota baru yang baru pertama kali ikut kopdar.",
    attendees: 25,
    highlights: [
      "Sesi board game & tukar cerita",
      "Perkenalan 8 anggota baru chapter Bandung",
      "Jalan sore menyusuri Braga",
    ],
    coverImage: photo("kinfolk-bdg26-cover"),
    gallery: gallery("kinfolk-bdg26", [
      "Suasana kedai kopi di Braga",
      "Sesi board game",
      "Perkenalan anggota baru",
      "Jalan sore menyusuri Braga",
    ]),
  },
  {
    id: "charity-stream-2026",
    title: "Charity Stream: KINFOLK for Kids",
    date: "2026-06-20",
    location: "Online — Twitch & Discord",
    category: "Gaming",
    summary:
      "Streaming amal 12 jam yang mengumpulkan donasi untuk perlengkapan sekolah anak-anak.",
    story:
      "Selama 12 jam penuh, para streamer KINFOLK bergantian bermain game dan menantang diri dengan misi dari donatur. Seluruh donasi disalurkan ke dua sekolah dasar di Nusa Tenggara Timur.",
    attendees: 40,
    highlights: [
      "Streaming non-stop selama 12 jam",
      "Donasi tersalurkan ke 2 sekolah dasar di NTT",
      "Tantangan lucu dari donatur setiap jam",
    ],
    coverImage: photo("kinfolk-charity26-cover"),
    gallery: gallery("kinfolk-charity26", [
      "Setup streaming bersama",
      "Tantangan dari donatur",
      "Pengumuman total donasi",
      "Penyaluran perlengkapan sekolah",
    ]),
  },
  {
    id: "meetup-surabaya-2026",
    title: "Night Ride & Kuliner Surabaya",
    date: "2026-04-18",
    location: "Jalan Tunjungan, Surabaya",
    category: "Meetup",
    summary:
      "Jelajah malam Kota Pahlawan bersama chapter Surabaya, ditutup dengan berburu kuliner.",
    story:
      "Dimulai dari Jalan Tunjungan, rombongan menyusuri ikon-ikon kota sebelum berakhir di sentra kuliner malam. Sederhana, tapi justru momen seperti ini yang membuat ikatan semakin erat.",
    attendees: 30,
    highlights: [
      "Jelajah malam dari Jalan Tunjungan",
      "Berburu kuliner khas Surabaya",
      "Foto bersama di ikon-ikon kota",
    ],
    coverImage: photo("kinfolk-sby26-cover"),
    gallery: gallery("kinfolk-sby26", [
      "Titik kumpul di Jalan Tunjungan",
      "Menyusuri kota di malam hari",
      "Berburu kuliner malam",
    ]),
  },
  {
    id: "retreat-2025",
    title: "Retreat Keluarga: Puncak 2025",
    date: "2025-12-06",
    location: "Villa Kabut, Puncak Bogor",
    category: "Gathering",
    summary:
      "Retreat tiga hari dua malam untuk para Minister dan anggota dengan agenda refleksi dan rencana tahun depan.",
    story:
      "Di tengah udara dingin Puncak, kami menyusun rencana besar untuk tahun 2026 sambil tetap bersenang-senang: api unggun, BBQ, outbound, dan malam karaoke yang tak terlupakan.",
    attendees: 45,
    highlights: [
      "Sesi refleksi & rencana program 2026",
      "Outbound, api unggun, dan BBQ",
      "Malam karaoke yang tak terlupakan",
    ],
    coverImage: photo("kinfolk-retreat25-cover"),
    gallery: gallery("kinfolk-retreat25", [
      "Tiba di villa berkabut",
      "Sesi refleksi dan perencanaan",
      "Outbound di pagi hari",
      "Api unggun dan BBQ",
      "Foto bersama sebelum pulang",
    ]),
  },
  {
    id: "movie-night-2025",
    title: "Movie Night & Game Marathon",
    date: "2025-09-13",
    location: "Online — Discord Stage",
    category: "Gaming",
    summary:
      "Nonton bareng dan maraton party game semalaman, tradisi tertua yang tetap kami jaga.",
    story:
      "Tradisi yang dimulai sejak 2023 ini tetap jadi favorit. Satu film pilihan voting, lalu dilanjutkan party game sampai pagi bersama lebih dari 90 anggota.",
    attendees: 92,
    highlights: [
      "Voting film bersama sebelum nobar",
      "Maraton party game sampai subuh",
      "Lebih dari 90 anggota hadir online",
    ],
    coverImage: photo("kinfolk-movie25-cover"),
    gallery: gallery("kinfolk-movie25", [
      "Voting film malam ini",
      "Layar nobar di Discord Stage",
      "Party game sampai subuh",
    ]),
  },
];

/* -------------------------------------------------------------------------- */
/*                               Data Selectors                               */
/* -------------------------------------------------------------------------- */

export const ministers: Member[] = members.filter((member) => member.role === "Minister");

export const boys: Member[] = members.filter((member) => member.group === "boys");

export const girls: Member[] = members.filter((member) => member.group === "girls");

export interface GroupPoster {
  src: string;
  width: number;
  height: number;
  alt: string;
  /** object-position saat poster di-crop ke kartu 3:4 (mis. di Beranda). */
  cardPosition: string;
}

export interface MemberGroupSection {
  id: "ministers" | "boys" | "girls";
  eyebrow: string;
  title: string;
  /** Label singkat untuk tab filter & kartu. */
  label: string;
  description: string;
  poster: GroupPoster;
  members: Member[];
}

/** Tiga kelompok yang ditampilkan di halaman Anggota (urutan = urutan tampil). */
export const memberGroups: MemberGroupSection[] = [
  {
    id: "ministers",
    eyebrow: "The Kinfolk",
    title: "Ministers",
    label: "Ministers",
    description:
      "Mereka yang menjalankan roda KINFOLK setiap hari — merawat, menyambut, dan menjaga keluarga ini tetap hangat.",
    poster: {
      src: "/minister/poster.jpeg",
      width: 932,
      height: 1600,
      alt: "Poster The Kinfolk Ministers",
      cardPosition: "50% 0%",
    },
    members: ministers,
  },
  {
    id: "boys",
    eyebrow: "The Kinfolk",
    title: "Boys",
    label: "Boys",
    description: "Para anggota yang selalu bikin suasana pecah — dari mabar sampai kopdar, mereka paling depan.",
    poster: {
      src: "/memberboys/poster.jpeg",
      width: 1600,
      height: 1580,
      alt: "Poster The Kinfolk Boys",
      cardPosition: "72% 50%",
    },
    members: boys,
  },
  {
    id: "girls",
    eyebrow: "The Kinfolk",
    title: "Girls",
    label: "Girls",
    description: "Para anggota yang membawa warna dan kehangatan di setiap pertemuan keluarga KINFOLK.",
    poster: {
      src: "/membergirl/Poster.jpeg",
      width: 1060,
      height: 1600,
      alt: "Poster The Kinfolk Girls",
      cardPosition: "50% 30%",
    },
    members: girls,
  },
];

/** Label singkat peran/kelompok untuk ditampilkan di kartu. */
export function memberLabel(member: Member): string {
  if (member.role !== "Member") return member.role;
  if (member.group === "boys") return "Boys";
  if (member.group === "girls") return "Girls";
  return "Member";
}

/** Slug URL profil anggota, dari nama: "Reza Adiatama" → "reza-adiatama". */
export function memberSlug(member: Member): string {
  return member.name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Semua anggota yang tampil di website (Ministers → Boys → Girls). */
export const allMembers: Member[] = [...ministers, ...boys, ...girls];

export function getMemberBySlug(slug: string): Member | undefined {
  return allMembers.find((member) => memberSlug(member) === slug);
}

/** Grup tempat anggota berada (untuk tautan balik & warna aksen). */
export function memberGroupOf(member: Member): MemberGroupSection | undefined {
  return memberGroups.find((group) => group.members.includes(member));
}

/** Total anggota KINFOLK (termasuk yang fotonya belum diunggah). */
export const totalMemberCount = 52;

/* -------------------------------------------------------------------------- */
/*                         Halaman Gabung (Cara Bergabung)                    */
/* -------------------------------------------------------------------------- */

export interface JoinStep {
  title: string;
  description: string;
}

export const joinSteps: JoinStep[] = [
  {
    title: "Sapa kami",
    description: "Kirim DM ke Instagram @bykinfolk atau Facebook thekinfolkarea. Ceritakan sedikit tentang dirimu.",
  },
  {
    title: "Kenalan dulu",
    description: "Salah satu Minister akan menyambut dan mengajakmu ikut ngobrol, mabar, atau nongkrong bareng keluarga.",
  },
  {
    title: "Resmi jadi keluarga",
    description: "Setelah saling kenal dan cocok, kamu resmi jadi bagian dari keluarga KINFOLK. Selamat datang di rumah!",
  },
];

/** Pedoman sederhana komunitas. */
export const kinCode: string[] = [
  "Saling menghormati — tidak ada senior atau junior, semua saudara setara.",
  "Sambut anggota baru dengan hangat; kita semua pernah jadi yang baru.",
  "Jaga obrolan tetap asyik: tanpa SARA, tanpa drama, tanpa menjatuhkan.",
  "Hadir dan peduli — kebersamaan lebih penting daripada menang.",
];

export function getActivitiesSortedByDate(): Activity[] {
  return [...activities].sort((a, b) => b.date.localeCompare(a.date));
}

export function getLatestActivities(count: number): Activity[] {
  return getActivitiesSortedByDate().slice(0, count);
}

/* -------------------------------------------------------------------------- */
/*                         Konten Tambahan (dummy)                            */
/* -------------------------------------------------------------------------- */

export interface StorySection {
  eyebrow: string;
  title: string;
  paragraphs: string[];
}

export interface LogoMeaning {
  symbol: "tree" | "key" | "sparkle";
  title: string;
  description: string;
}

export interface Tradition {
  title: string;
  schedule: string;
  description: string;
}

export interface Testimonial {
  quote: string;
  /** Sengaja tanpa nama asli — ganti dengan kutipan & nama anggota yang sudah setuju. */
  author: string;
  detail: string;
}

/** Halaman Sejarah — cerita pembuka. */
export const originStory: StorySection = {
  eyebrow: "Asal Mula",
  title: "Dari Obrolan Larut Malam",
  paragraphs: [
    "Awal 2023, tujuh teman lama yang terpisah kota sepakat membuat satu server kecil. Tujuannya sederhana: punya tempat untuk main game bareng dan bercerita setelah hari yang panjang. Tidak ada rencana membangun komunitas — yang ada hanya kebiasaan saling menyapa setiap malam.",
    "Kebiasaan itu menular. Teman mengajak teman, dan dalam hitungan bulan server yang tadinya sepi berubah menjadi ruang yang ramai oleh tawa, curhat, dan diskusi yang tak ada habisnya. Banyak yang datang karena game, tapi bertahan karena merasa diterima apa adanya.",
    "Dari situ lahir nama KINFOLK — kerabat, keluarga. Bukan keluarga karena darah, melainkan keluarga yang kita pilih sendiri. Nama itu menjadi pengingat bahwa setiap orang yang masuk bukan sekadar anggota, tetapi saudara yang ikut menumbuhkan rumah ini.",
  ],
};

/** Halaman Sejarah — makna simbol pada logo. */
export const logoMeanings: LogoMeaning[] = [
  {
    symbol: "tree",
    title: "Pohon & Akar",
    description:
      "Melambangkan pertumbuhan bersama. Akar yang saling terjalin adalah pertemanan yang menopang — semakin dalam akarnya, semakin kuat pohonnya berdiri.",
  },
  {
    symbol: "key",
    title: "Kunci",
    description:
      "Simbol pintu yang selalu terbuka. Setiap anggota keluarga memegang kuncinya sendiri untuk pulang, kapan pun mereka butuh tempat untuk kembali.",
  },
  {
    symbol: "sparkle",
    title: "Kilau Silver",
    description:
      "Mewakili momen-momen kecil yang membuat kebersamaan berharga — tawa di tengah malam, kemenangan tipis, dan pelukan saat kopdar pertama.",
  },
];

/** Halaman Sejarah — tradisi komunitas. */
export const traditions: Tradition[] = [
  {
    title: "Mabar Jumat Malam",
    schedule: "Setiap Jumat, 20.00 WIB",
    description:
      "Tradisi tertua KINFOLK. Siapa pun boleh bergabung, tidak peduli jago atau pemula — yang penting hadir dan bersenang-senang.",
  },
  {
    title: "Movie Night",
    schedule: "Sebulan sekali",
    description:
      "Film dipilih lewat voting, ditonton bareng di Discord, lalu dibahas panjang lebar sampai larut malam.",
  },
  {
    title: "Kopdar Tahunan",
    schedule: "Setiap ulang tahun komunitas",
    description:
      "Momen yang paling ditunggu: seluruh keluarga dari berbagai kota berkumpul untuk merayakan satu tahun lagi bersama.",
  },
  {
    title: "Pedoman Keluarga",
    schedule: "Berlaku setiap hari",
    description:
      "Pedoman sederhana yang kami pegang: saling menghormati, tidak ada senioritas, dan selalu sambut anggota baru dengan hangat.",
  },
];

/** Halaman Sejarah — kutipan anggota (dummy, tanpa nama asli). */
export const testimonials: Testimonial[] = [
  {
    quote:
      "Awalnya cuma ikut mabar sekali, ternyata keterusan sampai sekarang. Di sini aku nemu teman yang beneran peduli.",
    author: "Anggota dari Bandung",
    detail: "Bergabung sejak 2023",
  },
  {
    quote:
      "Kopdar pertama itu momen yang nggak bakal aku lupa. Orang-orang yang selama ini cuma suara, akhirnya bisa dipeluk langsung.",
    author: "Anggota dari Jakarta",
    detail: "Bergabung sejak 2024",
  },
  {
    quote:
      "KINFOLK itu tempat pulang. Lagi capek atau lagi senang, selalu ada yang mau dengerin.",
    author: "Anggota dari Surabaya",
    detail: "Bergabung sejak 2025",
  },
];

export interface ActivityCategoryInfo {
  description: string;
  frequency: string;
}

/** Halaman Kegiatan — penjelasan tiap jenis kegiatan. */
export const activityCategoryInfo: Record<ActivityCategory, ActivityCategoryInfo> = {
  Gathering: {
    description:
      "Pertemuan besar yang menyatukan keluarga dari berbagai kota — perayaan ulang tahun, retreat, dan acara akbar lainnya.",
    frequency: "2–3 kali setahun",
  },
  Meetup: {
    description:
      "Kopdar santai skala kecil yang digagas tiap chapter kota. Ngopi, kulineran, board game, atau sekadar jalan sore.",
    frequency: "Hampir setiap bulan",
  },
  Gaming: {
    description:
      "Kegiatan online mulai dari mabar rutin, movie night, turnamen internal, liga musiman, hingga charity stream.",
    frequency: "Setiap minggu",
  },
};

export interface UpcomingEvent {
  id: string;
  title: string;
  /** Tanggal dalam format ISO (YYYY-MM-DD). */
  date: string;
  location: string;
  category: ActivityCategory;
  description: string;
}

/** Halaman Kegiatan — agenda mendatang (dummy). */
export const upcomingEvents: UpcomingEvent[] = [
  {
    id: "year-end-2026",
    title: "KINFOLK Year-End Party 2026",
    date: "2026-12-20",
    location: "Jakarta Selatan",
    category: "Gathering",
    description:
      "Menutup tahun bersama: tukar kado, rekap momen setahun, dan pengumuman program 2027.",
  },
  {
    id: "league-s5",
    title: "KINFOLK League Season 5 — Kick-off",
    date: "2027-01-17",
    location: "Online — Discord",
    category: "Gaming",
    description:
      "Pendaftaran tim dibuka mulai awal Januari. Musim baru, format baru, dan hadiah yang lebih seru.",
  },
  {
    id: "meetup-jogja-2027",
    title: "Kopdar Perdana Chapter Yogyakarta",
    date: "2027-02-14",
    location: "Yogyakarta",
    category: "Meetup",
    description:
      "Meetup pertama chapter Jogja: jalan-jalan sore, angkringan, dan kenalan dengan saudara baru.",
  },
];

export interface FaqItem {
  question: string;
  answer: string;
}

/** Halaman Kegiatan — pertanyaan yang sering diajukan (dummy). */
export const activityFaqs: FaqItem[] = [
  {
    question: "Bagaimana cara ikut kegiatan KINFOLK?",
    answer:
      "Pantau pengumuman di Instagram dan Facebook KINFOLK. Setiap kegiatan punya formulir pendaftaran atau thread khusus yang dibagikan beberapa minggu sebelumnya.",
  },
  {
    question: "Apakah harus jadi anggota dulu untuk ikut?",
    answer:
      "Untuk kegiatan online seperti mabar dan movie night, siapa pun boleh mencoba ikut. Untuk gathering dan kopdar, kami utamakan anggota dan tamu yang diajak oleh anggota.",
  },
  {
    question: "Apakah ada biaya?",
    answer:
      "Kegiatan online selalu gratis. Untuk gathering atau meetup biasanya ada iuran patungan untuk tempat dan konsumsi, yang dijelaskan secara transparan sebelum acara.",
  },
  {
    question: "Saya belum kenal siapa-siapa, boleh datang sendiri?",
    answer:
      "Tentu! Tim Ministers selalu siap menyambut dan mengenalkan kamu ke anggota lain. Hampir semua dari kami juga dulu datang sendirian.",
  },
];


/* -------------------------------------------------------------------------- */
/*                                   Musik                                    */
/* -------------------------------------------------------------------------- */

export interface SoundtrackTrack {
  /** ID video YouTube (youtube.com/watch?v=<videoId>). */
  videoId: string;
  title: string;
  artist: string;
}

/**
 * Daftar lagu playlist (disalin dari YouTube lewat `node scripts/sync-soundtrack.mjs`).
 * Website mengacak urutannya setiap kali dibuka. Judul/artis boleh dirapikan manual
 * di soundtrack-tracks.json.
 */
export const soundtrackTracks: SoundtrackTrack[] = soundtrackTracksJson;

export interface SoundtrackPlaylist {
  /** ID dari URL playlist: youtube.com/playlist?list=<id> */
  id: string;
  title: string;
  /** Judul pendek untuk mini player. */
  shortTitle: string;
  url: string;
  /** Gambar cover (thumbnail YouTube). */
  cover: string;
  description: string;
}

/**
 * Soundtrack website — diputar lewat pemutar resmi YouTube, lagu penuh untuk
 * semua pengunjung tanpa login. Untuk mengganti playlist, ubah `id`, `url`,
 * `title`, `cover`, lalu jalankan `node scripts/sync-soundtrack.mjs` (perbarui
 * juga PLAYLIST_ID di script tersebut).
 */
export const soundtrack: SoundtrackPlaylist = {
  id: "PLVFF0x2OUF9phylfQhB2VfpQTVkU8TjBn",
  title: "Lagu Ayodance",
  shortTitle: "Lagu Ayodance",
  url: "https://www.youtube.com/playlist?list=PLVFF0x2OUF9phylfQhB2VfpQTVkU8TjBn",
  cover: "https://i.ytimg.com/vi/yd2hNvw9v4E/hqdefault.jpg",
  description:
    "Lagu-lagu yang dulu menemani malam-malam dance battle di warnet — sekarang jadi soundtrack setiap kali keluarga berkumpul. Putar, dan biarkan nostalgianya bicara.",
};
