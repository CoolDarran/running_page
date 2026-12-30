import { getBackdropShadow, paintBackdrop } from './backgrounds';
import type { ReceiptBackdropConfig, ReceiptModel } from './types';

// Fixed thermal receipt palette — consistent in both light and dark site themes
const INK = '#1f1d20';
const MUTED = '#76736e';
const PAPER = '#f7f4ed';
const DASH = '#a8a49c';

const PAPER_WIDTH = 440;
const PAPER_PAD = 30;
const TOOTH = 5;

const MONO_STACK =
  '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, "IBM Plex Sans", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", monospace';

const fontOf = (weight: number, px: number) =>
  `${weight} ${px}px ${MONO_STACK}`;

function fitText(
  ctx: CanvasRenderingContext2D,
  str: string,
  maxWidth: number
): string {
  if (ctx.measureText(str).width <= maxWidth) return str;
  const chars = [...str];
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const candidate = `${chars.slice(0, mid).join('')}…`;
    if (ctx.measureText(candidate).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return `${chars.slice(0, lo).join('')}…`;
}

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  str: string,
  cx: number,
  y: number,
  em: number,
  maxWidth: number
): void {
  const chars = [...str];
  const bare = chars.reduce((n, ch) => n + ctx.measureText(ch).width, 0);
  const gap = Math.max(
    0,
    Math.min(em, (maxWidth - bare) / Math.max(1, chars.length - 1))
  );
  const totalWidth = bare + gap * (chars.length - 1);
  let x = cx - totalWidth / 2;
  ctx.textAlign = 'left';
  for (const ch of chars) {
    ctx.fillText(ch, x, y);
    x += ctx.measureText(ch).width + gap;
  }
}

function setSizedFont(
  ctx: CanvasRenderingContext2D,
  weight: number,
  px: number,
  str: string,
  maxWidth: number
): number {
  ctx.font = fontOf(weight, px);
  const w = ctx.measureText(str).width;
  if (w > maxWidth && w > 0) {
    const nextPx = Math.max(10, Math.floor((px * maxWidth) / w));
    ctx.font = fontOf(weight, nextPx);
    return nextPx;
  }
  return px;
}

/**
 * Draw crisp monochrome 18x18 vector sport glyphs straight onto the canvas.
 * Avoids external image fetches or CORS tainting when copying/exporting PNGs.
 */
function drawSportIcon(
  ctx: CanvasRenderingContext2D,
  sportKey: string,
  x: number,
  y: number,
  size: number
): void {
  const s = size / 18;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.65;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (sportKey) {
    case 'CrossFit': {
      // Kettlebell silhouette
      ctx.beginPath();
      ctx.arc(9, 6.2, 3.2, Math.PI, 0, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(9, 11.4, 5.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PAPER;
      ctx.beginPath();
      ctx.arc(9, 11.4, 1.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'Hyrox': {
      // Sharp dual flame / race badge
      ctx.beginPath();
      ctx.moveTo(9.4, 1.8);
      ctx.lineTo(13.8, 7.6);
      ctx.arc(9, 11.2, 5.2, -0.45, Math.PI + 0.45, false);
      ctx.lineTo(6.2, 6.5);
      ctx.lineTo(8.1, 8.6);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'Strength': {
      // Dumbbell / barbell plates
      ctx.fillRect(1.6, 5.2, 2.5, 7.6);
      ctx.fillRect(4.7, 6.7, 1.8, 4.6);
      ctx.fillRect(6.5, 8.1, 5, 1.8);
      ctx.fillRect(11.5, 6.7, 1.8, 4.6);
      ctx.fillRect(13.9, 5.2, 2.5, 7.6);
      break;
    }
    case 'HIIT': {
      // Lightning bolt
      ctx.beginPath();
      ctx.moveTo(10.8, 1.6);
      ctx.lineTo(4.1, 10.1);
      ctx.lineTo(8.8, 10.1);
      ctx.lineTo(7.2, 16.4);
      ctx.lineTo(13.9, 7.9);
      ctx.lineTo(9.2, 7.9);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'Run': {
      // Dynamic forward runner stride
      ctx.beginPath();
      ctx.arc(11.2, 3.6, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(5.2, 7.8);
      ctx.lineTo(8.8, 6.4);
      ctx.lineTo(11.4, 8.6);
      ctx.lineTo(14, 7.2);
      ctx.moveTo(9.1, 6.8);
      ctx.lineTo(7.6, 11.4);
      ctx.lineTo(4.6, 15.2);
      ctx.moveTo(7.6, 11.4);
      ctx.lineTo(11.6, 12.2);
      ctx.lineTo(12.8, 15.8);
      ctx.stroke();
      break;
    }
    case 'Trail Run':
    case 'Hike': {
      // Twin mountain peaks
      ctx.beginPath();
      ctx.moveTo(1.8, 14.5);
      ctx.lineTo(6.8, 5.2);
      ctx.lineTo(10.2, 11.2);
      ctx.lineTo(12.4, 7.8);
      ctx.lineTo(16.2, 14.5);
      ctx.closePath();
      ctx.fill();
      if (sportKey === 'Trail Run') {
        ctx.fillStyle = PAPER;
        ctx.beginPath();
        ctx.moveTo(6.8, 6.8);
        ctx.lineTo(8.3, 9.6);
        ctx.lineTo(5.3, 9.6);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'Swim': {
      // Double wave
      ctx.beginPath();
      ctx.moveTo(2, 7);
      ctx.quadraticCurveTo(4.5, 4.2, 7, 7);
      ctx.quadraticCurveTo(9.5, 9.8, 12, 7);
      ctx.quadraticCurveTo(14.5, 4.2, 16, 6.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(2, 12);
      ctx.quadraticCurveTo(4.5, 9.2, 7, 12);
      ctx.quadraticCurveTo(9.5, 14.8, 12, 12);
      ctx.quadraticCurveTo(14.5, 9.2, 16, 11.6);
      ctx.stroke();
      break;
    }
    case 'Ride': {
      // Minimal bicycle wheels and frame
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(4.6, 12.2, 3.1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(13.4, 12.2, 3.1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4.6, 12.2);
      ctx.lineTo(8.2, 7.4);
      ctx.lineTo(13.4, 12.2);
      ctx.moveTo(8.2, 7.4);
      ctx.lineTo(11.6, 7.4);
      ctx.lineTo(13.4, 12.2);
      ctx.stroke();
      break;
    }
    case 'Badminton': {
      // Shuttlecock cone + cork
      ctx.beginPath();
      ctx.arc(9, 13.8, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(7.1, 12.1);
      ctx.lineTo(3.9, 3.4);
      ctx.lineTo(14.1, 3.4);
      ctx.lineTo(10.9, 12.1);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(9, 11.8);
      ctx.lineTo(9, 3.4);
      ctx.stroke();
      break;
    }
    case 'Ski': {
      // Crossed snowflake / alpine skis
      ctx.beginPath();
      ctx.moveTo(3, 4.5);
      ctx.lineTo(14.2, 13.2);
      ctx.quadraticCurveTo(15.6, 14.3, 16.4, 12.8);
      ctx.moveTo(15, 4.5);
      ctx.lineTo(3.8, 13.2);
      ctx.quadraticCurveTo(2.4, 14.3, 1.6, 12.8);
      ctx.stroke();
      break;
    }
    case 'Rowing': {
      // Oar diagonal + ripple
      ctx.beginPath();
      ctx.moveTo(3.5, 4);
      ctx.lineTo(11.5, 11.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(13, 12.6, 2.6, 1.5, 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(2, 15.2);
      ctx.quadraticCurveTo(5.5, 13.6, 9, 15.2);
      ctx.stroke();
      break;
    }
    default: {
      // Solid rounded badge dot
      ctx.beginPath();
      ctx.arc(9, 9, 4.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function drawSlip(ctx: CanvasRenderingContext2D, model: ReceiptModel): number {
  const L = PAPER_PAD;
  const R = PAPER_WIDTH - PAPER_PAD;
  const inner = R - L;

  const drawRule = (y: number) => {
    ctx.save();
    ctx.strokeStyle = DASH;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(L + 11, y + 0.5);
    ctx.lineTo(R - 11, y + 0.5);
    ctx.stroke();
    ctx.restore();
  };

  const drawRow = (
    label: string,
    value: string,
    y: number,
    opts?: { weight?: number; px?: number; color?: string }
  ) => {
    ctx.font = fontOf(opts?.weight ?? 400, opts?.px ?? 12.5);
    ctx.fillStyle = opts?.color ?? INK;
    ctx.textAlign = 'right';
    ctx.fillText(value, R, y);
    const valueWidth = ctx.measureText(value).width;
    ctx.textAlign = 'left';
    const gap = value ? 14 : 0;
    ctx.fillText(
      fitText(ctx, label, Math.max(24, inner - valueWidth - gap)),
      L,
      y
    );
  };

  const setGlow = (enabled: boolean) => {
    ctx.shadowColor = enabled ? 'rgba(31, 29, 32, .16)' : 'transparent';
    ctx.shadowBlur = enabled ? 14 : 0;
    ctx.shadowOffsetY = enabled ? 3 : 0;
  };

  ctx.textBaseline = 'alphabetic';
  let y = 0;

  // Title and tagline
  y += 54;
  ctx.fillStyle = INK;
  setSizedFont(ctx, 700, 28, model.title, inner);
  ctx.textAlign = 'center';
  setGlow(true);
  ctx.fillText(model.title, PAPER_WIDTH / 2, y);
  setGlow(false);

  y += 24;
  ctx.font = fontOf(400, 11.5);
  ctx.fillStyle = INK;
  ctx.fillText(fitText(ctx, model.tagline, inner), PAPER_WIDTH / 2, y);

  // Date/Period and Issued metadata
  y += 27;
  model.head.forEach((h, i) => {
    if (i) y += 22;
    drawRow(h.label, h.value, y, { px: 12 });
  });
  y += 15;
  drawRule(y);

  // Hero total metric
  y += 26;
  ctx.fillStyle = INK;
  setSizedFont(ctx, 400, 12.5, model.totalLabel, inner);
  drawSpacedText(ctx, model.totalLabel, PAPER_WIDTH / 2, y, 3.0, inner);

  y += 55;
  setSizedFont(ctx, 700, 46, model.total, inner);
  ctx.textAlign = 'center';
  setGlow(true);
  ctx.fillText(model.total, PAPER_WIDTH / 2, y);
  setGlow(false);

  y += 23;
  setSizedFont(ctx, 400, 10.5, model.totalNote, inner);
  drawSpacedText(ctx, model.totalNote, PAPER_WIDTH / 2, y, 1.4, inner);

  y += 16;
  drawRule(y);

  // Summary stats (streak, sessions, active days / vs avg)
  y += 25;
  model.stats.forEach((s, i) => {
    if (i) y += 21;
    drawRow(s.label, s.value, y);
  });
  y += 15;
  drawRule(y);

  // Itemized sport breakdown
  y += 25;
  drawRow(model.breakdownHead[0], model.breakdownHead[1], y, {
    color: MUTED,
    px: 12,
  });

  if (model.empty) {
    y += 27;
    ctx.font = fontOf(400, 12.5);
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'left';
    ctx.fillText(model.empty, L, y);
  }

  for (const group of model.groups) {
    y += 28;
    drawSportIcon(ctx, group.sportKey, L, y - 14.5, 18);
    ctx.font = fontOf(700, 14);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(group.value, R, y);
    const valueWidth = ctx.measureText(group.value).width;
    ctx.textAlign = 'left';
    ctx.fillText(
      fitText(ctx, group.name, Math.max(40, inner - 26 - valueWidth - 12)),
      L + 26,
      y
    );

    y += 1;
    for (const sub of group.items) {
      y += 25;
      // Subtle bullet dot for sub-items
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(L + 32, y - 4, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = fontOf(400, 12);
      ctx.fillStyle = INK;
      ctx.textAlign = 'right';
      ctx.fillText(sub.value, R, y);
      const subValWidth = ctx.measureText(sub.value).width;
      ctx.textAlign = 'left';
      ctx.fillText(
        fitText(ctx, sub.label, Math.max(40, inner - 44 - subValWidth - 12)),
        L + 44,
        y
      );
    }

    if (group.more) {
      y += 22;
      ctx.font = fontOf(400, 11);
      ctx.fillStyle = MUTED;
      ctx.textAlign = 'left';
      ctx.fillText(group.more, L + 44, y);
    }
    y += 4;
  }

  if (model.moreGroups) {
    y += 23;
    ctx.font = fontOf(400, 11.5);
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'left';
    ctx.fillText(model.moreGroups, L + 26, y);
  }

  y += 17;
  drawRule(y);

  // Complementary totals
  y += 25;
  model.totals.forEach((s, i) => {
    if (i) y += 21;
    drawRow(s.label, s.value, y);
  });
  if (model.note) {
    y += 21;
    drawRow(model.note, '', y, { color: MUTED, px: 10.5 });
  }
  y += 18;
  drawRule(y);

  // Footer
  y += 23;
  for (const line of model.footer) {
    const parts = line
      .map((s, idx) => ({ s, w: idx === 1 ? 700 : 400 }))
      .filter((p) => p.s);
    const totalWidth = parts.reduce((n, p) => {
      ctx.font = fontOf(p.w, 10.5);
      return n + ctx.measureText(p.s).width;
    }, 0);
    let x = PAPER_WIDTH / 2 - totalWidth / 2;
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    for (const p of parts) {
      ctx.font = fontOf(p.w, 10.5);
      ctx.fillText(p.s, x, y);
      x += ctx.measureText(p.s).width;
    }
    y += 19;
  }

  if (model.credit) {
    ctx.font = fontOf(400, 9.5);
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'center';
    ctx.fillText(model.credit, PAPER_WIDTH / 2, y);
    y += 18;
  }

  return Math.ceil(y + 4);
}

export function renderReceiptToCanvas(
  canvas: HTMLCanvasElement,
  model: ReceiptModel,
  bg: ReceiptBackdropConfig,
  customImg: HTMLImageElement | null
): { width: number; height: number } {
  const scale = Math.max(
    2,
    Math.min(3, Math.ceil(window.devicePixelRatio || 1))
  );

  // First pass on scratch canvas to measure exact receipt height
  const measureCtx = document.createElement('canvas').getContext('2d');
  const paperHeight = (measureCtx ? drawSlip(measureCtx, model) : 640) + TOOTH;

  const isTransparent = bg.bg === 'none';
  const side = isTransparent ? 0 : bg.pad;
  const W = PAPER_WIDTH + side * 2;
  const H = paperHeight + side * 2;

  canvas.width = W * scale;
  canvas.height = H * scale;
  canvas.style.aspectRatio = `${W} / ${H}`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: W, height: H };
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  // Backdrop
  paintBackdrop(ctx, W, H, scale, bg, customImg);

  // Paper with torn serrated bottom edge and drop shadow
  ctx.save();
  ctx.translate(side, side);
  const paper = new Path2D();
  paper.moveTo(0, 0);
  paper.lineTo(PAPER_WIDTH, 0);
  paper.lineTo(PAPER_WIDTH, paperHeight - TOOTH);
  const teeth = Math.round(PAPER_WIDTH / (TOOTH * 2));
  const tw = PAPER_WIDTH / teeth;
  for (let i = teeth - 1; i >= 0; i -= 1) {
    paper.lineTo(i * tw + tw / 2, paperHeight);
    paper.lineTo(i * tw, paperHeight - TOOTH);
  }
  paper.closePath();

  ctx.shadowColor = isTransparent ? 'transparent' : getBackdropShadow(bg);
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = PAPER;
  ctx.fill(paper);
  ctx.shadowColor = 'transparent';

  drawSlip(ctx, model);
  ctx.restore();

  return { width: W, height: H };
}
