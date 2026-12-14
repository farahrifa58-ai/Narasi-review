import { useEffect, useRef } from "react";
import { renderVideoFrame } from "../canvas/renderSceneFrame";
import { getActiveSceneAtTime, SceneItem } from "../data/scenesData";

interface ScenePreviewCanvasProps {
  scenes: SceneItem[];
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
}

export function ScenePreviewCanvas({
  scenes,
  currentTime,
  totalDuration,
}: ScenePreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { scene, index } = getActiveSceneAtTime(scenes, currentTime);
    renderVideoFrame(
      ctx,
      canvas.width,
      canvas.height,
      scene,
      index,
      scenes.length,
      currentTime,
      totalDuration
    );
  }, [scenes, currentTime, totalDuration]);

  return (
    <div className="relative mx-auto w-full max-w-[360px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm aspect-[9/16]">
      <canvas
        ref={canvasRef}
        width={720}
        height={1280}
        className="h-full w-full block"
      />
    </div>
  );
}
