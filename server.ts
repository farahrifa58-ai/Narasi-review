import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { MPEGDecoder } from "mpg123-decoder";
import { removeBackground } from "@imgly/background-removal-node";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_GEMINI_VOICES = new Set(["Puck", "Charon", "Fenrir", "Kore", "Zephyr"]);

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

interface FreeVoiceProfile {
  edgeVoice: string;
  ratePct: number;
  warmBassDb: number;
  deHarshDb: number;
}

// Keep pitch untouched (+0Hz, no rubberband) to eliminate robotic vocoder artifacts.
const FREE_VOICE_PROFILES: Record<string, FreeVoiceProfile> = {
  Charon: { edgeVoice: "id-ID-ArdiNeural", ratePct: 11, warmBassDb: 3.6, deHarshDb: -2.8 },
  Fenrir: { edgeVoice: "id-ID-ArdiNeural", ratePct: 13, warmBassDb: 3.0, deHarshDb: -2.4 },
  Puck: { edgeVoice: "id-ID-ArdiNeural", ratePct: 15, warmBassDb: 2.6, deHarshDb: -2.2 },
  Kore: { edgeVoice: "id-ID-GadisNeural", ratePct: 10, warmBassDb: 2.2, deHarshDb: -2.0 },
  Zephyr: { edgeVoice: "id-ID-GadisNeural", ratePct: 8, warmBassDb: 2.6, deHarshDb: -2.4 },
};

const playerPhotoCache = new Map<string, { buffer: Buffer; contentType: string }>();

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatTextForGeminiSpeech(paragraph: string, index: number, naturalBreaths: boolean): string {
  const cleaned = paragraph.trim();
  if (!naturalBreaths) return cleaned;
  return index > 0 ? `<breath> ${cleaned}` : cleaned;
}

function formatTextForEdgeSpeech(paragraph: string, naturalBreaths: boolean): string {
  let cleaned = paragraph.trim().replace(/\s+/g, " ");
  if (naturalBreaths) {
    cleaned = cleaned.replace(/\s*\.{3,}\s*/g, ", ");
  } else {
    cleaned = cleaned.replace(/\s*\.{3,}\s*/g, " ");
  }
  // Edge Indonesian neural stream occasionally closes on '?' in certain phrases
  cleaned = cleaned.replace(/\?+/g, ".");
  return cleaned.trim();
}

function parseWavBuffer(wav: Buffer): { sampleRate: number; numChannels: number; bitsPerSample: number; pcm: Buffer } {
  if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Invalid WAV audio payload.");
  }

  let offset = 12;
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  let pcm: Buffer | null = null;

  while (offset + 8 <= wav.length) {
    const chunkId = wav.toString("ascii", offset, offset + 4);
    const chunkSize = wav.readUInt32LE(offset + 4);
    const dataStart = offset + 8;

    if (chunkId === "fmt " && dataStart + 16 <= wav.length) {
      numChannels = wav.readUInt16LE(dataStart + 2);
      sampleRate = wav.readUInt32LE(dataStart + 4);
      bitsPerSample = wav.readUInt16LE(dataStart + 14);
    } else if (chunkId === "data") {
      const end = Math.min(wav.length, dataStart + chunkSize);
      pcm = wav.subarray(dataStart, end);
      break;
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  if (!pcm) pcm = wav.subarray(44);
  return { sampleRate, numChannels, bitsPerSample, pcm };
}

function float32ToInt16Pcm(channelData: Float32Array[]): Buffer {
  const first = channelData[0];
  if (!first || first.length === 0) return Buffer.alloc(0);

  const length = first.length;
  const pcm = Buffer.allocUnsafe(length * 2);
  const second = channelData.length > 1 ? channelData[1] : null;

  for (let i = 0; i < length; i++) {
    const sample = second ? (first[i] + second[i]) * 0.5 : first[i];
    const clamped = Math.max(-1, Math.min(1, sample));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    pcm.writeInt16LE(int16, i * 2);
  }
  return pcm;
}

function applyEdgeFade(pcm: Buffer, sampleRate: number, fadeMs = 8): Buffer {
  const out = Buffer.from(pcm);
  const totalSamples = Math.floor(out.length / 2);
  if (totalSamples < 8) return out;
  const fadeSamples = Math.min(Math.floor((sampleRate * fadeMs) / 1000), Math.floor(totalSamples / 4));

  for (let i = 0; i < fadeSamples; i++) {
    const gain = i / fadeSamples;
    const startSample = out.readInt16LE(i * 2);
    out.writeInt16LE(Math.round(startSample * gain), i * 2);

    const endIdx = totalSamples - 1 - i;
    const endSample = out.readInt16LE(endIdx * 2);
    out.writeInt16LE(Math.round(endSample * gain), endIdx * 2);
  }
  return out;
}

function trimTrailingAndLeadingSilence(pcm: Buffer, sampleRate: number, threshold = 90): Buffer {
  const totalSamples = Math.floor(pcm.length / 2);
  if (totalSamples === 0) return pcm;

  const padSamples = Math.floor((sampleRate * 35) / 1000);
  let first = 0;
  while (first < totalSamples && Math.abs(pcm.readInt16LE(first * 2)) < threshold) {
    first++;
  }
  let last = totalSamples - 1;
  while (last > first && Math.abs(pcm.readInt16LE(last * 2)) < threshold) {
    last--;
  }

  const start = Math.max(0, first - padSamples);
  const end = Math.min(totalSamples, last + padSamples);
  if (end <= start) return pcm;
  return pcm.subarray(start * 2, end * 2);
}

function capInternalSilences(
  pcm: Buffer,
  sampleRate: number,
  maxSilenceMs = 210,
  threshold = 110
): Buffer {
  const totalSamples = Math.floor(pcm.length / 2);
  if (totalSamples === 0) return pcm;

  const maxSilenceSamples = Math.max(1, Math.floor((sampleRate * maxSilenceMs) / 1000));
  const minRunSamples = Math.floor((sampleRate * 260) / 1000);
  const chunks: Buffer[] = [];

  let copyStart = 0;
  let i = 0;
  while (i < totalSamples) {
    if (Math.abs(pcm.readInt16LE(i * 2)) < threshold) {
      const runStart = i;
      while (i < totalSamples && Math.abs(pcm.readInt16LE(i * 2)) < threshold) {
        i++;
      }
      const runLen = i - runStart;
      if (runLen > minRunSamples) {
        const keepBefore = Math.floor(maxSilenceSamples * 0.5);
        const keepAfter = maxSilenceSamples - keepBefore;
        const cutStart = runStart + keepBefore;
        const cutEnd = i - keepAfter;
        if (cutEnd > cutStart) {
          chunks.push(pcm.subarray(copyStart * 2, cutStart * 2));
          copyStart = cutEnd;
        }
      }
    } else {
      i++;
    }
  }

  if (copyStart === 0) return pcm;
  if (copyStart < totalSamples) {
    chunks.push(pcm.subarray(copyStart * 2));
  }
  return Buffer.concat(chunks);
}

function encodeWav(pcm: Buffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

async function warmMasterMp3WithFfmpeg(
  mp3Buf: Buffer,
  profile: FreeVoiceProfile
): Promise<{ pcm: Buffer; sampleRate: number } | null> {
  return new Promise((resolve) => {
    // Warm studio condenser mic EQ (no pitch shifting!) to smooth out TTS digital harshness
    const filters = [
      "highpass=f=75",
      `equalizer=f=135:t=q:w=1.1:g=${profile.warmBassDb}`,
      `equalizer=f=4200:t=q:w=1.4:g=${profile.deHarshDb}`,
      "lowpass=f=9500",
      "acompressor=threshold=-18dB:ratio=2.2:attack=12:release=120:makeup=2.2",
    ];

    const ff = spawn("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "mp3",
      "-i",
      "pipe:0",
      "-af",
      filters.join(","),
      "-ar",
      "24000",
      "-ac",
      "1",
      "-f",
      "wav",
      "pipe:1",
    ]);

    const outChunks: Buffer[] = [];
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        ff.kill("SIGKILL");
        resolve(null);
      }
    }, 12000);

    ff.stdout.on("data", (chunk: Buffer) => outChunks.push(chunk));
    ff.on("error", () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    });
    ff.on("close", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        if (code === 0 && outChunks.length > 0) {
          const parsed = parseWavBuffer(Buffer.concat(outChunks));
          resolve({ pcm: parsed.pcm, sampleRate: parsed.sampleRate });
        } else {
          resolve(null);
        }
      }
    });

    ff.stdin.write(mp3Buf);
    ff.stdin.end();
  });
}

async function synthesizeWithGeminiTts(
  text: string,
  stylePrompt: string,
  voiceName: string,
  maxRetries = 2
): Promise<Buffer> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await ttsAi.models.generateContent({
        model: "gemini-3.8-flash-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text,
                speechMetadata: {
                  style: stylePrompt,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName,
              },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error("TTS model returned an empty audio candidate.");
      }
      return Buffer.from(base64Audio, "base64");
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 700 * Math.pow(2, attempt)));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Failed to synthesize Gemini speech.");
}

async function synthesizeWithEdgeTts(
  text: string,
  edgeVoice: string,
  ratePct: number,
  maxRetries = 2
): Promise<Buffer> {
  let lastError: unknown;
  const rateStr = `${ratePct >= 0 ? "+" : ""}${ratePct}%`;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(edgeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(escapeXml(text), {
        rate: rateStr,
        pitch: "+0Hz",
      });

      const chunks: Buffer[] = [];
      for await (const chunk of audioStream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const mp3Buf = Buffer.concat(chunks);
      if (mp3Buf.length === 0) {
        throw new Error("Edge TTS returned empty audio stream.");
      }
      return mp3Buf;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    } finally {
      try {
        tts.close();
      } catch {
        // ignore close errors
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Edge TTS failed.");
}

function splitForGoogleTranslate(text: string, maxLen = 170): string[] {
  const chunks: string[] = [];
  const sentences = text.split(/(?<=[.,!?])\s+/);
  let current = "";
  for (const s of sentences) {
    if (!s) continue;
    if ((current + " " + s).trim().length <= maxLen) {
      current = (current + " " + s).trim();
    } else {
      if (current) chunks.push(current);
      current = s.slice(0, maxLen);
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function synthesizeWithGoogleTranslateFallback(
  text: string,
  decoder: MPEGDecoder
): Promise<{ pcm: Buffer; sampleRate: number }> {
  const parts = splitForGoogleTranslate(text);
  const pcmParts: Buffer[] = [];
  let sampleRate = 24000;

  for (const part of parts) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(part)}&tl=id&client=tw-ob`;
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error(`Fallback TTS HTTP ${res.status}`);
    const mp3 = new Uint8Array(await res.arrayBuffer());
    const decoded = decoder.decode(mp3);
    if (decoded.sampleRate) sampleRate = decoded.sampleRate;
    pcmParts.push(float32ToInt16Pcm(decoded.channelData));
  }

  return { pcm: Buffer.concat(pcmParts), sampleRate };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    const hasApiKey = Boolean(process.env.GEMINI_API_KEY);
    res.json({
      ok: true,
      hasApiKey,
      engine: hasApiKey ? "gemini-3.8-flash-tts" : "studio-neural-tts-free",
    });
  });

  // CORS-safe Wikimedia Commons / Wikipedia real player portrait + auto-cutout proxy
  app.get("/api/player-photo", async (req, res) => {
    const name = String(req.query.name || "").trim();
    const wantCutout = String(req.query.cutout || "1") !== "0";
    if (!name || name.length > 80) {
      res.status(400).json({ error: "Nama pemain tidak valid." });
      return;
    }

    const cacheKey = `${name.toLowerCase()}::${wantCutout ? "cutout" : "raw"}`;
    const cached = playerPhotoCache.get(cacheKey);
    if (cached) {
      res.setHeader("Content-Type", cached.contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(cached.buffer);
      return;
    }

    try {
      const headers = { "User-Agent": "BolaCutStudio/1.0 (https://bolacut.local)" };
      let imgUrl: string | null = null;
      let alreadyTransparentPng = false;

      // 0a. Check verified FC Bayern München & FC Barcelona matching-kit local cutouts first
      const normalizedKey = name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

      const bayernLocalMap: Record<string, string> = {
        "harry kane": "bayern_harry_kane_cutout.png",
        "kane": "bayern_harry_kane_cutout.png",
        "vincent kompany": "bayern_vincent_kompany_cutout.png",
        "kompany": "bayern_vincent_kompany_cutout.png",
        "manuel neuer": "bayern_manuel_neuer_cutout.png",
        "neuer": "bayern_manuel_neuer_cutout.png",
        "jamal musiala": "bayern_jamal_musiala_cutout.png",
        "musiala": "bayern_jamal_musiala_cutout.png",
        "konrad laimer": "bayern_konrad_laimer_cutout.png",
        "laimer": "bayern_konrad_laimer_cutout.png",
        "michael olise": "bayern_michael_olise_cutout.png",
        "olise": "bayern_michael_olise_cutout.png",
        "jonas urbig": "bayern_jonas_urbig_cutout.png",
        "urbig": "bayern_jonas_urbig_cutout.png",
        "dayot upamecano": "bayern_dayot_upamecano_red_cutout.png",
        "upamecano": "bayern_dayot_upamecano_red_cutout.png",
        "kim min-jae": "bayern_kim_min_jae_cutout.png",
        "kim min jae": "bayern_kim_min_jae_cutout.png",
        "aleksandar pavlovic": "bayern_aleksandar_pavlovic_cutout.png",
        "pavlovic": "bayern_aleksandar_pavlovic_cutout.png",
        "joshua kimmich": "bayern_joshua_kimmich_cutout.png",
        "kimmich": "bayern_joshua_kimmich_cutout.png",
        "luis diaz": "bayern_luis_diaz_cutout.png",
        "serge gnabry": "bayern_serge_gnabry_cutout.png",
        "gnabry": "bayern_serge_gnabry_cutout.png",
        "alphonso davies": "bayern_alphonso_davies_cutout.png",
        "davies": "bayern_alphonso_davies_cutout.png",
      };
      const bayernFile = bayernLocalMap[normalizedKey];
      if (bayernFile) {
        const localPath = path.join(__dirname, "public/assets/players", bayernFile);
        if (fs.existsSync(localPath)) {
          const buf = fs.readFileSync(localPath);
          playerPhotoCache.set(cacheKey, { buffer: buf, contentType: "image/png" });
          res.setHeader("Content-Type", "image/png");
          res.setHeader("Cache-Control", "public, max-age=86400");
          res.send(buf);
          return;
        }
      }

      const barcaLocalMap: Record<string, string> = {
        "hansi flick": "barca_hansi_flick_cutout.png",
        "flick": "barca_hansi_flick_cutout.png",
        "lamine yamal": "barca_lamine_yamal_cutout.png",
        "yamal": "barca_lamine_yamal_cutout.png",
        "raphinha": "barca_raphinha_cutout.png",
        "pedri": "barca_pedri_cutout.png",
        "fermin lopez": "barca_fermin_lopez_cutout.png",
        "fermin": "barca_fermin_lopez_cutout.png",
        "pau cubarsi": "barca_pau_cubarsi_cutout.png",
        "cubarsi": "barca_pau_cubarsi_cutout.png",
        "alejandro balde": "barca_alejandro_balde_cutout.png",
        "balde": "barca_alejandro_balde_cutout.png",
        "jules kounde": "barca_jules_kounde_cutout.png",
        "kounde": "barca_jules_kounde_cutout.png",
        "dani olmo": "barca_dani_olmo_cutout.png",
        "olmo": "barca_dani_olmo_cutout.png",
        "gavi": "barca_gavi_cutout.png",
        "frenkie de jong": "barca_frenkie_de_jong_cutout.png",
        "de jong": "barca_frenkie_de_jong_cutout.png",
        "joan garcia": "barca_joan_garcia_cutout.png",
        "gabriel jesus": "barca_gabriel_jesus_cutout.png",
        "karim adeyemi": "barca_karim_adeyemi_cutout.png",
        "adeyemi": "barca_karim_adeyemi_cutout.png",
      };
      const barcaFile = barcaLocalMap[normalizedKey];
      if (barcaFile) {
        const localPath = path.join(__dirname, "public/assets/players", barcaFile);
        if (fs.existsSync(localPath)) {
          const buf = fs.readFileSync(localPath);
          playerPhotoCache.set(cacheKey, { buffer: buf, contentType: "image/png" });
          res.setHeader("Content-Type", "image/png");
          res.setHeader("Cache-Control", "public, max-age=86400");
          res.send(buf);
          return;
        }
      }

      // 0b. Check official Real Madrid 2026/27 transparent PNG kit assets
      const rmCodeMap: Record<string, string> = {
        "kylian mbappe": "MBAPPE",
        "mbappe": "MBAPPE",
        "jude bellingham": "BELLINGHAM",
        "bellingham": "BELLINGHAM",
        "vinicius junior": "VINI",
        "vinicius": "VINI",
        "vini jr": "VINI",
        "federico valverde": "VALVERDE",
        "valverde": "VALVERDE",
        "aurelien tchouameni": "TCHOUAMENI",
        "tchouameni": "TCHOUAMENI",
        "eduardo camavinga": "CAMAVINGA",
        "camavinga": "CAMAVINGA",
        "arda guler": "GULER",
        "guler": "GULER",
        "dean huijsen": "HUIJSEN",
        "huijsen": "HUIJSEN",
        "yan diomande": "DIOMANDE",
        "diomande": "DIOMANDE",
        "rodrygo": "RODRYGO",
        "rodrygo goes": "RODRYGO",
        "thibaut courtois": "COURTOIS",
        "courtois": "COURTOIS",
        "andriy lunin": "LUNIN",
        "lunin": "LUNIN",
        "eder militao": "MILITAO",
        "militao": "MILITAO",
        "antonio rudiger": "RUDIGER",
        "rudiger": "RUDIGER",
        "ferland mendy": "MENDY",
        "mendy": "MENDY",
        "brahim diaz": "BRAHIM",
        "brahim": "BRAHIM",
        "endrick": "ENDRICK",
        "raul asencio": "ASENCIO",
        "asencio": "ASENCIO",
        "trent alexander-arnold": "TRENT",
        "trent": "TRENT",
      };
      const rmCode = rmCodeMap[normalizedKey];
      if (rmCode) {
        for (const variant of ["POSE", "CARITA"]) {
          const rmUrl = `https://assets.realmadrid.com/is/image/realmadrid/${rmCode}_${variant}_1500X2000?wid=1200&fmt=png-alpha`;
          const headCheck = await fetch(rmUrl, { method: "HEAD", headers });
          if (headCheck.ok) {
            imgUrl = rmUrl;
            alreadyTransparentPng = true;
            break;
          }
        }
      } else if (normalizedKey.includes("mourinho")) {
        const mUrl =
          "https://assets.realmadrid.com/is/image/realmadrid/Mourinho_EQUIPO_CARITA_380x501?fmt=png-alpha";
        const headCheck = await fetch(mUrl, { method: "HEAD", headers });
        if (headCheck.ok) {
          imgUrl = mUrl;
          alreadyTransparentPng = true;
        }
      }

      // 1. Try Wikipedia REST summary for any other person/club match
      if (!imgUrl) {
        const summaryRes = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`,
          { headers }
        );
        if (summaryRes.ok) {
          const summary = (await summaryRes.json()) as {
            originalimage?: { source?: string };
            thumbnail?: { source?: string };
          };
          imgUrl = summary.thumbnail?.source || summary.originalimage?.source || null;
        }
      }

      // 2. Fallback to Wikimedia Commons file search if Wikipedia summary lacked a photo
      if (!imgUrl) {
        const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(name)}&gsrlimit=4&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=900&format=json`;
        const cRes = await fetch(commonsUrl, { headers });
        if (cRes.ok) {
          const cData = (await cRes.json()) as {
            query?: {
              pages?: Record<
                string,
                { imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string; width?: number }> }
              >;
            };
          };
          const candidates = Object.values(cData.query?.pages || {})
            .map((p) => p.imageinfo?.[0])
            .filter(
              (ii): ii is { thumburl?: string; url?: string; mime?: string; width?: number } =>
                Boolean(ii && ii.mime?.startsWith("image/") && !ii.mime.includes("svg") && (ii.width || 0) >= 300)
            );
          imgUrl = candidates[0]?.thumburl || candidates[0]?.url || null;
        }
      }

      if (!imgUrl) {
        res.status(404).json({ error: "Foto pemain tidak ditemukan di sumber terverifikasi." });
        return;
      }

      const imgRes = await fetch(imgUrl, { headers });
      if (!imgRes.ok) {
        res.status(502).json({ error: "Gagal mengunduh foto pemain." });
        return;
      }

      let contentType = imgRes.headers.get("content-type") || "image/jpeg";
      let buffer: Buffer = Buffer.from(await imgRes.arrayBuffer());

      if (wantCutout && !alreadyTransparentPng) {
        try {
          const inputBlob = new Blob([new Uint8Array(buffer)], { type: contentType });
          const cutoutBlob = await removeBackground(inputBlob, {
            model: "medium",
            output: { format: "image/png", quality: 0.9 },
          });
          buffer = Buffer.from(await cutoutBlob.arrayBuffer());
          contentType = "image/png";
        } catch {
          // Return original photo if cutout fails on an unusual image
        }
      }

      playerPhotoCache.set(cacheKey, { buffer, contentType });
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(buffer);
    } catch {
      res.status(500).json({ error: "Gagal mengambil foto pemain." });
    }
  });

  // SSE streaming endpoint: uses Gemini TTS (Puck/Fenrir/Charon) when GEMINI_API_KEY is set,
  // or warm studio-mastered free Indonesian Neural TTS when no API key is set.
  app.post("/api/voiceover/generate", async (req, res) => {
    const {
      paragraphs,
      stylePrompt,
      voiceName = "Charon",
      speechRate = "normal",
      naturalBreaths = true,
      pauseMs = 240,
    } = req.body as {
      paragraphs?: string[];
      stylePrompt?: string;
      voiceName?: string;
      speechRate?: string;
      naturalBreaths?: boolean;
      pauseMs?: number;
    };

    if (!Array.isArray(paragraphs) || paragraphs.length === 0) {
      res.status(400).json({ error: "Naskah narasi tidak boleh kosong." });
      return;
    }

    const cleanParagraphs = paragraphs.map((p) => String(p).trim()).filter(Boolean);
    if (cleanParagraphs.length === 0 || cleanParagraphs.length > 16) {
      res.status(400).json({ error: "Jumlah paragraf harus antara 1 sampai 16 bagian." });
      return;
    }

    const safeVoice = ALLOWED_GEMINI_VOICES.has(voiceName) ? voiceName : "Charon";
    const safeStyle =
      (stylePrompt && stylePrompt.trim()) ||
      "Indonesian football short-video narrator like a charismatic YouTube sports analyst. Warm, conversational, firm, natural breathing between sentences, slight pause at every ellipsis (...), lively ~75-85 second pacing, never flat or robotic.";

    const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY);

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");

    const sendEvent = (event: string, payload: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const totalCount = cleanParagraphs.length;
      const rawResults: Array<{ pcm: Buffer; sampleRate: number }> = new Array(totalCount);

      if (hasGeminiKey) {
        for (let i = 0; i < totalCount; i++) {
          sendEvent("progress", {
            completed: i,
            total: totalCount,
            message: `Merekam suara ${safeVoice} (Gemini TTS) bagian ${i + 1} dari ${totalCount}...`,
          });

          const prepared = formatTextForGeminiSpeech(cleanParagraphs[i], i, naturalBreaths);
          const wavBuf = await synthesizeWithGeminiTts(prepared, safeStyle, safeVoice);
          const parsed = parseWavBuffer(wavBuf);
          rawResults[i] = { pcm: parsed.pcm, sampleRate: parsed.sampleRate };
        }
      } else {
        const profile = FREE_VOICE_PROFILES[safeVoice] ?? FREE_VOICE_PROFILES.Charon;
        let rateAdjust = 0;
        if (speechRate === "fast") rateAdjust = 8;
        else if (speechRate === "energetic") rateAdjust = 4;
        else if (speechRate === "calm") rateAdjust = -5;

        sendEvent("progress", {
          completed: 0,
          total: totalCount,
          message: `Merekam suara ${safeVoice} (Studio Neural) ${totalCount} bagian...`,
        });

        let edgeTtsClient: MsEdgeTTS | null = new MsEdgeTTS();
        try {
          await edgeTtsClient.setMetadata(
            profile.edgeVoice,
            OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3
          );
        } catch {
          edgeTtsClient = null;
        }

        try {
          let completedCount = 0;
          for (let i = 0; i < totalCount; i++) {
            const prepared = formatTextForEdgeSpeech(cleanParagraphs[i], naturalBreaths);
            const effectiveRate = Math.max(-5, Math.min(20, profile.ratePct + rateAdjust));

            let mp3Buf: Buffer | null = null;
            if (edgeTtsClient) {
              try {
                const { audioStream } = edgeTtsClient.toStream(escapeXml(prepared), {
                  rate: `${effectiveRate >= 0 ? "+" : ""}${effectiveRate}%`,
                  pitch: "+0Hz",
                });
                const chunks: Buffer[] = [];
                for await (const chunk of audioStream) {
                  chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
                }
                const combined = Buffer.concat(chunks);
                if (combined.length > 0) mp3Buf = combined;
              } catch {
                mp3Buf = null;
              }
            }

            if (!mp3Buf) {
              try {
                mp3Buf = await synthesizeWithEdgeTts(prepared, profile.edgeVoice, effectiveRate, 2);
              } catch {
                mp3Buf = null;
              }
            }

            if (mp3Buf) {
              const mastered = await warmMasterMp3WithFfmpeg(mp3Buf, profile);
              if (mastered) {
                rawResults[i] = mastered;
              } else {
                const dec = new MPEGDecoder();
                try {
                  await dec.ready;
                  const decoded = dec.decode(new Uint8Array(mp3Buf));
                  rawResults[i] = {
                    pcm: float32ToInt16Pcm(decoded.channelData),
                    sampleRate: decoded.sampleRate || 24000,
                  };
                } finally {
                  dec.free();
                }
              }
            } else {
              const dec = new MPEGDecoder();
              try {
                await dec.ready;
                rawResults[i] = await synthesizeWithGoogleTranslateFallback(prepared, dec);
              } finally {
                dec.free();
              }
            }

            completedCount++;
            sendEvent("progress", {
              completed: completedCount,
              total: totalCount,
              message: `Selesai merekam ${completedCount} dari ${totalCount} bagian narasi...`,
            });
          }
        } finally {
          try {
            edgeTtsClient?.close();
          } catch {
            // ignore
          }
        }
      }

      const pcmSegments: Buffer[] = [];
      const segmentTimings: Array<{
        paragraphIndex: number;
        startTime: number;
        endTime: number;
        duration: number;
      }> = [];

      let sampleRate = 24000;
      const numChannels = 1;
      const bitsPerSample = 16;
      let cursorSeconds = 0;
      const clampedPauseMs = Math.max(80, Math.min(600, Number(pauseMs) || 240));

      for (let i = 0; i < totalCount; i++) {
        const item = rawResults[i];
        sampleRate = item.sampleRate || 24000;

        const trimmed = trimTrailingAndLeadingSilence(item.pcm, sampleRate);
        const tightened = hasGeminiKey ? trimmed : capInternalSilences(trimmed, sampleRate, 210);
        const smoothed = applyEdgeFade(tightened, sampleRate, 8);
        const bytesPerSecond = sampleRate * numChannels * (bitsPerSample / 8);
        const segDuration = smoothed.length / bytesPerSecond;

        const gapSeconds = i < totalCount - 1 ? clampedPauseMs / 1000 : 0;
        const startTime = cursorSeconds;
        const endTime = cursorSeconds + segDuration + gapSeconds;

        segmentTimings.push({
          paragraphIndex: i,
          startTime: Number(startTime.toFixed(3)),
          endTime: Number(endTime.toFixed(3)),
          duration: Number((segDuration + gapSeconds).toFixed(3)),
        });

        pcmSegments.push(smoothed);
        if (gapSeconds > 0) {
          const gapBytes = Math.floor(gapSeconds * bytesPerSecond);
          const alignedGapBytes = gapBytes - (gapBytes % 2);
          pcmSegments.push(Buffer.alloc(alignedGapBytes));
        }

        cursorSeconds = endTime;
      }

      const fullPcm = Buffer.concat(pcmSegments);
      const fullWav = encodeWav(fullPcm, sampleRate, numChannels, bitsPerSample);

      sendEvent("complete", {
        audioBase64: fullWav.toString("base64"),
        mimeType: "audio/wav",
        totalDuration: Number(cursorSeconds.toFixed(3)),
        sampleRate,
        voiceName: safeVoice,
        engine: hasGeminiKey ? "gemini-3.8-flash-tts" : "studio-neural-tts-free",
        segmentTimings,
      });
      res.end();
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : "Gagal menghasilkan voice-over.";
      let friendly = rawMessage;
      if (rawMessage.includes("API_KEY_INVALID") || rawMessage.includes("PERMISSION_DENIED")) {
        friendly = "API key Gemini tidak valid atau belum memiliki izin. Periksa di Settings > Secrets.";
      } else if (rawMessage.includes("RESOURCE_EXHAUSTED")) {
        friendly = "Kuota Gemini API sedang penuh (429). Coba lagi sebentar.";
      }
      sendEvent("error", { error: friendly });
      res.end();
    }
  });

  const distDir = path.resolve(__dirname, "dist");
  const isProd = process.env.NODE_ENV === "production" && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`BolaCut Studio listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
