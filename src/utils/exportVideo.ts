import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { preloadAllScenePhotos, renderVideoFrame } from "../canvas/renderSceneFrame";
import { getActiveSceneAtTime, SceneItem } from "../data/scenesData";

export interface ExportProgress {
  phase: "preparing" | "encoding" | "finalizing";
  percent: number;
  label: string;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function decodeAndMixTo48k(
  audioBase64: string | null,
  bgmBase64: string | null,
  bgmVolume: number,
  targetDuration: number,
  channels: 1 | 2
): Promise<Float32Array[] | null> {
  if (!audioBase64 && !bgmBase64) return null;

  const tempCtx = new AudioContext();
  const voiceBuf = audioBase64
    ? await tempCtx.decodeAudioData(base64ToArrayBuffer(audioBase64).slice(0))
    : null;
  const bgmBuf = bgmBase64
    ? await tempCtx.decodeAudioData(base64ToArrayBuffer(bgmBase64).slice(0))
    : null;
  await tempCtx.close();

  const sampleRate = 48000;
  const length = Math.max(sampleRate, Math.ceil(targetDuration * sampleRate));
  const offline = new OfflineAudioContext(channels, length, sampleRate);

  if (voiceBuf) {
    const src = offline.createBufferSource();
    src.buffer = voiceBuf;
    const gain = offline.createGain();
    gain.gain.value = 1.0;
    src.connect(gain);
    gain.connect(offline.destination);
    src.start(0);
  }

  if (bgmBuf) {
    const bgmSrc = offline.createBufferSource();
    bgmSrc.buffer = bgmBuf;
    bgmSrc.loop = true;
    const bgmGain = offline.createGain();
    const vol = Math.max(0.05, Math.min(0.6, bgmVolume));
    const fadeStart = Math.max(0, targetDuration - 2.5);
    bgmGain.gain.setValueAtTime(vol, 0);
    bgmGain.gain.setValueAtTime(vol, fadeStart);
    bgmGain.gain.linearRampToValueAtTime(0.0001, targetDuration);
    bgmSrc.connect(bgmGain);
    bgmGain.connect(offline.destination);
    bgmSrc.start(0);
  }

  const rendered = await offline.startRendering();
  const out: Float32Array[] = [];
  for (let ch = 0; ch < channels; ch++) {
    out.push(rendered.getChannelData(ch));
  }
  return out;
}

async function pickSupportedH264Codec(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<string | null> {
  // Prefer Instagram-standard Main/High L3.1 profiles for 720x1280 9:16
  const candidates = [
    "avc1.4d001f", // Main Profile L3.1 (native 720p Instagram Reels)
    "avc1.64001f", // High Profile L3.1 (native 720p)
    "avc1.42001f", // Baseline L3.1 (720p)
    "avc1.640028", // High Profile L4.0
    "avc1.4d002a", // Main Profile L4.2
  ];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (support.supported) return codec;
    } catch {
      // try next codec profile
    }
  }
  return null;
}

async function pickSupportedAudioChannels(): Promise<1 | 2 | null> {
  for (const ch of [2, 1] as const) {
    try {
      const audioSupport = await AudioEncoder.isConfigSupported({
        codec: "mp4a.40.2",
        numberOfChannels: ch,
        sampleRate: 48000,
        bitrate: 128_000,
      });
      if (audioSupport.supported) return ch;
    } catch {
      // try next channel count
    }
  }
  return null;
}

async function tryWebCodecsMp4Export(params: {
  scenes: SceneItem[];
  totalDuration: number;
  audioBase64: string | null;
  bgmBase64: string | null;
  bgmVolume: number;
  width: number;
  height: number;
  fps: number;
  onProgress: (p: ExportProgress) => void;
}): Promise<ExportResult | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") {
    return null;
  }

  const {
    scenes,
    totalDuration,
    audioBase64,
    bgmBase64,
    bgmVolume,
    width,
    height,
    fps,
    onProgress,
  } = params;

  const bitrate = 3_800_000;
  const videoCodec = await pickSupportedH264Codec(width, height, fps, bitrate);
  if (!videoCodec) {
    return null;
  }

  let resampledChannels: Float32Array[] | null = null;
  let audioChannels: 1 | 2 = 2;
  const hasAnyAudio = Boolean(audioBase64 || bgmBase64);
  const useAudio =
    hasAnyAudio && typeof AudioEncoder !== "undefined" && typeof AudioData !== "undefined";

  if (useAudio) {
    const supportedCh = await pickSupportedAudioChannels();
    if (!supportedCh) {
      return null;
    }
    audioChannels = supportedCh;
    onProgress({
      phase: "preparing",
      percent: 5,
      label: "Menggabungkan narasi & musik dokumenter...",
    });
    resampledChannels = await decodeAndMixTo48k(
      audioBase64,
      bgmBase64,
      bgmVolume,
      totalDuration,
      audioChannels
    );
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width,
      height,
    },
    audio: resampledChannels
      ? {
          codec: "aac",
          numberOfChannels: audioChannels,
          sampleRate: 48000,
        }
      : undefined,
    fastStart: "in-memory",
  });

  let encodeError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: videoCodec,
    width,
    height,
    bitrate,
    framerate: fps,
  });

  let audioEncoder: AudioEncoder | null = null;
  if (resampledChannels && resampledChannels.length > 0) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: "mp4a.40.2",
      numberOfChannels: audioChannels,
      sampleRate: 48000,
      bitrate: 128_000,
    });

    const totalSamples = resampledChannels[0].length;
    const chunkSize = 1024;
    for (let offset = 0; offset < totalSamples; offset += chunkSize) {
      if (encodeError) throw encodeError;
      const frames = Math.min(chunkSize, totalSamples - offset);
      const planar = new Float32Array(frames * audioChannels);
      for (let ch = 0; ch < audioChannels; ch++) {
        planar.set(resampledChannels[ch].subarray(offset, offset + frames), ch * frames);
      }
      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate: 48000,
        numberOfFrames: frames,
        numberOfChannels: audioChannels,
        timestamp: Math.round((offset / 48000) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context tidak tersedia.");

  const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));
  const frameDurationUs = Math.round((1 / fps) * 1_000_000);

  for (let f = 0; f < totalFrames; f++) {
    if (encodeError) throw encodeError;

    const t = f / fps;
    const { scene, index } = getActiveSceneAtTime(scenes, t);
    renderVideoFrame(ctx, width, height, scene, index, scenes.length, t, totalDuration);

    const frame = new VideoFrame(canvas, {
      timestamp: Math.round(t * 1_000_000),
      duration: frameDurationUs,
    });
    videoEncoder.encode(frame, { keyFrame: f % (fps * 2) === 0 });
    frame.close();

    while (videoEncoder.encodeQueueSize > 8) {
      await new Promise((r) => setTimeout(r, 10));
    }

    if (f % 15 === 0 || f === totalFrames - 1) {
      const pct = Math.min(94, Math.round(10 + ((f + 1) / totalFrames) * 84));
      onProgress({
        phase: "encoding",
        percent: pct,
        label: `Merender 720p (9:16 IG) frame ${f + 1} / ${totalFrames}...`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress({ phase: "finalizing", percent: 97, label: "Menyatukan MP4 720p Instagram..." });
  await videoEncoder.flush();
  videoEncoder.close();

  if (audioEncoder) {
    await audioEncoder.flush();
    audioEncoder.close();
  }

  if (encodeError) throw encodeError;

  muxer.finalize();
  const blob = new Blob([target.buffer], { type: "video/mp4" });
  return {
    blob,
    filename: "bayern-munchen-2026-9x16-720p.mp4",
    mimeType: "video/mp4",
  };
}

async function fallbackMediaRecorderExport(params: {
  scenes: SceneItem[];
  totalDuration: number;
  audioBase64: string | null;
  bgmBase64: string | null;
  bgmVolume: number;
  width: number;
  height: number;
  fps: number;
  onProgress: (p: ExportProgress) => void;
}): Promise<ExportResult> {
  const { scenes, totalDuration, audioBase64, bgmBase64, bgmVolume, width, height, fps, onProgress } =
    params;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context tidak tersedia.");

  const stream = canvas.captureStream(fps);
  let audioCtx: AudioContext | null = null;
  const startedSources: AudioBufferSourceNode[] = [];

  if (audioBase64 || bgmBase64) {
    audioCtx = new AudioContext();
    const dest = audioCtx.createMediaStreamDestination();

    if (audioBase64) {
      const decoded = await audioCtx.decodeAudioData(base64ToArrayBuffer(audioBase64));
      const src = audioCtx.createBufferSource();
      src.buffer = decoded;
      src.connect(dest);
      startedSources.push(src);
    }

    if (bgmBase64) {
      const decodedBgm = await audioCtx.decodeAudioData(base64ToArrayBuffer(bgmBase64));
      const bgmSrc = audioCtx.createBufferSource();
      bgmSrc.buffer = decodedBgm;
      bgmSrc.loop = true;
      const gain = audioCtx.createGain();
      gain.gain.value = bgmVolume;
      bgmSrc.connect(gain);
      gain.connect(dest);
      startedSources.push(bgmSrc);
    }

    dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
  }

  const candidateTypes = [
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const selectedType = candidateTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "";
  const ext = selectedType.includes("mp4") ? "mp4" : "webm";

  const recorder = new MediaRecorder(stream, {
    ...(selectedType ? { mimeType: selectedType } : {}),
    videoBitsPerSecond: 5_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selectedType || `video/${ext}` }));
    };
  });

  recorder.start(500);
  startedSources.forEach((s) => s.start(0));

  const startMs = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = (performance.now() - startMs) / 1000;
      const clamped = Math.min(totalDuration, elapsed);
      const { scene, index } = getActiveSceneAtTime(scenes, clamped);
      renderVideoFrame(ctx, width, height, scene, index, scenes.length, clamped, totalDuration);

      const pct = Math.min(96, Math.round((clamped / totalDuration) * 96));
      onProgress({
        phase: "encoding",
        percent: pct,
        label: `Merekam video ${clamped.toFixed(1)}s / ${totalDuration.toFixed(1)}s...`,
      });

      if (elapsed >= totalDuration) {
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  onProgress({ phase: "finalizing", percent: 98, label: "Menyelesaikan ekspor..." });
  recorder.stop();
  if (audioCtx) {
    await audioCtx.close();
  }
  const blob = await stopped;

  return {
    blob,
    filename: `bayern-munchen-2026-9x16-720p.${ext}`,
    mimeType: blob.type,
  };
}

export async function exportAnimatedVideo(params: {
  scenes: SceneItem[];
  totalDuration: number;
  audioBase64: string | null;
  bgmBase64?: string | null;
  bgmVolume?: number;
  onProgress: (p: ExportProgress) => void;
}): Promise<ExportResult> {
  const fps = 30;
  const width = 720;
  const height = 1280;
  const bgmBase64 = params.bgmBase64 ?? null;
  const bgmVolume = params.bgmVolume ?? 0.16;

  params.onProgress({
    phase: "preparing",
    percent: 2,
    label: "Memuat cutout pemain Bayern & aset 720p...",
  });
  await preloadAllScenePhotos(params.scenes);

  // Native 720x1280 (9:16 720p) WebCodecs MP4 with Instagram H.264 + AAC-LC fastStart
  try {
    const mp4 = await tryWebCodecsMp4Export({
      scenes: params.scenes,
      totalDuration: params.totalDuration,
      audioBase64: params.audioBase64,
      bgmBase64,
      bgmVolume,
      width,
      height,
      fps,
      onProgress: params.onProgress,
    });
    if (mp4) return mp4;
  } catch (err) {
    console.warn(`WebCodecs MP4 export ${width}x${height} fallback:`, err);
  }

  return fallbackMediaRecorderExport({
    scenes: params.scenes,
    totalDuration: params.totalDuration,
    audioBase64: params.audioBase64,
    bgmBase64,
    bgmVolume,
    width,
    height,
    fps,
    onProgress: params.onProgress,
  });
}
