import type {
  ReceiptBackdropConfig,
  ReceiptBackdropId,
  ReceiptLang,
} from './types';

export interface BackdropPresetMeta {
  id: ReceiptBackdropId;
  shadow: string;
  photo: boolean;
  label: Record<ReceiptLang, string>;
}

export const TEAL_DEFAULT = { from: '#1dd8d1', to: '#92ecc6' } as const;
export const PAD_RANGE = { min: 24, max: 140, step: 4, def: 64 } as const;
export const BLUR_RANGE = { min: 0, max: 20, def: 0 } as const;
export const DIM_RANGE = { min: 0, max: 60, def: 0 } as const;

export const BACKDROP_PRESETS: BackdropPresetMeta[] = [
  {
    id: 'none',
    shadow: 'transparent',
    photo: false,
    label: { zh: '无背景', en: 'No background' },
  },
  {
    id: 'teal',
    shadow: 'rgba(0, 60, 55, .28)',
    photo: false,
    label: { zh: '青绿', en: 'Teal' },
  },
  {
    id: 'gingham',
    shadow: 'rgba(90, 30, 20, .22)',
    photo: false,
    label: { zh: '野餐格', en: 'Gingham' },
  },
  {
    id: 'grid',
    shadow: 'rgba(30, 50, 90, .2)',
    photo: false,
    label: { zh: '方格纸', en: 'Graph paper' },
  },
  {
    id: 'kraft',
    shadow: 'rgba(60, 36, 12, .38)',
    photo: false,
    label: { zh: '牛皮纸', en: 'Kraft paper' },
  },
  {
    id: 'cyan',
    shadow: 'rgba(0, 8, 30, .5)',
    photo: false,
    label: { zh: '蓝晒', en: 'Cyanotype' },
  },
  {
    id: 'dots',
    shadow: 'rgba(0, 0, 0, .6)',
    photo: false,
    label: { zh: '夜色网点', en: 'Night dots' },
  },
  {
    id: 'deck',
    shadow: 'rgba(10, 40, 32, .32)',
    photo: false,
    label: { zh: '躺椅条纹', en: 'Deckchair stripes' },
  },
  {
    id: 'linen',
    shadow: 'rgba(20, 26, 10, .45)',
    photo: false,
    label: { zh: '橄榄亚麻', en: 'Olive linen' },
  },
  {
    id: 'seigaiha',
    shadow: 'rgba(0, 16, 30, .5)',
    photo: false,
    label: { zh: '青海波', en: 'Seigaiha waves' },
  },
  {
    id: 'xuan',
    shadow: 'rgba(80, 64, 40, .22)',
    photo: false,
    label: { zh: '宣纸', en: 'Xuan paper' },
  },
  {
    id: 'zigzag',
    shadow: 'rgba(70, 50, 20, .3)',
    photo: false,
    label: { zh: '人字纹', en: 'Zigzag' },
  },
  {
    id: 'terracotta',
    shadow: 'rgba(60, 16, 4, .4)',
    photo: false,
    label: { zh: '赤陶', en: 'Terracotta' },
  },
  {
    id: 'lilac',
    shadow: 'rgba(50, 36, 90, .25)',
    photo: false,
    label: { zh: '雾紫细线', en: 'Lilac lines' },
  },
  {
    id: 'velvet',
    shadow: 'rgba(0, 0, 0, .55)',
    photo: false,
    label: { zh: '墨绿丝绒', en: 'Green velvet' },
  },
  {
    id: 'polka',
    shadow: 'rgba(120, 50, 20, .22)',
    photo: false,
    label: { zh: '杏色波点', en: 'Apricot polka' },
  },
];

export const CUSTOM_BACKDROP_META: BackdropPresetMeta = {
  id: 'custom',
  shadow: 'rgba(0, 0, 0, .45)',
  photo: true,
  label: { zh: '自己的图片', en: 'Your picture' },
};

const PRESET_MAP = new Map<ReceiptBackdropId, BackdropPresetMeta>(
  BACKDROP_PRESETS.map((preset) => [preset.id, preset])
);

const clampRange = (
  val: unknown,
  range: { min: number; max: number; def: number }
): number => {
  const n = Math.round(Number(val));
  return Number.isFinite(n)
    ? Math.min(range.max, Math.max(range.min, n))
    : range.def;
};

const normalizeHex = (val: unknown, fallback: string): string =>
  typeof val === 'string' && /^#[0-9a-f]{6}$/i.test(val)
    ? val.toLowerCase()
    : fallback;

export function getBackdropMeta(id: ReceiptBackdropId): BackdropPresetMeta {
  if (id === 'custom') return CUSTOM_BACKDROP_META;
  return PRESET_MAP.get(id) ?? PRESET_MAP.get('teal')!;
}

export function normalizeBackdrop(raw: unknown): ReceiptBackdropConfig {
  const obj =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const image =
    typeof obj.image === 'string' &&
    /^data:image\/(jpeg|png|webp);base64,/.test(obj.image)
      ? obj.image
      : '';
  const candidate = typeof obj.bg === 'string' ? obj.bg : 'teal';
  let bg: ReceiptBackdropId =
    candidate === 'custom'
      ? image
        ? 'custom'
        : 'teal'
      : PRESET_MAP.has(candidate as ReceiptBackdropId)
        ? (candidate as ReceiptBackdropId)
        : 'teal';
  if (bg === 'custom' && !image) {
    bg = 'teal';
  }
  return {
    bg,
    pad: clampRange(obj.pad, PAD_RANGE),
    blur: clampRange(obj.blur, BLUR_RANGE),
    dim: clampRange(obj.dim, DIM_RANGE),
    image,
    from: normalizeHex(obj.from, TEAL_DEFAULT.from),
    to: normalizeHex(obj.to, TEAL_DEFAULT.to),
  };
}

export function isCustomTinted(bg: ReceiptBackdropConfig): boolean {
  return (
    bg.bg === 'teal' &&
    (bg.from !== TEAL_DEFAULT.from || bg.to !== TEAL_DEFAULT.to)
  );
}

export function getBackdropShadow(bg: ReceiptBackdropConfig): string {
  if (!isCustomTinted(bg)) return getBackdropMeta(bg.bg).shadow;
  const channel = (hex: string, idx: number) =>
    parseInt(hex.slice(1 + idx * 2, 3 + idx * 2), 16);
  const [r, g, b] = [0, 1, 2].map((idx) =>
    Math.round(((channel(bg.from, idx) + channel(bg.to, idx)) / 2) * 0.3)
  );
  return `rgba(${r}, ${g}, ${b}, .3)`;
}

function createTile(
  scale: number,
  w: number,
  h: number,
  draw: (_ctx: CanvasRenderingContext2D, _w: number, _h: number) => void
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * scale));
  canvas.height = Math.max(1, Math.ceil(h * scale));
  const t = canvas.getContext('2d');
  if (t) {
    t.scale(canvas.width / w, canvas.height / h);
    draw(t, w, h);
  }
  return canvas;
}

function fillLayer(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  scale: number,
  w: number,
  h: number,
  draw: (_ctx: CanvasRenderingContext2D, _w: number, _h: number) => void,
  deg = 0
): void {
  const tileCanvas = createTile(scale, w, h, draw);
  const pattern = ctx.createPattern(tileCanvas, 'repeat');
  if (!pattern) return;
  if (typeof DOMMatrix !== 'undefined' && pattern.setTransform) {
    const matrix = new DOMMatrix()
      .rotateSelf(deg)
      .scaleSelf(w / tileCanvas.width, h / tileCanvas.height);
    pattern.setTransform(matrix);
  }
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, W, H);
}

const fillDot = (
  t: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
) => {
  t.beginPath();
  t.arc(x, y, r, 0, Math.PI * 2);
  t.fill();
};

const fillGround = (
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  fill: string | CanvasGradient
) => {
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, W, H);
};

type PatternDrawer = (
  _ctx: CanvasRenderingContext2D,
  _W: number,
  _H: number,
  _scale: number,
  _config: ReceiptBackdropConfig
) => void;

const PATTERN_DRAWERS: Record<
  Exclude<ReceiptBackdropId, 'none' | 'custom'>,
  PatternDrawer
> = {
  teal(ctx, W, H, _s, config) {
    const g = ctx.createLinearGradient(0, 0, W * 0.35, H);
    g.addColorStop(0, normalizeHex(config.from, TEAL_DEFAULT.from));
    g.addColorStop(1, normalizeHex(config.to, TEAL_DEFAULT.to));
    fillGround(ctx, W, H, g);
    const g2 = ctx.createLinearGradient(0, 0, W, 0);
    g2.addColorStop(0, 'rgba(255, 255, 255, 0)');
    g2.addColorStop(1, 'rgba(255, 255, 255, .14)');
    fillGround(ctx, W, H, g2);
  },
  gingham(ctx, W, H, s) {
    fillGround(ctx, W, H, '#fbf6ef');
    fillLayer(ctx, W, H, s, 36, 36, (t) => {
      t.fillStyle = 'rgba(214, 72, 56, .42)';
      t.fillRect(0, 0, 36, 18);
      t.fillRect(0, 0, 18, 36);
    });
  },
  grid(ctx, W, H, s) {
    fillGround(ctx, W, H, '#f3f0e6');
    fillLayer(ctx, W, H, s, 22, 22, (t) => {
      t.fillStyle = 'rgba(60, 110, 180, .2)';
      t.fillRect(0, 0, 22, 1);
      t.fillRect(0, 1, 1, 21);
    });
  },
  kraft(ctx, W, H, s) {
    fillGround(ctx, W, H, '#c4a274');
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    fillLayer(ctx, W, H, s, 96, 96, (t) => {
      for (let i = 0; i < 260; i += 1) {
        t.fillStyle =
          i % 3 ? 'rgba(80, 52, 24, .22)' : 'rgba(255, 255, 255, .16)';
        fillDot(t, rnd() * 96, rnd() * 96, 0.5 + rnd() * 0.8);
      }
    });
  },
  cyan(ctx, W, H, s) {
    fillGround(ctx, W, H, '#1b3a7a');
    fillLayer(ctx, W, H, s, 9, 9, (t) => {
      t.fillStyle = 'rgba(255, 255, 255, .12)';
      fillDot(t, 4.5, 4.5, 1.3);
    });
  },
  dots(ctx, W, H, s) {
    fillGround(ctx, W, H, '#151515');
    fillLayer(ctx, W, H, s, 12, 12, (t) => {
      t.fillStyle = '#3d3d3d';
      fillDot(t, 6, 6, 1.5);
    });
  },
  deck(ctx, W, H, s) {
    fillGround(ctx, W, H, '#f2ead8');
    fillLayer(ctx, W, H, s, 56, 8, (t) => {
      t.fillStyle = '#2f5d50';
      t.fillRect(28, 0, 28, 8);
    });
  },
  linen(ctx, W, H, s) {
    fillGround(ctx, W, H, '#6f7a52');
    fillLayer(ctx, W, H, s, 12, 12, (t) => {
      t.fillStyle = 'rgba(255, 255, 255, .06)';
      for (let y = 0; y < 12; y += 3) t.fillRect(0, y, 12, 1);
      t.fillStyle = 'rgba(0, 0, 0, .08)';
      for (let x = 0; x < 12; x += 4) t.fillRect(x, 0, 1, 12);
    });
  },
  seigaiha(ctx, W, H, s) {
    fillGround(ctx, W, H, '#24506a');
    fillLayer(ctx, W, H, s, 24, 12, (t) => {
      t.strokeStyle = 'rgba(240, 232, 214, .4)';
      t.lineWidth = 0.9;
      for (let row = -2; row <= 4; row += 1) {
        const y = row * 6;
        const xs = row % 2 ? [-12, 12, 36] : [0, 24];
        for (const x of xs) {
          t.fillStyle = '#24506a';
          fillDot(t, x, y, 11.5);
          for (const r of [11, 7.5, 4]) {
            t.beginPath();
            t.arc(x, y, r, Math.PI, 0);
            t.stroke();
          }
        }
      }
    });
  },
  xuan(ctx, W, H, s) {
    fillGround(ctx, W, H, '#efe9db');
    fillLayer(
      ctx,
      W,
      H,
      s,
      6,
      6,
      (t) => {
        t.fillStyle = 'rgba(120, 98, 66, .06)';
        t.fillRect(0, 0, 6, 1);
      },
      115
    );
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    fillLayer(ctx, W, H, s, 80, 80, (t) => {
      t.fillStyle = 'rgba(120, 98, 66, .16)';
      for (let i = 0; i < 70; i += 1) {
        fillDot(t, rnd() * 80, rnd() * 80, 0.4 + rnd() * 0.7);
      }
    });
  },
  zigzag(ctx, W, H, s) {
    fillGround(ctx, W, H, '#d6c4a2');
    fillLayer(ctx, W, H, s, 32, 16, (t) => {
      t.fillStyle = '#ebdfc8';
      t.beginPath();
      t.moveTo(0, 8);
      t.lineTo(16, 0);
      t.lineTo(32, 8);
      t.lineTo(32, 16);
      t.lineTo(16, 8);
      t.lineTo(0, 16);
      t.closePath();
      t.fill();
    });
  },
  terracotta(ctx, W, H, s) {
    fillGround(ctx, W, H, '#bf6748');
    fillLayer(ctx, W, H, s, 10, 10, (t) => {
      t.fillStyle = 'rgba(255, 236, 214, .22)';
      fillDot(t, 5, 5, 1.1);
    });
  },
  lilac(ctx, W, H, s) {
    fillGround(ctx, W, H, '#d9d3e6');
    fillLayer(
      ctx,
      W,
      H,
      s,
      10,
      10,
      (t) => {
        t.fillStyle = 'rgba(78, 60, 120, .14)';
        t.fillRect(0, 0, 10, 1);
      },
      45
    );
  },
  velvet(ctx, W, H) {
    fillGround(ctx, W, H, '#17322a');
    const r = Math.max(W, H) * 0.9;
    const g = ctx.createRadialGradient(
      W * 0.3,
      H * 0.15,
      0,
      W * 0.3,
      H * 0.15,
      r
    );
    g.addColorStop(0, 'rgba(80, 140, 110, .45)');
    g.addColorStop(0.7, 'rgba(80, 140, 110, 0)');
    fillGround(ctx, W, H, g);
  },
  polka(ctx, W, H, s) {
    fillGround(ctx, W, H, '#f4e4cf');
    fillLayer(ctx, W, H, s, 22, 22, (t) => {
      t.fillStyle = '#e0795a';
      const coords: Array<[number, number]> = [
        [0, 0],
        [22, 0],
        [0, 22],
        [22, 22],
        [11, 11],
      ];
      for (const [x, y] of coords) fillDot(t, x, y, 3);
    });
  },
};

function drawCoverPhoto(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  scale: number,
  img: HTMLImageElement,
  blur: number,
  dim: number
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const k = Math.max(W / iw, H / ih);
  const dw = iw * k;
  const dh = ih * k;

  if (blur > 0) {
    // Downscale then upscale avoids cross-browser canvas filter inconsistencies
    const factor = 1 / (1 + blur * 0.55);
    const sw = Math.max(2, Math.round(W * scale * factor));
    const sh = Math.max(2, Math.round(H * scale * factor));
    const small = createTile(1, sw, sh, (t) => {
      t.imageSmoothingQuality = 'high';
      t.drawImage(
        img,
        ((W - dw) / 2) * scale * factor,
        ((H - dh) / 2) * scale * factor,
        dw * scale * factor,
        dh * scale * factor
      );
    });
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    const margin = blur * 1.5;
    ctx.drawImage(small, -margin, -margin, W + margin * 2, H + margin * 2);
    ctx.restore();
  } else {
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }

  if (dim > 0) {
    fillGround(ctx, W, H, `rgba(0, 0, 0, ${dim / 100})`);
  }
}

export function paintBackdrop(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  scale: number,
  config: ReceiptBackdropConfig,
  customImg: HTMLImageElement | null
): void {
  ctx.save();
  if (config.bg === 'none') {
    ctx.clearRect(0, 0, W, H);
  } else if (config.bg === 'custom' && customImg) {
    drawCoverPhoto(ctx, W, H, scale, customImg, config.blur, config.dim);
  } else {
    const drawer =
      config.bg === 'custom'
        ? PATTERN_DRAWERS.teal
        : (PATTERN_DRAWERS[config.bg] ?? PATTERN_DRAWERS.teal);
    drawer(ctx, W, H, scale, config);
  }
  ctx.restore();
}

export function paintSwatch(
  canvas: HTMLCanvasElement,
  id: ReceiptBackdropId,
  config: ReceiptBackdropConfig,
  customImg: HTMLImageElement | null
): void {
  const size = Math.max(16, Math.round(canvas.clientWidth || 56));
  const scale = Math.max(
    1,
    Math.min(3, Math.ceil(window.devicePixelRatio || 1))
  );
  canvas.width = size * scale;
  canvas.height = size * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  if (id === 'none') {
    const step = Math.max(6, Math.round(size / 6));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#d4d4d8';
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        if ((x / step + y / step) % 2 === 1) {
          ctx.fillRect(x, y, step, step);
        }
      }
    }
    return;
  }

  paintBackdrop(
    ctx,
    size,
    size,
    scale,
    { ...config, bg: id, blur: 0, dim: 0 },
    id === 'custom' ? customImg : null
  );
}
