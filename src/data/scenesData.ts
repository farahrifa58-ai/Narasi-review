export type SceneVisualType =
  | "mu-shock-graph"
  | "tactical-notes"
  | "match-spotlight"
  | "why-lost-triad"
  | "palace-high-press"
  | "weakness-radar"
  | "midfield-turnover"
  | "palace-counter-arrows"
  | "reason-one-finishing"
  | "possession-trap"
  | "rushed-shot-wide"
  | "crowded-box-save"
  | "reason-two-transition"
  | "wingback-overlap"
  | "open-flank-hazard"
  | "fast-break-duel"
  | "reason-three-tempo"
  | "low-block-wall"
  | "sideways-passing"
  | "blocked-penetration"
  | "not-the-end-dawn"
  | "alarm-composure"
  | "compact-back-four"
  | "fan-poll-backdrop"
  | "three-factors-choice";

export interface SceneItem {
  id: number;
  paragraphIndex: number;
  startTime: number;
  kicker: string;
  title: string;
  subtitle: string;
  visualType: SceneVisualType;
}

export interface SegmentTiming {
  paragraphIndex: number;
  startTime: number;
  endTime: number;
  duration: number;
}

export const DEFAULT_STYLE_PROMPT =
  "Bacakan dengan gaya narator konten video pendek sepak bola berbahasa Indonesia yang mengalir, ekspresif, tegas, dan natural seperti sedang ngobrol santai dengan sesama pecinta bola. Pertahankan tempo hidup sekitar 90 detik, beri jeda singkat di setiap elipsis (...), tekankan kata penting secara wajar, tarik napas alami antarkalimat, dan hindari nada datar atau kaku seperti robot.";

export const DEFAULT_PARAGRAPHS: string[] = [
  "Manchester United kembali menelan pil pahit saat menghadapi Crystal Palace... dan jujur saja, kekalahan ini meninggalkan banyak catatan penting. Mari kita bedah review pertandingannya... sekaligus cari tahu kenapa United bisa kalah.",
  "Dari awal laga, Crystal Palace tampil sangat disiplin dan berani menekan. Mereka tahu betul titik lemah United... jadi setiap kali United kehilangan bola di area tengah atau sayap, transisi balik Palace langsung berbahaya dan terarah.",
  "Alasan pertama kenapa United kalah adalah efektivitas serangan. Penguasaan bola atau percobaan tembakan saja tidak cukup... kalau penyelesaian akhir masih terburu-buru dan kurang tajam saat masuk ke kotak penalti lawan.",
  "Alasan kedua, celah di transisi bertahan dan koordinasi lini belakang. Ketika bek sayap ikut naik membantu serangan... ruang di belakang sering kali terbuka dan dimanfaatkan serangan balik cepat Crystal Palace.",
  "Alasan ketiga, tempo permainan yang mudah terbaca. Saat buntu membongkar blok rendah lawan, aliran bola sering melambat dan terlalu banyak umpan menyamping yang gagal memecah pertahanan.",
  "Kekalahan ini bukan akhir segalanya... tapi jelas jadi alarm keras bahwa konsistensi, ketenangan di momen krusial, dan kedisiplinan bertahan harus segera dibenahi.",
  "Kalau menurutmu, faktor terbesar kekalahan Manchester United semalam ada di mana... penyelesaian akhir, transisi bertahan, atau taktik?",
];

export const VOICE_OPTIONS = [
  { id: "Puck", label: "Puck — Lively & Conversational", desc: "Energetik, santai, cocok untuk video review singkat" },
  { id: "Fenrir", label: "Fenrir — Expressive & Firm", desc: "Tegas, bertenaga, dramatis di momen analisis" },
  { id: "Charon", label: "Charon — Deep Analyst", desc: "Berat, berwibawa, cocok untuk bedah taktik" },
  { id: "Kore", label: "Kore — Crisp Storyteller", desc: "Jernih, artikulatif, tempo stabil" },
  { id: "Zephyr", label: "Zephyr — Warm & Smooth", desc: "Hangat, mengalir alami seperti obrolan" },
] as const;

export const INITIAL_SCENES: SceneItem[] = [
  // Paragraph 0 (Intro: 4 scenes)
  {
    id: 1,
    paragraphIndex: 0,
    startTime: 0.0,
    kicker: "PEMBUKA:",
    title: "PIL PAHIT KEKALAHAN!",
    subtitle: "Manchester United kembali menelan pil pahit saat menghadapi Crystal Palace...",
    visualType: "mu-shock-graph",
  },
  {
    id: 2,
    paragraphIndex: 0,
    startTime: 4.0,
    kicker: "CATATAN LAGA:",
    title: "BANYAK PR PENTING!",
    subtitle: "...dan jujur saja, kekalahan ini meninggalkan banyak catatan penting.",
    visualType: "tactical-notes",
  },
  {
    id: 3,
    paragraphIndex: 0,
    startTime: 7.8,
    kicker: "BEDAH LAGA:",
    title: "REVIEW PERTANDINGAN!",
    subtitle: "Mari kita bedah review pertandingannya...",
    visualType: "match-spotlight",
  },
  {
    id: 4,
    paragraphIndex: 0,
    startTime: 10.8,
    kicker: "FOKUS UTAMA:",
    title: "KENAPA UNITED KALAH?",
    subtitle: "...sekaligus cari tahu kenapa United bisa kalah.",
    visualType: "why-lost-triad",
  },

  // Paragraph 1 (Palace pressing & turnovers: 4 scenes)
  {
    id: 5,
    paragraphIndex: 1,
    startTime: 13.8,
    kicker: "AWAL LAGA:",
    title: "PALACE TAMPIL DISIPLIN!",
    subtitle: "Dari awal laga, Crystal Palace tampil sangat disiplin dan berani menekan.",
    visualType: "palace-high-press",
  },
  {
    id: 6,
    paragraphIndex: 1,
    startTime: 17.6,
    kicker: "TAKTIK LAWAN:",
    title: "BACA TITIK LEMAH MU!",
    subtitle: "Mereka tahu betul titik lemah United...",
    visualType: "weakness-radar",
  },
  {
    id: 7,
    paragraphIndex: 1,
    startTime: 20.8,
    kicker: "HILANG BOLA:",
    title: "TERJEBAK DI TENGAH & SAYAP!",
    subtitle: "...jadi setiap kali United kehilangan bola di area tengah atau sayap,",
    visualType: "midfield-turnover",
  },
  {
    id: 8,
    paragraphIndex: 1,
    startTime: 24.6,
    kicker: "TRANSISI BALIK:",
    title: "PALACE LANGSUNG BERBAHAYA!",
    subtitle: "transisi balik Palace langsung berbahaya dan terarah.",
    visualType: "palace-counter-arrows",
  },

  // Paragraph 2 (Alasan 1 - Efektivitas serangan: 4 scenes)
  {
    id: 9,
    paragraphIndex: 2,
    startTime: 28.2,
    kicker: "ALASAN PERTAMA:",
    title: "EFEKTIVITAS SERANGAN!",
    subtitle: "Alasan pertama kenapa United kalah adalah efektivitas serangan.",
    visualType: "reason-one-finishing",
  },
  {
    id: 10,
    paragraphIndex: 2,
    startTime: 32.0,
    kicker: "STATISTIK SEMU:",
    title: "DOMINASI BOLA TAK CUKUP!",
    subtitle: "Penguasaan bola atau percobaan tembakan saja tidak cukup...",
    visualType: "possession-trap",
  },
  {
    id: 11,
    paragraphIndex: 2,
    startTime: 35.8,
    kicker: "FINISHING PANIK:",
    title: "MASIH TERBURU-BURU!",
    subtitle: "...kalau penyelesaian akhir masih terburu-buru dan kurang tajam",
    visualType: "rushed-shot-wide",
  },
  {
    id: 12,
    paragraphIndex: 2,
    startTime: 39.6,
    kicker: "KOTAK PENALTI:",
    title: "KURANG TAJAM DI GAWANG!",
    subtitle: "saat masuk ke kotak penalti lawan.",
    visualType: "crowded-box-save",
  },

  // Paragraph 3 (Alasan 2 - Transisi bertahan & bek sayap: 4 scenes)
  {
    id: 13,
    paragraphIndex: 3,
    startTime: 42.6,
    kicker: "ALASAN KEDUA:",
    title: "CELAH TRANSISI BERTAHAN!",
    subtitle: "Alasan kedua, celah di transisi bertahan dan koordinasi lini belakang.",
    visualType: "reason-two-transition",
  },
  {
    id: 14,
    paragraphIndex: 3,
    startTime: 46.8,
    kicker: "OVERLAP SAYAP:",
    title: "BEK SAYAP IKUT NAIK!",
    subtitle: "Ketika bek sayap ikut naik membantu serangan...",
    visualType: "wingback-overlap",
  },
  {
    id: 15,
    paragraphIndex: 3,
    startTime: 50.2,
    kicker: "RUANG KOSONG:",
    title: "BELAKANG TERBUKA LEBAR!",
    subtitle: "...ruang di belakang sering kali terbuka",
    visualType: "open-flank-hazard",
  },
  {
    id: 16,
    paragraphIndex: 3,
    startTime: 53.4,
    kicker: "SERANGAN KILAT:",
    title: "DISERANG BALIK PALACE!",
    subtitle: "dan dimanfaatkan serangan balik cepat Crystal Palace.",
    visualType: "fast-break-duel",
  },

  // Paragraph 4 (Alasan 3 - Tempo & blok rendah: 4 scenes)
  {
    id: 17,
    paragraphIndex: 4,
    startTime: 57.0,
    kicker: "ALASAN KETIGA:",
    title: "TEMPO MUDAH TERBACA!",
    subtitle: "Alasan ketiga, tempo permainan yang mudah terbaca.",
    visualType: "reason-three-tempo",
  },
  {
    id: 18,
    paragraphIndex: 4,
    startTime: 60.6,
    kicker: "BLOK RENDAH:",
    title: "BUNTU BONGKAR PERTAHANAN!",
    subtitle: "Saat buntu membongkar blok rendah lawan,",
    visualType: "low-block-wall",
  },
  {
    id: 19,
    paragraphIndex: 4,
    startTime: 63.8,
    kicker: "ALIRAN BOLA:",
    title: "TERLALU BANYAK UMPAN SAMPING!",
    subtitle: "aliran bola sering melambat dan terlalu banyak umpan menyamping",
    visualType: "sideways-passing",
  },
  {
    id: 20,
    paragraphIndex: 4,
    startTime: 67.8,
    kicker: "HASIL AKHIR:",
    title: "GAGAL PECAH PERTAHANAN!",
    subtitle: "yang gagal memecah pertahanan.",
    visualType: "blocked-penetration",
  },

  // Paragraph 5 (Evaluasi & alarm keras: 3 scenes)
  {
    id: 21,
    paragraphIndex: 5,
    startTime: 70.6,
    kicker: "EVALUASI TIM:",
    title: "BUKAN AKHIR SEGALANYA!",
    subtitle: "Kekalahan ini bukan akhir segalanya...",
    visualType: "not-the-end-dawn",
  },
  {
    id: 22,
    paragraphIndex: 5,
    startTime: 73.8,
    kicker: "ALARM KERAS:",
    title: "KONSISTENSI & KETENANGAN!",
    subtitle: "tapi jelas jadi alarm keras bahwa konsistensi, ketenangan di momen krusial,",
    visualType: "alarm-composure",
  },
  {
    id: 23,
    paragraphIndex: 5,
    startTime: 78.2,
    kicker: "WAJIB BENAHI:",
    title: "KEDISIPLINAN BERTAHAN!",
    subtitle: "dan kedisiplinan bertahan harus segera dibenahi.",
    visualType: "compact-back-four",
  },

  // Paragraph 6 (Closing question: 2 scenes)
  {
    id: 24,
    paragraphIndex: 6,
    startTime: 81.8,
    kicker: "PENDAPAT KAMU:",
    title: "FAKTOR TERBESAR DI MANA?",
    subtitle: "Kalau menurutmu, faktor terbesar kekalahan Manchester United semalam ada di mana...",
    visualType: "fan-poll-backdrop",
  },
  {
    id: 25,
    paragraphIndex: 6,
    startTime: 86.0,
    kicker: "TULIS DI KOMENTAR:",
    title: "FINISHING, TRANSISI, TAKTIK?",
    subtitle: "penyelesaian akhir, transisi bertahan, atau taktik?",
    visualType: "three-factors-choice",
  },
];

export const DEFAULT_TOTAL_DURATION = 90.0;

/**
 * Proportionally aligns all 25 scenes to exact spoken paragraph timings from Gemini TTS.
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

  // Ensure strictly non-decreasing startTime
  for (let i = 1; i < updated.length; i++) {
    if (updated[i].startTime <= updated[i - 1].startTime) {
      updated[i].startTime = Number((updated[i - 1].startTime + 0.5).toFixed(2));
    }
  }

  const totalDuration = timings[timings.length - 1].endTime;
  return { syncedScenes: updated, totalDuration };
}

/**
 * Scales all 25 scenes to a preset duration (90s, 50s, 25s).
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
