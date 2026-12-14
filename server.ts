import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_VOICES = new Set(["Puck", "Charon", "Fenrir", "Kore", "Zephyr"]);

// Dedicated TTS client using v1beta as required for speechMetadata & speechConfig.
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

interface ParsedWav {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  pcm: Buffer;
}

function parseWavBuffer(wav: Buffer): ParsedWav {
  if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Invalid WAV audio payload returned by TTS model.");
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

  if (!pcm) {
    pcm = wav.subarray(44);
  }

  return { sampleRate, numChannels, bitsPerSample, pcm };
}

function applyEdgeFade(pcm: Buffer, sampleRate: number, fadeMs = 8): Buffer {
  const out = Buffer.from(pcm);
  const totalSamples = Math.floor(out.length / 2);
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

  const padSamples = Math.floor((sampleRate * 45) / 1000);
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

function formatTextForNaturalSpeech(paragraph: string, index: number, naturalBreaths: boolean): string {
  if (!naturalBreaths) return paragraph;
  let formatted = paragraph.trim();
  // Add subtle natural breath cue at paragraph starts (after the opening) and between longer sentences.
  if (index > 0) {
    formatted = `<breath> ${formatted}`;
  }
  return formatted;
}

async function synthesizeSegmentWithRetry(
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
        const delayMs = 800 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Failed to synthesize speech segment.");
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // SSE streaming endpoint so the UI receives per-paragraph progress + final synced WAV.
  app.post("/api/voiceover/generate", async (req, res) => {
    const {
      paragraphs,
      stylePrompt,
      voiceName = "Puck",
      naturalBreaths = true,
      pauseMs = 260,
    } = req.body as {
      paragraphs?: string[];
      stylePrompt?: string;
      voiceName?: string;
      naturalBreaths?: boolean;
      pauseMs?: number;
    };

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY belum terkonfigurasi. Tambahkan API key di Settings > Secrets.",
      });
      return;
    }

    if (!Array.isArray(paragraphs) || paragraphs.length === 0) {
      res.status(400).json({ error: "Naskah narasi tidak boleh kosong." });
      return;
    }

    const cleanParagraphs = paragraphs.map((p) => String(p).trim()).filter(Boolean);
    if (cleanParagraphs.length === 0 || cleanParagraphs.length > 16) {
      res.status(400).json({ error: "Jumlah paragraf harus antara 1 sampai 16 bagian." });
      return;
    }

    const safeVoice = ALLOWED_VOICES.has(voiceName) ? voiceName : "Puck";
    const safeStyle =
      (stylePrompt && stylePrompt.trim()) ||
      "Indonesian football short-video narrator. Conversational, expressive, firm, warm, lively 90-second pacing like chatting with fellow football fans. Brief natural pause at every ellipsis (...), natural emphasis on key words, natural breathing between sentences, never flat or robotic.";

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");

    const sendEvent = (event: string, payload: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const pcmSegments: Buffer[] = [];
      const segmentTimings: Array<{
        paragraphIndex: number;
        startTime: number;
        endTime: number;
        duration: number;
      }> = [];

      let sampleRate = 24000;
      let numChannels = 1;
      let bitsPerSample = 16;
      let cursorSeconds = 0;

      const clampedPauseMs = Math.max(80, Math.min(600, Number(pauseMs) || 260));

      for (let i = 0; i < cleanParagraphs.length; i++) {
        sendEvent("progress", {
          completed: i,
          total: cleanParagraphs.length,
          message: `Merekam narasi bagian ${i + 1} dari ${cleanParagraphs.length}...`,
        });

        const preparedText = formatTextForNaturalSpeech(cleanParagraphs[i], i, naturalBreaths);
        const wavBuffer = await synthesizeSegmentWithRetry(preparedText, safeStyle, safeVoice);
        const parsed = parseWavBuffer(wavBuffer);

        sampleRate = parsed.sampleRate;
        numChannels = parsed.numChannels;
        bitsPerSample = parsed.bitsPerSample;

        const trimmed = trimTrailingAndLeadingSilence(parsed.pcm, sampleRate);
        const smoothed = applyEdgeFade(trimmed, sampleRate, 8);
        const bytesPerSecond = sampleRate * numChannels * (bitsPerSample / 8);
        const segDuration = smoothed.length / bytesPerSecond;

        const gapSeconds = i < cleanParagraphs.length - 1 ? clampedPauseMs / 1000 : 0;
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
        segmentTimings,
      });
      res.end();
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : "Gagal menghasilkan voice-over.";
      let friendly = rawMessage;
      if (rawMessage.includes("API_KEY_INVALID") || rawMessage.includes("PERMISSION_DENIED")) {
        friendly = "API key Gemini tidak valid atau belum memiliki izin. Periksa di Settings > Secrets.";
      } else if (rawMessage.includes("RESOURCE_EXHAUSTED")) {
        friendly = "Kuota Gemini API sedang penuh (429). Coba lagi sebentar atau gunakan API key berbayar.";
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
