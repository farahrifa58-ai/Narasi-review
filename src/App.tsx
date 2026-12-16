import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Mic,
  Music,
  Pause,
  Play,
  RotateCcw,
  Search,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ScenePreviewCanvas } from "./components/ScenePreviewCanvas";
import {
  BUNDLED_AUDIO_DURATION,
  BUNDLED_AUDIO_URL,
  BUNDLED_BGM_URL,
  BUNDLED_SEGMENT_TIMINGS,
  DEFAULT_PARAGRAPHS,
  DEFAULT_STYLE_PROMPT,
  DEFAULT_TOTAL_DURATION,
  DOCUMENTARY_TOPIC,
  getActiveSceneAtTime,
  INITIAL_SCENES,
  PLAYER_PHOTO_MAP,
  scaleScenesToDuration,
  SceneItem,
  SceneVisualType,
  SegmentTiming,
  syncScenesToParagraphTimings,
  VOICE_OPTIONS,
} from "./data/scenesData";
import { exportAnimatedVideo, ExportProgress } from "./utils/exportVideo";

type DurationMode = "sync" | "90s" | "75s" | "60s";

const VISUAL_PRESETS: Array<{ value: SceneVisualType; label: string }> = [
  { value: "hero-cutout-right", label: "Hero Cutout Kanan + Judul Kiri" },
  { value: "ucl-results-timeline", label: "Klasemen & Laga Bayern + Cutout" },
  { value: "stat-bars-race", label: "Grafik Statistik & Counter Animasi" },
  { value: "date-map-arc", label: "Peta Perjalanan & Allianz Arena" },
  { value: "quote-card", label: "Cutout + Kartu Analisis Taktik" },
  { value: "checklist-bars", label: "Daftar Badai Cedera + Cutout" },
  { value: "duo-assist-card", label: "Duet Dua Cutout Pemain" },
  { value: "tactical-radar", label: "Radar Taktik Kompany + Cutout" },
  { value: "player-spotlight", label: "Sorotan Cutout + Nomor Punggung" },
  { value: "photo-stamp", label: "Stadion + Cutout + Stempel" },
  { value: "why-question-card", label: "Kartu Pertanyaan + Cutout" },
  { value: "closing-poll", label: "Jajak Pendapat Penonton (2 Cutout)" },
  { value: "outro-brand", label: "Penutup Bundesliga & Logo Bayern" },
];

const PLAYER_PRESETS = Object.entries(PLAYER_PHOTO_MAP).map(([name, url]) => ({
  name,
  url,
}));

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below for sandboxed iframes
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function formatClock(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function formatPreciseClock(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = (safe % 60).toFixed(1).padStart(4, "0");
  return `${mins}:${rem}`;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      resolve(dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl);
    };
    reader.onerror = () => reject(new Error("Gagal membaca file audio."));
    reader.readAsDataURL(blob);
  });
}

export default function App() {
  const [scenes, setScenes] = useState<SceneItem[]>(INITIAL_SCENES);
  const [selectedSceneId, setSelectedSceneId] = useState<number>(1);
  const [durationMode, setDurationMode] = useState<DurationMode>("sync");
  const [totalDuration, setTotalDuration] = useState<number>(DEFAULT_TOTAL_DURATION);

  // Playback state
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [audioMuted, setAudioMuted] = useState<boolean>(false);
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(true);
  const [bgmVolume, setBgmVolume] = useState<number>(0.16);

  // Voice-Over & Narration state
  const [paragraphs, setParagraphs] = useState<string[]>(DEFAULT_PARAGRAPHS);
  const [stylePrompt, setStylePrompt] = useState<string>(DEFAULT_STYLE_PROMPT);
  const [voiceName, setVoiceName] = useState<string>("Fenrir");
  const [naturalBreaths, setNaturalBreaths] = useState<boolean>(true);
  const [pauseMs, setPauseMs] = useState<number>(260);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);

  const [isGeneratingVoice, setIsGeneratingVoice] = useState<boolean>(false);
  const [voiceProgress, setVoiceProgress] = useState<string>("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [bgmBase64, setBgmBase64] = useState<string | null>(null);
  const [bgmUrl, setBgmUrl] = useState<string | null>(null);
  const [voiceDuration, setVoiceDuration] = useState<number | null>(BUNDLED_AUDIO_DURATION);
  const [segmentTimings, setSegmentTimings] = useState<SegmentTiming[]>(BUNDLED_SEGMENT_TIMINGS);
  const [isUsingBundledAudio, setIsUsingBundledAudio] = useState<boolean>(true);

  // Player cutout search state
  const [isSearchingPhoto, setIsSearchingPhoto] = useState<boolean>(false);
  const [photoLookupError, setPhotoLookupError] = useState<string | null>(null);

  // Export state
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastExportUrl, setLastExportUrl] = useState<{ url: string; filename: string } | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const bgmElRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const playStartWallRef = useRef<number>(0);
  const playStartOffsetRef = useRef<number>(0);

  const selectedScene = useMemo(
    () => scenes.find((s) => s.id === selectedSceneId) ?? scenes[0],
    [scenes, selectedSceneId]
  );

  const activePlayback = useMemo(
    () => getActiveSceneAtTime(scenes, currentTime),
    [scenes, currentTime]
  );

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    return () => {
      if (bgmUrl) URL.revokeObjectURL(bgmUrl);
    };
  }, [bgmUrl]);

  useEffect(() => {
    return () => {
      if (lastExportUrl) URL.revokeObjectURL(lastExportUrl.url);
    };
  }, [lastExportUrl]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.muted = audioMuted;
    }
    if (bgmElRef.current) {
      bgmElRef.current.muted = audioMuted || !bgmEnabled;
      bgmElRef.current.volume = bgmVolume;
    }
  }, [audioMuted, bgmEnabled, bgmVolume]);

  const loadBundledAudio = useCallback(async () => {
    try {
      const [voRes, bgmRes] = await Promise.all([
        fetch(BUNDLED_AUDIO_URL),
        fetch(BUNDLED_BGM_URL),
      ]);

      if (voRes.ok) {
        const voBlob = await voRes.blob();
        const voB64 = await blobToBase64(voBlob);
        const nextUrl = URL.createObjectURL(voBlob);
        setAudioUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setAudioBase64(voB64);
      }

      if (bgmRes.ok) {
        const bgmBlob = await bgmRes.blob();
        const bgmB64 = await blobToBase64(bgmBlob);
        const nextBgmUrl = URL.createObjectURL(bgmBlob);
        setBgmUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextBgmUrl;
        });
        setBgmBase64(bgmB64);
      }

      setVoiceDuration(BUNDLED_AUDIO_DURATION);
      setSegmentTimings(BUNDLED_SEGMENT_TIMINGS);
      setIsUsingBundledAudio(true);
      setScenes((prev) =>
        prev.map((s, idx) => ({
          ...s,
          startTime: INITIAL_SCENES[idx]?.startTime ?? s.startTime,
        }))
      );
      setTotalDuration(BUNDLED_AUDIO_DURATION);
      setDurationMode("sync");
      setCurrentTime(0);
    } catch {
      // Keep studio usable even if bundled assets are missing
    }
  }, []);

  useEffect(() => {
    void loadBundledAudio();
  }, [loadBundledAudio]);

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    if (bgmElRef.current) {
      bgmElRef.current.pause();
    }
  }, []);

  const startPlaybackFrom = useCallback(
    (startSec: number) => {
      const clampedStart = Math.max(0, Math.min(totalDuration - 0.05, startSec));
      setCurrentTime(clampedStart);
      setIsPlaying(true);
      playStartWallRef.current = performance.now();
      playStartOffsetRef.current = clampedStart;

      const audio = audioElRef.current;
      if (audio && audioUrl) {
        audio.currentTime = Math.min(
          clampedStart,
          Math.max(0, (audio.duration || totalDuration) - 0.05)
        );
        audio.muted = audioMuted;
        audio.play().catch(() => {
          // Visual animation continues cleanly if autoplay is blocked
        });
      }

      const bgm = bgmElRef.current;
      if (bgm && bgmUrl) {
        bgm.currentTime = clampedStart % Math.max(1, bgm.duration || 90);
        bgm.volume = bgmVolume;
        bgm.muted = audioMuted || !bgmEnabled;
        bgm.play().catch(() => {
          // Ignore autoplay restriction
        });
      }
    },
    [audioMuted, audioUrl, bgmEnabled, bgmUrl, bgmVolume, totalDuration]
  );

  useEffect(() => {
    if (!isPlaying) return;

    const tick = () => {
      const audio = audioElRef.current;
      let nextTime: number;

      if (audio && audioUrl && !audio.paused && !audio.ended) {
        nextTime = audio.currentTime;
      } else {
        nextTime =
          playStartOffsetRef.current + (performance.now() - playStartWallRef.current) / 1000;
      }

      if (nextTime >= totalDuration) {
        setCurrentTime(totalDuration);
        stopPlayback();
        return;
      }

      setCurrentTime(nextTime);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, audioUrl, totalDuration, stopPlayback]);

  const handleSelectScene = (scene: SceneItem) => {
    setSelectedSceneId(scene.id);
    setPhotoLookupError(null);
    if (isPlaying) {
      startPlaybackFrom(scene.startTime);
    } else {
      setCurrentTime(scene.startTime);
      if (audioElRef.current && audioUrl) {
        audioElRef.current.currentTime = scene.startTime;
      }
    }
  };

  const handleUpdateSelectedScene = (patch: Partial<SceneItem>) => {
    setScenes((prev) =>
      prev.map((s) => (s.id === selectedSceneId ? { ...s, ...patch } : s))
    );
  };

  const handleAdjustStartTime = (delta: number) => {
    const next = Math.max(0, Number((selectedScene.startTime + delta).toFixed(1)));
    handleUpdateSelectedScene({ startTime: next });
    setCurrentTime(next);
  };

  const handleLookupPlayerPhoto = async (field: "primary" | "secondary") => {
    const rawName =
      field === "primary"
        ? selectedScene.playerName?.trim()
        : selectedScene.secondaryPlayerName?.trim();

    if (!rawName) {
      setPhotoLookupError("Masukkan nama pemain terlebih dahulu untuk mencari cutout.");
      return;
    }

    const matchedLocal = Object.entries(PLAYER_PHOTO_MAP).find(
      ([k]) => k.toLowerCase() === rawName.toLowerCase()
    );
    if (matchedLocal) {
      setPhotoLookupError(null);
      const isCutout = matchedLocal[1].endsWith(".png");
      handleUpdateSelectedScene(
        field === "primary"
          ? { photoUrl: matchedLocal[1], isCutout }
          : { secondaryPhotoUrl: matchedLocal[1] }
      );
      return;
    }

    setIsSearchingPhoto(true);
    setPhotoLookupError(null);
    try {
      const apiUrl = `/api/player-photo?name=${encodeURIComponent(rawName)}&cutout=1`;
      const res = await fetch(apiUrl);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Foto pemain tidak ditemukan di sumber terverifikasi.");
      }
      handleUpdateSelectedScene(
        field === "primary"
          ? { photoUrl: apiUrl, isCutout: true }
          : { secondaryPhotoUrl: apiUrl }
      );
    } catch (err) {
      setPhotoLookupError(
        err instanceof Error ? err.message : "Gagal mengambil cutout foto pemain."
      );
    } finally {
      setIsSearchingPhoto(false);
    }
  };

  const handleUploadCustomPhoto = (
    e: ChangeEvent<HTMLInputElement>,
    field: "primary" | "secondary"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      if (dataUrl) {
        setPhotoLookupError(null);
        const isPng = file.type === "image/png";
        handleUpdateSelectedScene(
          field === "primary"
            ? { photoUrl: dataUrl, isCutout: isPng }
            : { secondaryPhotoUrl: dataUrl }
        );
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSwitchDurationMode = (mode: DurationMode) => {
    stopPlayback();
    setDurationMode(mode);
    if (mode === "sync" && segmentTimings.length > 0) {
      if (isUsingBundledAudio) {
        setScenes((prev) =>
          prev.map((s, idx) => ({
            ...s,
            startTime: INITIAL_SCENES[idx]?.startTime ?? s.startTime,
          }))
        );
        setTotalDuration(BUNDLED_AUDIO_DURATION);
        setCurrentTime(0);
        return;
      }
      const { syncedScenes, totalDuration: syncedTotal } = syncScenesToParagraphTimings(
        scenes,
        segmentTimings
      );
      setScenes(syncedScenes);
      setTotalDuration(syncedTotal);
      setCurrentTime(0);
      return;
    }

    const target = mode === "60s" ? 60 : mode === "75s" ? 75 : mode === "90s" ? 90 : BUNDLED_AUDIO_DURATION;
    setScenes((prev) => scaleScenesToDuration(prev, target));
    setTotalDuration(target);
    setCurrentTime(0);
  };

  const handleCopyFullScript = async () => {
    const fullText = paragraphs.join("\n\n");
    const ok = await copyTextSafely(fullText);
    if (ok) {
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2200);
    }
  };

  const handleGenerateVoiceOver = async () => {
    stopPlayback();
    setIsGeneratingVoice(true);
    setVoiceError(null);
    setVoiceProgress("Menghubungkan ke generator suara dokumenter...");

    try {
      const response = await fetch("/api/voiceover/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paragraphs,
          stylePrompt,
          voiceName,
          naturalBreaths,
          pauseMs,
        }),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || `Gagal menghubungi server (${response.status})`);
      }

      if (!response.body) {
        throw new Error("Stream respons audio tidak tersedia.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          const lines = rawEvent.split("\n");
          let eventType = "message";
          let dataStr = "";

          for (const line of lines) {
            if (line.startsWith("event: ")) eventType = line.slice(7).trim();
            if (line.startsWith("data: ")) dataStr += line.slice(6);
          }

          if (!dataStr) continue;
          const payload = JSON.parse(dataStr);

          if (eventType === "progress") {
            setVoiceProgress(payload.message || "Memproses suara...");
          } else if (eventType === "error") {
            throw new Error(payload.error || "Sintesis suara gagal.");
          } else if (eventType === "complete") {
            const binary = atob(payload.audioBase64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: "audio/wav" });
            const nextUrl = URL.createObjectURL(blob);

            setAudioUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return nextUrl;
            });
            setAudioBase64(payload.audioBase64);
            setVoiceDuration(payload.totalDuration);
            setSegmentTimings(payload.segmentTimings || []);
            setIsUsingBundledAudio(false);

            const { syncedScenes, totalDuration: syncedTotal } = syncScenesToParagraphTimings(
              scenes,
              payload.segmentTimings || []
            );
            setScenes(syncedScenes);
            setTotalDuration(syncedTotal);
            setDurationMode("sync");
            setCurrentTime(0);
            setVoiceProgress("");
          }
        }
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "Terjadi kesalahan saat membuat suara.");
      setVoiceProgress("");
    } finally {
      setIsGeneratingVoice(false);
    }
  };

  const handleDownloadWav = () => {
    if (!audioUrl) return;
    const link = document.createElement("a");
    link.href = audioUrl;
    link.download = "narasi-bayern-munchen-2026-fenrir.wav";
    link.click();
  };

  const handleUploadCustomAudio = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    stopPlayback();
    setVoiceError(null);
    try {
      const arrBuf = await file.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
      const exactDur = Number(decoded.duration.toFixed(3));
      await ctx.close();

      const b64 = await blobToBase64(file);
      const nextUrl = URL.createObjectURL(file);
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setAudioBase64(b64);
      setVoiceDuration(exactDur);
      setIsUsingBundledAudio(false);
      setScenes((prev) => scaleScenesToDuration(prev, exactDur));
      setTotalDuration(exactDur);
      setDurationMode("sync");
      setCurrentTime(0);
    } catch {
      setVoiceError("Gagal membaca file audio. Gunakan format WAV atau MP3.");
    }
  };

  const handleExportVideo = async () => {
    if (isExporting) return;
    stopPlayback();
    setIsExporting(true);
    setExportError(null);
    setExportProgress({
      phase: "preparing",
      percent: 1,
      label: "Menyiapkan kanvas 720×1280 (9:16 IG)...",
    });

    try {
      const result = await exportAnimatedVideo({
        scenes,
        totalDuration,
        audioBase64: audioMuted ? null : audioBase64,
        bgmBase64: audioMuted || !bgmEnabled ? null : bgmBase64,
        bgmVolume,
        onProgress: (p) => setExportProgress(p),
      });

      const url = URL.createObjectURL(result.blob);
      setLastExportUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { url, filename: result.filename };
      });

      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = result.filename;
      anchor.click();
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Gagal mengekspor video. Coba lagi."
      );
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  const resetScriptToDefault = () => {
    setParagraphs(DEFAULT_PARAGRAPHS);
    setStylePrompt(DEFAULT_STYLE_PROMPT);
  };

  const supportsSecondaryPlayer =
    selectedScene.visualType === "duo-assist-card" ||
    selectedScene.visualType === "closing-poll" ||
    selectedScene.visualType === "outro-brand";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Hidden synchronized voice-over & documentary BGM players */}
      {audioUrl && (
        <audio
          ref={audioElRef}
          src={audioUrl}
          preload="auto"
          onEnded={() => {
            stopPlayback();
            setCurrentTime(totalDuration);
          }}
          className="hidden"
        />
      )}
      {bgmUrl && (
        <audio
          ref={bgmElRef}
          src={bgmUrl}
          preload="auto"
          loop
          className="hidden"
        />
      )}

      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="#storyboard"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            BolaCut Studio
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#storyboard" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Storyboard
            </a>
            <a href="#inspector" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Cutout &amp; Scene
            </a>
            <a href="#voiceover" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Narasi &amp; Audio
            </a>
            <a href="#preview" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Preview 9:16
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyFullScript}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                copiedScript
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
              }`}
              title="Salin seluruh naskah narasi FC Bayern München ke clipboard"
            >
              {copiedScript ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4 text-blue-700" />}
              <span>{copiedScript ? "Narasi Tersalin!" : "Salin Narasi"}</span>
            </button>

            <button
              type="button"
              onClick={handleExportVideo}
              disabled={isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Film className="h-4 w-4" />
              <span>{isExporting ? "Exporting..." : "Export 720p IG MP4"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1380px] px-4 py-6 sm:px-6 lg:py-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* LEFT WORKSPACE: Storyboard + Cutout Inspector + Narration/Audio */}
          <div className="space-y-8 lg:col-span-7">
            {/* Documentary Storyboard Grid */}
            <section id="storyboard" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h1 className="font-display text-xl font-bold text-slate-900 text-balance">
                    {DOCUMENTARY_TOPIC}
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    <span>{scenes.length} adegan dokumenter sinematik</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>PNG Cutout + Rim Light</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatPreciseClock(totalDuration)} total</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => (isPlaying ? stopPlayback() : startPlaybackFrom(0))}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{isPlaying ? "Pause Preview" : "Play Synced Preview"}</span>
                </button>
              </div>

              {/* Scene Grid */}
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {scenes.map((scene) => {
                  const isSelected = scene.id === selectedSceneId;
                  const isCurrentlyPlaying = isPlaying && activePlayback.scene.id === scene.id;

                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => handleSelectScene(scene)}
                      className={`group flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        isSelected || isCurrentlyPlaying
                          ? "border-blue-600 bg-blue-50/70"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between text-[11px] font-mono tabular-nums">
                        <span className={isSelected || isCurrentlyPlaying ? "font-bold text-blue-800" : "font-medium text-slate-500"}>
                          {String(scene.id).padStart(2, "0")}
                        </span>
                        <span className="text-slate-400">{formatClock(scene.startTime)}</span>
                      </div>
                      <span className="mt-1 w-full truncate text-[11px] font-semibold uppercase tracking-tight text-slate-800">
                        {scene.title}
                      </span>
                      {scene.playerName && (
                        <span className="mt-0.5 w-full truncate text-[10px] font-medium text-blue-700">
                          {scene.playerName}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Active Scene & Cutout Inspector */}
              <div id="inspector" className="mt-6 border-t border-slate-200 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-sm">
                    <span className="font-display font-bold text-slate-900">
                      Adegan {String(selectedScene.id).padStart(2, "0")}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-600">
                      Mulai{" "}
                      <span className="font-mono font-semibold tabular-nums text-blue-700">
                        {formatPreciseClock(selectedScene.startTime)}
                      </span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAdjustStartTime(-0.5)}
                        className="rounded border border-slate-200 px-2 py-0.5 text-xs font-mono text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        -0.5s
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdjustStartTime(0.5)}
                        className="rounded border border-slate-200 px-2 py-0.5 text-xs font-mono text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        +0.5s
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => startPlaybackFrom(selectedScene.startTime)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Putar Dari Sini</span>
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Kicker Label
                    </label>
                    <input
                      type="text"
                      value={selectedScene.kicker}
                      onChange={(e) => handleUpdateSelectedScene({ kicker: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Komposisi Motion Graphics
                    </label>
                    <select
                      value={selectedScene.visualType}
                      onChange={(e) =>
                        handleUpdateSelectedScene({ visualType: e.target.value as SceneVisualType })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {VISUAL_PRESETS.map((preset) => (
                        <option key={preset.value} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Judul Besar (Kinetic Headline)
                    </label>
                    <input
                      type="text"
                      value={selectedScene.title}
                      onChange={(e) => handleUpdateSelectedScene({ title: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Stempel / Nomor Punggung
                    </label>
                    <input
                      type="text"
                      placeholder="contoh: SEMPURNA!, 09, 2' & 19'"
                      value={selectedScene.stampText ?? ""}
                      onChange={(e) => handleUpdateSelectedScene({ stampText: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    Subtitle Narasi di Layar
                  </label>
                  <input
                    type="text"
                    value={selectedScene.subtitle}
                    onChange={(e) => handleUpdateSelectedScene({ subtitle: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                {/* Real Player Cutout Controls */}
                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <ImageIcon className="h-3.5 w-3.5 text-blue-700" />
                      <span>Cutout PNG Pemain &amp; Foto Pendukung</span>
                    </span>
                    {selectedScene.photoUrl && (
                      <div className="h-10 w-10 overflow-hidden rounded-md border border-slate-200 bg-slate-900 flex items-center justify-center">
                        <img
                          src={selectedScene.photoUrl}
                          alt={selectedScene.playerName || "Cutout pemain"}
                          className="h-full w-full object-contain"
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Nama Pemain / Pelatih / Aset
                      </label>
                      <input
                        type="text"
                        value={selectedScene.playerName ?? ""}
                        placeholder="contoh: Harry Kane"
                        onChange={(e) => handleUpdateSelectedScene({ playerName: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Pilih Cutout FC Bayern Tersedia
                      </label>
                      <select
                        value={
                          PLAYER_PRESETS.find((p) => p.url === selectedScene.photoUrl)?.url || ""
                        }
                        onChange={(e) => {
                          const found = PLAYER_PRESETS.find((p) => p.url === e.target.value);
                          if (found) {
                            setPhotoLookupError(null);
                            handleUpdateSelectedScene({
                              playerName: found.name,
                              photoUrl: found.url,
                              isCutout: found.url.endsWith(".png"),
                            });
                          }
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="">-- Pilih Cutout / Stadion --</option>
                        {PLAYER_PRESETS.map((p) => (
                          <option key={p.url} value={p.url}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSearchingPhoto}
                      onClick={() => handleLookupPlayerPhoto("primary")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>{isSearchingPhoto ? "Mencari & Cutout..." : "Auto Cari & Cutout PNG"}</span>
                    </button>

                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Ganti Foto Manual</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadCustomPhoto(e, "primary")}
                      />
                    </label>
                  </div>

                  {supportsSecondaryPlayer && (
                    <div className="border-t border-slate-200 pt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-500">
                          Pemain Kedua (Duet / Poll)
                        </label>
                        <input
                          type="text"
                          value={selectedScene.secondaryPlayerName ?? ""}
                          onChange={(e) =>
                            handleUpdateSelectedScene({ secondaryPlayerName: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      <div className="flex items-end gap-2">
                        <button
                          type="button"
                          disabled={isSearchingPhoto}
                          onClick={() => handleLookupPlayerPhoto("secondary")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Search className="h-3.5 w-3.5" />
                          <span>Auto Cutout 2</span>
                        </button>
                        <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                          <Upload className="h-3.5 w-3.5" />
                          <span>Foto 2</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleUploadCustomPhoto(e, "secondary")}
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {photoLookupError && (
                    <p className="text-[11px] font-medium text-red-600">{photoLookupError}</p>
                  )}
                </div>
              </div>

              {/* Duration & Audio Mix Controls */}
              <div className="mt-6 border-t border-slate-200 pt-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    Durasi Video Dokumenter
                  </span>
                  <div className="mt-2 inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      disabled={segmentTimings.length === 0}
                      onClick={() => handleSwitchDurationMode("sync")}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 ${
                        durationMode === "sync"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Sync Voice {voiceDuration ? `(${Math.round(voiceDuration)}s)` : ""}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchDurationMode("90s")}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        durationMode === "90s"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      90s
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchDurationMode("75s")}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        durationMode === "75s"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      75s
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchDurationMode("60s")}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        durationMode === "60s"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      60s
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBgmEnabled((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      bgmEnabled
                        ? "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    <Music className="h-3.5 w-3.5" />
                    <span>{bgmEnabled ? "Musik Dokumenter On" : "Musik Off"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAudioMuted((m) => !m)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      audioMuted
                        ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        : "border-slate-900 bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    {audioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    <span>{audioMuted ? "Muted" : "Audio On"}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Documentary Narration & Voice-Over Studio */}
            <section id="voiceover" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Naskah Narasi Terpisah &amp; Voice-Over
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    <span>{paragraphs.length} segmen narasi</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>Fakta Bayern München 2026 · Semua Kompetisi &amp; Badai Cedera</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>Sinkron otomatis ke {scenes.length} adegan</span>
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleCopyFullScript}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      copiedScript
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100"
                    }`}
                  >
                    {copiedScript ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedScript ? "Narasi Tersalin!" : "Salin Semua Narasi"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={resetScriptToDefault}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900 hover:underline cursor-pointer"
                  >
                    Reset Naskah
                  </button>
                </div>
              </div>

              {/* Separated Clean Copyable Script Box */}
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Naskah Narasi Siap Salin ({paragraphs.join(" ").split(/\s+/).filter(Boolean).length} kata)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyFullScript}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                  >
                    {copiedScript ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedScript ? "Tersalin!" : "Salin Teks"}</span>
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={6}
                  value={paragraphs.join("\n\n")}
                  onClick={(e) => e.currentTarget.select()}
                  className="mt-2.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 select-all focus:border-blue-600 focus:outline-none"
                />
              </div>

              {/* Voice & Delivery Settings */}
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Karakter Suara Narator
                  </label>
                  <select
                    value={voiceName}
                    onChange={(e) => setVoiceName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end gap-4">
                  <div className="flex-1">
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Volume Musik Latar ({Math.round(bgmVolume * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.05}
                      max={0.45}
                      step={0.01}
                      value={bgmVolume}
                      onChange={(e) => setBgmVolume(Number(e.target.value))}
                      className="w-full accent-blue-700"
                    />
                  </div>
                  <label className="flex items-center gap-2 pb-2 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={naturalBreaths}
                      onChange={(e) => setNaturalBreaths(e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-700"
                    />
                    <span>Napas Alami</span>
                  </label>
                </div>
              </div>

              <div className="mt-4">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Arahan Gaya Bicara (Prompt Narasi)
                </label>
                <textarea
                  rows={2}
                  value={stylePrompt}
                  onChange={(e) => setStylePrompt(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              {/* 8 Paragraphs Editor */}
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Editor Per Bagian ({paragraphs.length} Bagian)
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {paragraphs.join(" ").split(/\s+/).filter(Boolean).length} kata
                  </span>
                </div>

                {paragraphs.map((para, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-semibold">Bagian {idx + 1}</span>
                      {segmentTimings[idx] && (
                        <span className="font-mono tabular-nums text-blue-700">
                          {formatPreciseClock(segmentTimings[idx].startTime)} –{" "}
                          {formatPreciseClock(segmentTimings[idx].endTime)}
                        </span>
                      )}
                    </div>
                    <textarea
                      rows={2}
                      value={para}
                      onChange={(e) => {
                        const next = [...paragraphs];
                        next[idx] = e.target.value;
                        setParagraphs(next);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              {/* Generate Voice Action & Status */}
              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleGenerateVoiceOver}
                  disabled={isGeneratingVoice}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  <span>
                    {isGeneratingVoice ? "Merekam Suara Alami..." : "Generate Ulang Voice-Over"}
                  </span>
                </button>

                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer">
                  <Upload className="h-4 w-4" />
                  <span>Upload Voice-Over</span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={handleUploadCustomAudio}
                  />
                </label>

                {audioUrl && (
                  <button
                    type="button"
                    onClick={handleDownloadWav}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download .WAV</span>
                  </button>
                )}

                {!isUsingBundledAudio && (
                  <button
                    type="button"
                    onClick={() => {
                      stopPlayback();
                      void loadBundledAudio();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Pakai Audio Upload Fenrir</span>
                  </button>
                )}

                {voiceDuration !== null && audioUrl && (
                  <span className="text-xs font-mono tabular-nums text-blue-700">
                    {isUsingBundledAudio ? "Audio Upload Fenrir tersinkron" : "Siap diekspor"} ·{" "}
                    {voiceDuration.toFixed(1)}s
                  </span>
                )}
              </div>

              {voiceProgress && (
                <p className="mt-3 text-xs font-medium text-slate-600">{voiceProgress}</p>
              )}

              {voiceError && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {voiceError}
                </div>
              )}

              {audioUrl && (
                <div className="mt-4">
                  <audio controls src={audioUrl} className="h-10 w-full" />
                </div>
              )}
            </section>
          </div>

          {/* RIGHT WORKSPACE: Sticky 9:16 Video Player & 1080x1920 Export Controls */}
          <aside id="preview" className="lg:col-span-5 lg:sticky lg:top-20">
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono tabular-nums font-semibold text-slate-800">
                  Adegan {String(activePlayback.scene.id).padStart(2, "0")}/{scenes.length}
                </span>
                <span className="font-mono tabular-nums">
                  {formatPreciseClock(currentTime)} / {formatPreciseClock(totalDuration)}
                </span>
              </div>

              {/* 9:16 Live Animated Canvas */}
              <ScenePreviewCanvas
                scenes={scenes}
                currentTime={currentTime}
                totalDuration={totalDuration}
                isPlaying={isPlaying}
              />

              {/* Scrub Bar */}
              <div className="mt-4">
                <input
                  type="range"
                  min={0}
                  max={totalDuration}
                  step={0.05}
                  value={Math.min(currentTime, totalDuration)}
                  onChange={(e) => {
                    const t = Number(e.target.value);
                    setCurrentTime(t);
                    if (audioElRef.current && audioUrl) {
                      audioElRef.current.currentTime = t;
                    }
                    if (bgmElRef.current && bgmUrl) {
                      bgmElRef.current.currentTime = t % Math.max(1, bgmElRef.current.duration || 90);
                    }
                    if (isPlaying) {
                      playStartWallRef.current = performance.now();
                      playStartOffsetRef.current = t;
                    }
                  }}
                  aria-label="Timeline scrubber"
                  className="w-full accent-blue-700 cursor-pointer"
                />
              </div>

              {/* Playback Transport */}
              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      isPlaying
                        ? stopPlayback()
                        : startPlaybackFrom(currentTime >= totalDuration - 0.1 ? 0 : currentTime)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{isPlaying ? "Pause" : "Play Synced"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      stopPlayback();
                      setCurrentTime(0);
                      if (audioElRef.current && audioUrl) {
                        audioElRef.current.currentTime = 0;
                      }
                      if (bgmElRef.current && bgmUrl) {
                        bgmElRef.current.currentTime = 0;
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restart</span>
                  </button>
                </div>

                <span className="text-xs text-slate-500 truncate">
                  {audioUrl ? (bgmEnabled ? "Suara + Musik Tersinkron" : "Narasi Tersinkron") : "Preview Visual"}
                </span>
              </div>

              {/* Direct Local 720x1280 (9:16 720p Instagram) MP4 Export */}
              <div id="export" className="mt-5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={handleExportVideo}
                  disabled={isExporting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  <Film className="h-4 w-4" />
                  <span>
                    {isExporting
                      ? exportProgress?.label || "Mengekspor video..."
                      : `Export 720p IG MP4 (720×1280 · ${Math.round(totalDuration)}s)`}
                  </span>
                </button>
                <p className="mt-1.5 text-center text-[11px] text-slate-500">
                  Format vertikal 9:16 (720×1280, H.264 + AAC 48kHz, FastStart) siap upload Instagram Reels
                </p>

                {exportProgress && (
                  <div className="mt-3 space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-blue-600 transition-all duration-150"
                        style={{ width: `${exportProgress.percent}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500">
                      <span>{exportProgress.label}</span>
                      <span>{exportProgress.percent}%</span>
                    </div>
                  </div>
                )}

                {exportError && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {exportError}
                  </div>
                )}

                {lastExportUrl && !isExporting && (
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs">
                    <span className="font-medium text-blue-900 truncate">
                      Video siap: {lastExportUrl.filename}
                    </span>
                    <a
                      href={lastExportUrl.url}
                      download={lastExportUrl.filename}
                      className="ml-2 font-semibold text-blue-800 underline whitespace-nowrap shrink-0"
                    >
                      Unduh Ulang
                    </a>
                  </div>
                )}

              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
