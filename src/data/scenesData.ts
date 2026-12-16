export type SceneVisualType =
  | "date-map-arc"
  | "hero-cutout-right"
  | "photo-stamp"
  | "quote-card"
  | "why-question-card"
  | "player-spotlight"
  | "duo-assist-card"
  | "stat-bars-race"
  | "tactical-radar"
  | "checklist-bars"
  | "ucl-results-timeline"
  | "closing-poll"
  | "outro-brand";

export interface SceneItem {
  id: number;
  paragraphIndex: number;
  startTime: number;
  kicker: string;
  title: string;
  subtitle: string;
  visualType: SceneVisualType;
  playerName?: string;
  photoUrl?: string;
  secondaryPlayerName?: string;
  secondaryPhotoUrl?: string;
  backdropUrl?: string;
  stampText?: string;
  watermarkText?: string;
  quoteSource?: string;
  isCutout?: boolean;
  isFullBody?: boolean;
}

export interface SegmentTiming {
  paragraphIndex: number;
  startTime: number;
  endTime: number;
  duration: number;
}

export const DOCUMENTARY_TOPIC =
  "Dokumenter Review Performa FC Bayern München Akhir 2026: Tren Menurun & Badai Cedera";

export const DEFAULT_STYLE_PROMPT =
  "Bacakan naskah dokumenter sepak bola FC Bayern München akhir 2026 dengan gaya narator dokumenter sepak bola modern berbahasa Indonesia yang hangat, berwibawa, tenang, mengalir alami seperti bercerita, beri jeda natural di tanda elipsis (...), tidak terburu-buru dan tidak kaku seperti robot.";

export const DEFAULT_PARAGRAPHS: string[] = [
  "Tiga kekalahan menyakitkan dalam tiga pekan... dan gawang Bayern kebobolan delapan gol hanya dalam dua laga terakhir. Dari tim yang tak tersentuh di awal musim... Die Roten kini terperosok ke peringkat empat Bundesliga dengan 26 poin.",
  "Padahal, pasukan Vincent Kompany sempat tampil meyakinkan pada awal November... menaklukkan Atlético Madrid dua nol di Liga Champions, bahkan menghajar Hertha Berlin enam satu di DFB-Pokal. Namun memasuki Desember, intensitas mereka merosot tajam.",
  "Pangkal masalahnya ada di ruang perawatan yang penuh sesak. Mesin gol utama Harry Kane absen panjang usai operasi ligamen pergelangan kaki... sementara kapten Manuel Neuer juga menepi pascaoperasi kaki.",
  "Badai cedera terus menjalar ke lini tengah dan sektor kreatif. Jamal Musiala absen berminggu-minggu akibat cedera otot... Konrad Laimer menepi sekitar tiga bulan... sementara Michael Olise dan Ismaël Saibari berjuang memulihkan cedera kaki.",
  "Di lini belakang, Kompany nyaris kehabisan pilihan. Kiper muda Jonas Urbig mengalami cedera kepala, kondisi Dayot Upamecano masih diragukan karena lututnya... sehingga Kim Min-jae dan Aleksandar Pavlović harus memikul beban berat.",
  "Dampaknya langsung terasa di semua kompetisi. Usai kalah dua satu di markas Lille dan menang tipis satu nol atas Paderborn... Bayern tumbang tiga lima dari Slavia Prague di Allianz Arena, lalu ditekuk Hoffenheim tiga satu.",
  "Kini tumpuan Kompany bertumpu pada Joshua Kimmich dan Luis Díaz, dibantu Serge Gnabry serta Alphonso Davies yang baru pulih dari cedera, plus talenta muda Lennart Karl jelang laga terakhir kontra Werder Bremen.",
  "Peringkat empat klasemen, pertahanan rapuh, dan skuad yang digerogoti cedera. Menurutmu, apakah penurunan Bayern ini murni karena badai cedera... atau taktik berisiko tinggi Kompany yang mulai terbaca lawan?",
];

export const VOICE_OPTIONS = [
  { id: "Fenrir", label: "Fenrir — Deep Documentary Narrator (Upload Aktif)", desc: "Tegas, berwibawa, tempo santai dokumenter alami" },
  { id: "Charon", label: "Charon — Warm Documentary Baritone", desc: "Baritone hangat dan mengalir mantap" },
  { id: "Puck", label: "Puck — Lively & Conversational", desc: "Tempo lebih hidup dan dinamis" },
  { id: "Kore", label: "Kore — Crisp Editorial", desc: "Artikulatif dan jernih" },
  { id: "Zephyr", label: "Zephyr — Warm Storyteller", desc: "Hangat dan mengalir santai" },
] as const;

export const BUNDLED_AUDIO_URL = "/assets/aistudio/bayern-voiceover-fenrir_2f27c67c.wav";
export const BUNDLED_BGM_URL = "/assets/audio/documentary-bgm.wav";
export const BUNDLED_AUDIO_DURATION = 115.84;

export const BUNDLED_SEGMENT_TIMINGS: SegmentTiming[] = [
  { paragraphIndex: 0, startTime: 0.0, endTime: 17.2, duration: 17.2 },
  { paragraphIndex: 1, startTime: 17.2, endTime: 34.25, duration: 17.05 },
  { paragraphIndex: 2, startTime: 34.25, endTime: 47.75, duration: 13.5 },
  { paragraphIndex: 3, startTime: 47.75, endTime: 62.45, duration: 14.7 },
  { paragraphIndex: 4, startTime: 62.45, endTime: 77.15, duration: 14.7 },
  { paragraphIndex: 5, startTime: 77.15, endTime: 90.7, duration: 13.55 },
  { paragraphIndex: 6, startTime: 90.7, endTime: 103.05, duration: 12.35 },
  { paragraphIndex: 7, startTime: 103.05, endTime: 115.84, duration: 12.79 },
];

export const PLAYER_PHOTO_MAP: Record<string, string> = {
  "Harry Kane": "/assets/players/bayern_harry_kane_cutout.png",
  "Vincent Kompany": "/assets/players/bayern_vincent_kompany_cutout.png",
  "Vincent Kompany (Close)": "/assets/players/bayern_vincent_kompany_close_cutout.png",
  "Manuel Neuer": "/assets/players/bayern_manuel_neuer_cutout.png",
  "Jamal Musiala": "/assets/players/bayern_jamal_musiala_cutout.png",
  "Konrad Laimer": "/assets/players/bayern_konrad_laimer_cutout.png",
  "Michael Olise": "/assets/players/bayern_michael_olise_cutout.png",
  "Jonas Urbig": "/assets/players/bayern_jonas_urbig_cutout.png",
  "Dayot Upamecano": "/assets/players/bayern_dayot_upamecano_red_cutout.png",
  "Kim Min-jae": "/assets/players/bayern_kim_min_jae_cutout.png",
  "Aleksandar Pavlović": "/assets/players/bayern_aleksandar_pavlovic_cutout.png",
  "Joshua Kimmich": "/assets/players/bayern_joshua_kimmich_cutout.png",
  "Luis Díaz": "/assets/players/bayern_luis_diaz_cutout.png",
  "Serge Gnabry": "/assets/players/bayern_serge_gnabry_cutout.png",
  "Alphonso Davies": "/assets/players/bayern_alphonso_davies_cutout.png",
  "Logo FC Bayern": "/assets/players/fc_bayern_crest.png",
  "Logo Bundesliga": "/assets/players/bundesliga_logo.png",
  "Allianz Arena": "/assets/players/allianz_arena.jpg",
  "Ruang Ganti Allianz": "/assets/players/allianz_locker.jpg",
};

export const INITIAL_SCENES: SceneItem[] = [
  // Bagian 0 — Hook krisis performa & peringkat #4 Bundesliga
  {
    id: 1,
    paragraphIndex: 0,
    startTime: 0.0,
    kicker: "REVIEW AKHIR 2026 · SEMUA KOMPETISI",
    title: "8 GOL BOBOL. 2 LAGA.",
    subtitle: "Tiga kekalahan menyakitkan dalam tiga pekan... dan gawang Bayern kebobolan delapan gol hanya dalam dua laga terakhir.",
    visualType: "hero-cutout-right",
    playerName: "Harry Kane",
    photoUrl: "/assets/players/bayern_harry_kane_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    watermarkText: "08",
    stampText: "KRISIS!",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 2,
    paragraphIndex: 0,
    startTime: 8.6,
    kicker: "KLASEMEN BUNDESLIGA · DESEMBER 2026",
    title: "TREN MENURUN DIE ROTEN",
    subtitle: "Dari tim yang tak tersentuh di awal musim... Die Roten kini terperosok ke peringkat empat Bundesliga",
    visualType: "ucl-results-timeline",
    playerName: "Logo FC Bayern",
    photoUrl: "/assets/players/fc_bayern_crest.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    watermarkText: "#4",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 3,
    paragraphIndex: 0,
    startTime: 11.1,
    kicker: "PEKAN KE-13 · BUNDESLIGA 2026/27",
    title: "TERPEROSOK KE POSISI #4",
    subtitle: "dengan 26 poin di papan klasemen sementara.",
    visualType: "stat-bars-race",
    playerName: "Vincent Kompany",
    photoUrl: "/assets/players/bayern_vincent_kompany_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    stampText: "26 POIN #4",
    isCutout: true,
    isFullBody: true,
  },

  // Bagian 1 — Awal kuat November sebelum merosot di Desember
  {
    id: 4,
    paragraphIndex: 1,
    startTime: 17.2,
    kicker: "PELATIH KEPALA · FC BAYERN MÜNCHEN",
    title: "UJIAN BERAT VINCENT KOMPANY",
    subtitle: "Padahal, pasukan Vincent Kompany sempat tampil meyakinkan pada awal November...",
    visualType: "hero-cutout-right",
    playerName: "Vincent Kompany",
    photoUrl: "/assets/players/bayern_vincent_kompany_close_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    watermarkText: "2026",
    stampText: "KOMPANY",
    isCutout: true,
    isFullBody: false,
  },
  {
    id: 5,
    paragraphIndex: 1,
    startTime: 22.0,
    kicker: "NOV – DES 2026 · LIGA CHAMPIONS & DFB-POKAL",
    title: "DARI MADRID KE KRISIS DESEMBER",
    subtitle: "menaklukkan Atlético Madrid dua nol di Liga Champions, bahkan menghajar Hertha Berlin enam satu di DFB-Pokal.",
    visualType: "date-map-arc",
    playerName: "Allianz Arena",
    photoUrl: "/assets/players/allianz_arena.jpg",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    watermarkText: "2026/27",
  },
  {
    id: 6,
    paragraphIndex: 1,
    startTime: 29.2,
    kicker: "PENURUNAN PERFORMA · DESEMBER 2026",
    title: "INTENSITAS BAYERN MEROSOT TAJAM",
    subtitle: "Namun memasuki Desember, intensitas mereka merosot tajam.",
    visualType: "quote-card",
    playerName: "Vincent Kompany",
    photoUrl: "/assets/players/bayern_vincent_kompany_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    quoteSource: "ANALISIS TAKTIK · DESEMBER 2026",
    isCutout: true,
    isFullBody: true,
  },

  // Bagian 2 — Ruang perawatan penuh: Harry Kane & Manuel Neuer
  {
    id: 7,
    paragraphIndex: 2,
    startTime: 34.25,
    kicker: "AKAR MASALAH · BADAI CEDERA",
    title: "RUANG PERAWATAN PENUH SESAK",
    subtitle: "Pangkal masalahnya ada di ruang perawatan yang penuh sesak.",
    visualType: "photo-stamp",
    playerName: "Harry Kane",
    photoUrl: "/assets/players/bayern_harry_kane_cutout.png",
    backdropUrl: "/assets/players/allianz_locker.jpg",
    stampText: "BADAI CEDERA",
    quoteSource: "SÄBENER STRASSE · MÜNCHEN",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 8,
    paragraphIndex: 2,
    startTime: 37.95,
    kicker: "PENYERANG UTAMA · OPERASI ANKLE",
    title: "HARRY KANE ABSEN PANJANG",
    subtitle: "Mesin gol utama Harry Kane absen panjang usai operasi ligamen pergelangan kaki...",
    visualType: "player-spotlight",
    playerName: "Harry Kane",
    photoUrl: "/assets/players/bayern_harry_kane_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    watermarkText: "09",
    stampText: "ABSEN LAMA",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 9,
    paragraphIndex: 2,
    startTime: 42.35,
    kicker: "KAPTEN & KIPER UTAMA · OPERASI KAKI",
    title: "MANUEL NEUER IKUT MENEPI",
    subtitle: "sementara kapten Manuel Neuer juga menepi pascaoperasi kaki.",
    visualType: "player-spotlight",
    playerName: "Manuel Neuer",
    photoUrl: "/assets/players/bayern_manuel_neuer_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    watermarkText: "01",
    stampText: "CEDERA KAKI",
    isCutout: true,
    isFullBody: true,
  },

  // Bagian 3 — Lini tengah & sayap kreatif: Musiala, Laimer, Olise & Saibari
  {
    id: 10,
    paragraphIndex: 3,
    startTime: 47.75,
    kicker: "SEKTOR KREATIF & GELANDANG · DAFTAR CEDERA",
    title: "MOTOR KREATIF IKUT TUMBANG",
    subtitle: "Badai cedera terus menjalar ke lini tengah dan sektor kreatif. Jamal Musiala absen berminggu-minggu akibat cedera otot...",
    visualType: "checklist-bars",
    playerName: "Jamal Musiala",
    photoUrl: "/assets/players/bayern_jamal_musiala_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 11,
    paragraphIndex: 3,
    startTime: 55.0,
    kicker: "GELANDANG BERTENAGA · OPERASI ANKLE",
    title: "KONRAD LAIMER ABSEN 3 BULAN",
    subtitle: "Konrad Laimer menepi sekitar tiga bulan...",
    visualType: "player-spotlight",
    playerName: "Konrad Laimer",
    photoUrl: "/assets/players/bayern_konrad_laimer_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    watermarkText: "27",
    stampText: "3 BULAN OUT",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 12,
    paragraphIndex: 3,
    startTime: 57.6,
    kicker: "SEKTOR SAYAP · KENDALA KEBUGARAN",
    title: "OLISE & SAIBARI CEDERA KAKI",
    subtitle: "sementara Michael Olise dan Ismaël Saibari berjuang memulihkan cedera kaki.",
    visualType: "player-spotlight",
    playerName: "Michael Olise",
    photoUrl: "/assets/players/bayern_michael_olise_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    watermarkText: "17",
    stampText: "TAK FIT 100%",
    isCutout: true,
    isFullBody: true,
  },

  // Bagian 4 — Lini belakang & kiper darurat: Urbig, Upamecano, Kim Min-jae & Pavlović
  {
    id: 13,
    paragraphIndex: 4,
    startTime: 62.45,
    kicker: "POS KIPER DARURAT · CEDERA KEPALA",
    title: "JONAS URBIG CEDERA KEPALA",
    subtitle: "Di lini belakang, Kompany nyaris kehabisan pilihan. Kiper muda Jonas Urbig mengalami cedera kepala,",
    visualType: "duo-assist-card",
    playerName: "Jonas Urbig",
    photoUrl: "/assets/players/bayern_jonas_urbig_cutout.png",
    secondaryPlayerName: "Manuel Neuer",
    secondaryPhotoUrl: "/assets/players/bayern_manuel_neuer_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    stampText: "KRISIS KIPER",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 14,
    paragraphIndex: 4,
    startTime: 68.95,
    kicker: "JANTUNG PERTAHANAN · MASALAH LUTUT",
    title: "UPAMECANO MASIH DIRAGUKAN",
    subtitle: "kondisi Dayot Upamecano masih diragukan karena lututnya...",
    visualType: "player-spotlight",
    playerName: "Dayot Upamecano",
    photoUrl: "/assets/players/bayern_dayot_upamecano_red_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    watermarkText: "02",
    stampText: "CEDERA LUTUT",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 15,
    paragraphIndex: 4,
    startTime: 72.5,
    kicker: "ROTASI TIPIS · KELELAHAN SKUAD",
    title: "BEBAN BERAT KIM & PAVLOVIĆ",
    subtitle: "sehingga Kim Min-jae dan Aleksandar Pavlović harus memikul beban berat.",
    visualType: "duo-assist-card",
    playerName: "Kim Min-jae",
    photoUrl: "/assets/players/bayern_kim_min_jae_cutout.png",
    secondaryPlayerName: "Aleksandar Pavlović",
    secondaryPhotoUrl: "/assets/players/bayern_aleksandar_pavlovic_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    stampText: "OVERLOAD",
    isCutout: true,
    isFullBody: false,
  },

  // Bagian 5 — Hasil buruk semua kompetisi Nov-Des 2026
  {
    id: 16,
    paragraphIndex: 5,
    startTime: 77.15,
    kicker: "KELEMAHAN TRANSISI · SEMUA KOMPETISI",
    title: "CELAH GARIS TINGGI KOMPANY",
    subtitle: "Dampaknya langsung terasa di semua kompetisi.",
    visualType: "tactical-radar",
    playerName: "Dayot Upamecano",
    photoUrl: "/assets/players/bayern_dayot_upamecano_red_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 17,
    paragraphIndex: 5,
    startTime: 80.65,
    kicker: "HASIL LIMA LAGA · NOV–DES 2026",
    title: "DAMPAKNYA DI LIMA LAGA TERAKHIR",
    subtitle: "Usai kalah dua satu di markas Lille dan menang tipis satu nol atas Paderborn...",
    visualType: "ucl-results-timeline",
    playerName: "Logo FC Bayern",
    photoUrl: "/assets/players/fc_bayern_crest.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    watermarkText: "3K",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 18,
    paragraphIndex: 5,
    startTime: 84.4,
    kicker: "LIGA CHAMPIONS · ALLIANZ ARENA",
    title: "DIPERMALUKAN SLAVIA PRAGUE 3-5",
    subtitle: "Bayern tumbang tiga lima dari Slavia Prague di Allianz Arena,",
    visualType: "photo-stamp",
    playerName: "Aleksandar Pavlović",
    photoUrl: "/assets/players/bayern_aleksandar_pavlovic_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    stampText: "KALAH 3-5",
    quoteSource: "ALLIANZ ARENA · UEFA CHAMPIONS LEAGUE",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 19,
    paragraphIndex: 5,
    startTime: 87.65,
    kicker: "RAPUHNYA KEBOBOLAN · 2 LAGA TERAKHIR",
    title: "8 GOL BERSARANG DI GAWANG BAYERN",
    subtitle: "lalu ditekuk Hoffenheim tiga satu.",
    visualType: "stat-bars-race",
    playerName: "Aleksandar Pavlović",
    photoUrl: "/assets/players/bayern_aleksandar_pavlovic_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    stampText: "BOBOL 8 GOL",
    isCutout: true,
    isFullBody: true,
  },

  // Bagian 6 — Tumpuan tersisa sebelum jeda musim dingin
  {
    id: 20,
    paragraphIndex: 6,
    startTime: 90.7,
    kicker: "TUMPUAN SKUAD TERSISA · KIMMICH & DÍAZ",
    title: "KIMMICH & LUIS DÍAZ JADI MOTOR",
    subtitle: "Kini tumpuan Kompany bertumpu pada Joshua Kimmich dan Luis Díaz,",
    visualType: "duo-assist-card",
    playerName: "Joshua Kimmich",
    photoUrl: "/assets/players/bayern_joshua_kimmich_cutout.png",
    secondaryPlayerName: "Luis Díaz",
    secondaryPhotoUrl: "/assets/players/bayern_luis_diaz_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    stampText: "ANDALAN!",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 21,
    paragraphIndex: 6,
    startTime: 94.3,
    kicker: "KEMBALINYA PEMAIN KUNCI · GNABRY & DAVIES",
    title: "GNABRY & DAVIES BARU PULIH",
    subtitle: "dibantu Serge Gnabry serta Alphonso Davies yang baru pulih dari cedera,",
    visualType: "duo-assist-card",
    playerName: "Serge Gnabry",
    photoUrl: "/assets/players/bayern_serge_gnabry_cutout.png",
    secondaryPlayerName: "Alphonso Davies",
    secondaryPhotoUrl: "/assets/players/bayern_alphonso_davies_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    stampText: "BARU PULIH",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 22,
    paragraphIndex: 6,
    startTime: 98.25,
    kicker: "UJIAN TERAKHIR 2026 · VS WERDER BREMEN",
    title: "LENNART KARL & MISI BREMEN",
    subtitle: "plus talenta muda Lennart Karl jelang laga terakhir kontra Werder Bremen.",
    visualType: "photo-stamp",
    playerName: "Logo FC Bayern",
    photoUrl: "/assets/players/fc_bayern_crest.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    stampText: "PENENTUAN",
    quoteSource: "BUNDESLIGA · KONTRA WERDER BREMEN",
    isCutout: true,
    isFullBody: true,
  },

  // Bagian 7 — Penutup & Poll Penonton
  {
    id: 23,
    paragraphIndex: 7,
    startTime: 103.05,
    kicker: "POTRET KRITIS · DESEMBER 2026",
    title: "POSISI #4 & BADAI CEDERA",
    subtitle: "Peringkat empat klasemen, pertahanan rapuh, dan skuad yang digerogoti cedera.",
    visualType: "stat-bars-race",
    playerName: "Joshua Kimmich",
    photoUrl: "/assets/players/bayern_joshua_kimmich_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    stampText: "EVALUASI!",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 24,
    paragraphIndex: 7,
    startTime: 108.3,
    kicker: "TULIS PENDAPATMU · BADAI CEDERA VS TAKTIK",
    title: "CEDERA ATAU TAKTIK KOMPANY?",
    subtitle: "Menurutmu, apakah penurunan Bayern ini murni karena badai cedera...",
    visualType: "closing-poll",
    playerName: "Vincent Kompany",
    photoUrl: "/assets/players/bayern_vincent_kompany_cutout.png",
    secondaryPlayerName: "Harry Kane",
    secondaryPhotoUrl: "/assets/players/bayern_harry_kane_cutout.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    isCutout: true,
    isFullBody: true,
  },
  {
    id: 25,
    paragraphIndex: 7,
    startTime: 112.55,
    kicker: "FC BAYERN MÜNCHEN · REVIEW 2026",
    title: "TAKTIK BERISIKO TERBACA LAWAN?",
    subtitle: "atau taktik berisiko tinggi Kompany yang mulai terbaca lawan?",
    visualType: "outro-brand",
    playerName: "Logo Bundesliga",
    photoUrl: "/assets/players/bundesliga_logo.png",
    secondaryPlayerName: "Logo FC Bayern",
    secondaryPhotoUrl: "/assets/players/fc_bayern_crest.png",
    backdropUrl: "/assets/players/allianz_arena.jpg",
    isCutout: true,
    isFullBody: true,
  },
];

export const DEFAULT_TOTAL_DURATION = 115.84;

/**
 * Proportionally aligns all scenes to exact spoken paragraph timings from TTS.
 */
export function syncScenesToParagraphTimings(
  scenes: SceneItem[],
  timings: SegmentTiming[]
): { syncedScenes: SceneItem[]; totalDuration: number } {
  if (!timings.length) {
    return { syncedScenes: scenes, totalDuration: DEFAULT_TOTAL_DURATION };
  }

  const timingMap = new Map<number, SegmentTiming>();
  for (const t of timings) {
    timingMap.set(t.paragraphIndex, t);
  }

  const grouped = new Map<number, SceneItem[]>();
  for (const s of scenes) {
    const arr = grouped.get(s.paragraphIndex) ?? [];
    arr.push(s);
    grouped.set(s.paragraphIndex, arr);
  }

  const updated = scenes.map((s) => ({ ...s }));
  for (const [pIdx, group] of grouped.entries()) {
    const seg = timingMap.get(pIdx);
    if (!seg) continue;

    const weights = group.map((item) => Math.max(12, item.subtitle.trim().length));
    const totalWeight = weights.reduce((a, b) => a + b, 0);

    let cursor = seg.startTime;
    group.forEach((item, idx) => {
      const target = updated.find((u) => u.id === item.id);
      if (target) {
        target.startTime = Number(cursor.toFixed(2));
      }
      cursor += (weights[idx] / totalWeight) * seg.duration;
    });
  }

  for (let i = 1; i < updated.length; i++) {
    if (updated[i].startTime <= updated[i - 1].startTime) {
      updated[i].startTime = Number((updated[i - 1].startTime + 0.5).toFixed(2));
    }
  }

  const totalDuration = timings[timings.length - 1].endTime;
  return { syncedScenes: updated, totalDuration };
}

/**
 * Scales all scenes to a preset duration (90s, 60s, etc.).
 */
export function scaleScenesToDuration(
  scenes: SceneItem[],
  targetDuration: number
): SceneItem[] {
  const baseTotal = DEFAULT_TOTAL_DURATION;
  const ratio = targetDuration / baseTotal;
  return scenes.map((s, idx) => {
    const baseScene = INITIAL_SCENES[idx] ?? s;
    return {
      ...s,
      startTime: Number((baseScene.startTime * ratio).toFixed(2)),
    };
  });
}

export function getActiveSceneAtTime(
  scenes: SceneItem[],
  timeSec: number
): { scene: SceneItem; index: number; localTime: number; sceneDuration: number } {
  let activeIdx = 0;
  for (let i = 0; i < scenes.length; i++) {
    if (timeSec >= scenes[i].startTime) {
      activeIdx = i;
    } else {
      break;
    }
  }
  const scene = scenes[activeIdx] ?? scenes[0];
  const nextStart = activeIdx < scenes.length - 1 ? scenes[activeIdx + 1].startTime : timeSec + 4;
  const sceneDuration = Math.max(0.5, nextStart - scene.startTime);
  const localTime = Math.max(0, timeSec - scene.startTime);
  return { scene, index: activeIdx, localTime, sceneDuration };
}
