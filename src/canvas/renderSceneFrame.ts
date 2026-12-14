import { SceneItem } from "../data/scenesData";

type KitType = "mu" | "palace" | "gk";
type PoseType = "shocked" | "running" | "kicking" | "defending" | "pointing" | "frustrated" | "celebrating" | "diving";

// Base coordinate system is 720 x 1280 (9:16 portrait).
const BASE_W = 720;
const BASE_H = 1280;

const STAR_COORDS = Array.from({ length: 28 }, (_, i) => ({
  x: ((i * 197 + 41) % 690) + 15,
  y: ((i * 113 + 19) % 340) + 16,
  r: (i % 3) * 0.9 + 1.2,
  phase: i * 0.7,
}));

const CROWD_DOTS = Array.from({ length: 170 }, (_, i) => {
  const row = Math.floor(i / 28);
  const col = i % 28;
  const palette = ["#EF4444", "#FACC15", "#3B82F6", "#FFFFFF", "#F97316", "#38BDF8", "#E2E8F0"];
  return {
    x: 24 + col * 24.5 + (row % 2) * 11,
    y: 446 + row * 24 + Math.sin(col * 0.23) * 10,
    color: palette[(i * 7 + row * 3) % palette.length],
    phase: i * 0.45,
  };
});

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

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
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

function drawFootball(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  spinAngle: number
) {
  ctx.save();
  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
  ctx.beginPath();
  ctx.ellipse(x, y + radius * 1.1, radius * 0.95, radius * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(x, y);
  ctx.rotate(spinAngle);

  // Ball sphere
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#0F172A";
  ctx.stroke();

  // Pentagon patches
  ctx.fillStyle = "#0F172A";
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const px = Math.cos(a) * radius * 0.62;
    const py = Math.sin(a) * radius * 0.62;
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCartoonPlayer(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    scale?: number;
    kit: KitType;
    pose: PoseType;
    t: number;
    facing?: 1 | -1;
    number?: string;
  }
) {
  const { x, y, scale = 1, kit, pose, t, facing = 1, number } = opts;

  const kitColors =
    kit === "mu"
      ? { shirt: "#DC2626", trim: "#FFFFFF", shorts: "#FFFFFF", socks: "#0F172A", stripe: null }
      : kit === "palace"
      ? { shirt: "#1D4ED8", trim: "#FACC15", shorts: "#1E3A8A", socks: "#DC2626", stripe: "#DC2626" }
      : { shirt: "#84CC16", trim: "#0F172A", shorts: "#166534", socks: "#84CC16", stripe: null };

  const bob = pose === "running" ? Math.abs(Math.sin(t * 9)) * -10 : Math.sin(t * 3.5) * 3;
  const legSwing = pose === "running" ? Math.sin(t * 9) * 18 : pose === "kicking" ? 26 : 0;

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(scale * facing, scale);

  if (pose === "diving") {
    ctx.rotate(-0.65);
  }

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
  ctx.beginPath();
  ctx.ellipse(0, 76 - bob * 0.5, 34, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs & Boots
  ctx.lineCap = "round";
  // Left leg
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-11, 36);
  ctx.lineTo(-14 - legSwing * 0.5, 68);
  ctx.stroke();

  // Right leg
  ctx.beginPath();
  ctx.moveTo(11, 36);
  ctx.lineTo(14 + legSwing * 0.65, 68 - (pose === "kicking" ? 16 : 0));
  ctx.stroke();

  // Socks highlight
  ctx.strokeStyle = kitColors.socks;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(-12 - legSwing * 0.25, 52);
  ctx.lineTo(-14 - legSwing * 0.5, 64);
  ctx.moveTo(12 + legSwing * 0.35, 52 - (pose === "kicking" ? 8 : 0));
  ctx.lineTo(14 + legSwing * 0.65, 64 - (pose === "kicking" ? 16 : 0));
  ctx.stroke();

  // Shoes
  ctx.fillStyle = "#0F172A";
  ctx.beginPath();
  ctx.ellipse(-14 - legSwing * 0.5, 70, 9, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(15 + legSwing * 0.65, 70 - (pose === "kicking" ? 16 : 0), 9, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shorts
  ctx.fillStyle = kitColors.shorts;
  roundRectPath(ctx, -22, 18, 44, 24, 6);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#0F172A";
  ctx.stroke();

  // Torso / Jersey
  ctx.fillStyle = kitColors.shirt;
  roundRectPath(ctx, -24, -26, 48, 48, 12);
  ctx.fill();
  if (kitColors.stripe) {
    ctx.fillStyle = kitColors.stripe;
    ctx.fillRect(-10, -24, 9, 44);
    ctx.fillRect(6, -24, 9, 44);
  }
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = "#0F172A";
  ctx.stroke();

  // Collar
  ctx.fillStyle = kitColors.trim;
  ctx.beginPath();
  ctx.arc(0, -24, 9, 0, Math.PI);
  ctx.fill();

  if (number) {
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 18px Outfit, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(number, 0, -2);
  }

  // Arms based on pose
  ctx.strokeStyle = "#F5C6A5";
  ctx.lineWidth = 10;
  if (pose === "shocked" || pose === "frustrated") {
    // Both hands clutching head!
    ctx.beginPath();
    ctx.moveTo(-22, -14);
    ctx.quadraticCurveTo(-40, -34, -24, -56);
    ctx.moveTo(22, -14);
    ctx.quadraticCurveTo(40, -34, 24, -56);
    ctx.stroke();
  } else if (pose === "celebrating") {
    ctx.beginPath();
    ctx.moveTo(-22, -14);
    ctx.lineTo(-36, -54);
    ctx.moveTo(22, -14);
    ctx.lineTo(36, -54);
    ctx.stroke();
  } else if (pose === "pointing") {
    ctx.beginPath();
    ctx.moveTo(-22, -14);
    ctx.lineTo(-34, 6);
    ctx.moveTo(22, -14);
    ctx.lineTo(48, -22);
    ctx.stroke();
  } else {
    const armSwing = Math.sin(t * 8) * 14;
    ctx.beginPath();
    ctx.moveTo(-22, -14);
    ctx.lineTo(-32, 8 - armSwing * 0.4);
    ctx.moveTo(22, -14);
    ctx.lineTo(32, 8 + armSwing * 0.4);
    ctx.stroke();
  }

  // Head
  ctx.fillStyle = "#F5C6A5";
  ctx.beginPath();
  ctx.arc(0, -54, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = "#0F172A";
  ctx.stroke();

  // Hair cap
  ctx.fillStyle = kit === "palace" ? "#1E293B" : "#3E2723";
  ctx.beginPath();
  ctx.arc(0, -61, 26, Math.PI * 1.05, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();

  // Eyes
  ctx.fillStyle = "#0F172A";
  ctx.beginPath();
  ctx.arc(-9, -54, 3.2, 0, Math.PI * 2);
  ctx.arc(9, -54, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrows & Mouth expression
  ctx.strokeStyle = "#0F172A";
  ctx.lineWidth = 2.5;
  if (pose === "shocked" || pose === "frustrated") {
    // Worried eyebrows
    ctx.beginPath();
    ctx.moveTo(-15, -63);
    ctx.lineTo(-5, -60);
    ctx.moveTo(15, -63);
    ctx.lineTo(5, -60);
    ctx.stroke();
    // Open O / wavy mouth
    ctx.beginPath();
    ctx.ellipse(0, -40, 6, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Animated sweat drop
    const sweatY = ((t * 32) % 14) - 66;
    ctx.fillStyle = "#38BDF8";
    ctx.beginPath();
    ctx.arc(21, sweatY, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (pose === "celebrating") {
    ctx.beginPath();
    ctx.arc(0, -44, 8, 0, Math.PI);
    ctx.stroke();
  } else {
    // Focused determined expression
    ctx.beginPath();
    ctx.moveTo(-14, -61);
    ctx.lineTo(-5, -59);
    ctx.moveTo(14, -61);
    ctx.lineTo(5, -59);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, -40);
    ctx.lineTo(6, -40);
    ctx.stroke();
  }

  ctx.restore();
}

function drawDashedArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  t: number,
  width = 6
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.setLineDash([16, 12]);
  ctx.lineDashOffset = -t * 55;

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.setLineDash([]);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLen = 18;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFloatingTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  fg: string
) {
  ctx.save();
  ctx.font = "800 22px Outfit, sans-serif";
  const w = ctx.measureText(text).width + 32;
  const h = 42;
  ctx.fillStyle = bg;
  roundRectPath(ctx, x - w / 2, y - h / 2, w, h, 10);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#0F172A";
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + 1);
  ctx.restore();
}

function drawReasonBadge(ctx: CanvasRenderingContext2D, num: string, label: string, t: number) {
  const pulse = 1 + Math.sin(t * 4) * 0.04;
  ctx.save();
  ctx.translate(360, 725);
  ctx.scale(pulse, pulse);

  ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
  roundRectPath(ctx, -145, -46, 290, 92, 16);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#FACC15";
  ctx.stroke();

  ctx.fillStyle = "#FACC15";
  ctx.font = "800 34px Outfit, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(num, 0, -6);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 20px Outfit, sans-serif";
  ctx.fillText(label, 0, 26);
  ctx.restore();
}

function drawStadiumBackdrop(ctx: CanvasRenderingContext2D, t: number, sceneIndex: number) {
  // 1. Night Sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 620);
  skyGrad.addColorStop(0, "#090F1D");
  skyGrad.addColorStop(0.65, "#111C33");
  skyGrad.addColorStop(1, "#192844");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, BASE_W, 640);

  // Twinkling stars
  for (const s of STAR_COORDS) {
    const alpha = 0.35 + 0.55 * Math.sin(t * 2.4 + s.phase);
    ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Left & Right Stadium Floodlights
  const drawFloodlight = (side: -1 | 1) => {
    ctx.save();
    const baseX = side === -1 ? 45 : BASE_W - 45;
    ctx.translate(baseX, 345);
    ctx.rotate(side === -1 ? 0.28 : -0.28);

    // Light cone beam
    const beam = ctx.createLinearGradient(0, 0, side * -120, 460);
    beam.addColorStop(0, "rgba(254, 249, 195, 0.22)");
    beam.addColorStop(1, "rgba(254, 249, 195, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-45, 0);
    ctx.lineTo(45, 0);
    ctx.lineTo(140, 440);
    ctx.lineTo(-140, 440);
    ctx.closePath();
    ctx.fill();

    // Pylon mast
    ctx.fillStyle = "#334155";
    ctx.fillRect(-10, 0, 20, 130);

    // Housing panel
    ctx.fillStyle = "#1E293B";
    roundRectPath(ctx, -56, -54, 112, 66, 8);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#475569";
    ctx.stroke();

    // Lamp grid
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 5; c++) {
        ctx.fillStyle = (r + c + sceneIndex) % 2 === 0 ? "#FEF08A" : "#FFFFFF";
        ctx.beginPath();
        ctx.arc(-38 + c * 19, -38 + r * 17, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };
  drawFloodlight(-1);
  drawFloodlight(1);

  // 3. Curved Stadium Grandstand
  ctx.fillStyle = "#1E293B";
  ctx.beginPath();
  ctx.moveTo(0, 425);
  ctx.quadraticCurveTo(360, 385, BASE_W, 425);
  ctx.lineTo(BASE_W, 635);
  ctx.lineTo(0, 635);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#293548";
  ctx.beginPath();
  ctx.moveTo(0, 495);
  ctx.quadraticCurveTo(360, 458, BASE_W, 495);
  ctx.lineTo(BASE_W, 635);
  ctx.lineTo(0, 635);
  ctx.closePath();
  ctx.fill();

  // Animated Crowd Dots
  for (const dot of CROWD_DOTS) {
    const bounce = Math.sin(t * 4.2 + dot.phase) * 2.2;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y + bounce, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stadium Perimeter Advertising / Barrier
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 616, BASE_W, 24);
  ctx.fillStyle = "#FACC15";
  ctx.fillRect(0, 614, BASE_W, 4);

  // 4. Vibrant Green Pitch
  const turfGrad = ctx.createLinearGradient(0, 640, 0, BASE_H);
  turfGrad.addColorStop(0, "#22C55E");
  turfGrad.addColorStop(0.55, "#16A34A");
  turfGrad.addColorStop(1, "#14532D");
  ctx.fillStyle = turfGrad;
  ctx.fillRect(0, 640, BASE_W, BASE_H - 640);

  // Alternating mowing stripes
  ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(0, 660 + i * 104, BASE_W, 52);
  }

  // White Pitch Lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 668, BASE_W - 84, 520);

  // Center Circle & Halfway line
  ctx.beginPath();
  ctx.moveTo(42, 928);
  ctx.lineTo(BASE_W - 42, 928);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(360, 928, 92, 0, Math.PI * 2);
  ctx.stroke();

  // Penalty Box at bottom/top perspective
  ctx.strokeRect(175, 668, 370, 130);
  ctx.strokeRect(255, 668, 210, 56);

  // Top Goal Frame
  ctx.strokeStyle = "#F8FAFC";
  ctx.lineWidth = 5;
  ctx.strokeRect(272, 640, 176, 30);
}

function drawTopScoreboardCard(
  ctx: CanvasRenderingContext2D,
  scene: SceneItem,
  totalScenes: number
) {
  const cardX = 48;
  const cardY = 56;
  const cardW = BASE_W - 96;
  const cardH = 224;

  // Outer shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  roundRectPath(ctx, cardX + 4, cardY + 8, cardW, cardH, 20);
  ctx.fill();

  // Scoreboard dark navy box
  ctx.fillStyle = "#0F172A";
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 20);
  ctx.fill();

  // Inner subtle frame
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#FACC15";
  roundRectPath(ctx, cardX + 6, cardY + 6, cardW - 12, cardH - 12, 16);
  ctx.stroke();

  // Corner rivets
  ctx.fillStyle = "#FACC15";
  const corners = [
    [cardX + 20, cardY + 20],
    [cardX + cardW - 20, cardY + 20],
    [cardX + 20, cardY + cardH - 20],
    [cardX + cardW - 20, cardY + cardH - 20],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scene counter e.g. 01/25
  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 18px 'JetBrains Mono', monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  const counter = `${String(scene.id).padStart(2, "0")}/${String(totalScenes).padStart(2, "0")}`;
  ctx.fillText(counter, cardX + cardW - 34, cardY + 22);

  // Kicker
  ctx.fillStyle = "#FACC15";
  ctx.font = "700 24px Outfit, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(scene.kicker.toUpperCase(), BASE_W / 2, cardY + 68);

  // Main Headline (auto-wraps up to 2 lines cleanly)
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 40px Outfit, sans-serif";
  const lines = wrapText(ctx, scene.title.toUpperCase(), cardW - 72);
  if (lines.length === 1) {
    ctx.fillText(lines[0], BASE_W / 2, cardY + 138);
  } else {
    ctx.font = "800 35px Outfit, sans-serif";
    ctx.fillText(lines[0], BASE_W / 2, cardY + 122);
    ctx.fillText(lines.slice(1).join(" "), BASE_W / 2, cardY + 168);
  }
}

function drawPitchChoreography(
  ctx: CanvasRenderingContext2D,
  scene: SceneItem,
  t: number
) {
  const vt = scene.visualType;

  switch (vt) {
    case "mu-shock-graph": {
      // Jagged performance line (exact nod to reference screenshot!)
      ctx.save();
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      const pts = [
        [95, 920],
        [185, 815],
        [270, 945],
        [365, 795],
        [475, 975],
        [590, 860],
      ];
      pts.forEach(([px, py], i) => {
        const dy = Math.sin(t * 4 + i) * 6;
        if (i === 0) ctx.moveTo(px, py + dy);
        else ctx.lineTo(px, py + dy);
      });
      ctx.stroke();
      ctx.restore();

      drawFloatingTag(ctx, 495, 755, "PIL PAHIT!", "#DC2626", "#FFFFFF");
      drawCartoonPlayer(ctx, { x: 325, y: 925, scale: 1.45, kit: "mu", pose: "shocked", t, number: "8" });
      drawFootball(ctx, 510, 995, 22, t * 2);
      break;
    }

    case "tactical-notes": {
      // Tactical clipboard card on pitch
      ctx.save();
      ctx.fillStyle = "#0F172A";
      roundRectPath(ctx, 130, 710, 220, 165, 16);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#FACC15";
      ctx.stroke();

      ctx.fillStyle = "#FACC15";
      ctx.font = "800 20px Outfit, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("CATATAN EVALUASI", 155, 748);
      ctx.fillStyle = "#E2E8F0";
      ctx.font = "600 18px Outfit, sans-serif";
      ctx.fillText("1. Finishing Panik", 155, 785);
      ctx.fillText("2. Celah Bek Sayap", 155, 815);
      ctx.fillText("3. Tempo Lambat", 155, 845);
      ctx.restore();

      drawCartoonPlayer(ctx, { x: 485, y: 905, scale: 1.35, kit: "mu", pose: "frustrated", t, number: "18" });
      drawFloatingTag(ctx, 485, 755, "PR BESAR!", "#FACC15", "#0F172A");
      break;
    }

    case "match-spotlight": {
      const pulse = 100 + Math.sin(t * 4) * 14;
      ctx.save();
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(360, 895, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      drawCartoonPlayer(ctx, { x: 245, y: 900, scale: 1.28, kit: "mu", pose: "running", t, number: "10" });
      drawCartoonPlayer(ctx, { x: 475, y: 900, scale: 1.28, kit: "palace", pose: "defending", t, facing: -1, number: "6" });
      drawFootball(ctx, 360, 955, 22, t * 5);
      drawFloatingTag(ctx, 360, 735, "MU vs PALACE", "#0F172A", "#FACC15");
      break;
    }

    case "why-lost-triad": {
      const questions = [
        { x: 170, y: 770, label: "?" },
        { x: 360, y: 735, label: "?" },
        { x: 550, y: 770, label: "?" },
      ];
      questions.forEach((q, idx) => {
        const yOff = Math.sin(t * 4 + idx * 1.2) * 10;
        ctx.save();
        ctx.fillStyle = "#DC2626";
        ctx.beginPath();
        ctx.arc(q.x, q.y + yOff, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#FFFFFF";
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "800 38px Outfit, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(q.label, q.x, q.y + yOff + 2);
        ctx.restore();
      });
      drawCartoonPlayer(ctx, { x: 360, y: 945, scale: 1.4, kit: "mu", pose: "shocked", t, number: "9" });
      break;
    }

    case "palace-high-press": {
      const shift = Math.sin(t * 3.5) * 26;
      drawDashedArrow(ctx, 180, 960, 220, 825, "#FACC15", t);
      drawDashedArrow(ctx, 360, 960, 360, 815, "#FACC15", t);
      drawDashedArrow(ctx, 540, 960, 500, 825, "#FACC15", t);

      drawCartoonPlayer(ctx, { x: 195 + shift * 0.4, y: 915, scale: 1.12, kit: "palace", pose: "running", t, number: "10" });
      drawCartoonPlayer(ctx, { x: 360, y: 895 - shift * 0.3, scale: 1.15, kit: "palace", pose: "running", t, number: "14" });
      drawCartoonPlayer(ctx, { x: 525 - shift * 0.4, y: 915, scale: 1.12, kit: "palace", pose: "running", t, facing: -1, number: "7" });
      drawFloatingTag(ctx, 360, 735, "PRESSING DISIPLIN", "#1D4ED8", "#FFFFFF");
      break;
    }

    case "weakness-radar": {
      // Radar target rings on MU gap
      for (let r = 1; r <= 3; r++) {
        const rad = r * 36 + ((t * 40) % 24);
        ctx.strokeStyle = `rgba(239, 68, 68, ${(0.9 - r * 0.22).toFixed(2)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(430, 885, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawCartoonPlayer(ctx, { x: 215, y: 905, scale: 1.25, kit: "palace", pose: "pointing", t, number: "7" });
      drawCartoonPlayer(ctx, { x: 455, y: 905, scale: 1.25, kit: "mu", pose: "shocked", t, facing: -1, number: "6" });
      drawFloatingTag(ctx, 430, 745, "TITIK LEMAH", "#DC2626", "#FFFFFF");
      break;
    }

    case "midfield-turnover": {
      const ballX = 330 + Math.sin(t * 5) * 45;
      drawCartoonPlayer(ctx, { x: 260, y: 905, scale: 1.28, kit: "mu", pose: "frustrated", t, number: "37" });
      drawCartoonPlayer(ctx, { x: 455, y: 905, scale: 1.28, kit: "palace", pose: "kicking", t, facing: -1, number: "20" });
      drawFootball(ctx, ballX, 965, 22, t * 7);
      drawFloatingTag(ctx, 360, 745, "HILANG BOLA!", "#EF4444", "#FFFFFF");
      break;
    }

    case "palace-counter-arrows": {
      drawDashedArrow(ctx, 145, 1020, 265, 745, "#FACC15", t * 1.4, 7);
      drawDashedArrow(ctx, 360, 1030, 360, 730, "#EF4444", t * 1.4, 8);
      drawDashedArrow(ctx, 575, 1020, 455, 745, "#FACC15", t * 1.4, 7);

      drawCartoonPlayer(ctx, { x: 235, y: 925, scale: 1.15, kit: "palace", pose: "running", t, number: "7" });
      drawCartoonPlayer(ctx, { x: 370, y: 895, scale: 1.2, kit: "palace", pose: "running", t, number: "14" });
      drawCartoonPlayer(ctx, { x: 505, y: 925, scale: 1.15, kit: "palace", pose: "running", t, number: "10" });
      drawFootball(ctx, 370, 965, 20, t * 9);
      break;
    }

    case "reason-one-finishing": {
      drawReasonBadge(ctx, "ALASAN #01", "EFEKTIVITAS SERANGAN", t);
      drawCartoonPlayer(ctx, { x: 270, y: 935, scale: 1.28, kit: "mu", pose: "kicking", t, number: "9" });
      drawCartoonPlayer(ctx, { x: 495, y: 910, scale: 1.22, kit: "gk", pose: "defending", t, facing: -1, number: "1" });
      drawFootball(ctx, 385, 920, 21, t * 4);
      break;
    }

    case "possession-trap": {
      // Scoreboard bar inside pitch showing 64% vs 36% but 0 goals
      ctx.save();
      ctx.fillStyle = "#0F172A";
      roundRectPath(ctx, 110, 720, 500, 104, 16);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#FACC15";
      ctx.stroke();

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 20px Outfit, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("MU 64% BOLA", 138, 756);
      ctx.textAlign = "right";
      ctx.fillText("PALACE 36%", 582, 756);

      ctx.fillStyle = "#DC2626";
      roundRectPath(ctx, 138, 774, 285, 24, 6);
      ctx.fill();
      ctx.fillStyle = "#1D4ED8";
      roundRectPath(ctx, 430, 774, 152, 24, 6);
      ctx.fill();
      ctx.restore();

      drawCartoonPlayer(ctx, { x: 280, y: 940, scale: 1.25, kit: "mu", pose: "pointing", t, number: "8" });
      drawFloatingTag(ctx, 500, 915, "0 GOL EFEKTIF", "#DC2626", "#FFFFFF");
      break;
    }

    case "rushed-shot-wide": {
      const shotProgress = (t * 0.9) % 1;
      const bx = 250 + shotProgress * 290;
      const by = 965 - Math.sin(shotProgress * Math.PI) * 240 - shotProgress * 80;
      drawDashedArrow(ctx, 255, 960, 540, 695, "#EF4444", t);
      drawCartoonPlayer(ctx, { x: 230, y: 940, scale: 1.32, kit: "mu", pose: "kicking", t, number: "17" });
      drawFootball(ctx, bx, by, 20, t * 11);
      drawFloatingTag(ctx, 480, 785, "MELEBAR!", "#FACC15", "#0F172A");
      break;
    }

    case "crowded-box-save": {
      drawCartoonPlayer(ctx, { x: 185, y: 945, scale: 1.15, kit: "mu", pose: "kicking", t, number: "9" });
      drawCartoonPlayer(ctx, { x: 350, y: 910, scale: 1.12, kit: "palace", pose: "defending", t, facing: -1, number: "6" });
      drawCartoonPlayer(ctx, { x: 435, y: 925, scale: 1.12, kit: "palace", pose: "defending", t, facing: -1, number: "5" });
      drawCartoonPlayer(ctx, { x: 525, y: 840, scale: 1.15, kit: "gk", pose: "diving", t, facing: -1, number: "1" });
      drawFootball(ctx, 465, 865, 19, t * 6);
      drawFloatingTag(ctx, 360, 735, "DIBLOK RAPAT!", "#1D4ED8", "#FFFFFF");
      break;
    }

    case "reason-two-transition": {
      drawReasonBadge(ctx, "ALASAN #02", "CELAH TRANSISI BERTAHAN", t);
      drawDashedArrow(ctx, 515, 815, 225, 995, "#EF4444", t);
      drawCartoonPlayer(ctx, { x: 240, y: 940, scale: 1.25, kit: "mu", pose: "shocked", t, number: "5" });
      drawCartoonPlayer(ctx, { x: 485, y: 920, scale: 1.25, kit: "palace", pose: "running", t, facing: -1, number: "10" });
      break;
    }

    case "wingback-overlap": {
      // Wingbacks pushed high
      drawDashedArrow(ctx, 130, 1005, 130, 765, "#FACC15", t);
      drawDashedArrow(ctx, 590, 1005, 590, 765, "#FACC15", t);
      drawCartoonPlayer(ctx, { x: 135, y: 825, scale: 1.15, kit: "mu", pose: "running", t, number: "20" });
      drawCartoonPlayer(ctx, { x: 585, y: 825, scale: 1.15, kit: "mu", pose: "running", t, facing: -1, number: "3" });
      drawCartoonPlayer(ctx, { x: 360, y: 965, scale: 1.15, kit: "mu", pose: "shocked", t, number: "4" });
      drawFloatingTag(ctx, 360, 735, "BEK SAYAP NAIK!", "#FACC15", "#0F172A");
      break;
    }

    case "open-flank-hazard": {
      // Flashing red empty flank zones
      const alpha = 0.28 + Math.abs(Math.sin(t * 5)) * 0.35;
      ctx.save();
      ctx.fillStyle = `rgba(239, 68, 68, ${alpha.toFixed(2)})`;
      roundRectPath(ctx, 70, 795, 210, 210, 18);
      ctx.fill();
      roundRectPath(ctx, 440, 795, 210, 210, 18);
      ctx.fill();
      ctx.restore();

      drawFloatingTag(ctx, 175, 895, "KOSONG!", "#DC2626", "#FFFFFF");
      drawFloatingTag(ctx, 545, 895, "TERBUKA!", "#DC2626", "#FFFFFF");
      drawCartoonPlayer(ctx, { x: 360, y: 945, scale: 1.25, kit: "mu", pose: "shocked", t, number: "4" });
      break;
    }

    case "fast-break-duel": {
      const sprint = Math.sin(t * 4) * 18;
      drawDashedArrow(ctx, 145, 985, 415, 815, "#FACC15", t * 1.5, 7);
      drawCartoonPlayer(ctx, { x: 265 + sprint, y: 920, scale: 1.28, kit: "palace", pose: "running", t, number: "7" });
      drawCartoonPlayer(ctx, { x: 515, y: 850, scale: 1.22, kit: "gk", pose: "shocked", t, facing: -1, number: "24" });
      drawFootball(ctx, 345 + sprint, 965, 21, t * 9);
      drawFloatingTag(ctx, 360, 735, "COUNTER KILAT!", "#EF4444", "#FFFFFF");
      break;
    }

    case "reason-three-tempo": {
      drawReasonBadge(ctx, "ALASAN #03", "TEMPO MUDAH TERBACA", t);
      drawCartoonPlayer(ctx, { x: 270, y: 945, scale: 1.22, kit: "mu", pose: "frustrated", t, number: "18" });
      drawCartoonPlayer(ctx, { x: 470, y: 930, scale: 1.22, kit: "palace", pose: "pointing", t, facing: -1, number: "8" });
      drawFloatingTag(ctx, 470, 815, "TERBACA!", "#1D4ED8", "#FFFFFF");
      break;
    }

    case "low-block-wall": {
      // 4 Palace defenders forming compact horizontal wall
      const wallX = [175, 298, 422, 545];
      wallX.forEach((wx, idx) => {
        drawCartoonPlayer(ctx, {
          x: wx,
          y: 865,
          scale: 1.02,
          kit: "palace",
          pose: "defending",
          t: t + idx * 0.4,
          facing: -1,
          number: String(2 + idx),
        });
      });
      drawCartoonPlayer(ctx, { x: 360, y: 1005, scale: 1.18, kit: "mu", pose: "frustrated", t, number: "8" });
      drawFloatingTag(ctx, 360, 735, "BLOK RENDAH 5-4-1", "#1D4ED8", "#FFFFFF");
      break;
    }

    case "sideways-passing": {
      const ballX = 360 + Math.sin(t * 3.2) * 155;
      drawDashedArrow(ctx, 200, 910, 520, 910, "#FACC15", t);
      drawDashedArrow(ctx, 520, 945, 200, 945, "#FACC15", t);
      drawCartoonPlayer(ctx, { x: 175, y: 925, scale: 1.22, kit: "mu", pose: "kicking", t, number: "37" });
      drawCartoonPlayer(ctx, { x: 545, y: 925, scale: 1.22, kit: "mu", pose: "kicking", t, facing: -1, number: "8" });
      drawFootball(ctx, ballX, 928, 22, t * 4);
      drawFloatingTag(ctx, 360, 760, "UMPAN MENYAMPING", "#FACC15", "#0F172A");
      break;
    }

    case "blocked-penetration": {
      const bounceX = 360 - Math.abs(Math.sin(t * 4.5)) * 90;
      // Shield wall line
      ctx.save();
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(410, 780);
      ctx.lineTo(410, 1020);
      ctx.stroke();
      ctx.restore();

      drawCartoonPlayer(ctx, { x: 205, y: 925, scale: 1.25, kit: "mu", pose: "kicking", t, number: "10" });
      drawCartoonPlayer(ctx, { x: 505, y: 915, scale: 1.25, kit: "palace", pose: "defending", t, facing: -1, number: "6" });
      drawFootball(ctx, bounceX, 945, 22, -t * 7);
      drawFloatingTag(ctx, 410, 745, "MENTAL DI DINDING!", "#1D4ED8", "#FFFFFF");
      break;
    }

    case "not-the-end-dawn": {
      drawFloatingTag(ctx, 360, 745, "BANGKIT LAGI!", "#FACC15", "#0F172A");
      drawCartoonPlayer(ctx, { x: 265, y: 930, scale: 1.25, kit: "mu", pose: "pointing", t, number: "8" });
      drawCartoonPlayer(ctx, { x: 455, y: 930, scale: 1.25, kit: "mu", pose: "celebrating", t, number: "9" });
      drawFootball(ctx, 360, 995, 22, t * 2);
      break;
    }

    case "alarm-composure": {
      const shake = Math.sin(t * 18) * 6;
      ctx.save();
      ctx.translate(360 + shake, 755);
      ctx.fillStyle = "#EF4444";
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#FACC15";
      ctx.stroke();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 44px Outfit, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("!", 0, 2);
      ctx.restore();

      drawCartoonPlayer(ctx, { x: 360, y: 945, scale: 1.38, kit: "mu", pose: "pointing", t, number: "8" });
      drawFloatingTag(ctx, 360, 825, "ALARM KERAS!", "#0F172A", "#FACC15");
      break;
    }

    case "compact-back-four": {
      // Compact linked 4 defenders
      ctx.save();
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(155, 920);
      ctx.lineTo(565, 920);
      ctx.stroke();
      ctx.restore();

      [155, 292, 428, 565].forEach((px, idx) => {
        drawCartoonPlayer(ctx, {
          x: px,
          y: 925,
          scale: 1.04,
          kit: "mu",
          pose: "defending",
          t: t + idx * 0.3,
          number: String(2 + idx),
        });
      });
      drawFloatingTag(ctx, 360, 745, "RAPATKAN BARISAN", "#16A34A", "#FFFFFF");
      break;
    }

    case "fan-poll-backdrop": {
      drawCartoonPlayer(ctx, { x: 230, y: 925, scale: 1.28, kit: "mu", pose: "pointing", t, number: "8" });
      drawCartoonPlayer(ctx, { x: 490, y: 925, scale: 1.28, kit: "palace", pose: "celebrating", t, facing: -1, number: "10" });
      drawFootball(ctx, 360, 965, 24, t * 4);
      drawFloatingTag(ctx, 360, 745, "MENURUT KAMU?", "#FACC15", "#0F172A");
      break;
    }

    case "three-factors-choice": {
      const choices = [
        { label: "01. FINISHING", y: 745, color: "#DC2626" },
        { label: "02. TRANSISI", y: 825, color: "#EA580C" },
        { label: "03. TAKTIK", y: 905, color: "#1D4ED8" },
      ];
      choices.forEach((c, idx) => {
        const active = Math.floor(t * 1.4) % 3 === idx;
        ctx.save();
        ctx.fillStyle = active ? "#FACC15" : "#0F172A";
        roundRectPath(ctx, 165, c.y - 28, 390, 56, 12);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = active ? "#FFFFFF" : c.color;
        ctx.stroke();

        ctx.fillStyle = active ? "#0F172A" : "#FFFFFF";
        ctx.font = "800 24px Outfit, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(c.label, 360, c.y + 1);
        ctx.restore();
      });
      drawCartoonPlayer(ctx, { x: 115, y: 955, scale: 1.08, kit: "mu", pose: "pointing", t, number: "8" });
      drawCartoonPlayer(ctx, { x: 605, y: 955, scale: 1.08, kit: "palace", pose: "pointing", t, facing: -1, number: "7" });
      break;
    }
  }
}

function drawBottomCaptions(
  ctx: CanvasRenderingContext2D,
  scene: SceneItem,
  progressRatio: number
) {
  // Bottom contrast scrim
  const scrim = ctx.createLinearGradient(0, 1020, 0, BASE_H);
  scrim.addColorStop(0, "rgba(6, 10, 20, 0)");
  scrim.addColorStop(0.35, "rgba(6, 10, 20, 0.72)");
  scrim.addColorStop(1, "rgba(6, 10, 20, 0.94)");
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 1020, BASE_W, BASE_H - 1020);

  // Caption text
  ctx.save();
  ctx.font = "700 28px 'Plus Jakarta Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const lines = wrapText(ctx, scene.subtitle, BASE_W - 96).slice(0, 3);
  const startY = lines.length === 1 ? 1175 : lines.length === 2 ? 1154 : 1134;

  lines.forEach((line, idx) => {
    const ly = startY + idx * 38;
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(4, 8, 16, 0.92)";
    ctx.strokeText(line, BASE_W / 2, ly);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(line, BASE_W / 2, ly);
  });
  ctx.restore();

  // Ultra-subtle video progress bar at very bottom
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.fillRect(0, BASE_H - 8, BASE_W, 8);
  ctx.fillStyle = "#FACC15";
  ctx.fillRect(0, BASE_H - 8, BASE_W * Math.max(0, Math.min(1, progressRatio)), 8);
}

/**
 * Renders one frame of the 9:16 animated football video onto any Canvas 2D context.
 */
export function renderVideoFrame(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  scene: SceneItem,
  sceneIndex: number,
  totalScenes: number,
  globalTime: number,
  totalDuration: number
) {
  ctx.save();
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.scale(canvasWidth / BASE_W, canvasHeight / BASE_H);

  drawStadiumBackdrop(ctx, globalTime, sceneIndex);
  drawTopScoreboardCard(ctx, scene, totalScenes);
  drawPitchChoreography(ctx, scene, globalTime);
  drawBottomCaptions(ctx, scene, totalDuration > 0 ? globalTime / totalDuration : 0);

  ctx.restore();
}
