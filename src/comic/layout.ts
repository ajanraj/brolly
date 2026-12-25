import type { Page, Panel, Said, Spot } from "./pages";

/**
 * Where everything on a story page goes, worked out in plain numbers, so that tests can try it on any screen. Nothing here
 * draws. All sizes are in CSS px unless they say otherwise.
 */
export type Pt = [number, number];
/** The corners of a frame from the top left clockwise. In a grid they are shares of the page. */
export type Quad = readonly [Pt, Pt, Pt, Pt];
/** A phone on its side, a desktop window, a tablet held upright and a phone held upright. */
export type Shape = "wide" | "desk" | "slate" | "tall";
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Safe {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

/** Every painting is this large, in its own pixels. */
export const ART = { w: 480, h: 320 };

// ------------------------------------------------------------------ Grids

const quad = (l: number, t: number, r: number, b: number): Quad => [[l, t], [r, t], [r, b], [l, b]];

/**
 * How the frames of a page lie, one grid for each shape of screen. A page only names its grid. Every frame here stays between
 * 0.85 and 1.9 times as wide as it is tall on all screens of its shape, and between 1.05 and 1.7 where a close-up hangs in it,
 * so that no painting loses its story: a test sees to it.
 */
export const GRIDS = {
  /** One slanted cut through the page. */
  cut: {
    wide: [[[0, 0], [0.53, 0], [0.47, 1], [0, 1]], [[0.53, 0], [1, 0], [1, 1], [0.47, 1]]],
    desk: [[[0, 0], [0.54, 0], [0.49, 0.76], [0, 0.76]], [[0.54, 0.26], [1, 0.26], [1, 1], [0.48, 1]]],
    slate: [[[0, 0], [1, 0], [1, 0.45], [0, 0.51]], [[0, 0.51], [1, 0.45], [1, 1], [0, 1]]],
    tall: [[[0, 0], [1, 0], [1, 0.47], [0, 0.5]], [[0, 0.5], [1, 0.47], [1, 1], [0, 1]]],
  },
  /** A small one, and a step down to a large one that overlaps it. */
  step: {
    wide: [quad(0, 0, 0.43, 0.78), quad(0.42, 0.12, 1, 1)],
    desk: [quad(0, 0, 0.46, 0.56), quad(0.45, 0.23, 1, 1)],
    slate: [quad(0, 0, 0.8, 0.44), quad(0.06, 0.42, 1, 1)],
    tall: [quad(0, 0, 0.9, 0.47), quad(0, 0.47, 1, 1)],
  },
  /** A large one first, then an aside. */
  aside: {
    wide: [quad(0, 0, 0.6, 1), quad(0.6, 0.2, 1, 1)],
    desk: [quad(0, 0, 0.66, 0.82), quad(0.6, 0.46, 1, 1)],
    slate: [quad(0, 0, 1, 0.59), quad(0.26, 0.57, 1, 1)],
    tall: [quad(0, 0, 1, 0.53), quad(0.12, 0.52, 1, 1)],
  },
  /** Everything leans the other way. */
  lean: {
    wide: [[[0, 0], [0.5, 0], [0.54, 1], [0, 1]], [[0.5, 0], [1, 0], [1, 1], [0.54, 1]]],
    desk: [[[0, 0.16], [0.46, 0.16], [0.5, 0.84], [0, 0.84]], [[0.45, 0], [1, 0], [1, 1], [0.51, 1]]],
    slate: [[[0, 0], [1, 0], [1, 0.49], [0, 0.42]], [[0, 0.42], [1, 0.49], [1, 1], [0, 1]]],
    tall: [[[0, 0], [1, 0], [1, 0.48], [0, 0.42]], [[0, 0.42], [1, 0.48], [1, 1], [0, 1]]],
  },
  /** Low, then high. */
  rise: {
    wide: [quad(0, 0.22, 0.42, 1), quad(0.42, 0, 1, 0.92)],
    desk: [quad(0, 0.34, 0.46, 1), quad(0.45, 0, 1, 0.91)],
    slate: [quad(0, 0, 0.86, 0.46), quad(0.14, 0.44, 1, 1)],
    tall: [quad(0.06, 0, 1, 0.45), quad(0, 0.43, 0.94, 1)],
  },
  /** Two on the left, and one as large as both. */
  pair: {
    wide: [quad(0, 0, 0.34, 0.53), quad(0, 0.53, 0.34, 1), quad(0.34, 0, 1, 1)],
    desk: [quad(0, 0, 0.44, 0.47), quad(0, 0.47, 0.44, 1), quad(0.44, 0, 1, 1)],
    slate: [quad(0, 0, 0.66, 0.33), quad(0.24, 0.33, 1, 0.66), quad(0, 0.66, 0.78, 1)],
    tall: [quad(0, 0, 0.78, 0.34), quad(0.2, 0.34, 1, 0.65), quad(0, 0.65, 0.88, 1)],
  },
  /** The same, on its way down: nothing is level. */
  crash: {
    wide: [[[0, 0], [0.405, 0], [0.37, 0.5], [0, 0.55]], [[0, 0.55], [0.37, 0.5], [0.335, 1], [0, 1]], [[0.405, 0], [1, 0], [1, 1], [0.335, 1]]],
    desk: [[[0, 0], [0.44, 0], [0.4, 0.42], [0, 0.46]], [[0, 0.46], [0.4, 0.42], [0.36, 0.9], [0, 0.9]], [[0.42, 0.2], [1, 0.2], [1, 1], [0.355, 1]]],
    slate: [[[0, 0], [0.68, 0], [0.74, 0.28], [0, 0.32]], [[0.27, 0.32], [1, 0.28], [1, 0.56], [0.33, 0.6]], [[0, 0.6], [0.88, 0.56], [0.88, 1], [0, 1]]],
    tall: [[[0, 0], [0.76, 0], [0.82, 0.28], [0, 0.31]], [[0.18, 0.31], [1, 0.28], [1, 0.56], [0.24, 0.59]], [[0, 0.59], [1, 0.56], [1, 1], [0, 1]]],
  },
  /** One that fills the page, and a small one laid over its foot. */
  inset: {
    wide: [quad(0, 0, 0.75, 1), quad(0.63, 0.46, 1, 1)],
    desk: [quad(0, 0, 0.97, 0.93), quad(0.6, 0.57, 1, 1)],
    slate: [quad(0, 0, 1, 0.64), quad(0.34, 0.59, 1, 1)],
    tall: [quad(0, 0, 1, 0.6), quad(0.16, 0.56, 1, 1)],
  },
  /** A small one, one that fills the eye, and one that answers it. */
  stare: {
    wide: [quad(0, 0, 0.22, 0.52), quad(0.22, 0, 0.655, 1), quad(0.635, 0.14, 1, 1)],
    desk: [quad(0, 0, 0.38, 0.36), quad(0, 0.36, 0.57, 1), quad(0.56, 0.14, 1, 0.91)],
    slate: [quad(0, 0, 0.5, 0.26), quad(0, 0.26, 1, 0.69), quad(0.24, 0.67, 1, 1)],
    tall: [quad(0, 0, 0.62, 0.26), quad(0, 0.26, 1, 0.63), quad(0.1, 0.61, 1, 1)],
  },
} as const satisfies Record<string, Record<Shape, readonly Quad[]>>;
export type GridId = keyof typeof GRIDS;

// ------------------------------------------------------------------ The sheet

/** Width over height a page may have in each shape. On other screens it lies in the middle of the paper. */
export const RATIO: Record<Shape, readonly [number, number]> = { wide: [2, 2.45], desk: [1.52, 1.7], slate: [0.7, 0.8], tall: [0.56, 0.7] };

export const shapeOf = (w: number, h: number): Shape => {
  const k = w / h;
  return k < 0.7 ? "tall" : k < 1.05 ? "slate" : k < 1.87 ? "desk" : "wide";
};

/** Half the room between two frames, which is also the least between a frame and the edge of the screen. */
export const GAP_PX = 4;

/** The part of the screen the page takes. */
export const sheetFor = (w: number, h: number, safe: Safe): Box & { shape: Shape } => {
  const [rw, rh] = [w - safe.left - safe.right, h - safe.top - safe.bottom];
  const shape = shapeOf(rw, rh);
  const [least, most] = RATIO[shape];
  const pw = Math.min(rw, rh * most);
  const ph = Math.min(rh, rw / least);
  return { shape, x: safe.left + (rw - pw) / 2, y: safe.top + (rh - ph) / 2, w: pw, h: ph };
};

/** Draw the sides of a four-cornered frame in by px. */
export const inset = (q: Quad, px: number): Quad => {
  const sides = q.map(([ax, ay], i) => {
    const [bx, by] = q[(i + 1) % 4]!;
    const len = Math.hypot(bx - ax, by - ay);
    return { x: ax + ((ay - by) / len) * px, y: ay + ((bx - ax) / len) * px, dx: bx - ax, dy: by - ay };
  });
  const corner = (i: number): Pt => {
    const [s, p] = [sides[i]!, sides[(i + 3) % 4]!];
    const t = ((s.x - p.x) * s.dy - (s.y - p.y) * s.dx) / (p.dx * s.dy - p.dy * s.dx);
    return [p.x + p.dx * t, p.y + p.dy * t];
  };
  return [corner(0), corner(1), corner(2), corner(3)];
};

// ------------------------------------------------------------------ Paintings

/** Screen px to one pixel of the painting, and the part of it that shows, in its own pixels. */
export interface Crop {
  scale: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A painting always has this much more than its frame shows, for a small movement. */
const SPARE = 4;
/** The part of a painting with the story in it. A little may go at the edges before its pixels are made uneven. */
const STORY = { w: 300, h: 224 };

/**
 * Whole pixels stay whole: 2, 3 or 4 screen px to each of the painting's. Only where that would cut into the story every second
 * or every fourth one is a screen px wider. They are never blurred.
 */
export const cropFor = (w: number, h: number, look: readonly [number, number], story: { w: number; h: number } = STORY, near = false): Crop => {
  const least = Math.max(w / (ART.w - SPARE), h / (ART.h - SPARE), 1);
  const fits = (scale: number): boolean => w / scale >= Math.min(story.w, (w / least) * 0.9) && h / scale >= Math.min(story.h, (h / least) * 0.9);
  const next = (parts: number): number => Math.ceil(least * parts - 1e-6) / parts;
  const nearest = Math.floor(Math.min(w / story.w, h / story.h) * 2) / 2;
  const scale = near && nearest > least ? nearest : fits(next(1)) ? next(1) : fits(next(2)) ? next(2) : next(4);
  const [cw, ch] = [Math.ceil(w / scale), Math.ceil(h / scale)];
  const place = (mid: number, size: number, all: number): number => Math.round(Math.min(all - size - SPARE / 2, Math.max(SPARE / 2, mid - size / 2)));
  return { scale, x: place(look[0], cw, ART.w), y: place(look[1], ch, ART.h), w: cw, h: ch };
};

// ------------------------------------------------------------------ Words

export interface Lettered extends Box {
  said: Said;
  lines: string[];
  /** Size of the type, as for an ordinary typeface. */
  size: number;
  /** Where the tail of a balloon points. */
  tail: Pt | null;
}

/** The type on a screen of this size. Never below 14 on a phone. */
export const typeFor = (w: number, h: number): number => Math.min(30, Math.max(17, Math.min(w, h) * 0.05));

export type Measure = (text: string, size: number) => number;

/** Put words on as few lines as fit, and make those about equally long. */
const wrap = (text: string, size: number, room: number, measure: Measure): string[] => {
  if (measure(text, size) <= room) return [text];
  const words = text.split(" ");
  let best = [text];
  let least = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const wide = Math.max(...lines.map((l) => measure(l, size)));
    if (wide < least) [best, least] = [lines, wide];
  }
  return best;
};

/** Lines of type stand this far apart, in sizes of it. */
export const LINE_K = 1.2;

// ------------------------------------------------------------------ All of it

export interface Laid {
  panel: Panel;
  frame: Quad;
  box: Box;
  crop: Crop;
  words: Lettered[];
  /** The middle of its brushed word, in the painting. */
  sound: Pt | null;
}
export interface Layout {
  shape: Shape;
  sheet: Box;
  panels: Laid[];
  /** The paper corner with the mark to press and the pause button on it. */
  corner: Box;
  /** The middle and the size of that mark, which is larger for thumbs. */
  seal: { x: number; y: number; r: number };
}

const spotIn = (spot: Spot, shape: Shape): readonly [number, number] => ("else" in spot ? (spot[shape] ?? spot.else) : spot);

export const layOut = (page: Page, w: number, h: number, safe: Safe, dpr: number, measure: Measure, touch: boolean): Layout => {
  const sheet = sheetFor(w, h, safe);
  const { shape } = sheet;
  const size = typeFor(w, h);
  const r = Math.round(touch ? Math.max(18, size * 0.72) : Math.max(13, size * 0.62));
  const corner = { w: 44 + r * 2 + 22, h: Math.max(46, r * 2 + 18), x: 0, y: 0 };
  corner.x = sheet.x + sheet.w - corner.w;
  corner.y = sheet.y + sheet.h - corner.h;
  const panels = page.panels.map((panel, i): Laid => {
    const share = GRIDS[page.grid][shape][i];
    if (!share) throw new Error(`The grid "${page.grid}" has no frame for panel ${panel.pic}. Give the page another grid in src/comic/pages.ts.`);
    const at = ([x, y]: Pt): Pt => [sheet.x + GAP_PX + x * (sheet.w - GAP_PX * 2), sheet.y + GAP_PX + y * (sheet.h - GAP_PX * 2)];
    const frame = inset([at(share[0]), at(share[1]), at(share[2]), at(share[3])], GAP_PX);
    const [xs, ys] = [frame.map((p) => p[0]), frame.map((p) => p[1])];
    const box: Box = { x: Math.min(...xs), y: Math.min(...ys), w: 0, h: 0 };
    box.w = Math.max(...xs) - box.x;
    box.h = Math.max(...ys) - box.y;
    const crop = cropFor(box.w * dpr, box.h * dpr, panel.look ?? [ART.w / 2, ART.h / 2], panel.story, panel.near);
    const words = (panel.says ?? []).map((said): Lettered => {
      const balloon = said.who === "storm";
      const margin = size * (balloon ? 1.9 : 1.1);
      // A caption would rather reach a little over the next frame than hide more of its own under a second line.
      const lines = wrap(said.text, size, box.w * (balloon ? 0.9 : 1.2) - margin, measure);
      const wide = Math.max(...lines.map((l) => measure(l, size)));
      const bw = Math.round(wide + margin);
      const bh = Math.round(size * (LINE_K * lines.length + (balloon ? 1.1 : 0.45)));
      const [sx, sy] = spotIn(said.at, shape);
      // A balloon has room to float. A caption sits on its frame.
      const off = balloon ? size * 0.4 : 0;
      const x = Math.min(sheet.x + sheet.w - GAP_PX - bw, Math.max(sheet.x + GAP_PX, box.x + off + sx * (box.w - bw - off * 2)));
      let y = box.y + off + sy * (box.h - bh - off * 2);
      // Words that would reach into the corner of the page stand on top of it.
      if (x + bw > corner.x - GAP_PX && y + bh > corner.y - GAP_PX) y = corner.y - GAP_PX - bh;
      const from = said.from;
      const tail: Pt | null = from ? [box.x + (Math.min(crop.w - 6, Math.max(6, from[0] - crop.x)) * crop.scale) / dpr, box.y + (Math.min(crop.h - 6, Math.max(6, from[1] - crop.y)) * crop.scale) / dpr] : null;
      return { said, lines, size, tail, x, y, w: bw, h: bh };
    });
    const heard = panel.brushed && spotIn(panel.brushed.at, shape);
    return { panel, frame, box, crop, words, sound: heard ? [heard[0], heard[1]] : null };
  });
  return { shape, sheet, panels, corner, seal: { x: corner.x + corner.w - r - 11, y: corner.y + corner.h / 2, r } };
};
