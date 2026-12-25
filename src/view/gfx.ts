/**
 * A small pixel rasteriser. Everything is built from whole-pixel rectangles, so
 * shapes keep hard edges at any angle. Words are queued and drawn afterwards at
 * full resolution, which keeps them sharp.
 */
export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];

export const INK = "#121a2b";
export const PAPER = "#f1e6cb";
export const RED = "#dc3a2a";
export const RED_HI = "#f4704c";
export const RED_LO = "#8d1e27";
export const DANGER = "#ffd23f";
export const DANGER_LO = "#d98a1f";
export const WATER = "#8fd0dc";

/** `alpha`: false for a sheet that is painted all over. Copying such a one is much cheaper, as nothing shows through. */
export const canvas = (w: number, h: number, alpha = true): Ctx => {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const ctx = el.getContext("2d", { alpha });
  if (!ctx) throw new Error("This browser cannot draw to a canvas, so the game cannot start.");
  ctx.imageSmoothingEnabled = false;
  return ctx;
};

const sheets = new Map<string, HTMLCanvasElement>();
/** Something small that looks the same in every frame: painted once, then only copied. The key names all that its look depends on. */
export const kept = (key: string, w: number, h: number, paint: (c: Ctx) => void): HTMLCanvasElement => {
  let sheet = sheets.get(key);
  if (!sheet) {
    const c = canvas(w, h);
    paint(c);
    sheets.set(key, (sheet = c.canvas));
  }
  return sheet;
};

export const box = (c: Ctx, x: number, y: number, w: number, h: number, col: string): void => {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

export const oval = (c: Ctx, x: number, y: number, rx: number, ry: number, col: string): void => {
  if (rx < 0.4 || ry < 0.4) return;
  c.fillStyle = col;
  const end = Math.round(y + ry);
  // Rows as wide as the one above them go into one rectangle. Near the middle that is most of them.
  let from = Math.round(y - ry);
  let left = 0;
  let right = 0;
  for (let j = from; j < end; j++) {
    const k = (j + 0.5 - y) / ry;
    const half = rx * Math.sqrt(Math.max(0, 1 - k * k));
    const l = Math.round(x - half);
    const r = Math.round(x + half);
    if (l === left && r === right) continue;
    if (right > left) c.fillRect(left, from, right - left, j - from);
    [from, left, right] = [j, l, r];
  }
  if (right > left) c.fillRect(left, from, right - left, end - from);
};
export const disc = (c: Ctx, x: number, y: number, r: number, col: string): void => oval(c, x, y, r, r, col);

/** The rows of the sheet, in the units it is drawn in. The umbrella that opens on a new scene is several times as tall, and what is off the sheet need not be worked out. */
const rowsOf = (c: Ctx): [number, number] => {
  const { a, b, d, f } = c.getTransform();
  return a === 1 && b === 0 && d === 1 ? [Math.floor(-f), Math.ceil(c.canvas.height - f)] : [-Infinity, Infinity];
};

/** Where the edges cross each row of the shape being filled, one row after another, and how many there are in each. */
let cuts = new Float64Array(4096);
let found = new Uint16Array(512);
export const poly = (c: Ctx, pts: readonly Pt[], col: string): void => {
  c.fillStyle = col;
  let lo = Infinity;
  let hi = -Infinity;
  for (const [, y] of pts) {
    if (y < lo) lo = y;
    if (y > hi) hi = y;
  }
  const [first, last] = hi - lo > c.canvas.height ? rowsOf(c) : [-Infinity, Infinity];
  const top = Math.max(first, Math.floor(lo));
  const rows = Math.min(last, Math.ceil(hi)) - top + 1;
  if (!(rows > 0)) return;
  const wide = pts.length;
  if (cuts.length < rows * wide) cuts = new Float64Array(rows * wide * 2);
  if (found.length < rows) found = new Uint16Array(rows * 2);
  found.fill(0, 0, rows);
  let [ax, ay] = pts[wide - 1]!;
  for (let i = 0; i < wide; i++) {
    const [bx, by] = pts[i]!;
    // The rows whose middle lies between the two ends.
    const end = Math.min(top + rows, Math.ceil(Math.max(ay, by) - 0.5));
    for (let j = Math.max(top, Math.ceil(Math.min(ay, by) - 0.5)); j < end; j++) {
      const x = ax + ((j + 0.5 - ay) / (by - ay)) * (bx - ax);
      const row = (j - top) * wide;
      let at = row + found[j - top]!++;
      for (; at > row && cuts[at - 1]! > x; at--) cuts[at] = cuts[at - 1]!;
      cuts[at] = x;
    }
    [ax, ay] = [bx, by];
  }
  for (let r = 0; r < rows; r++)
    for (let i = 0; i + 1 < found[r]!; i += 2) {
      const left = Math.round(cuts[r * wide + i]!);
      const right = Math.max(left + 1, Math.round(cuts[r * wide + i + 1]!));
      c.fillRect(left, top + r, right - left, 1);
    }
};

export const line = (c: Ctx, x0: number, y0: number, x1: number, y1: number, col: string, w = 1): void => {
  c.fillStyle = col;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  const o = Math.floor(w / 2);
  // A straight stretch goes into one rectangle, from (ax, ay) to (bx, by). Not a wide one in faint ink, which is darker where its dots overlap.
  const joins = w === 1 || c.globalAlpha === 1;
  const stretch = (): void => c.fillRect(Math.min(ax, bx) - o, Math.min(ay, by) - o, Math.abs(bx - ax) + w, Math.abs(by - ay) + w);
  let [ax, ay] = [Math.round(x0), Math.round(y0)];
  let [bx, by] = [ax, ay];
  for (let i = 1; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    const on = joins && ((y === by && ay === by && Math.abs(x - bx) === 1 && (x - bx) * (bx - ax) >= 0) || (x === bx && ax === bx && Math.abs(y - by) === 1 && (y - by) * (by - ay) >= 0));
    if (!on) {
      stretch();
      [ax, ay] = [x, y];
    }
    [bx, by] = [x, y];
  }
  stretch();
};

/** Draw a picture written as rows of letters. "." is empty. */
export const stamp = (
  c: Ctx,
  rows: readonly string[],
  x: number,
  y: number,
  inks: Record<string, string>,
  flip = false,
): void => {
  const ox = Math.round(x);
  const oy = Math.round(y);
  rows.forEach((row, j) => {
    const inkAt = (i: number): string | undefined => inks[row[flip ? row.length - 1 - i : i] ?? ""];
    for (let i = 0, wide = 1; i < row.length; i += wide) {
      const ink = inkAt(i);
      for (wide = 1; i + wide < row.length && inkAt(i + wide) === ink; wide++);
      if (!ink) continue;
      c.fillStyle = ink;
      c.fillRect(ox + i, oy + j, wide, 1);
    }
  });
};

const DIGITS: Record<string, string[]> = {
  "0": [".##.", "#..#", "#..#", "#..#", "#..#", "#..#", ".##."],
  "1": [".#..", "##..", ".#..", ".#..", ".#..", ".#..", "###."],
  "2": [".##.", "#..#", "...#", "..#.", ".#..", "#...", "####"],
  "3": ["###.", "...#", "...#", ".##.", "...#", "...#", "###."],
  "4": ["#..#", "#..#", "#..#", "####", "...#", "...#", "...#"],
  "5": ["####", "#...", "#...", "###.", "...#", "...#", "###."],
  "6": [".##.", "#...", "#...", "###.", "#..#", "#..#", ".##."],
  "7": ["####", "...#", "...#", "..#.", "..#.", ".#..", ".#.."],
  "8": [".##.", "#..#", "#..#", ".##.", "#..#", "#..#", ".##."],
  "9": [".##.", "#..#", "#..#", ".###", "...#", "...#", ".##."],
  ":": ["..", "#.", "..", "..", "..", "#.", ".."],
  ".": ["..", "..", "..", "..", "..", "..", "#."],
  "/": ["...#", "...#", "..#.", "..#.", ".#..", ".#..", "#..."],
  "+": ["....", ".#..", ".#..", "###.", ".#..", ".#..", "...."],
  "-": ["....", "....", "....", "###.", "....", "....", "...."],
  " ": ["..", "..", "..", "..", "..", "..", ".."],
};

const EDGES = [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 0]] as const;
/** One figure n times its size with room for its edge, which is 1 px at any size. */
const figure = (ch: string, n: number, col: string, edge: string | null): HTMLCanvasElement => {
  const rows = DIGITS[ch]!;
  return kept(`${ch}/${n}/${col}/${edge}`, rows[0]!.length * n + 2, rows.length * n + 2, (c) => {
    for (const [dx, dy] of edge === null ? EDGES.slice(-1) : EDGES)
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) if (row[i] === "#") box(c, 1 + dx + i * n, 1 + dy + j * n, n, n, dx || dy ? edge! : col);
      });
  });
};

/** Numbers in the game's own figures, all the same width, so a running time holds still. */
export const digits = (c: Ctx, text: string, x: number, y: number, col: string, o: { align?: "left" | "center" | "right"; size?: number; edge?: string | null } = {}): void => {
  const n = o.size ?? 1;
  const chars = [...text].map((ch) => (ch in DIGITS ? ch : " "));
  const width = chars.reduce((w, ch) => w + (DIGITS[ch]![0]!.length + 1) * n, -n);
  let at = Math.round(o.align === "right" ? x - width : o.align === "center" ? x - width / 2 : x);
  for (const ch of chars) {
    c.drawImage(figure(ch, n, col, o.edge === undefined ? INK : o.edge), at - 1, Math.round(y) - 1);
    at += (DIGITS[ch]![0]!.length + 1) * n;
  }
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Ordered dither: true when this pixel should take the second colour at strength k. */
export const dither = (x: number, y: number, k: number): boolean =>
  k > (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;

/** The printmaker's graded wash: colour bands that melt into each other. */
export const wash = (c: Ctx, w: number, h: number, stops: readonly [number, string][]): void => {
  const image = c.createImageData(w, h);
  const inks = stops.map(([, col]) => rgb(col));
  for (let j = 0; j < h; j++) {
    const k = j / h;
    let i = 0;
    while (i < stops.length - 2 && k > stops[i + 1]![0]) i++;
    const [a] = stops[i]!;
    const [b] = stops[i + 1]!;
    const strength = (k - a) / (b - a);
    for (let x = 0; x < w; x++) {
      const ink = inks[dither(x, j, strength) ? i + 1 : i]!;
      const at = (j * w + x) * 4;
      image.data[at] = ink[0]!;
      image.data[at + 1] = ink[1]!;
      image.data[at + 2] = ink[2]!;
      image.data[at + 3] = 255;
    }
  }
  c.putImageData(image, 0, 0);
};

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mixed = new Map<string, string>();
export const mix = (a: string, b: string, k: number): string => {
  const key = a + b + k.toFixed(2);
  let out = mixed.get(key);
  if (!out) {
    const B = rgb(b);
    out = `#${rgb(a)
      .map((v, i) => Math.round(v + (B[i]! - v) * k).toString(16).padStart(2, "0"))
      .join("")}`;
    mixed.set(key, out);
  }
  return out;
};

/** Whether something about to run out is showing: always, then blinking for its last `lastS` seconds. */
export const blinksOn = (leftS: number, lastS: number, perS: number): boolean => leftS > lastS || Math.floor(leftS * perS * 2) % 2 === 0;

/** Repeatable noise, 0 to 1, so scenery is the same on every visit. */
export const noise = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Which part of a sheet has been painted, from left and top up to right and foot, as long as that is done with fillRect alone. */
interface Covered {
  left: number;
  top: number;
  right: number;
  foot: number;
}
const NOTHING: Covered = { left: 1e6, top: 1e6, right: 0, foot: 0 };
const watched = (c: Ctx): Covered => {
  const covered = { ...NOTHING };
  const { fillRect } = c;
  c.fillRect = (x, y, w, h) => {
    if (x < covered.left) covered.left = x;
    if (y < covered.top) covered.top = y;
    if (x + w > covered.right) covered.right = x + w;
    if (y + h > covered.foot) covered.foot = y + h;
    fillRect.call(c, x, y, w, h);
  };
  return covered;
};

/** Part of a wide picture that is empty down to `top`: only what is below that is kept, and copied in every frame. */
export interface Strip {
  sheet: HTMLCanvasElement;
  top: number;
}
/** Paints one with fillRect alone, which is how it knows where the paint begins. */
export const strip = (w: number, h: number, paint: (c: Ctx) => void): Strip => {
  const c = canvas(w, h);
  const covered = watched(c);
  paint(c);
  const top = Math.max(0, Math.min(h - 1, Math.floor(covered.top)));
  const cut = canvas(w, h - top);
  cut.drawImage(c.canvas, 0, -top);
  return { sheet: cut.canvas, top };
};
export const drawStrip = (c: Ctx, s: Strip, x: number, y: number): void => c.drawImage(s.sheet, x, y + s.top);

// ------------------------------------------------------------------ Actors

const SIZE = 160;
export const CX = SIZE / 2;
export const CY = SIZE / 2 + 20;
const cel = canvas(SIZE, SIZE);
const tint = canvas(SIZE, SIZE);
/** The part of the sheet the figure covers. Most figures fill a tenth of it, and the rest need not be tinted or copied. */
const covered = watched(cel);

export interface CelOptions {
  sx?: number;
  sy?: number;
  /** Paint the whole figure in one colour, for a hit flash. */
  solid?: string | null;
  outline?: string;
  alpha?: number;
}

/**
 * Draw a figure around (CX, CY) on a spare sheet, then place it with an ink
 * outline. The outline keeps the cast readable over any background. A figure is made of
 * fillRect alone, which is how the sheet knows what it covers.
 */
export const actor = (c: Ctx, x: number, y: number, draw: (c: Ctx) => void, o: CelOptions = {}): void => {
  cel.clearRect(0, 0, SIZE, SIZE);
  Object.assign(covered, NOTHING);
  draw(cel);
  covered.left = Math.max(0, Math.floor(covered.left));
  covered.top = Math.max(0, Math.floor(covered.top));
  covered.right = Math.max(covered.left, Math.min(SIZE, Math.ceil(covered.right)));
  covered.foot = Math.max(covered.top, Math.min(SIZE, Math.ceil(covered.foot)));
  const { left: l, top: t } = covered;
  const [wide, tall] = [covered.right - l, covered.foot - t];
  if (!wide || !tall) return;
  const paint = (col: string): void => {
    tint.clearRect(0, 0, SIZE, SIZE);
    tint.drawImage(cel.canvas, l, t, wide, tall, l, t, wide, tall);
    tint.globalCompositeOperation = "source-atop";
    tint.fillStyle = col;
    tint.fillRect(l, t, wide, tall);
    tint.globalCompositeOperation = "source-over";
  };
  const w = Math.round(SIZE * (o.sx ?? 1));
  const h = Math.round(SIZE * (o.sy ?? 1));
  // Scale from the feet, so nobody sinks into the roof.
  const left = Math.round(x - (CX / SIZE) * w);
  const top = Math.round(y - (CY / SIZE) * h);
  const alpha = o.alpha ?? 1;
  // At its true size only the part it covers is copied. Stretched, turned or faint, that would round to other pixels, so then it is the whole sheet, but only the rows with the figure.
  const turned = c.getTransform().a !== 1;
  const whole = turned || w !== SIZE || h !== SIZE || alpha !== 1;
  const place = (sheet: Ctx, dx: number, dy: number): void => {
    if (whole) c.drawImage(sheet.canvas, left + dx, top + dy, w, h);
    else c.drawImage(sheet.canvas, l, t, wide, tall, left + l + dx, top + t + dy, wide, tall);
  };
  c.save();
  if (whole && !turned) {
    // Two pixels to spare: one for the outline, one for the rounding. Cut at the sides as well, it would round to other columns.
    const from = Math.floor((t * h) / SIZE) - 2;
    c.beginPath();
    c.rect(left - 2, top + from, w + 4, Math.ceil(((t + tall) * h) / SIZE) + 2 - from);
    c.clip();
  }
  c.globalAlpha = alpha;
  if (o.outline !== "none") {
    paint(o.outline ?? INK);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) place(tint, dx, dy);
  }
  if (o.solid) {
    paint(o.solid);
    place(tint, 0, 0);
  } else place(cel, 0, 0);
  c.restore();
};

/** The same for a figure that looks the same in every frame: outlined once, then only copied. The key names all that its look depends on. */
export const stillActor = (c: Ctx, x: number, y: number, key: string, draw: (c: Ctx) => void, outline = INK): void =>
  c.drawImage(kept(key, SIZE, SIZE, (s) => actor(s, CX, CY, draw, { outline })), Math.round(x - CX), Math.round(y - CY));

// ------------------------------------------------------------------ Words

export interface Word {
  text: string;
  x: number;
  y: number;
  size: number;
  col: string;
  align: CanvasTextAlign;
  alpha: number;
  /** Colour of a hard outline, for words over scenery. */
  edge: string | null;
  /** Only the part inside this shape shows, in game pixels. */
  clip?: Path2D;
}
export const words: Word[] = [];
export const FONT = '"Jersey 10", "Courier New", monospace';
/** This typeface sits small in its box, so sizes are given as for an ordinary one. */
const SET = 1.34;

export const write = (
  text: string,
  x: number,
  y: number,
  size: number,
  col: string,
  o: { align?: CanvasTextAlign; alpha?: number; edge?: string | null } = {},
): void => {
  if (o.alpha !== undefined && o.alpha <= 0.02) return;
  words.push({
    text,
    x,
    y,
    size,
    col,
    align: o.align ?? "center",
    alpha: o.alpha ?? 1,
    edge: o.edge ?? null,
  });
};

const widths = new Map<string, number>();
export const measure = (text: string, size: number): number => {
  const key = `${size}/${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    tint.save();
    tint.font = `${size * SET}px ${FONT}`;
    w = tint.measureText(text).width;
    tint.restore();
    widths.set(key, w);
  }
  return w;
};

/** Draw something, words and all, but show only what lies between two upright edges: a scroll still unrolling. */
export const unrolled = (c: Ctx, left: number, right: number, draw: () => void): void => {
  const clip = new Path2D();
  clip.rect(left, 0, right - left, c.canvas.height);
  const before = words.length;
  c.save();
  c.clip(clip);
  draw();
  c.restore();
  for (const w of words.slice(before)) w.clip = clip;
};

/** Draw the queued words over the enlarged picture. m is device pixels per game pixel. */
export const flushWords = (c: Ctx, m: number): void => {
  c.textBaseline = "middle";
  c.lineJoin = "round";
  for (const w of words) {
    c.save();
    if (w.clip) {
      c.scale(m, m);
      c.clip(w.clip);
      c.scale(1 / m, 1 / m);
    }
    c.globalAlpha = w.alpha;
    c.font = `${w.size * SET * m}px ${FONT}`;
    c.textAlign = w.align;
    if (w.edge) {
      c.strokeStyle = w.edge;
      // Big words need a thinner edge than small ones.
      c.lineWidth = Math.max(2, Math.min(w.size * 0.28, 5) * m);
      c.strokeText(w.text, w.x * m, w.y * m);
    }
    c.fillStyle = w.col;
    c.fillText(w.text, w.x * m, w.y * m);
    c.restore();
  }
  words.length = 0;
};
