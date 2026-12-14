import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { renderVideoFrame } from "../canvas/renderSceneFrame";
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

async function decodeAndResampleTo48k(
  audioBase64: string,
  targetDuration: number
): Promise<Float32Array> {
  const rawBuffer = base64ToArrayBuffer(audioBase64);
  const tempCtx = new AudioContext();
  const decoded = await tempCtx.decodeAudioData(rawBuffer.slice(0));
  await tempCtx.close();

  const sampleRate = 48000;
  const length = Math.max(sampleRate, Math.ceil(targetDuration * sampleRate));
  const offline = new OfflineAudioContext(1, length, sampleRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
}

async function tryWebCodecsMp4Export(params: {
  scenes: SceneItem[];
  totalDuration: number;
  audioBase64: string | null;
  width: number;
  height: number;
  fps: number;
  onProgress: (p: ExportProgress) => void;
}): Promise<ExportResult | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") {
    return null;
  }

  const { scenes, totalDuration, audioBase64, width, height, fps, onProgress } = params;
  const videoCodec = "avc1.42001f";
  const videoSupport = await VideoEncoder.isConfigSupported({
    codec: videoCodec,
    width,
    height,
    bitrate: 3_500_000,
    framerate: fps,
  });

  if (!videoSupport.supported) {
    return null;
  }

  let resampledAudio: Float32Array | null = null;
  let useAudio = Boolean(audioBase64) && typeof AudioEncoder !== "undefined" && typeof AudioData !== "undefined";

  if (useAudio) {
    const audioSupport = await AudioEncoder.isConfigSupported({
      codec: "mp4a.40.2",
      numberOfChannels: 1,
      sampleRate: 48000,
      bitrate: 128_000,
    });
    if (!audioSupport.supported) {
      return null;
    }
    onProgress({ phase: "preparing", percent: 5, label: "Menyiapkan audio narasi..." });
    resampledAudio = await decodeAndResampleTo48k(audioBase64!, totalDuration);
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width,
      height,
    },
    audio: resampledAudio
      ? {
          codec: "aac",
          numberOfChannels: 1,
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
    bitrate: 3_500_000,
    framerate: fps,
  });

  let audioEncoder: AudioEncoder | null = null;
  if (resampledAudio) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: "mp4a.40.2",
      numberOfChannels: 1,
      sampleRate: 48000,
      bitrate: 128_000,
    });

    const chunkSize = 1024;
    for (let offset = 0; offset < resampledAudio.length; offset += chunkSize) {
      if (encodeError) throw encodeError;
      const end = Math.min(resampledAudio.length, offset + chunkSize);
      const slice = resampledAudio.subarray(offset, end);
      const audioData = new AudioData({
        format: "f32",
        sampleRate: 48000,
        numberOfFrames: slice.length,
        numberOfChannels: 1,
        timestamp: Math.round((offset / 48000) * 1_000_000),
        data: new Float32Array(slice),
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
        label: `Merender frame ${f + 1} / ${totalFrames}...`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress({ phase: "finalizing", percent: 97, label: "Menyatukan file MP4..." });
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
    filename: "man-utd-vs-crystal-palace-9x16.mp4",
    mimeType: "video/mp4",
  };
}

async function fallbackMediaRecorderExport(params: {
  scenes: SceneItem[];
  totalDuration: number;
  audioBase64: string | null;
  width: number;
  height: number;
  fps: number;
  onProgress: (p: ExportProgress) => void;
}): Promise<ExportResult> {
  const { scenes, totalDuration, audioBase64, width, height, fps, onProgress } = params;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context tidak tersedia.");

  const stream = canvas.captureStream(fps);
  let audioCtx: AudioContext | null = null;
  let sourceNode: AudioBufferSourceNode | null = null;

  if (audioBase64) {
    audioCtx = new AudioContext();
    const decoded = await audioCtx.decodeAudioData(base64ToArrayBuffer(audioBase64));
    const dest = audioCtx.createMediaStreamDestination();
    sourceNode = audioCtx.createBufferSource();
    sourceNode.buffer = decoded;
    sourceNode.connect(dest);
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
    videoBitsPerSecond: 3_500_000,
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
  if (sourceNode) sourceNode.start(0);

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
    filename: `man-utd-vs-crystal-palace-9x16.${ext}`,
    mimeType: blob.type,
  };
}

export async function exportAnimatedVideo(params: {
  scenes: SceneItem[];
  totalDuration: number;
  audioBase64: string | null;
  onProgress: (p: ExportProgress) => void;
}): Promise<ExportResult> {
  const width = 720;
  const height = 1280;
  const fps = 30;

  try {
    const mp4 = await tryWebCodecsMp4Export({
      ...params,
      width,
      height,
      fps,
    });
    if (mp4) return mp4;
  } catch (err) {
    console.warn("WebCodecs fast MP4 export fell back to MediaRecorder:", err);
  }

  return fallbackMediaRecorderExport({
    ...params,
    width,
    height,
    fps,
  });
}
