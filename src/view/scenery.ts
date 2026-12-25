import { WORLD_H, WORLD_W, type ActId, type Arena, type Ledge } from "../sim/levels";
import { actor, blinksOn, box, canvas, CX, CY, disc, dither, INK, kept, line, mix, noise, oval, PAPER, poly, RED, RED_LO, stillActor, strip, wash, type Ctx, type Pt, type Strip } from "./gfx";
import type { StormId } from "../sim/storm";
import { clamp } from "../sim/types";
import { TUNING as T } from "../tuning";

export const VIEW_H = 270;
/** Top of the part of the world where the fight is. A tall picture shows more sky above it and more of the town below. */
export const CAM_Y = WORLD_H - VIEW_H;
/** The most a tall picture can add above and below. */
export const MORE_SKY_PX = 240;
const MORE_TOWN_PX = 340;
const MAX_VIEW = 640;
/** The most the camera may look past either end of the world, in a view wider than this. The town is painted that far. */
export const PAST = { px: 40, fromViewW: 480 };

// Cloth to land on. Its ends are tied up on poles, so the middle always hangs a little.
/** The tied ends sit this far above the ledge's own height, and the empty middle this far. */
const CLOTH_ENDS_UP_PX = 4;
const CLOTH_REST_UP_PX = 1;
/** How far a standing cat presses it down, and how far a jump or a plunge stretches it. */
const CLOTH_SAG_PX = 3;
const CLOTH_STRETCH_PX = 8;
/** The washing starts this far down, so it stays tucked behind the cloth in a deep stretch. */
const WASHING_DOWN_PX = 6;
/** After a stretch it swings back past level: one swing, how fast that dies down, and when it is over. */
const CLOTH_SWING_S = 0.24;
const CLOTH_CALM_S = 0.13;
const CLOTH_SPRING_S = 0.6;
/** Any drop beyond this is the whole cloth falling, not stretching. */
const CLOTH_GIVE_PX = 9;

// Wind. Things lean a little left in still air, as the rain does, and follow a gust either way.
/** Lean at the tip in still air, what a full gust adds, and the flutter on top, all in px. */
const GRASS_WIND = { still: -2.5, gust: 7, flutter: 1.3 };
const WASHING_WIND = { still: -3, gust: 8, flutter: 1.8 };
const LANTERN_WIND = { still: -1.5, gust: 6, flutter: 1.6 };
/** A flag is as long in a gust to the left as in one to the right, so each way has its own pull. */
const FLAG_WIND = { right: { still: 9, gust: 9 }, left: { still: 9, gust: 27 }, droop: 5, flutter: 1.2 };

// The alley's draught
const DRAFT_STREAKS = 13;
const DRAFT_STREAK_PX_S = 150;
const DRAFT_SCRAPS = 7;
const DRAFT_SCRAP_PX_S = 74;
const DRAFT_INK = "#dfeef0";
/** The top of the lift is left to three big curls, with the strokes ending below them. */
const DRAFT_CURL_PX = 34;
/** Paper streamers tied to both roof ends. */
const STREAMER_PX = 34;
/** How far their loose ends whip to each side. */
const STREAMER_WHIP_PX = 5;

// The lightning rod
const IRON = "#46566e";
const IRON_HI = "#93a7bb";
const CHARGE = "#bfe4ff";
/** It blinks for this long before the charge is gone, this many times a second. */
const ROD_BLINK_S = 1;
const ROD_BLINKS_PER_S = 4;
/** Four rows of the glow beside its shaft, wide enough for the widest. */
const GLOW_TILE = canvas(2 * Math.ceil(T.rodTouchPx + 2), 4);

/** Timber that holds, and bleached timber that does not. */
const TIMBER = "#8a573f";
const OLD_TIMBER = "#a9a79c";

export type Mood = ActId | "dawn";

interface Palette {
  sky: [number, string][];
  cloud: [string, string, string];
  fuji: string;
  snow: string;
  far: string;
  mid: string;
  near: string;
  window: string;
  /** Wet roof surface, its light edge, its dark joints and the wall below. */
  roof: string;
  edge: string;
  joint: string;
  wall: string;
  rain: string;
  rainFront: string;
}

export const PALETTES: Record<Mood, Palette> = {
  laundry: {
    sky: [[0, "#17335a"], [0.3, "#2f658c"], [0.55, "#8db7b6"], [0.75, "#ecdcb4"], [1, "#e3a983"]],
    cloud: ["#0f2140", "#1b3a63", "#4b7f9c"],
    fuji: "#5f8ca0",
    snow: "#f1e6cb",
    far: "#5b8798",
    mid: "#34607c",
    near: "#21425f",
    window: "#e2a072",
    roof: "#2c4866",
    edge: "#a9c4c0",
    joint: "#1b2f4b",
    wall: "#182a44",
    rain: "#1c3c5e",
    rainFront: "#d7e6dc",
  },
  towers: {
    sky: [[0, "#0a1330"], [0.35, "#182f62"], [0.62, "#3d5c92"], [0.82, "#8c8fae"], [1, "#d49a7c"]],
    cloud: ["#070d24", "#121f48", "#33508a"],
    fuji: "#34507f",
    snow: "#b9c7d6",
    far: "#2f4a7c",
    mid: "#1f345f",
    near: "#142346",
    window: "#e8965a",
    roof: "#26365e",
    edge: "#8297c4",
    joint: "#141e3f",
    wall: "#101833",
    rain: "#0f1d42",
    rainFront: "#b9c9e8",
  },
  mast: {
    sky: [[0, "#0a1f26"], [0.32, "#1c4b4e"], [0.6, "#5f8f7d"], [0.82, "#c3c58f"], [1, "#e2c27c"]],
    cloud: ["#06151a", "#103036", "#3b6f69"],
    fuji: "#3f7470",
    snow: "#d5ddc0",
    far: "#3a6b68",
    mid: "#22494c",
    near: "#153338",
    window: "#dca680",
    roof: "#23474d",
    edge: "#93bfa9",
    joint: "#122d33",
    wall: "#0e2329",
    rain: "#0f2f34",
    rainFront: "#d0e3cf",
  },
  dawn: {
    sky: [[0, "#3f86a6"], [0.35, "#8fc4c4"], [0.6, "#f3e3b9"], [0.8, "#f7bd8c"], [1, "#ea8a68"]],
    cloud: ["#dbe5d4", "#f1e6cb", "#fbf3df"],
    fuji: "#7d90b0",
    snow: "#fff6e2",
    far: "#8a94a8",
    mid: "#5c7592",
    near: "#3f5c7c",
    window: "#f0cdac",
    roof: "#4d6d88",
    edge: "#f6d9a8",
    joint: "#34506c",
    wall: "#2f4964",
    rain: "#5f8ca0",
    rainFront: "#ffffff",
  },
};

/** Pull a whole palette towards one ink, so each kind of storm has its own light. */
const tinted = (p: Palette, ink: string, k: number): Palette => {
  const t = (col: string, share = 1): string => mix(col, ink, k * share);
  return {
    ...p,
    sky: p.sky.map(([at, col], i): [number, string] => [at, t(col, i > 2 ? 0.7 : 1.15)]),
    cloud: [t(p.cloud[0]), t(p.cloud[1], 1.2), t(p.cloud[2], 1.2)],
    fuji: t(p.fuji),
    snow: t(p.snow, 0.4),
    far: t(p.far),
    mid: t(p.mid),
    near: t(p.near),
    roof: t(p.roof, 0.7),
    edge: t(p.edge, 0.4),
    joint: t(p.joint, 0.7),
    wall: t(p.wall, 0.7),
    rain: t(p.rain),
  };
};

/** Plum for a typhoon. The daily storm takes the next ink in the box each day, none of them blue. */
const DAILY_INKS = ["#12804a", "#a35a08", "#a02c4c", "#6d7a10"];
export const inkFor = (storm: StormId, day: number): string | null =>
  storm === "typhoon" ? "#7c1c50" : storm === "today" ? DAILY_INKS[day % DAILY_INKS.length]! : null;

export interface Scene {
  palette: Palette;
  sky: HTMLCanvasElement;
  clouds: HTMLCanvasElement;
  /** What is over the clouds, seen only in a tall picture. Its foot is the top of the clouds. */
  above: HTMLCanvasElement;
  far: Strip;
  mid: Strip;
  near: Strip;
  stage: Strip;
}

/** Mount Fuji: the one landmark every picture shares. Its foot fades into mist. */
export const mountain = (c: Ctx, x0: number, top: number, col: string, snow: string, mist: string): void => {
  const slope = (y: number): number => 13 + (y - top) * 0.95 + ((y - top) / 60) ** 2 * 22;
  c.fillStyle = col;
  for (let y = top; y < VIEW_H; y++) c.fillRect(Math.round(x0 - slope(y)), y, Math.round(slope(y) * 2), 1);
  c.fillStyle = snow;
  for (let y = top; y < top + 34; y++)
    for (let x = Math.round(x0 - slope(y)); x < x0 + slope(y); x++) {
      const drip = 13 + noise(Math.floor(x / 3)) * 9 + Math.sin(x * 0.21) * 6;
      if (y - top < drip) c.fillRect(x, y, 1, 1);
    }
  // The dither repeats every 4 px, so one narrow tile of it is painted and laid across the whole width.
  const tile = canvas(4, VIEW_H);
  tile.fillStyle = mist;
  for (let y = top + 58; y < top + 123; y++) for (let x = 0; x < 4; x++) if (dither(x, y, ((y - top - 58) / 65) * 0.9)) tile.fillRect(x, y, 1, 1);
  const across = c.createPattern(tile.canvas, "repeat-x");
  if (!across) return;
  c.fillStyle = across;
  c.fillRect(0, top + 58, c.canvas.width, 65);
};

/** The sun that rises once the storm is beaten, in px from the left of the view. */
const DAWN_SUN = { x: 404, y: 116, r: 33 };

const paintSky = (p: Palette, mood: Mood, act: ActId): HTMLCanvasElement => {
  const c = canvas(MAX_VIEW, VIEW_H, false);
  wash(c, MAX_VIEW, VIEW_H, p.sky);
  // Faint lines left by the grain of the block.
  for (let j = 6; j < VIEW_H; j += 5) {
    const y = j + Math.round(noise(j) * 3);
    c.globalAlpha = 0.05;
    for (let x = 0; x < MAX_VIEW; x += 40) {
      const w = noise(x + j * 3) * 46;
      box(c, x + noise(x * j) * 20, y, w, 1, noise(j + x) > 0.5 ? "#ffffff" : INK);
    }
  }
  c.globalAlpha = 1;
  if (mood === "dawn") disc(c, DAWN_SUN.x, DAWN_SUN.y, DAWN_SUN.r, RED);
  if (act === "towers") {
    // A full moon, cut by bars of cloud.
    const moon = mix("#eceee0", p.sky[1]![1], 0.12);
    for (const [r, k] of [[46, 0.16], [38, 0.3]] as const) {
      c.fillStyle = moon;
      for (let y = 118 - r; y < 118 + r; y++)
        for (let x = 372 - r; x < 372 + r; x++) if (Math.hypot(x - 372, y - 118) < r && dither(x, y, k)) c.fillRect(x, y, 1, 1);
    }
    disc(c, 372, 118, 29, moon);
    for (const [x, y, w] of [[330, 128, 62], [366, 135, 54], [344, 109, 30]] as const) box(c, x, y, w, 3, mix(p.cloud[2], p.sky[2]![1], 0.45));
  }

  // Seen from further off on each roof: town, castle hill, then across the bay.
  if (act === "laundry") mountain(c, 300, 92, p.fuji, p.snow, p.sky[3]![1]);
  else if (act === "towers") mountain(c, 116, 138, p.fuji, p.snow, p.sky[3]![1]);
  else mountain(c, 338, 150, p.fuji, p.snow, p.sky[3]![1]);
  return c.canvas;
};

/** A bank of scalloped storm cloud that repeats every WIDTH pixels. */
export const CLOUD_W = 720;
const paintClouds = (p: Palette, mood: Mood): HTMLCanvasElement => {
  const c = canvas(CLOUD_W, 110);
  if (mood === "dawn") {
    // Flat bands of morning mist, cut square at the ends as in the prints.
    for (let i = 0; i < 7; i++) {
      const x = noise(i * 7) * 600;
      const y = 14 + noise(i * 3) * 66;
      const w = 70 + noise(i) * 90;
      oval(c, x + 6, y + 4, 7, 4, p.cloud[1]);
      oval(c, x + w - 6, y + 4, 7, 4, p.cloud[1]);
      box(c, x + 5, y, w - 11, 8, p.cloud[1]);
      box(c, x + 20, y + 6, w * 0.6, 5, p.cloud[2]);
    }
    return c.canvas;
  }
  const layers: [number, number, string][] = [
    [68, 21, p.cloud[2]],
    [52, 20, p.cloud[1]],
    [32, 18, p.cloud[0]],
  ];
  layers.forEach(([base, r, col], l) => {
    const n = 34;
    for (let i = 0; i < n; i++) {
      const x = (i / n) * CLOUD_W + noise(i + l * 50) * 12;
      const y = base - r + Math.sin(i * 0.9 + l * 2) * 9 + noise(i * 3 + l) * 8;
      const size = r * (0.75 + noise(i * 5 + l) * 0.5);
      for (const wrap of [-CLOUD_W, 0, CLOUD_W]) {
        // A lighter rim under each lobe, as if lit from the horizon.
        disc(c, x + wrap, y + 2, size, mix(col, p.sky[2]![1], 0.32));
        disc(c, x + wrap, y, size, col);
        c.fillStyle = col;
        c.fillRect(Math.round(x + wrap - size), 0, Math.round(size * 2), Math.max(0, Math.round(y)));
      }
    }
  });
  return c.canvas;
};

/** Bank upon bank of the darkest cloud. */
const paintAbove = (p: Palette, mood: Mood): HTMLCanvasElement => {
  const c = canvas(CLOUD_W, MORE_SKY_PX, false);
  box(c, 0, 0, CLOUD_W, MORE_SKY_PX, mood === "dawn" ? p.sky[0]![1] : p.cloud[0]);
  if (mood === "dawn") return c.canvas;
  for (let j = 0; j * 30 < MORE_SKY_PX; j++) {
    const col = mix(p.cloud[0], p.cloud[1], j % 2 ? 0.1 : 0.34);
    // High enough that the lowest and largest puffs still end in the picture, and not in a straight line.
    const foot = MORE_SKY_PX - 14 - j * 30;
    for (let i = 0; i < 26; i++) {
      const x = (i / 26) * CLOUD_W + noise(i + j * 40) * 14;
      const size = 21 * (0.75 + noise(i * 5 + j) * 0.5);
      const y = foot - 21 + Math.sin(i * 0.9 + j * 2) * 6;
      for (const wrap of [-CLOUD_W, 0, CLOUD_W]) {
        disc(c, x + wrap, y + 1, size, mix(col, p.cloud[2], 0.2));
        disc(c, x + wrap, y, size, col);
        box(c, x + wrap - size, y - 34, size * 2, 34, col);
      }
    }
  }
  return c.canvas;
};

/** A curved, tiled roof seen from the side. */
const eaves = (c: Ctx, x: number, y: number, w: number, h: number, col: string): void => {
  roofShape(c, x, y - 1, w, h, mix(col, "#cfe0d8", 0.24));
  roofShape(c, x, y, w, h, col);
};
const roofShape = (c: Ctx, x: number, y: number, w: number, h: number, col: string): void => {
  const pts: Pt[] = [[x + w * 0.16, y], [x + w * 0.84, y]];
  for (let i = 0; i <= 6; i++) {
    const k = i / 6;
    pts.push([x + w * (0.84 + 0.22 * k ** 1.5), y + h * Math.sin((k * Math.PI) / 2) - (k > 0.8 ? (k - 0.8) * 9 : 0)]);
  }
  for (let i = 6; i >= 0; i--) {
    const k = i / 6;
    pts.push([x + w * (0.16 - 0.22 * k ** 1.5), y + h * Math.sin((k * Math.PI) / 2) - (k > 0.8 ? (k - 0.8) * 9 : 0)]);
  }
  poly(c, pts, col);
  box(c, x + w * 0.13, y - 2, w * 0.74, 3, col);
};

const house = (c: Ctx, x: number, base: number, w: number, h: number, col: string, p: Palette, seed: number, lit: number): void => {
  const y = base - h;
  const rh = Math.min(20, h * 0.36);
  box(c, x + 3, y + rh, w - 6, h - rh, col);
  const dark = mix(col, INK, 0.28);
  eaves(c, x, y, w, rh, dark);
  // Shutters and paper windows, some of them lit.
  for (let wy = y + rh + 7; wy < base - 5; wy += 14)
    for (let wx = x + 8; wx < x + w - 12; wx += 12) {
      const on = noise(wx * 3 + wy * 7 + seed) < lit;
      box(c, wx, wy, 7, 6, on ? p.window : dark);
      if (on) box(c, wx + 3, wy, 1, 6, mix(p.window, col, 0.55));
    }
};

const pagoda = (c: Ctx, x: number, base: number, col: string): void => {
  const dark = mix(col, INK, 0.25);
  for (let i = 0; i < 4; i++) {
    const w = 62 - i * 11;
    const y = base - 34 - i * 24;
    box(c, x - w * 0.32, y, w * 0.64, 28, col);
    eaves(c, x - w / 2, y - 6, w, 9, dark);
  }
  box(c, x - 1, base - 142, 2, 34, dark);
  box(c, x - 3, base - 130, 6, 2, dark);
  box(c, x - 3, base - 124, 6, 2, dark);
};

/** A fire-watch tower with its bell. */
const watchtower = (c: Ctx, x: number, base: number, h: number, col: string): void => {
  const dark = mix(col, INK, 0.3);
  line(c, x - 11, base, x - 6, base - h, col, 2);
  line(c, x + 11, base, x + 6, base - h, col, 2);
  for (let y = 12; y < h; y += 15) line(c, x - 10, base - y, x + 10, base - y - 9, col);
  box(c, x - 10, base - h, 20, 3, dark);
  box(c, x - 8, base - h - 13, 2, 13, dark);
  box(c, x + 6, base - h - 13, 2, 13, dark);
  eaves(c, x - 14, base - h - 21, 28, 9, dark);
  oval(c, x, base - h - 7, 3, 4, dark);
};

/** A castle keep: a stone base and stacked, narrowing roofs with fish on the ridge. */
const castle = (c: Ctx, x: number, base: number, col: string, p: Palette): void => {
  const dark = mix(col, INK, 0.3);
  poly(c, [[x - 78, base], [x - 56, base - 46], [x + 56, base - 46], [x + 78, base]], dark);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) if ((i + j) % 2) box(c, x - 56 + j * 13, base - 42 + i * 9, 8, 4, mix(dark, col, 0.4));
  for (let i = 0; i < 4; i++) {
    const w = 104 - i * 23;
    const y = base - 74 - i * 27;
    box(c, x - w * 0.4, y, w * 0.8, 30, mix(col, p.snow, 0.16));
    for (let k = -2; k <= 2; k++) if (Math.abs(k) * 13 < w * 0.34) box(c, x + k * 13 - 2, y + 13, 5, 6, noise(i * 7 + k) < 0.7 ? p.window : dark);
    eaves(c, x - w / 2, y - 8, w, 12, dark);
  }
  const top = base - 74 - 81 - 12;
  for (const d of [-1, 1]) {
    line(c, x + d * 15, top, x + d * 19, top - 9, dark, 2);
    line(c, x + d * 19, top - 9, x + d * 15, top - 12, dark, 2);
  }
};

const curve = (a: Pt, b: Pt, e: Pt, n = 12): Pt[] =>
  Array.from({ length: n + 1 }, (_, i): Pt => {
    const k = i / n;
    const u = 1 - k;
    return [u * u * a[0] + 2 * u * k * b[0] + k * k * e[0], u * u * a[1] + 2 * u * k * b[1] + k * k * e[1]];
  });

/** A towering wave with claws of foam, after Hokusai. d is the way it breaks. */
const greatWave = (c: Ctx, x: number, base: number, h: number, d: 1 | -1, deep: string, light: string, foam: string): void => {
  const at = (dx: number, dy: number): Pt => [x + dx * h * d, base - dy * h];
  const back = curve(at(-1.7, 0), at(-0.45, 0.12), at(-0.12, 0.93), 18);
  const crest = curve(at(-0.12, 0.93), at(0.2, 1.16), at(0.55, 0.72), 12);
  const hollow = curve(at(0.55, 0.72), at(0.24, 0.84), at(0.12, 0.42), 10);
  const foot = curve(at(0.12, 0.42), at(0.1, 0.05), at(0.95, 0), 12);
  poly(c, [...back, ...crest, ...hollow, ...foot], deep);
  // Bands of paler water follow the climb.
  for (const [lag, w] of [[0.16, 3], [0.34, 2], [0.52, 2]] as const) {
    const band = curve(at(-1.5 + lag, 0), at(-0.4 + lag * 0.7, 0.1), at(-0.06 + lag * 0.34, 0.9 - lag * 0.5), 26);
    band.forEach((q, i) => {
      const next = band[i + 1];
      if (next) line(c, q[0], q[1], next[0], next[1], light, w);
    });
  }
  // Foam along the lip, breaking into fingers.
  const lip = [...back.slice(-4), ...crest];
  // Uneven clumps, spilling over the front, with the paler shadow laid down first.
  const clumps = lip.flatMap(([fx, fy], i) =>
    [0, 1, 2].map((k): [number, number, number] => {
      const n = noise(i * 5 + k * 17);
      const grow = 0.35 + (i / lip.length) * 0.65;
      return [fx + (noise(i + k * 9) - 0.4) * h * 0.09 * d, fy + (n - 0.55) * h * 0.09, h * (0.018 + n * 0.05) * grow + 1];
    }),
  );
  for (const [fx, fy, r] of clumps) disc(c, fx + d, fy + 2, r + 1, light);
  for (const [fx, fy, r] of clumps) disc(c, fx, fy, r, foam);
  for (let i = 4; i < lip.length; i++) {
    const [fx, fy] = lip[i]!;
    const drop = h * (0.05 + noise(i * 3) * 0.08);
    line(c, fx, fy, fx + d * drop * 0.7, fy + drop, foam, 2);
    disc(c, fx + d * drop * 0.8, fy + drop * 1.1, 1.6, foam);
  }
  for (let i = 0; i < 26; i++) {
    const [fx, fy] = at(0.1 + noise(i) * 0.95, 0.42 + noise(i * 3) * 0.72);
    box(c, fx, fy, noise(i * 5) > 0.6 ? 2 : 1, noise(i * 5) > 0.6 ? 2 : 1, foam);
  }
};

/** Rows of overlapping scallops: the old pattern for open water. */
const sea = (c: Ctx, top: number, col: string, light: string): void => {
  box(c, 0, top, c.canvas.width, VIEW_H - top, col);
  for (let j = 0; j * 9 + top < VIEW_H; j++)
    for (let x = (j % 2) * 11 - 11; x < c.canvas.width + 11; x += 22) {
      const y = top + j * 9 + 9;
      for (const r of [10, 6]) for (let a = 0; a <= 10; a++) box(c, x + Math.cos(Math.PI + (a / 10) * Math.PI) * r, y + Math.sin(Math.PI + (a / 10) * Math.PI) * r * 0.8, 1, 1, light);
    }
};

const boat = (c: Ctx, x: number, y: number, s: number, col: string, sail: string): void => {
  poly(c, [[x - 17 * s, y - 5 * s], [x + 20 * s, y - 8 * s], [x + 13 * s, y + 2 * s], [x - 12 * s, y + 2 * s]], col);
  box(c, x - 1, y - 36 * s, 2, 32 * s, col);
  poly(c, [[x - 11 * s, y - 34 * s], [x + 12 * s, y - 34 * s], [x + 10 * s, y - 10 * s], [x - 9 * s, y - 10 * s]], sail);
  for (const k of [-0.33, 0.33]) box(c, x + 11 * s * k * 2, y - 34 * s, 1, 24 * s, mix(sail, col, 0.4));
};

/** Bare masts and rigging of ships tied up below the roof. */
const mast = (c: Ctx, x: number, base: number, h: number, col: string): void => {
  const top = base - h;
  box(c, x - 1, top, 3, h, col);
  for (const [k, w] of [[0.12, 26], [0.36, 36]] as const) {
    const y = top + h * k;
    box(c, x - w, y, w * 2, 2, col);
    // Sails rolled up along the yard.
    for (let i = -w + 3; i < w - 3; i += 6) oval(c, x + i + 2, y + 4, 3.6, 2.6, mix(col, "#ffffff", 0.12));
    line(c, x, top, x - w, y, col);
    line(c, x, top, x + w, y, col);
  }
  line(c, x, top + 4, x - 54, base, col);
  line(c, x, top + 4, x + 54, base, col);
  box(c, x, top - 8, 1, 9, col);
};
/** Where the masts stand along the near strip, and how tall each is. */
const MASTS = [[70, 168], [268, 142], [452, 176], [640, 150]] as const;

/** The ships' flags. They hang a little to the right in still air and stream out with a gust. */
export const drawFlags = (c: Ctx, scrolled: number, windPush: number, t: number): void => {
  const reach = leanIn(windPush < 0 ? FLAG_WIND.left : FLAG_WIND.right, windPush);
  const blow = Math.abs(windPush) / T.windPxS;
  for (const [x, h] of MASTS) {
    const at = x - scrolled;
    const top = VIEW_H - h;
    const tip = top - 3 + FLAG_WIND.droop * (1 - blow) + Math.sin(t * (4 + blow * 10) + x) * FLAG_WIND.flutter;
    poly(c, [[at + 0.5, top - 6], [at + reach, tip], [at + 0.5, top]], RED_LO);
  }
};

/** Rooflines for the opening picture, in flat colours. */
export const townFar = (c: Ctx, w: number, col: string, lit: number): void => {
  const p = { ...PALETTES.laundry };
  for (let i = 0; i < w / 38 + 1; i++) house(c, i * 38 - 14, VIEW_H, 36 + noise(i) * 18, 66 + noise(i * 3) * 22, col, p, i, lit);
  pagoda(c, w * 0.94, VIEW_H - 34, col);
};
export const townMid = (c: Ctx, w: number, col: string, window: string): void => {
  const p = { ...PALETTES.laundry, window };
  for (let i = 0; i < w / 56 + 1; i++) house(c, i * 56 - 20, VIEW_H + 4, 60 + noise(i + 9) * 24, 46 + noise(i * 5) * 24, col, p, i + 40, 0.4);
};

export const FAR_PACE = 0.18;
export const MID_PACE = 0.36;
export const NEAR_PACE = 0.6;
const spanFor = (pace: number): number => Math.ceil(MAX_VIEW + (WORLD_W - 400) * pace);

/** How much of the cloth's give shows at x: none at the tied ends, nearly all of it between. */
const clothBow = (l: Ledge, x: number): number => Math.max(0, 1 - ((x - l.x) / (l.w / 2) - 1) ** 4);

/**
 * How far a cloth ledge gives, in px, to pass to paintLedge as its drop. Below zero it is
 * flung up. standing: the cat is on this ledge. springAgeS: seconds since this ledge threw
 * the cat, by a jump or a plunge. Wood never gives.
 */
export const clothSag = (l: Ledge, catX: number, standing: boolean, springAgeS: number): number => {
  if (!l.spring) return 0;
  const pressed = standing ? CLOTH_SAG_PX * clothBow(l, catX) : 0;
  if (springAgeS >= CLOTH_SPRING_S) return pressed;
  return pressed + CLOTH_STRETCH_PX * Math.exp(-springAgeS / CLOTH_CALM_S) * Math.cos((springAgeS / CLOTH_SWING_S) * Math.PI * 2);
};

/** A striped cloth between two poles. drop bends it first, and past CLOTH_GIVE_PX the whole of it falls. */
const paintCloth = (c: Ctx, l: Ledge, base: number, p: Palette, drop: number): void => {
  const give = clamp(drop, -CLOTH_GIVE_PX, CLOTH_GIVE_PX);
  const awning = l.look === "awning";
  const bamboo = mix("#6f8a63", p.roof, 0.35);
  const poleUp = awning ? 8 : 14;
  for (const x of [l.x - 1, l.x + l.w - 2]) {
    box(c, x - 1, l.y - poleUp, 5, base - l.y + poleUp, INK);
    box(c, x, l.y - poleUp + 1, 3, base - l.y + poleUp - 1, bamboo);
    for (let y = l.y - poleUp + 7; y < base; y += 13) box(c, x, y, 3, 1, mix(bamboo, INK, 0.5));
  }
  const inks = awning ? [mix("#2b5c94", p.near, 0.2), mix(PAPER, p.near, 0.12)] : [mix(PAPER, p.near, 0.12), mix(RED_LO, p.near, 0.15)];
  // An awning ends in scallops. The washing line carries one long folded sheet.
  const stripe = awning ? l.w / 8 : l.w / 16;
  for (let i = 0; i < l.w; i++) {
    const x = l.x + i;
    const bow = clothBow(l, x + 0.5);
    const y = Math.round(l.y + drop - give - CLOTH_ENDS_UP_PX + bow * (CLOTH_ENDS_UP_PX - CLOTH_REST_UP_PX + give));
    const scallop = awning ? 5 + Math.round(Math.sin((((i + 0.5) % stripe) / stripe) * Math.PI) * 4) : 1;
    // Worn cloth hangs in tatters.
    const torn = l.frail ? Math.floor(noise(Math.floor(i / 3) + l.x) * 5) : 0;
    const h = 6 + scallop - torn;
    const col = inks[Math.floor(i / stripe) % 2]!;
    box(c, x, y - 1, 1, h + 2, INK);
    box(c, x, y, 1, h, col);
    box(c, x, y, 1, 1, mix(col, "#ffffff", 0.45));
    // A crease where the top folds over into the hem.
    if (awning) box(c, x, y + 5, 1, 1, mix(col, INK, 0.45));
  }
};

/** A straight board on braced posts. Brittle ones are bleached, split and lashed together. */
const paintPlank = (c: Ctx, l: Ledge, base: number, p: Palette, drop: number): void => {
  const y = l.y + drop;
  if (l.frail) {
    const old = mix(OLD_TIMBER, p.roof, 0.18);
    const post = mix(old, INK, 0.35);
    for (const [x, foot] of [[l.x + 9, l.x + 6], [l.x + l.w - 11, l.x + l.w - 7]] as const) {
      line(c, x, l.y + 4, foot, base - 2, INK, 4);
      line(c, x, l.y + 4, foot, base - 1, post, 2);
    }
    // Short lengths that no longer meet, each a little out of true.
    const n = 4;
    for (let i = 0; i < n; i++) {
      const x = l.x + Math.round((i * l.w) / n);
      const w = Math.round(l.w / n) - 2;
      const tip = i % 2 ? 1 : 0;
      box(c, x - 1, y - 1 + tip, w + 2, 6, INK);
      box(c, x, y + tip, w, 4, mix(old, INK, i % 2 ? 0.14 : 0));
      box(c, x, y + tip, w, 1, mix(old, "#ffffff", 0.45));
      line(c, x + 5, y + tip, x + 8, y + 3 + tip, INK);
      line(c, x + 8, y + 3 + tip, x + 7, y + 6 + tip, INK);
      box(c, x + w, y + 2 + tip, 2, 1, old);
    }
    for (const x of [l.x + 6, l.x + l.w - 12]) for (let i = 0; i < 3; i++) box(c, x + i * 2, y - 1, 1, 7, mix(PAPER, TIMBER, 0.35));
    return;
  }
  const wood = mix(TIMBER, p.roof, 0.2);
  const dark = mix(wood, INK, 0.5);
  for (const x of [l.x + 6, l.x + l.w - 11]) {
    box(c, x - 1, l.y + 6, 7, base - l.y - 6, INK);
    box(c, x, l.y + 6, 5, base - l.y - 6, dark);
  }
  for (const [x, d] of [[l.x + 10, 1], [l.x + l.w - 11, -1]] as const) {
    line(c, x, l.y + 25, x + d * 18, l.y + 7, INK, 4);
    line(c, x, l.y + 25, x + d * 18, l.y + 7, dark, 2);
  }
  box(c, l.x - 1, y - 1, l.w + 2, 9, INK);
  box(c, l.x, y, l.w, 7, wood);
  box(c, l.x, y, l.w, 1, mix(wood, PAPER, 0.6));
  box(c, l.x, y + 1, l.w, 1, mix(wood, PAPER, 0.25));
  // Long grain, iron nails, and the pale cut ends.
  for (let i = 0; i < 6; i++) box(c, l.x + 7 + noise(i + l.x) * (l.w - 32), y + 3 + (i % 3), 10 + noise(i * 3) * 10, 1, mix(wood, INK, 0.3));
  for (const x of [l.x + 8, l.x + l.w - 10]) box(c, x, y + 3, 2, 2, INK);
  for (const x of [l.x, l.x + l.w - 3]) box(c, x, y + 1, 3, 6, mix(wood, PAPER, 0.35));
};

/** Room for the outline of a plank on its own sheet. */
const PLANK_ROOM_PX = 4;
/** Drawn every frame, since cloth gives and a brittle ledge shakes and falls. drop is in px, downwards. */
export const paintLedge = (c: Ctx, l: Ledge, arena: Arena, p: Palette, drop = 0): void => {
  const base = arena.roofs.reduce((y, b) => (l.x + l.w / 2 > b.x && l.x + l.w / 2 < b.x + b.w ? b.y : y), WORLD_H);
  if (l.look !== "plank") paintCloth(c, l, base, p, drop);
  else if (drop !== 0) paintPlank(c, l, base, p, drop);
  else {
    // Timber at rest never changes.
    const [x, y] = [l.x - PLANK_ROOM_PX, l.y - PLANK_ROOM_PX];
    const paint = (s: Ctx): void => {
      s.translate(-x, -y);
      paintPlank(s, l, base, p, 0);
    };
    c.drawImage(kept(`plank/${arena.id}/${l.x}/${l.y}/${p.roof}`, l.w + PLANK_ROOM_PX * 2, base - y, paint), x, y);
  }
};

/** From one floor of the houses to the next, below the wall under the roofs. */
const STOREY_PX = 54;
/** The floors below, under a narrow roof each, darker the further down. In a tall picture the thumbs rest on them. */
const storeys = (c: Ctx, b: Arena["roofs"][number], p: Palette): void => {
  for (let i = 0, y = WORLD_H + 6; y < c.canvas.height; i++, y += STOREY_PX) {
    const dim = (col: string): string => mix(col, INK, Math.min(0.72, 0.18 + i * 0.16));
    box(c, b.x + 7, y - 6, b.w - 14, STOREY_PX, dim(p.wall));
    box(c, b.x + 2, y - 4, b.w - 4, 9, dim(p.roof));
    box(c, b.x + 2, y - 4, b.w - 4, 1, dim(p.edge));
    for (let x = b.x + 6; x < b.x + b.w - 6; x += 10) {
      box(c, x, y - 2, 1, 6, dim(p.joint));
      disc(c, x + 5, y + 6, 2.5, dim(mix(p.roof, p.edge, 0.35)));
    }
    for (let x = b.x + 22; x < b.x + b.w - 26; x += 44) {
      const lit = noise(x * 3 + i * 17) < 0.42;
      box(c, x, y + 18, 24, 19, mix(dim(p.wall), INK, 0.4));
      if (!lit) continue;
      box(c, x + 1, y + 19, 22, 17, dim(p.window));
      for (let k = 6; k < 22; k += 6) box(c, x + k, y + 19, 1, 17, dim(p.wall));
      box(c, x + 1, y + 27, 22, 1, dim(p.wall));
    }
  }
};

const paintStage = (c: Ctx, arena: Arena, p: Palette): void => {
  // The drop between two roofs: a dark well, so a gap never looks like floor.
  arena.roofs.forEach((b, i) => {
    const next = arena.roofs[i + 1];
    const from = b.x + b.w;
    if (!next || next.x <= from) return;
    const dark = mix(p.wall, INK, 0.55);
    const solid = b.y + 23;
    for (let y = b.y - 6; y < solid; y++) for (let x = from; x < next.x; x++) if (dither(x, y, 0.35 + (y - b.y) / 34)) box(c, x, y, 1, 1, dark);
    box(c, from, solid, next.x - from, c.canvas.height - solid, dark);
  });
  for (const b of arena.roofs) {
    const wallTop = b.y + 25;
    // Wall below the eaves.
    box(c, b.x + 7, wallTop, b.w - 14, c.canvas.height - wallTop, p.wall);
    storeys(c, b, p);
    for (let x = b.x + 22; x < b.x + b.w - 26; x += 44) {
      const lit = noise(x + b.y) < 0.6;
      box(c, x, wallTop + 11, 24, 17, mix(p.wall, INK, 0.45));
      if (!lit) continue;
      box(c, x + 1, wallTop + 12, 22, 15, p.window);
      for (let i = 6; i < 22; i += 6) box(c, x + i, wallTop + 12, 1, 15, mix(p.window, p.wall, 0.6));
      box(c, x + 1, wallTop + 19, 22, 1, mix(p.window, p.wall, 0.6));
    }
    // Wet tiles: rows of overlapping scales with a bright ridge.
    box(c, b.x, b.y, b.w, 19, p.roof);
    for (let r = 0; r < 3; r++)
      for (let x = b.x + (r % 2) * 5; x < b.x + b.w; x += 10) {
        box(c, x, b.y + 3 + r * 6, 1, 4, p.joint);
        box(c, x + 1, b.y + 6 + r * 6, Math.min(8, b.x + b.w - x - 1), 1, p.joint);
        box(c, x, b.y + 7 + r * 6, 1, 1, mix(p.roof, p.edge, 0.3));
      }
    box(c, b.x - 1, b.y, b.w + 2, 1, p.edge);
    box(c, b.x - 1, b.y + 1, b.w + 2, 1, mix(p.edge, p.roof, 0.55));
    // End tiles mark exactly where the footing stops.
    for (const x of [b.x - 2, b.x + b.w - 3]) {
      box(c, x, b.y, 5, 18, mix(p.roof, p.edge, 0.5));
      box(c, x + 1, b.y + 2, 3, 3, p.joint);
      box(c, x + 1, b.y + 9, 3, 3, p.joint);
    }
    // Round tile ends along the gutter.
    box(c, b.x - 2, b.y + 19, b.w + 4, 6, p.joint);
    for (let x = b.x + 2; x < b.x + b.w; x += 10) {
      disc(c, x + 1, b.y + 22, 3, mix(p.roof, p.edge, 0.35));
      disc(c, x + 1, b.y + 22, 1, p.joint);
    }
  }
};

export const buildScene = (arena: Arena, mood: Mood, ink: string | null): Scene => {
  const p = ink ? tinted(PALETTES[mood], ink, 0.42) : PALETTES[mood];
  const lit = mood === "towers" ? 0.5 : mood === "dawn" ? 0.08 : 0.24;
  const act = arena.id;
  const base = VIEW_H;
  const homes = (c: Ctx, col: string, o: { gap: number; w: number; vary: number; h: number; rise: number; seed: number; lit: number }): void => {
    for (let i = 0; i * o.gap < c.canvas.width + o.gap; i++)
      house(c, i * o.gap - 20, base, o.w + noise(i + o.seed) * o.vary, o.h + noise(i * 3 + o.seed) * o.rise, col, p, i + o.seed, o.lit);
  };
  const far = strip(spanFor(FAR_PACE), VIEW_H, (c) => {
    if (act === "mast") {
      sea(c, 196, mix(p.far, p.mid, 0.3), mix(p.far, p.snow, 0.28));
      boat(c, 250, 206, 0.7, p.mid, mix(p.snow, p.far, 0.35));
      boat(c, 508, 212, 0.9, p.mid, mix(p.snow, p.far, 0.25));
      return;
    }
    box(c, 0, base - 62, c.canvas.width, 62, p.far);
    homes(c, p.far, { gap: 36, w: 34, vary: 18, h: act === "towers" ? 56 : 74, rise: 34, seed: 0, lit: lit * 0.5 });
    if (act === "towers") castle(c, 214, base - 38, p.far, p);
    else pagoda(c, 176, base - 50, p.far);
  });
  const mid = strip(spanFor(MID_PACE), VIEW_H, (c) => {
    if (act === "mast") {
      const deep = mix(p.mid, "#173e63", 0.45);
      const light = mix(p.far, p.snow, 0.3);
      greatWave(c, 176, base, 158, 1, deep, light, p.snow);
      greatWave(c, 560, base, 104, -1, deep, light, p.snow);
      box(c, 0, base - 30, c.canvas.width, 30, deep);
      return;
    }
    box(c, 0, base - 44, c.canvas.width, 44, p.mid);
    if (act === "laundry") watchtower(c, 96, base, 158, p.mid);
    homes(c, p.mid, { gap: 52, w: 56, vary: 26, h: 58, rise: 40, seed: 9, lit });
    if (act === "laundry") watchtower(c, 566, base, 146, p.mid);
    else pagoda(c, 520, base - 30, p.mid);
  });
  const near = strip(spanFor(NEAR_PACE), VIEW_H, (c) => {
    if (act === "mast") for (const [x, h] of MASTS) mast(c, x, base, h, p.near);
    homes(c, p.near, { gap: 84, w: 88, vary: 26, h: act === "mast" ? 24 : 34, rise: act === "mast" ? 18 : 34, seed: 21, lit: lit * 0.8 });
  });
  return {
    palette: p,
    sky: paintSky(p, mood, arena.id),
    clouds: paintClouds(p, mood),
    above: paintAbove(p, mood),
    far,
    mid,
    near,
    stage: strip(WORLD_W, WORLD_H + MORE_TOWN_PX, (c) => paintStage(c, arena, p)),
  };
};

/** Lean at the loose end, in px, for a wind of windPush px/s. */
const leanIn = (wind: { still: number; gust: number }, windPush: number): number => wind.still + (wind.gust * windPush) / T.windPxS;

/**
 * Things on the roofs that move: washing on the line, swinging lanterns, tufts of grass.
 * sway is how strongly they flutter, 1 in ordinary rain. windPush is the gust in px/s, below zero to the left.
 */
export const drawProps = (c: Ctx, arena: Arena, p: Palette, t: number, sway: number, windPush: number, catX: number, catVx: number): void => {
  for (const l of arena.ledges) {
    if (l.look === "line") {
      const cloths = [mix(PAPER, p.near, 0.22), mix(RED_LO, p.near, 0.35), mix("#2d5f94", p.near, 0.2), mix(PAPER, p.near, 0.3)];
      const lean = leanIn(WASHING_WIND, windPush);
      cloths.forEach((col, i) => {
        const x = l.x + 11 + i * 25;
        const w = 17 + (i % 2) * 4;
        const h = 19 + (i % 3) * 5;
        for (let j = 0; j < h; j++) {
          const k = j / h;
          const at = x + k * (lean + Math.sin(t * 3 + i * 1.3 - j * 0.16) * WASHING_WIND.flutter * sway);
          box(c, at, l.y + WASHING_DOWN_PX + j, w, 1, j === h - 1 ? mix(col, INK, 0.3) : col);
          if (i === 2 && j % 6 < 2) box(c, at + 3, l.y + WASHING_DOWN_PX + j, w - 6, 1, mix(PAPER, col, 0.4));
        }
      });
    }
    if (l.look === "awning") {
      const x = l.x + l.w - 16;
      const swing = leanIn(LANTERN_WIND, windPush) + Math.sin(t * 2.2 + l.x) * LANTERN_WIND.flutter * sway;
      line(c, x, l.y + 5, x + swing * 0.5, l.y + 14, INK);
      lantern(c, x + swing, l.y + 22, p.window, 0.8);
    }
  }
  // Grass between the tiles bends away as the cat runs by.
  const lean = leanIn(GRASS_WIND, windPush);
  for (const b of arena.roofs)
    for (let i = 0; i < b.w / 58; i++) {
      const x = b.x + 18 + i * 58 + noise(i + b.x) * 24;
      const close = Math.max(0, 1 - Math.abs(x - catX) / 20);
      const tip = lean + Math.sin(t * 4 + i) * GRASS_WIND.flutter * sway + close * Math.sign(catVx) * 5;
      for (let k = -1; k <= 1; k++) line(c, x + k * 2, b.y - 1, x + k * 3 + tip, b.y - 6 - (k === 0 ? 3 : 0), mix(p.edge, p.near, 0.45));
    }
};

/**
 * The alley's rising air: wavering strokes that curl over at the top, scraps of paper, and
 * a streamer on each roof end. share is how much of the ride is left, 0 to 1. The strokes
 * fade with it and the streamers sink.
 */
export const drawDraft = (c: Ctx, arena: Arena, t: number, share: number): void => {
  const d = arena.draft;
  if (!d) return;
  const tall = WORLD_H - d.top;
  const alpha = c.globalAlpha;
  const waver = (y: number, i: number): number => Math.sin(y * 0.05 + i * 1.9 + t * 1.5) * 2.5;
  for (let i = 0; i < DRAFT_STREAKS; i++) {
    const x = d.x + 7 + (i / (DRAFT_STREAKS - 1)) * (d.w - 14);
    const len = 34 + noise(i) * 46;
    const way = tall + len;
    const head = WORLD_H - ((noise(i * 7) * way + t * DRAFT_STREAK_PX_S * (0.8 + noise(i * 3) * 0.4)) % way);
    c.globalAlpha = alpha * share * (i % 3 ? 0.5 : 0.8);
    for (let y = Math.max(head, d.top + DRAFT_CURL_PX); y < Math.min(head + len, WORLD_H); y += 4) box(c, x + waver(y, i), y, i % 3 ? 1 : 2, 4, DRAFT_INK);
  }
  // Where the lift ends the air curls outwards, as wind does in the prints.
  c.globalAlpha = alpha * share * 0.8;
  for (const [i, dx, up, r, side] of [[0, 0.2, 14, 6, -1], [1, 0.45, 0, 9, 1], [2, 0.82, 17, 6, 1]] as const) {
    const x = d.x + d.w * dx;
    const y = d.top + r + up + Math.sin(t * 2.4 + i * 2) * 2;
    for (let a = 0; a <= 40; a++) {
      const turn = (a / 40) * Math.PI * 2.1;
      const q = r * (1 - (a / 40) * 0.62);
      box(c, x + side * (r - Math.cos(turn) * q), y - Math.sin(turn) * q, a < 24 ? 2 : 1, a < 24 ? 2 : 1, DRAFT_INK);
    }
    for (let j = 0; j < 40; j++) box(c, x + (waver(y + j, i) - waver(y, i)) * (j / 40), y + j, j < 28 ? 2 : 1, 1, DRAFT_INK);
  }
  // Scraps of paper, tumbling as they climb.
  c.globalAlpha = alpha * share;
  for (let i = 0; i < DRAFT_SCRAPS; i++) {
    const y = WORLD_H - ((noise(i * 11) * tall + t * DRAFT_SCRAP_PX_S * (0.8 + noise(i) * 0.5)) % tall);
    const x = d.x + 10 + noise(i * 5) * (d.w - 20) + Math.sin(t * 2.6 + i * 2) * 6;
    const face = Math.abs(Math.sin(t * 5 + i));
    const h = 1 + face * 3;
    box(c, x - 1, y - 1, 6, h + 2, INK);
    box(c, x, y, 4, h, face > 0.4 ? PAPER : mix(PAPER, "#5b7f98", 0.4));
  }
  c.globalAlpha = alpha;
  for (const [x0, side] of [[d.x, 1], [d.x + d.w - 1, -1]] as const) {
    const y0 = arena.roofs.find((b) => (side > 0 ? b.x + b.w === d.x : b.x === d.x + d.w))?.y ?? WORLD_H;
    const up = Math.PI * (share - 0.5);
    for (const [ink, grow] of [[INK, 1], [PAPER, 0]] as const)
      for (let j = 0; j < STREAMER_PX; j++) {
        const wave = Math.sin(t * 9 - j * 0.2) * (j / STREAMER_PX) * STREAMER_WHIP_PX;
        const x = x0 + side * (4 + Math.cos(up) * j) + wave * Math.abs(Math.sin(up));
        const y = y0 + 3 - Math.sin(up) * j + wave * Math.cos(up);
        box(c, x - grow, y - grow, 3 + grow * 2, 1 + grow * 2, ink === PAPER && j % 12 > 8 ? RED_LO : ink);
      }
  }
};

/**
 * The iron rod, with a sacred rope and paper folds as for a tree that lightning has struck.
 * rodS is the seconds of charge left, 0 when dull. A charge glows pale blue, never yellow.
 */
export const drawRod = (c: Ctx, arena: Arena, rodS: number, t: number, alpha: number): void => {
  const rod = arena.rod;
  if (!rod) return;
  const base = arena.roofs.find((b) => rod.x >= b.x && rod.x < b.x + b.w)?.y ?? WORLD_H;
  const tall = base - rod.top;
  const lit = rodS > 0 && blinksOn(rodS, ROD_BLINK_S, ROD_BLINKS_PER_S);
  if (lit) {
    // A dotted glow, as wide as a lunge can take the charge from.
    c.save();
    c.globalAlpha = alpha * 0.75;
    c.fillStyle = CHARGE;
    const wide = T.rodTouchPx + Math.sin(t * 9) * 1.5;
    const dots = (s: Ctx, from: number, to: number): void => {
      for (let y = from; y < to; y++)
        for (let x = Math.ceil(rod.x - wide); x <= rod.x + wide; x++) {
          const far = Math.hypot(x - rod.x, Math.min(0, y - rod.top)) / wide;
          if (dither(x, y, (1 - far) * 0.7)) s.fillRect(x, y, 1, 1);
        }
    };
    dots(c, rod.top - 14, rod.top);
    // Beside the shaft the dots repeat every 4 px, so one tile of them is painted and laid all the way down.
    const left = rod.x - GLOW_TILE.canvas.width / 2;
    GLOW_TILE.setTransform(1, 0, 0, 1, -left, -rod.top);
    GLOW_TILE.clearRect(left, rod.top, GLOW_TILE.canvas.width, 4);
    GLOW_TILE.fillStyle = CHARGE;
    dots(GLOW_TILE, rod.top, rod.top + 4);
    const down = c.createPattern(GLOW_TILE.canvas, "repeat");
    if (down) {
      c.translate(left, rod.top);
      c.fillStyle = down;
      c.fillRect(0, 0, GLOW_TILE.canvas.width, base - rod.top);
    }
    c.restore();
  }
  const paint = (s: Ctx): void => {
    const top = CY - tall;
    const iron = lit ? CHARGE : IRON;
    const shine = lit ? "#ffffff" : IRON_HI;
    // Stepped stone foot, shaft, then a ball and a long spike.
    box(s, CX - 9, CY - 4, 18, 4, "#5d6878");
    box(s, CX - 6, CY - 8, 12, 4, "#78848f");
    box(s, CX - 2, top + 8, 4, tall - 16, iron);
    box(s, CX - 1, top + 8, 1, tall - 16, shine);
    box(s, CX - 1, top, 2, 12, shine);
    disc(s, CX, top + 14, 5, iron);
    box(s, CX - 3, top + 11, 2, 3, shine);
    for (const y of [top + 20, CY - 16]) box(s, CX - 4, y, 8, 3, iron);
    // Straw rope and its paper folds.
    box(s, CX - 8, top + 30, 16, 3, mix(PAPER, TIMBER, 0.4));
    for (let i = -7; i < 8; i += 3) box(s, CX + i, top + 30, 1, 3, TIMBER);
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) box(s, CX + d * (6 + (i % 2) * 2) - 1, top + 33 + i * 3, 2, 3, PAPER);
  };
  if (alpha === 1) stillActor(c, rod.x, base, `rod/${tall}/${lit}`, paint);
  else actor(c, rod.x, base, paint, { alpha });
  if (!lit) return;
  // Small sparks crawl up the shaft.
  c.save();
  c.globalAlpha = alpha;
  for (let i = 0; i < 3; i++) {
    const beat = Math.floor(t * 14) + i * 9;
    const y = rod.top + noise(beat) * (tall - 18);
    const d = noise(beat * 3) > 0.5 ? 1 : -1;
    line(c, rod.x + d * 3, y, rod.x + d * 8, y - 4, "#ffffff");
    line(c, rod.x + d * 8, y - 4, rod.x + d * 6, y - 6, "#ffffff");
    line(c, rod.x + d * 6, y - 6, rod.x + d * 12, y - 11, "#ffffff");
  }
  c.restore();
};

/** A paper lantern. Also used, larger and in red, for the choices you lunge through. */
export const lantern = (c: Ctx, x: number, y: number, col: string, s = 1): void => {
  const h = 9 * s;
  oval(c, x, y, 7 * s, h, col);
  for (let j = -h + 3; j < h - 1; j += 3) oval(c, x, y + j + 0.5, 6.4 * s * Math.sqrt(1 - (j / h) ** 2), 0.5, mix(col, INK, 0.22));
  box(c, x - 3 * s, y - h - 1, 6 * s, 2, INK);
  box(c, x - 3 * s, y + h - 1, 6 * s, 2, INK);
};

