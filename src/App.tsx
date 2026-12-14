import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Film,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ScenePreviewCanvas } from "./components/ScenePreviewCanvas";
import {
  DEFAULT_PARAGRAPHS,
  DEFAULT_STYLE_PROMPT,
  DEFAULT_TOTAL_DURATION,
  getActiveSceneAtTime,
  INITIAL_SCENES,
  scaleScenesToDuration,
  SceneItem,
  SceneVisualType,
  SegmentTiming,
  syncScenesToParagraphTimings,
  VOICE_OPTIONS,
} from "./data/scenesData";
import { exportAnimatedVideo, ExportProgress } from "./utils/exportVideo";

type DurationMode = "sync" | "90s" | "50s" | "25s";

const VISUAL_PRESETS: Array<{ value: SceneVisualType; label: string }> = [
  { value: "mu-shock-graph", label: "Grafik Naik-Turun & Pemain Terkejut" },
  { value: "tactical-notes", label: "Papan Catatan Taktik" },
  { value: "match-spotlight", label: "Sorotan Duel Tengah Lapangan" },
  { value: "why-lost-triad", label: "Tiga Tanda Tanya Kekalahan" },
  { value: "palace-high-press", label: "Gelombang Pressing Palace" },
  { value: "weakness-radar", label: "Radar Titik Lemah MU" },
  { value: "midfield-turnover", label: "Hilang Bola di Area Tengah" },
  { value: "palace-counter-arrows", label: "Panah Transisi Balik Palace" },
  { value: "reason-one-finishing", label: "Alasan #01 Efektivitas Serangan" },
  { value: "possession-trap", label: "Statistik Penguasaan Bola 64%" },
  { value: "rushed-shot-wide", label: "Tembakan Terburu-buru Melebar" },
  { value: "crowded-box-save", label: "Kotak Penalti Padat & Penyelamatan" },
  { value: "reason-two-transition", label: "Alasan #02 Transisi Bertahan" },
  { value: "wingback-overlap", label: "Bek Sayap Terlalu Tinggi Naik" },
  { value: "open-flank-hazard", label: "Zona Kosong di Belakang Sayap" },
  { value: "fast-break-duel", label: "Serangan Balik Kilat 1v1" },
  { value: "reason-three-tempo", label: "Alasan #03 Tempo Mudah Terbaca" },
  { value: "low-block-wall", label: "Blok Rendah 5-4-1 Palace" },
  { value: "sideways-passing", label: "Aliran Umpan Menyamping" },
  { value: "blocked-penetration", label: "Serangan Mental di Dinding" },
  { value: "not-the-end-dawn", label: "Evaluasi Tim & Bangkit Lagi" },
  { value: "alarm-composure", label: "Alarm Keras & Ketenangan" },
  { value: "compact-back-four", label: "Garis Pertahanan Rapat" },
  { value: "fan-poll-backdrop", label: "Latar Diskusi Suporter" },
  { value: "three-factors-choice", label: "3 Pilihan Faktor Kekalahan" },
];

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

export default function App() {
  const [scenes, setScenes] = useState<SceneItem[]>(INITIAL_SCENES);
  const [selectedSceneId, setSelectedSceneId] = useState<number>(1);
  const [durationMode, setDurationMode] = useState<DurationMode>("90s");
  const [totalDuration, setTotalDuration] = useState<number>(DEFAULT_TOTAL_DURATION);

  // Playback state
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [audioMuted, setAudioMuted] = useState<boolean>(false);

  // Voice-Over state
  const [paragraphs, setParagraphs] = useState<string[]>(DEFAULT_PARAGRAPHS);
  const [stylePrompt, setStylePrompt] = useState<string>(DEFAULT_STYLE_PROMPT);
  const [voiceName, setVoiceName] = useState<string>("Puck");
  const [naturalBreaths, setNaturalBreaths] = useState<boolean>(true);
  const [pauseMs, setPauseMs] = useState<number>(260);

  const [isGeneratingVoice, setIsGeneratingVoice] = useState<boolean>(false);
  const [voiceProgress, setVoiceProgress] = useState<string>("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [voiceDuration, setVoiceDuration] = useState<number | null>(null);
  const [segmentTimings, setSegmentTimings] = useState<SegmentTiming[]>([]);

  // Export state
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastExportUrl, setLastExportUrl] = useState<{ url: string; filename: string } | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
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

  // Clean up object URLs on change/unmount
  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    return () => {
      if (lastExportUrl) URL.revokeObjectURL(lastExportUrl.url);
    };
  }, [lastExportUrl]);

  // Sync audio mute state
  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.muted = audioMuted;
    }
  }, [audioMuted]);

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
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
        audio.currentTime = Math.min(clampedStart, Math.max(0, (audio.duration || totalDuration) - 0.05));
        audio.muted = audioMuted;
        audio.play().catch(() => {
          // If autoplay policy blocks audio, visual animation still runs cleanly.
        });
      }
    },
    [audioMuted, audioUrl, totalDuration]
  );

  // Master 60fps animation loop synced with audio element when audio is active
  useEffect(() => {
    if (!isPlaying) return;

    const tick = () => {
      const audio = audioElRef.current;
      let nextTime: number;

      if (audio && audioUrl && !audio.paused && !audio.ended) {
        nextTime = audio.currentTime;
      } else {
        nextTime = playStartOffsetRef.current + (performance.now() - playStartWallRef.current) / 1000;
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

  const handleSwitchDurationMode = (mode: DurationMode) => {
    stopPlayback();
    setDurationMode(mode);
    if (mode === "sync" && segmentTimings.length > 0) {
      const { syncedScenes, totalDuration: syncedTotal } = syncScenesToParagraphTimings(
        scenes,
        segmentTimings
      );
      setScenes(syncedScenes);
      setTotalDuration(syncedTotal);
      setCurrentTime(0);
      return;
    }

    const target = mode === "25s" ? 25 : mode === "50s" ? 50 : 90;
    setScenes((prev) => scaleScenesToDuration(prev, target));
    setTotalDuration(target);
    setCurrentTime(0);
  };

  const handleGenerateVoiceOver = async () => {
    stopPlayback();
    setIsGeneratingVoice(true);
    setVoiceError(null);
    setVoiceProgress("Menghubungkan ke generator suara alami...");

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

            // Automatically sync all 25 scenes to the exact spoken paragraph durations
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
    link.download = "voiceover-man-utd-vs-crystal-palace.wav";
    link.click();
  };

  const handleExportVideo = async () => {
    if (isExporting) return;
    stopPlayback();
    setIsExporting(true);
    setExportError(null);
    setExportProgress({ phase: "preparing", percent: 2, label: "Menyiapkan kanvas 9:16..." });

    try {
      const result = await exportAnimatedVideo({
        scenes,
        totalDuration,
        audioBase64: audioMuted ? null : audioBase64,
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Hidden synchronized audio player */}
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

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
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
              Scene Editor
            </a>
            <a href="#voiceover" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Voice Over
            </a>
            <a href="#preview" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              9:16 Preview
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleExportVideo}
              disabled={isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Film className="h-4 w-4" />
              <span>{isExporting ? "Exporting..." : "Export 9:16 MP4"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1380px] px-4 py-6 sm:px-6 lg:py-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* LEFT WORKSPACE: 25 Scenes + Inspector + Voice-Over Studio */}
          <div className="space-y-8 lg:col-span-7">
            {/* 25 Animated Scenes Grid */}
            <section id="storyboard" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h1 className="font-display text-xl font-bold text-slate-900 text-balance">
                    Manchester United vs Crystal Palace — 25 Scene Review
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    <span>25 animated scenes</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>9:16 vertical format</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatPreciseClock(totalDuration)} total</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => (isPlaying ? stopPlayback() : startPlaybackFrom(0))}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{isPlaying ? "Pause Preview" : "Play Synced Preview"}</span>
                </button>
              </div>

              {/* 25-Scene Grid */}
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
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
                          ? "border-emerald-600 bg-emerald-50/70"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between text-[11px] font-mono tabular-nums">
                        <span className={isSelected || isCurrentlyPlaying ? "font-bold text-emerald-800" : "font-medium text-slate-500"}>
                          {String(scene.id).padStart(2, "0")}
                        </span>
                        <span className="text-slate-400">{formatClock(scene.startTime)}</span>
                      </div>
                      <span className="mt-1 w-full truncate text-[11px] font-semibold uppercase tracking-tight text-slate-800">
                        {scene.title}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Scene Inspector (separated cleanly via hairline border, no nested card) */}
              <div id="inspector" className="mt-6 border-t border-slate-200 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-sm">
                    <span className="font-display font-bold text-slate-900">
                      Scene {String(selectedScene.id).padStart(2, "0")}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-600">
                      Starts at{" "}
                      <span className="font-mono font-semibold tabular-nums text-emerald-700">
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Play From Here</span>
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
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Scene Visual Choreography
                    </label>
                    <select
                      value={selectedScene.visualType}
                      onChange={(e) =>
                        handleUpdateSelectedScene({ visualType: e.target.value as SceneVisualType })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      {VISUAL_PRESETS.map((preset) => (
                        <option key={preset.value} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-3 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Scoreboard Headline
                    </label>
                    <input
                      type="text"
                      value={selectedScene.title}
                      onChange={(e) => handleUpdateSelectedScene({ title: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      On-Screen Subtitle
                    </label>
                    <input
                      type="text"
                      value={selectedScene.subtitle}
                      onChange={(e) => handleUpdateSelectedScene({ subtitle: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Story Video Duration Preset */}
              <div className="mt-6 border-t border-slate-200 pt-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    Story Video Duration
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
                      90s Full
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchDurationMode("50s")}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        durationMode === "50s"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      50s Fast
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchDurationMode("25s")}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        durationMode === "25s"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      25s Quick
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setAudioMuted((m) => !m)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    audioMuted
                      ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      : "border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800"
                  }`}
                >
                  {audioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  <span>{audioMuted ? "Audio Muted" : "Audio On"}</span>
                </button>
              </div>
            </section>

            {/* Natural Indonesian Voice-Over Studio */}
            <section id="voiceover" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Natural Indonesian Voice-Over Studio
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    <span>7 segmen narasi</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>Jeda elipsis &amp; tarikan napas alami</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>Sinkron otomatis ke 25 scene</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={resetScriptToDefault}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 hover:underline cursor-pointer"
                >
                  Reset Naskah Awal
                </button>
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
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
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
                      Jeda Antar Paragraf ({pauseMs} ms)
                    </label>
                    <input
                      type="range"
                      min={120}
                      max={480}
                      step={20}
                      value={pauseMs}
                      onChange={(e) => setPauseMs(Number(e.target.value))}
                      className="w-full accent-emerald-700"
                    />
                  </div>
                  <label className="flex items-center gap-2 pb-2 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={naturalBreaths}
                      onChange={(e) => setNaturalBreaths(e.target.checked)}
                      className="h-4 w-4 rounded accent-emerald-700"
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
                  rows={3}
                  value={stylePrompt}
                  onChange={(e) => setStylePrompt(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              {/* 7 Paragraphs Editor */}
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Naskah Review Pertandingan (7 Bagian)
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
                        <span className="font-mono tabular-nums text-emerald-700">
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
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-emerald-600 focus:outline-none"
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
                    {isGeneratingVoice ? "Merekam Suara Alami..." : "Generate Natural Voice-Over"}
                  </span>
                </button>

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

                {voiceDuration !== null && (
                  <span className="text-xs font-mono tabular-nums text-emerald-700">
                    Siap dimux · Durasi {voiceDuration.toFixed(1)}s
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

          {/* RIGHT WORKSPACE: Sticky 9:16 Video Player & Export Controls */}
          <aside id="preview" className="lg:col-span-5 lg:sticky lg:top-20">
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono tabular-nums font-semibold text-slate-800">
                  Scene {String(activePlayback.scene.id).padStart(2, "0")}/25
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
                    if (isPlaying) {
                      playStartWallRef.current = performance.now();
                      playStartOffsetRef.current = t;
                    }
                  }}
                  aria-label="Timeline scrubber"
                  className="w-full accent-emerald-700 cursor-pointer"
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
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restart</span>
                  </button>
                </div>

                <span className="text-xs text-slate-500 truncate">
                  {audioUrl ? "Audio Tersinkron" : "Preview Visual"}
                </span>
              </div>

              {/* Direct Local MP4 Export (Zero Chunk Upload Failures) */}
              <div id="export" className="mt-5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={handleExportVideo}
                  disabled={isExporting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  <Film className="h-4 w-4" />
                  <span>
                    {isExporting
                      ? exportProgress?.label || "Mengekspor video..."
                      : `Export 9:16 MP4 (${Math.round(totalDuration)}s)`}
                  </span>
                </button>

                {!audioBase64 && (
                  <p className="mt-2 text-center text-[11px] text-slate-500">
                    Tips: Klik &ldquo;Generate Natural Voice-Over&rdquo; terlebih dahulu agar video MP4 menyertakan narasi suara alami.
                  </p>
                )}

                {exportProgress && (
                  <div className="mt-3 space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-150"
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
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
                    <span className="font-medium text-emerald-900 truncate">
                      Video siap: {lastExportUrl.filename}
                    </span>
                    <a
                      href={lastExportUrl.url}
                      download={lastExportUrl.filename}
                      className="ml-2 font-semibold text-emerald-800 underline whitespace-nowrap shrink-0"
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
