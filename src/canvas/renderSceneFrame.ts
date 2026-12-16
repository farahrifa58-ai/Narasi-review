import { SceneItem } from "../data/scenesData";

const BASE_W = 720;
const BASE_H = 1280;

// Global CORS-safe image cache for real player cutouts & stadium photos
const imageCache = new Map<string, HTMLImageElement>();
const loadingPromises = new Map<string, Promise<HTMLImageElement | null>>();
const featheredCutoutCache = new Map<string, HTMLCanvasElement>();
const imageListeners = new Set<() => void>();

export function subscribeImageUpdates(cb: () => void): () => void {
  imageListeners.add(cb);
  return () => imageListeners.delete(cb);
}

export function loadPhotoAsset(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  const cached = imageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  const existing = loadingPromises.get(url);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageCache.set(url, img);
      loadingPromises.delete(url);
      imageListeners.forEach((cb) => cb());
      resolve(img);
    };
    img.onerror = () => {
      loadingPromises.delete(url);
      resolve(null);
    };
    img.src = url;
  });

  loadingPromises.set(url, promise);
  return promise;
}

export async function preloadAllScenePhotos(scenes: SceneItem[]): Promise<void> {
  const urls = new Set<string>();
  for (const s of scenes) {
    if (s.photoUrl) urls.add(s.photoUrl);
    if (s.secondaryPhotoUrl) urls.add(s.secondaryPhotoUrl);
    if (s.backdropUrl) urls.add(s.backdropUrl);
  }
  await Promise.all(Array.from(urls).map((u) => loadPhotoAsset(u)));
}

function getCachedPhoto(url?: string): HTMLImageElement | null {
  if (!url) return null;
  const cached = imageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return cached;
  }
  void loadPhotoAsset(url);
  return null;
}

function getFeatheredCutout(url: string, img: HTMLImageElement): HTMLCanvasElement | HTMLImageElement {
  const cached = featheredCutoutCache.get(url);
  if (cached) return cached;

  if (typeof document === "undefined") return img;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext("2d");
  if (!g) return img;

  g.drawImage(img, 0, 0);
  // Feather bottom 16% cleanly so waist-up cutouts dissolve smoothly into dark navy scenes
  g.globalCompositeOperation = "destination-out";
  const fadeStart = c.height * 0.82;
  const grad = g.createLinearGradient(0, fadeStart, 0, c.height);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(0,0,0,1)");
  g.fillStyle = grad;
  g.fillRect(0, fadeStart, c.width, c.height - fadeStart);
  g.globalCompositeOperation = "source-over";

  featheredCutoutCache.set(url, c);
  return c;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  zoom = 1.0,
  focusY = 0.22
) {
  const imgAspect = img.naturalWidth / img.naturalHeight;
  const boxAspect = w / h;
  let drawW = w;
  let drawH = h;

  if (imgAspect > boxAspect) {
    drawH = h * zoom;
    drawW = drawH * imgAspect;
  } else {
    drawW = w * zoom;
    drawH = drawW / imgAspect;
  }

  const dx = x + (w - drawW) * 0.5;
  const dy = y + (h - drawH) * focusY;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function drawEditorialBackdrop(
  ctx: CanvasRenderingContext2D,
  t: number,
  backdropUrl?: string,
  showGrid = true
) {
  // Deep midnight navy editorial gradient
  const bg = ctx.createRadialGradient(BASE_W * 0.5, BASE_H * 0.34, 40, BASE_W * 0.5, BASE_H * 0.45, 780);
  bg.addColorStop(0, "#0C296B");
  bg.addColorStop(0.52, "#06153A");
  bg.addColorStop(1, "#020714");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, BASE_W, BASE_H);

  // Subtle night stadium background integration with calm virtual camera drift
  const stadiumImg = getCachedPhoto(backdropUrl);
  if (stadiumImg) {
    ctx.save();
    ctx.globalAlpha = 0.16;
    const zoom = 1.03 + Math.sin(t * 0.12) * 0.025;
    drawCoverImage(ctx, stadiumImg, 0, 0, BASE_W, BASE_H * 0.72, zoom, 0.38);
    ctx.restore();

    const mask = ctx.createLinearGradient(0, 0, 0, BASE_H * 0.76);
    mask.addColorStop(0, "rgba(2, 7, 20, 0.55)");
    mask.addColorStop(0.45, "rgba(6, 21, 58, 0.62)");
    mask.addColorStop(1, "rgba(2, 7, 20, 0.98)");
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, BASE_W, BASE_H * 0.76);
  }

  // Atmospheric Bayern Crimson + electric-blue radial light sweep
  const glowX = BASE_W * (0.5 + Math.sin(t * 0.18) * 0.09);
  const glow = ctx.createRadialGradient(glowX, 410, 12, glowX, 410, 420);
  glow.addColorStop(0, "rgba(56, 189, 248, 0.15)");
  glow.addColorStop(0.45, "rgba(220, 5, 45, 0.14)");
  glow.addColorStop(0.75, "rgba(0, 102, 178, 0.10)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, BASE_W, BASE_H);

  // Subtle light particles (slow documentary drift)
  ctx.save();
  for (let i = 0; i < 14; i++) {
    const px = ((i * 197 + t * (6 + (i % 4) * 2.5)) % (BASE_W + 40)) - 20;
    const py = 110 + ((i * 89 + Math.sin(t * 0.38 + i) * 14) % 820);
    const r = 1.3 + (i % 3) * 0.8;
    const a = 0.11 + 0.1 * Math.sin(t * 0.75 + i * 1.7);
    ctx.fillStyle = i % 5 === 0 ? `rgba(250, 204, 21, ${a})` : `rgba(125, 211, 252, ${a})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Perspective glowing floor grid
  if (showGrid) {
    ctx.save();
    const horizonY = 475;
    const floorBottomY = 935;
    ctx.beginPath();
    ctx.rect(0, horizonY, BASE_W, floorBottomY - horizonY);
    ctx.clip();

    const cols = 14;
    for (let i = -cols; i <= cols; i++) {
      const topX = BASE_W / 2 + i * 34;
      const botX = BASE_W / 2 + i * 115;
      const alpha = Math.max(0.03, 0.18 - Math.abs(i) * 0.011);
      ctx.strokeStyle = `rgba(96, 165, 250, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(botX, floorBottomY);
      ctx.stroke();
    }

    const rows = 10;
    for (let r = 0; r <= rows; r++) {
      const p = r / rows;
      const y = horizonY + Math.pow(p, 1.55) * (floorBottomY - horizonY);
      const alpha = Math.sin(p * Math.PI) * 0.2;
      ctx.strokeStyle = `rgba(96, 165, 250, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(BASE_W, y);
      ctx.stroke();
    }

    const fade = ctx.createLinearGradient(0, horizonY, 0, floorBottomY);
    fade.addColorStop(0, "rgba(6, 21, 58, 0.92)");
    fade.addColorStop(0.28, "rgba(6, 21, 58, 0)");
    fade.addColorStop(0.75, "rgba(2, 7, 20, 0)");
    fade.addColorStop(1, "rgba(2, 7, 20, 0.98)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, horizonY, BASE_W, floorBottomY - horizonY);
    ctx.restore();
  }
}

function drawTopHeader(
  ctx: CanvasRenderingContext2D,
  sceneIndex: number,
  totalScenes: number
) {
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, 44, 44, 28, 34, 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(54, 52);
  ctx.lineTo(54, 70);
  ctx.moveTo(62, 52);
  ctx.lineTo(62, 70);
  ctx.stroke();

  ctx.fillStyle = "rgba(226, 232, 240, 0.9)";
  ctx.font = '700 16px "Outfit", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText("BOLACUT STUDIO", 84, 67);

  ctx.fillStyle = "rgba(148, 163, 184, 0.72)";
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText(
    `${String(sceneIndex + 1).padStart(2, "0")}/${String(totalScenes).padStart(2, "0")}`,
    BASE_W - 44,
    67
  );
  ctx.restore();
}

function drawKickerLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.fillStyle = "#F59E0B";
  ctx.fillRect(x, y - 16, 4, 20);
  ctx.fillStyle = "#CBD5E1";
  ctx.font = '700 16px "Outfit", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(text.toUpperCase(), x + 14, y);
  ctx.restore();
}

function drawStampBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  localTime: number,
  delay = 0.62,
  color = "#E11D48"
) {
  const p = clamp01((localTime - delay) / 0.45);
  if (p <= 0) return;
  const scale = 1.16 - 0.16 * easeOutCubic(p);

  ctx.save();
  ctx.globalAlpha = clamp01(p * 1.25);
  ctx.translate(cx, cy);
  ctx.rotate(-0.07);
  ctx.scale(scale, scale);

  ctx.font = '800 40px "Outfit", sans-serif';
  const tw = ctx.measureText(text).width;
  const bw = tw + 42;
  const bh = 66;

  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;

  ctx.fillStyle = color;
  roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, 12);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 2);
  ctx.restore();
}

/**
 * Renders a transparent PNG player/trophy cutout with:
 * - Soft elliptical ground shadow
 * - Electric blue rim-light glow & ambient halo
 * - Smooth camera zoom & parallax reveal
 * - Feather fade at bottom if upper-body portrait so it never looks like a pasted sticker
 */
function drawPlayerCutout(
  ctx: CanvasRenderingContext2D,
  photoUrl: string | undefined,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  lt: number,
  opts: {
    isFullBody?: boolean;
    zoomDir?: "in" | "out";
    slideFromX?: number;
    rimColor?: string;
    label?: string;
  } = {}
) {
  const img = getCachedPhoto(photoUrl);
  if (!img) return;

  const {
    isFullBody = false,
    zoomDir = "in",
    slideFromX = 0,
    rimColor = "rgba(56, 189, 248, 0.58)",
    label,
  } = opts;

  const enter = easeOutCubic(lt / 0.95);
  const baseScale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
  const camZoom =
    zoomDir === "in"
      ? 1.0 + Math.min(0.055, lt * 0.0062)
      : 1.05 - Math.min(0.05, lt * 0.0058);

  const drawW = img.naturalWidth * baseScale * camZoom;
  const drawH = img.naturalHeight * baseScale * camZoom;
  const drawX = boxX + (boxW - drawW) * 0.5 + (1 - enter) * slideFromX * 0.7;
  const drawY = boxY + (boxH - drawH) + (1 - enter) * 10;

  // 1. Electric blue ambient halo behind player
  const haloCx = drawX + drawW * 0.5;
  const haloCy = drawY + drawH * 0.45;
  const halo = ctx.createRadialGradient(haloCx, haloCy, 10, haloCx, haloCy, Math.max(drawW, drawH) * 0.58);
  halo.addColorStop(0, "rgba(56, 189, 248, 0.28)");
  halo.addColorStop(0.55, "rgba(37, 99, 235, 0.10)");
  halo.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.save();
  ctx.globalAlpha = enter;
  ctx.fillStyle = halo;
  ctx.fillRect(boxX - 50, boxY - 50, boxW + 100, boxH + 100);

  // 2. Soft elliptical ground shadow under player
  const footY = drawY + drawH - (isFullBody ? 6 : 16);
  ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
  ctx.beginPath();
  ctx.ellipse(haloCx, footY, drawW * 0.36, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3. Blue rim light shadow + crisp cutout composite
  const drawable: HTMLCanvasElement | HTMLImageElement =
    !isFullBody && photoUrl ? getFeatheredCutout(photoUrl, img) : img;

  ctx.shadowColor = rimColor;
  ctx.shadowBlur = 24;
  ctx.shadowOffsetX = -3;
  ctx.shadowOffsetY = 0;
  ctx.drawImage(drawable, drawX, drawY, drawW, drawH);

  // Second light pass for sharp foreground subject clarity
  ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 8;
  ctx.drawImage(drawable, drawX, drawY, drawW, drawH);

  if (label) {
    ctx.shadowBlur = 0;
    const tagY = drawY + drawH - 28;
    const tagW = Math.max(150, ctx.measureText(label).width + 44);
    roundRectPath(ctx, haloCx - tagW / 2, tagY - 18, tagW, 34, 8);
    ctx.fillStyle = "rgba(6, 21, 58, 0.88)";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#FACC15";
    ctx.font = '700 15px "Outfit", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(label.toUpperCase(), haloCx, tagY + 4);
  }

  ctx.restore();
}

function drawFramedPhoto(
  ctx: CanvasRenderingContext2D,
  photoUrl: string | undefined,
  label: string | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  localTime: number,
  borderRadius = 18
) {
  const img = getCachedPhoto(photoUrl);
  const zoom = 1.0 + Math.min(0.06, localTime * 0.008);

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;

  roundRectPath(ctx, x, y, w, h, borderRadius);
  ctx.fillStyle = "#0F1E42";
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.save();
  roundRectPath(ctx, x, y, w, h, borderRadius);
  ctx.clip();

  if (img) {
    drawCoverImage(ctx, img, x, y, w, h, zoom, 0.25);
  } else {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, "#1E3A8A");
    grad.addColorStop(1, "#0F172A");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  }

  const vig = ctx.createLinearGradient(0, y + h * 0.5, 0, y + h);
  vig.addColorStop(0, "rgba(4, 12, 36, 0)");
  vig.addColorStop(1, "rgba(4, 12, 36, 0.88)");
  ctx.fillStyle = vig;
  ctx.fillRect(x, y, w, h);

  if (label) {
    ctx.fillStyle = "#FACC15";
    ctx.fillRect(x + 18, y + h - 42, 4, 22);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = '700 19px "Outfit", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(label.toUpperCase(), x + 30, y + h - 24);
  }
  ctx.restore();

  roundRectPath(ctx, x, y, w, h, borderRadius);
  ctx.strokeStyle = "rgba(96, 165, 250, 0.42)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawCaptionAndProgress(
  ctx: CanvasRenderingContext2D,
  subtitle: string,
  t: number,
  totalDuration: number,
  localTime: number
) {
  const alpha = easeOutCubic(localTime / 0.42);
  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.font = '600 25px "Plus Jakarta Sans", sans-serif';
  const lines = wrapText(ctx, subtitle, BASE_W - 104).slice(0, 3);
  const startY = BASE_H - 108 - (lines.length - 1) * 34;

  // Subtle dark legibility backdrop strip behind captions
  const boxH = lines.length * 35 + 22;
  const grad = ctx.createLinearGradient(0, startY - 34, 0, startY + boxH);
  grad.addColorStop(0, "rgba(2, 7, 20, 0)");
  grad.addColorStop(0.35, "rgba(2, 7, 20, 0.72)");
  grad.addColorStop(1, "rgba(2, 7, 20, 0.88)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, startY - 34, BASE_W, boxH + 40);

  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = "#F8FAFC";
  lines.forEach((line, idx) => {
    ctx.fillText(line, BASE_W / 2, startY + idx * 35);
  });
  ctx.restore();

  // Bottom thin editorial progress bar
  const progress = clamp01(t / Math.max(1, totalDuration));
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.fillRect(44, BASE_H - 36, BASE_W - 88, 4);
  ctx.fillStyle = "#F59E0B";
  ctx.fillRect(44, BASE_H - 36, (BASE_W - 88) * progress, 4);
}

function drawSceneTransitionSweep(ctx: CanvasRenderingContext2D, lt: number) {
  if (lt > 0.85) return;
  const p = clamp01(lt / 0.85);
  const sweepX = -240 + p * (BASE_W + 480);

  ctx.save();
  const beam = ctx.createLinearGradient(sweepX - 200, 0, sweepX + 200, 0);
  beam.addColorStop(0, "rgba(56, 189, 248, 0)");
  beam.addColorStop(0.5, `rgba(56, 189, 248, ${(1 - p) * 0.14})`);
  beam.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = beam;
  ctx.fillRect(0, 0, BASE_W, BASE_H);
  ctx.restore();
}

// =====================================================================
// EDITORIAL DOCUMENTARY MOTION GRAPHIC TEMPLATES
// =====================================================================

function renderHeroCutoutRight(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.8);
  drawKickerLabel(ctx, scene.kicker, 48, 148, enter);

  // Giant faded jersey number / stat watermark behind player cutout
  if (scene.watermarkText) {
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
    ctx.font = '800 320px "Outfit", sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(scene.watermarkText, BASE_W - 32, 690);
    ctx.restore();
  }

  // Full-body or portrait transparent cutout on right side (Otto Football composition)
  drawPlayerCutout(ctx, scene.photoUrl, 235, 215, 460, 740, lt, {
    isFullBody: Boolean(scene.isFullBody),
    zoomDir: "in",
    slideFromX: 28,
  });

  // Left-aligned bold kinetic two-tone typography
  ctx.save();
  ctx.globalAlpha = enter;
  ctx.textAlign = "left";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 56px "Outfit", sans-serif';
  const titleLines = wrapText(ctx, scene.title, 360);
  titleLines.slice(0, 3).forEach((line, i) => {
    ctx.fillText(line, 48, 255 + i * 64 + (1 - enter) * 14);
  });

  if (scene.playerName) {
    const nameY = 255 + Math.min(3, titleLines.length) * 64 + 34;
    ctx.fillStyle = "#38BDF8";
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText("FOKUS UTAMA", 48, nameY);

    ctx.fillStyle = "#F59E0B";
    ctx.font = '800 44px "Outfit", sans-serif';
    const nameLines = wrapText(ctx, scene.playerName.toUpperCase(), 320);
    nameLines.slice(0, 2).forEach((nl, i) => {
      ctx.fillText(nl, 48, nameY + 52 + i * 48);
    });
  }
  ctx.restore();

  if (scene.stampText) {
    drawStampBadge(ctx, scene.stampText, 195, 760, lt, 0.65, "#2563EB");
  }
}

function renderDateMapArc(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.8);
  const arcP = easeOutCubic((lt - 0.5) / 1.9);

  drawKickerLabel(ctx, scene.kicker, 48, 150, enter);

  // Giant Gold Date Numerals
  ctx.save();
  ctx.globalAlpha = enter;
  ctx.translate(48, 245 + (1 - enter) * 20);
  ctx.fillStyle = "#F59E0B";
  ctx.font = '800 104px "Outfit", sans-serif';
  ctx.textAlign = "left";
  ctx.shadowColor = "rgba(245, 158, 11, 0.35)";
  ctx.shadowBlur = 24;
  ctx.fillText(scene.watermarkText || "06.2026", 0, 0);
  ctx.restore();

  drawFramedPhoto(ctx, scene.photoUrl, "ALLIANZ ARENA · MÜNCHEN", 48, 290, BASE_W - 96, 260, lt, 18);

  // Animated trajectory arc from Madrid (Atlético 0-2 win) to Munich (December crisis)
  const lx = 225;
  const ly = 708;
  const mx = 495;
  const my = 605;

  ctx.save();
  ctx.fillStyle = "#38BDF8";
  ctx.beginPath();
  ctx.arc(lx, ly, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#94A3B8";
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.textAlign = "left";
  ctx.fillText("MADRID · 40.41° N", lx + 14, ly + 5);

  if (arcP > 0) {
    const steps = 40;
    const maxStep = Math.floor(steps * arcP);
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= maxStep; i++) {
      const u = i / steps;
      const cx = (lx + mx) / 2;
      const cy = 545;
      const px = (1 - u) * (1 - u) * lx + 2 * (1 - u) * u * cx + u * u * mx;
      const py = (1 - u) * (1 - u) * ly + 2 * (1 - u) * u * cy + u * u * my;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    if (arcP > 0.72) {
      ctx.fillStyle = "#EF4444";
      ctx.beginPath();
      ctx.arc(mx, my, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#F8FAFC";
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.textAlign = "right";
      ctx.fillText("MÜNCHEN · 48.21° N", mx - 16, my + 5);
    }
  }
  ctx.restore();

  const headP = easeOutCubic((lt - 0.5) / 0.85);
  ctx.save();
  ctx.globalAlpha = headP;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 44px "Outfit", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(scene.title, BASE_W / 2, 845 + (1 - headP) * 14);

  ctx.fillStyle = "#38BDF8";
  ctx.font = '700 20px "Outfit", sans-serif';
  ctx.fillText("LIGA CHAMPIONS & DFB-POKAL · DESEMBER 2026", BASE_W / 2, 898);
  ctx.restore();
}

function renderPhotoStamp(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.78);

  // Match stadium card behind, real cutout overlapping dynamically
  drawFramedPhoto(
    ctx,
    scene.backdropUrl || scene.photoUrl,
    scene.quoteSource || "UEFA CHAMPIONS LEAGUE",
    48,
    130,
    BASE_W - 96,
    360,
    lt,
    20
  );

  if (scene.isCutout) {
    drawPlayerCutout(ctx, scene.photoUrl, 300, 190, 380, 440, lt, {
      isFullBody: Boolean(scene.isFullBody),
      zoomDir: "out",
      slideFromX: 20,
    });
  }

  if (scene.stampText) {
    drawStampBadge(ctx, scene.stampText, 215, 515, lt, 0.7, "#E11D48");
  }

  drawKickerLabel(ctx, scene.kicker, 48, 635, enter);

  ctx.save();
  ctx.globalAlpha = enter;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 52px "Outfit", sans-serif';
  ctx.textAlign = "left";
  const lines = wrapText(ctx, scene.title, BASE_W - 96);
  lines.slice(0, 3).forEach((l, i) => {
    ctx.fillText(l, 48, 705 + i * 60 + (1 - enter) * 12);
  });

  if (scene.quoteSource) {
    ctx.fillStyle = "#38BDF8";
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(scene.quoteSource, 48, 915);
  }
  ctx.restore();
}

function renderQuoteCard(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.8);

  if (scene.isCutout) {
    drawPlayerCutout(ctx, scene.photoUrl, 130, 115, BASE_W - 260, 405, lt, {
      isFullBody: Boolean(scene.isFullBody),
      zoomDir: "in",
      label: scene.playerName,
    });
  } else {
    drawFramedPhoto(ctx, scene.photoUrl, scene.playerName, 48, 125, BASE_W - 96, 340, lt, 20);
  }

  drawKickerLabel(ctx, scene.kicker, 48, 535, enter);

  const cardY = 568 + (1 - enter) * 20;
  ctx.save();
  ctx.globalAlpha = enter;
  roundRectPath(ctx, 48, cardY, BASE_W - 96, 345, 20);
  ctx.fillStyle = "rgba(10, 24, 62, 0.86)";
  ctx.fill();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#F59E0B";
  ctx.fillRect(82, cardY + 70, 5, 185);

  ctx.fillStyle = "#38BDF8";
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.textAlign = "left";
  ctx.fillText(scene.quoteSource || "DOKUMENTER TAKTIK", 82, cardY + 46);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 44px "Outfit", sans-serif';
  const lines = wrapText(ctx, `“${scene.title}”`, BASE_W - 190);
  lines.slice(0, 4).forEach((l, i) => {
    ctx.fillText(l, 108, cardY + 118 + i * 54);
  });
  ctx.restore();
}

function renderWhyQuestionCard(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.45);

  ctx.save();
  ctx.globalAlpha = enter;
  roundRectPath(ctx, 48, 125, BASE_W - 96, 205, 18);
  ctx.fillStyle = "rgba(12, 28, 68, 0.82)";
  ctx.fill();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.38)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#F59E0B";
  ctx.font = '700 18px "Outfit", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(scene.kicker, 78, 174);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 42px "Outfit", sans-serif';
  const lines = wrapText(ctx, scene.title, BASE_W - 156);
  lines.slice(0, 2).forEach((l, i) => {
    ctx.fillText(l, 78, 232 + i * 52);
  });
  ctx.restore();

  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.font = '800 420px "Outfit", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("?", BASE_W / 2, 740);
  ctx.restore();

  drawPlayerCutout(ctx, scene.photoUrl, 110, 355, BASE_W - 220, 520, lt, {
    isFullBody: Boolean(scene.isFullBody),
    label: scene.playerName,
  });
}

function renderPlayerSpotlight(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.8);
  drawKickerLabel(ctx, scene.kicker, 48, 145, enter);

  if (scene.watermarkText) {
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.065)";
    ctx.font = '800 370px "Outfit", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(scene.watermarkText, BASE_W * 0.54, 570);
    ctx.restore();
  }

  // Animated electric-blue & gold orbital ring behind cutout
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.5)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(BASE_W * 0.5, 445, 225, 225, 0, 0, Math.PI * 2 * easeOutCubic(lt / 1.45));
  ctx.stroke();
  ctx.restore();

  // Transparent real cutout foreground
  drawPlayerCutout(ctx, scene.photoUrl, 105, 175, BASE_W - 210, 540, lt, {
    isFullBody: Boolean(scene.isFullBody),
    zoomDir: "in",
  });

  if (scene.stampText) {
    drawStampBadge(ctx, scene.stampText, BASE_W - 165, 240, lt, 0.62, "#2563EB");
  }

  ctx.save();
  ctx.globalAlpha = enter;
  if (scene.playerName) {
    ctx.fillStyle = "#F59E0B";
    ctx.font = '800 48px "Outfit", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(scene.playerName.toUpperCase(), 48, 765);
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 44px "Outfit", sans-serif';
  const lines = wrapText(ctx, scene.title, BASE_W - 96);
  lines.slice(0, 2).forEach((l, i) => {
    ctx.fillText(l, 48, 826 + i * 54 + (1 - enter) * 12);
  });
  ctx.restore();
}

function renderDuoAssistCard(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.8);
  drawKickerLabel(ctx, scene.kicker, 48, 150, enter);

  // Two transparent cutouts side by side over glowing electric-blue pedestals
  drawPlayerCutout(ctx, scene.photoUrl, 36, 185, 310, 445, lt, {
    isFullBody: Boolean(scene.isFullBody),
    zoomDir: "in",
    slideFromX: -22,
    label: scene.playerName,
  });

  drawPlayerCutout(
    ctx,
    scene.secondaryPhotoUrl || scene.photoUrl,
    BASE_W - 346,
    185,
    310,
    445,
    lt,
    {
      isFullBody: Boolean(scene.isFullBody),
      zoomDir: "out",
      slideFromX: 22,
      label: scene.secondaryPlayerName,
    }
  );

  // Calm animated gold tactical synergy arc connecting both players
  const arcP = easeOutCubic((lt - 0.55) / 1.4);
  if (arcP > 0) {
    ctx.save();
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    const sx = 225;
    const sy = 400;
    const ex = BASE_W - 225;
    const ey = 400;
    const mx = BASE_W / 2;
    const my = 240;
    const steps = 30;
    const maxS = Math.floor(steps * arcP);
    for (let i = 0; i <= maxS; i++) {
      const u = i / steps;
      const px = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * mx + u * u * ex;
      const py = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * my + u * u * ey;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  if (scene.stampText) {
    drawStampBadge(ctx, scene.stampText, BASE_W / 2, 655, lt, 0.7, "#2563EB");
  }

  ctx.save();
  ctx.globalAlpha = enter;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 48px "Outfit", sans-serif';
  ctx.textAlign = "center";
  const lines = wrapText(ctx, scene.title, BASE_W - 96);
  lines.slice(0, 2).forEach((l, i) => {
    ctx.fillText(l, BASE_W / 2, 775 + i * 56 + (1 - enter) * 12);
  });
  ctx.restore();
}

function renderStatBarsRace(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.8);
  const barP = easeOutCubic((lt - 0.35) / 1.85);

  drawKickerLabel(ctx, scene.kicker, 48, 150, enter);

  // Cutout integrated seamlessly on top right
  drawPlayerCutout(ctx, scene.photoUrl, BASE_W - 275, 110, 245, 290, lt, {
    isFullBody: Boolean(scene.isFullBody),
    zoomDir: "in",
  });

  ctx.save();
  ctx.globalAlpha = enter;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 46px "Outfit", sans-serif';
  ctx.textAlign = "left";
  const lines = wrapText(ctx, scene.title, 390);
  lines.slice(0, 3).forEach((l, i) => {
    ctx.fillText(l, 48, 222 + i * 52);
  });
  ctx.restore();

  const cardY = 405;
  ctx.save();
  roundRectPath(ctx, 48, cardY, BASE_W - 96, 390, 20);
  ctx.fillStyle = "rgba(10, 24, 62, 0.86)";
  ctx.fill();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.34)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const isDefenseStats = scene.id === 19;
  const isPointsCompare = scene.id === 3;
  const stats = isPointsCompare
    ? [
        { label: "POSISI BUNDESLIGA (PEKAN 13)", value: `#${Math.max(1, Math.round(4 * barP))} · ${Math.round(26 * barP)} PT`, pct: 0.66, color: "#F59E0B" },
        { label: "KEKALAHAN DALAM 3 PEKAN", value: `${Math.round(3 * barP)} KALAH`, pct: 0.86, color: "#EF4444" },
        { label: "KEBOBOLAN 2 LAGA TERAKHIR", value: `${Math.round(8 * barP)} GOL`, pct: 0.94, color: "#E11D48" },
        { label: "PEMAIN CEDERA & DIRAGUKAN", value: `${Math.round(8 * barP)} PEMAIN`, pct: 0.88, color: "#38BDF8" },
      ]
    : isDefenseStats
      ? [
          { label: "KEBOBOLAN VS SLAVIA PRAGUE (UCL)", value: `${Math.round(5 * barP)} GOL`, pct: 0.94, color: "#EF4444" },
          { label: "KEBOBOLAN VS HOFFENHEIM (BL)", value: `${Math.round(3 * barP)} GOL`, pct: 0.72, color: "#E11D48" },
          { label: "TOTAL KEBOBOLAN 2 LAGA", value: `${Math.round(8 * barP)} GOL`, pct: 0.96, color: "#F59E0B" },
          { label: "MENANG VS HERTHA BERLIN (POKAL)", value: `6 - 1`, pct: 0.85, color: "#22C55E" },
        ]
      : [
          { label: "KLASEMEN BUNDESLIGA (13 LAGA)", value: `POS #4 · 26 PT`, pct: 0.68, color: "#F59E0B" },
          { label: "KEKALAHAN DI 3 KOMPETISI (NOV–DES)", value: `${Math.round(3 * barP)} LAGA`, pct: 0.82, color: "#EF4444" },
          { label: "KEBOBOLAN 2 LAGA TERAKHIR", value: `${Math.round(8 * barP)} GOL`, pct: 0.94, color: "#E11D48" },
          { label: "SKUAD UTAMA CEDERA / TAK FIT", value: `${Math.round(8 * barP)} PEMAIN`, pct: 0.9, color: "#38BDF8" },
        ];

  stats.forEach((row, idx) => {
    const ry = cardY + 55 + idx * 82;
    ctx.fillStyle = "#CBD5E1";
    ctx.font = '700 17px "Outfit", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(row.label, 80, ry);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.textAlign = "right";
    ctx.fillText(row.value, BASE_W - 80, ry);

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    roundRectPath(ctx, 80, ry + 14, BASE_W - 160, 14, 7);
    ctx.fill();

    ctx.fillStyle = row.color;
    roundRectPath(ctx, 80, ry + 14, Math.max(18, (BASE_W - 160) * row.pct * barP), 14, 7);
    ctx.fill();
  });
  ctx.restore();

  if (scene.stampText) {
    drawStampBadge(ctx, scene.stampText, BASE_W / 2, 860, lt, 0.9, "#2563EB");
  }
}

function renderTacticalRadar(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.8);
  drawKickerLabel(ctx, scene.kicker, 48, 145, enter);

  ctx.save();
  ctx.globalAlpha = enter;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 44px "Outfit", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(scene.title, 48, 205);
  ctx.restore();

  const px = 48;
  const py = 240;
  const pw = BASE_W - 96;
  const ph = 490;

  ctx.save();
  roundRectPath(ctx, px, py, pw, ph, 18);
  ctx.fillStyle = "rgba(8, 22, 60, 0.88)";
  ctx.fill();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.38)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Pitch markings
  ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 28, py + 24, pw - 56, ph - 48);
  ctx.beginPath();
  ctx.moveTo(px + 28, py + ph / 2);
  ctx.lineTo(px + pw - 28, py + ph / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px + pw / 2, py + ph / 2, 64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(px + pw / 2 - 120, py + 24, 240, 82);
  ctx.strokeRect(px + pw / 2 - 120, py + ph - 106, 240, 82);

  // Kompany high-line vulnerability zone
  const pulse = 0.14 + 0.06 * Math.sin(lt * 1.8);
  ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
  ctx.strokeStyle = "#EF4444";
  ctx.setLineDash([6, 6]);
  roundRectPath(ctx, px + 78, py + ph * 0.36, pw - 156, 130, 14);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#FCA5A5";
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("CELAH TRANSISI & GARIS TINGGI KOMPANY", px + pw / 2, py + ph * 0.66);

  // Calm scanning radar cone from midfield gap
  const sweep = Math.sin(lt * 1.1) * 0.45 - Math.PI * 0.5;
  ctx.save();
  ctx.translate(px + pw * 0.48, py + ph * 0.48);
  ctx.fillStyle = "rgba(250, 204, 21, 0.16)";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 175, sweep - 0.35, sweep + 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Counter-attack vertical break into exposed space behind high line
  const arrowP = easeOutCubic((lt - 0.45) / 1.75);
  if (arrowP > 0) {
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    const sx = px + pw * 0.45;
    const sy = py + ph * 0.48;
    const ex = px + pw * 0.74;
    const ey = py + 108;
    const cx = px + pw * 0.64;
    const cy = py + ph * 0.29;
    const steps = 28;
    const maxS = Math.floor(steps * arrowP);
    for (let i = 0; i <= maxS; i++) {
      const u = i / steps;
      const gx = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * cx + u * u * ex;
      const gy = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * cy + u * u * ey;
      if (i === 0) ctx.moveTo(gx, gy);
      else ctx.lineTo(gx, gy);
    }
    ctx.stroke();
  }

  const nodes = [
    { x: px + pw * 0.4, y: py + ph * 0.5, label: "KIMMICH", color: "#38BDF8" },
    { x: px + pw * 0.6, y: py + ph * 0.52, label: "PAVLOVIĆ", color: "#38BDF8" },
    { x: px + pw * 0.26, y: py + ph * 0.32, label: "KIM MIN-JAE", color: "#FFFFFF" },
    { x: px + pw * 0.74, y: py + 108, label: "UPAMECANO", color: "#FACC15" },
  ];
  nodes.forEach((n) => {
    ctx.fillStyle = n.color;
    ctx.beginPath();
    ctx.arc(n.x, n.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(n.label, n.x, n.y - 18);
  });
  ctx.restore();

  // Real cutout integrated cleanly below pitch
  drawPlayerCutout(ctx, scene.photoUrl, 195, 735, BASE_W - 390, 260, lt, {
    isFullBody: Boolean(scene.isFullBody),
    label: scene.playerName,
  });
}

function renderChecklistBars(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.8);
  drawKickerLabel(ctx, scene.kicker, 48, 150, enter);

  // Real cutout tucked cleanly at top right
  drawPlayerCutout(ctx, scene.photoUrl, BASE_W - 285, 115, 255, 315, lt, {
    isFullBody: Boolean(scene.isFullBody),
    zoomDir: "in",
  });

  const items = [
    { top: "CEDERA OTOT · ABSEN BERMINGGU", label: "JAMAL MUSIALA" },
    { top: "OPERASI ANKLE · ~3 BULAN", label: "KONRAD LAIMER" },
    { top: "MASALAH KAKI & KEBUGARAN", label: "OLISE & SAIBARI" },
  ];

  items.forEach((item, i) => {
    const delay = i * 0.65;
    const p = easeOutCubic((lt - delay) / 0.72);
    const y = 200 + i * 148 + (1 - p) * 16;
    ctx.save();
    ctx.globalAlpha = p;

    const cardW = i === 0 ? 415 : BASE_W - 96;
    roundRectPath(ctx, 48, y, cardW, 120, 16);
    ctx.fillStyle = "rgba(10, 24, 62, 0.88)";
    ctx.fill();
    ctx.strokeStyle = "rgba(239, 68, 68, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#FCA5A5";
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillText(item.top, 76, y + 40);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = '800 30px "Outfit", sans-serif';
    ctx.fillText(item.label, 76, y + 86);

    ctx.fillStyle = "#EF4444";
    ctx.font = '800 28px "Outfit", sans-serif';
    ctx.textAlign = "right";
    ctx.fillText("✕", i === 0 ? 435 : BASE_W - 76, y + 84);
    ctx.restore();
  });

  const endP = easeOutCubic((lt - 1.55) / 0.8);
  ctx.save();
  ctx.globalAlpha = endP;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 46px "Outfit", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText("BADAI CEDERA MÜNCHEN", 48, 735);
  ctx.fillStyle = "#F59E0B";
  ctx.fillText(scene.title, 48, 796);
  ctx.restore();
}

function renderUclResultsTimeline(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.8);
  drawKickerLabel(ctx, scene.kicker, 48, 148, enter);

  if (scene.watermarkText) {
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.065)";
    ctx.font = '800 205px "Outfit", sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(scene.watermarkText, BASE_W - 36, 330);
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = enter;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 46px "Outfit", sans-serif';
  ctx.textAlign = "left";
  const lines = wrapText(ctx, scene.title, 420);
  lines.slice(0, 2).forEach((l, i) => {
    ctx.fillText(l, 48, 214 + i * 52);
  });
  ctx.restore();

  const matches = [
    { md: "25 NOV", opp: "LILLE (UCL)", score: "1 - 2", venue: "A", highlight: scene.id === 17, isLoss: true },
    { md: "01 DES", opp: "HERTHA (POKAL)", score: "6 - 1", venue: "H", highlight: false, isLoss: false },
    { md: "04 DES", opp: "PADERBORN (BL)", score: "1 - 0", venue: "H", highlight: scene.id === 17, isLoss: false },
    { md: "08 DES", opp: "SLAVIA PRAGUE", score: "3 - 5", venue: "H", highlight: false, isLoss: true },
    { md: "13 DES", opp: "HOFFENHEIM", score: "1 - 3", venue: "A", highlight: false, isLoss: true },
    { md: "POS #4", opp: "FC BAYERN", score: "26 PT", venue: "13L", highlight: scene.id === 2, isLoss: false },
  ];

  matches.forEach((m, idx) => {
    const rowP = easeOutCubic((lt - idx * 0.25) / 0.56);
    const ry = 355 + idx * 88 + (1 - rowP) * 14;
    ctx.save();
    ctx.globalAlpha = rowP;

    roundRectPath(ctx, 48, ry, 405, 72, 12);
    ctx.fillStyle = m.highlight ? "rgba(220, 5, 45, 0.38)" : "rgba(10, 24, 62, 0.85)";
    ctx.fill();
    ctx.strokeStyle = m.highlight ? "#F59E0B" : "rgba(56, 189, 248, 0.32)";
    ctx.lineWidth = m.highlight ? 2 : 1.2;
    ctx.stroke();

    ctx.fillStyle = "#38BDF8";
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillText(`${m.md} · ${m.venue}`, 64, ry + 42);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = '800 18px "Outfit", sans-serif';
    ctx.fillText(m.opp, 158, ry + 43);

    ctx.fillStyle = m.isLoss ? "#F87171" : idx === 5 ? "#FACC15" : "#22C55E";
    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.textAlign = "right";
    ctx.fillText(m.score, 435, ry + 44);
    ctx.restore();
  });

  // Crest or player cutout standing gracefully on right side
  drawPlayerCutout(ctx, scene.photoUrl, 452, 310, 245, 580, lt, {
    isFullBody: Boolean(scene.isFullBody),
    zoomDir: "in",
    slideFromX: 22,
  });
}

function renderClosingPoll(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.8);
  drawKickerLabel(ctx, scene.kicker, 48, 155, enter);

  drawPlayerCutout(ctx, scene.photoUrl, 40, 175, 310, 380, lt, {
    isFullBody: Boolean(scene.isFullBody),
    label: scene.playerName,
  });
  drawPlayerCutout(
    ctx,
    scene.secondaryPhotoUrl || scene.photoUrl,
    BASE_W - 350,
    175,
    310,
    380,
    lt,
    {
      isFullBody: Boolean(scene.isFullBody),
      label: scene.secondaryPlayerName,
    }
  );

  ctx.save();
  ctx.globalAlpha = enter;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 46px "Outfit", sans-serif';
  ctx.textAlign = "center";
  const lines = wrapText(ctx, scene.title, BASE_W - 96);
  lines.slice(0, 2).forEach((l, i) => {
    ctx.fillText(l, BASE_W / 2, 608 + i * 54);
  });

  const opts = [
    "1. BADAI CEDERA KANE, NEUER & MUSIALA",
    "2. RAPUHNYA GARIS TINGGI KOMPANY",
    "3. KELELAHAN SKUAD DI 3 KOMPETISI",
  ];
  opts.forEach((opt, i) => {
    const optP = easeOutCubic((lt - 0.35 - i * 0.4) / 0.65);
    const oy = 716 + i * 74 + (1 - optP) * 14;
    ctx.save();
    ctx.globalAlpha = optP;
    roundRectPath(ctx, 76, oy, BASE_W - 152, 56, 14);
    ctx.fillStyle = "rgba(12, 30, 72, 0.88)";
    ctx.fill();
    ctx.strokeStyle = "rgba(245, 158, 11, 0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#FDE047";
    ctx.font = '700 19px "Outfit", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(opt, BASE_W / 2, oy + 36);
    ctx.restore();
  });
  ctx.restore();
}

function renderOutroBrand(ctx: CanvasRenderingContext2D, scene: SceneItem, lt: number) {
  const enter = easeOutCubic(lt / 0.85);

  // Bundesliga logo + FC Bayern crest centered cleanly
  drawPlayerCutout(ctx, scene.photoUrl, 200, 130, BASE_W - 400, 240, lt, {
    isFullBody: true,
    zoomDir: "in",
    rimColor: "rgba(245, 158, 11, 0.55)",
  });

  if (scene.secondaryPhotoUrl) {
    drawPlayerCutout(ctx, scene.secondaryPhotoUrl, BASE_W / 2 - 75, 395, 150, 150, lt, {
      isFullBody: true,
      rimColor: "rgba(220, 5, 45, 0.65)",
    });
  }

  ctx.save();
  ctx.globalAlpha = enter;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 44px "Outfit", sans-serif';
  ctx.textAlign = "center";
  const lines = wrapText(ctx, scene.title, BASE_W - 96);
  lines.slice(0, 2).forEach((l, i) => {
    ctx.fillText(l, BASE_W / 2, 618 + i * 52);
  });

  roundRectPath(ctx, 130, 725, BASE_W - 260, 64, 32);
  ctx.fillStyle = "rgba(245, 158, 11, 0.16)";
  ctx.fill();
  ctx.strokeStyle = "#F59E0B";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = "#FDE047";
  ctx.font = '800 21px "Outfit", sans-serif';
  ctx.fillText("TULIS PENDAPATMU DI KOMENTAR", BASE_W / 2, 764);

  ctx.fillStyle = "rgba(226, 232, 240, 0.88)";
  ctx.font = '700 20px "Outfit", sans-serif';
  ctx.fillText("BOLACUT STUDIO · FC BAYERN REVIEW 2026", BASE_W / 2, 865);
  ctx.restore();
}

export function renderVideoFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: SceneItem,
  sceneIndex: number,
  totalScenes: number,
  t: number,
  totalDuration: number
) {
  ctx.save();
  ctx.scale(width / BASE_W, height / BASE_H);

  const lt = Math.max(0, t - scene.startTime);

  drawEditorialBackdrop(ctx, t, scene.backdropUrl, true);
  drawTopHeader(ctx, sceneIndex, totalScenes);

  switch (scene.visualType) {
    case "hero-cutout-right":
      renderHeroCutoutRight(ctx, scene, lt);
      break;
    case "date-map-arc":
      renderDateMapArc(ctx, scene, lt);
      break;
    case "photo-stamp":
      renderPhotoStamp(ctx, scene, lt);
      break;
    case "quote-card":
      renderQuoteCard(ctx, scene, lt);
      break;
    case "why-question-card":
      renderWhyQuestionCard(ctx, scene, lt);
      break;
    case "player-spotlight":
      renderPlayerSpotlight(ctx, scene, lt);
      break;
    case "duo-assist-card":
      renderDuoAssistCard(ctx, scene, lt);
      break;
    case "stat-bars-race":
      renderStatBarsRace(ctx, scene, lt);
      break;
    case "tactical-radar":
      renderTacticalRadar(ctx, scene, lt);
      break;
    case "checklist-bars":
      renderChecklistBars(ctx, scene, lt);
      break;
    case "ucl-results-timeline":
      renderUclResultsTimeline(ctx, scene, lt);
      break;
    case "closing-poll":
      renderClosingPoll(ctx, scene, lt);
      break;
    case "outro-brand":
      renderOutroBrand(ctx, scene, lt);
      break;
    default:
      renderPlayerSpotlight(ctx, scene, lt);
      break;
  }

  drawSceneTransitionSweep(ctx, lt);
  drawCaptionAndProgress(ctx, scene.subtitle, t, totalDuration, lt);
  ctx.restore();
}
