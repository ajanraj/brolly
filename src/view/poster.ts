import { box, canvas, disc, INK, kept, line, mix, noise, oval, PAPER, poly, RED, RED_HI, RED_LO, wash, write, type Ctx, type Pt } from "./gfx";
import { mountain, townFar, townMid } from "./scenery";
import { bed, drumFace, hoop, scowl, STRAW } from "./storm";

/**
 * The opening picture, composed like a woodblock print: a small cat under a large
 * umbrella, and a very large storm looking over the rim of it. Under the
 * blanket of the cat's bed is a drum, and there is one hoop on the storm's cord with no drum in it.
 */
const H = 270;
/** In a tall picture the title is lettered on the storm's cloud, above it: this share of the room to spare, within limits. */
const TALL = { from: 60, share: 0.62, leastPx: 86, mostPx: 150 };
/** How far down a picture h px tall this one and the last one start, with the notch taking `notch` px of it. What is left below is more of the roof. */
export const pictureTop = (h: number, notch: number): number => {
  const extra = h - H;
  return extra <= TALL.from ? extra : Math.round(notch + Math.min(TALL.mostPx, Math.max(TALL.leastPx, (extra - notch) * TALL.share)));
};
const isTall = (h: number): boolean => h - H > TALL.from;
const SKY: [number, string][] = [
  [0, "#0b1a3a"],
  [0.26, "#17406b"],
  [0.5, "#4f8a9f"],
  [0.68, "#e9d8ab"],
  [0.8, "#e79a6c"],
  [1, "#c9694f"],
];
const ROOF = "#1f3350";
const ROOF_HI = "#5b86a0";

/** The colours of a tiled roof seen from its own ridge. */
export interface RoofInks {
  base: string;
  tile: string;
  glint: string;
  shade: string;
  cap: string;
  /** The line of light along the top. */
  edge: string;
  crest: string;
}
const NIGHT_ROOF: RoofInks = {
  base: ROOF,
  tile: mix(ROOF, ROOF_HI, 0.18),
  glint: mix(ROOF, ROOF_HI, 0.55),
  shade: "#13223a",
  cap: mix(ROOF, ROOF_HI, 0.35),
  edge: "#cfe0d6",
  crest: mix(ROOF, ROOF_HI, 0.4),
};

/** Height of the ridge at x, in a view w px wide. The first and the last picture stand on the same one. */
export const ridgeAt = (x: number, w: number): number => 236 - (x / w) * 20;

/** The roof under both pictures. */
export const paintRoof = (c: Ctx, w: number, inks: RoofInks): void => {
  for (let x = 0; x < w; x++) box(c, x, ridgeAt(x, w), 1, c.canvas.height, inks.base);
  // Columns of round tiles running down towards the viewer.
  for (let x = -30 - Math.ceil(((c.canvas.height - H) * 0.22) / 17) * 17; x < w + 20; x += 17)
    for (let j = 0; j < c.canvas.height - 210; j++) {
      const y = ridgeAt(x, w) + 12 + j;
      const dx = x + j * 0.22;
      box(c, dx, y, 9, 1, inks.tile);
      box(c, dx + 2, y, 2, 1, inks.glint);
      box(c, dx + 8, y, 2, 1, inks.shade);
      if ((j + (x % 34 === 0 ? 6 : 0)) % 15 === 0) box(c, dx, y, 9, 2, inks.shade);
    }
  // The ridge itself: a long cap over a row of crests.
  for (let x = 0; x < w; x++) {
    const y = ridgeAt(x, w);
    box(c, x, y - 3, 1, 14, inks.shade);
    box(c, x, y - 2, 1, 5, inks.cap);
    box(c, x, y - 3, 1, 1, inks.edge);
  }
  for (let x = 4; x < w + 8; x += 15) {
    const y = ridgeAt(x, w) + 8;
    disc(c, x, y, 5.5, INK);
    disc(c, x, y, 4.5, inks.crest);
    disc(c, x, y, 2, inks.shade);
  }
};

const figure = canvas(1, 1);
const shadow = canvas(1, 1);
/** Paint something with an ink edge up to 2 px thick. For pictures painted once and kept: it is too slow for every frame. */
export const inked = (c: Ctx, edgePx: number, paint: (c: Ctx) => void, ink = INK): void => {
  const { width, height } = c.canvas;
  // Setting the size also wipes the sheet.
  for (const s of [figure, shadow]) [s.canvas.width, s.canvas.height] = [width, height];
  paint(figure);
  shadow.drawImage(figure.canvas, 0, 0);
  shadow.globalCompositeOperation = "source-in";
  shadow.fillStyle = ink;
  shadow.fillRect(0, 0, width, height);
  for (let dx = -edgePx; dx <= edgePx; dx++)
    for (let dy = -edgePx; dy <= edgePx; dy++) if (Math.hypot(dx, dy) <= edgePx + 0.3) c.drawImage(shadow.canvas, dx, dy);
  c.drawImage(figure.canvas, 0, 0);
};

/** The calico of both pictures. */
export const CALICO = { white: "#fdf6e6", black: "#262635", ginger: "#e08a3c" };

/** Radius of the open umbrella over the cat on the opening picture. */
export const POSTER_CANOPY_PX = 62;
/** plain: how far its band, its shading and its middle have gone over to one red, 0 to 1. */
export const canopy = (c: Ctx, x: number, y: number, r: number, spin: number, shade = false, plain = 0): void => {
  const n = 16;
  const ring = (rad: number, scallop: number): Pt[] =>
    Array.from({ length: n * 4 }, (_, i): Pt => {
      const a = spin + (i / (n * 4)) * Math.PI * 2;
      const q = rad - Math.abs(Math.sin((i / 4) * Math.PI)) * scallop;
      return [x + Math.cos(a) * q, y + Math.sin(a) * q];
    });
  poly(c, ring(r + 2, r * 0.02), INK);
  poly(c, ring(r, r * 0.035), RED);
  if (shade) {
    // Every other panel catches a little more light, and the lower side falls into shadow.
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * Math.PI * 2;
      const b = a + (Math.PI * 2) / n;
      const mid = (a + b) / 2;
      const light = Math.cos(mid + 2.3);
      const col = light > 0.45 ? RED_HI : light < -0.4 ? mix(RED, RED_LO, 0.55) : RED;
      const q = r * 0.965;
      poly(c, [[x, y], [x + Math.cos(a) * q, y + Math.sin(a) * q], [x + Math.cos(b) * q, y + Math.sin(b) * q]], mix(col, RED, plain));
    }
  }
  if (plain < 1) poly(c, ring(r * 0.72, 0), mix(PAPER, RED, plain));
  poly(c, ring(r * 0.5, 0), RED);
  if (shade) poly(c, ring(r * 0.2, 0), mix(RED_LO, RED, plain));
  for (let i = 0; i < n; i++) {
    const a = spin + (i / n) * Math.PI * 2;
    line(c, x, y, x + Math.cos(a) * (r - 1), y + Math.sin(a) * (r - 1), mix(RED_LO, RED, plain * 0.4), r > 150 && plain < 1 ? 3 : 1);
  }
  disc(c, x, y, Math.max(3, r * 0.07 * (1 - plain * 0.6)), INK);
};

// ------------------------------------------------------------------ Lettering

/** x, y and brush width at points along a stroke. The baseline is y = 0. */
type Stroke = [number, number, number][];
const ENSO: Stroke = Array.from({ length: 15 }, (_, i) => {
  const a = -1.15 + (i / 14) * 5.95;
  return [103 + Math.cos(a) * 20, -18 + Math.sin(a) * 19, 11 - i * 0.42];
});
const STROKES: Stroke[] = [
  [[9, -68, 5], [7, -50, 10], [6, -26, 10], [9, -3, 8]],
  [[9, -22, 4], [21, -36, 8], [35, -25, 11], [31, -6, 11], [11, -1, 5]],
  [[52, -37, 5], [52, -20, 10], [53, -1, 9]],
  [[54, -19, 4], [62, -33, 8], [74, -36, 11], [78, -30, 6]],
  ENSO,
  [[138, -71, 5], [136, -48, 10], [135, -20, 10], [140, -2, 8], [148, -6, 3]],
  [[161, -66, 5], [159, -46, 10], [158, -18, 10], [163, -2, 8], [171, -6, 3]],
  [[182, -36, 6], [185, -20, 10], [195, -12, 9], [204, -17, 5]],
  [[213, -39, 6], [210, -16, 10], [200, 10, 11], [178, 27, 9], [140, 33, 6], [96, 31, 3]],
];

const between = (s: Stroke, k: number): [number, number, number] => {
  const f = k * (s.length - 1);
  const i = Math.min(s.length - 2, Math.floor(f));
  const t = f - i;
  const at = (n: number): [number, number, number] => s[Math.min(s.length - 1, Math.max(0, n))]!;
  const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const mixed = [0, 1, 2].map((d) => {
    const [a, b, e, g] = [p0[d]!, p1[d]!, p2[d]!, p3[d]!];
    return 0.5 * (2 * b + (e - a) * t + (2 * a - 5 * b + 4 * e - g) * t * t + (3 * b - a - 3 * e + g) * t ** 3);
  });
  return [mixed[0]!, mixed[1]!, Math.max(1, mixed[2]!)];
};

/** The title, painted a stroke at a time by a brush that runs dry. */
class Lettering {
  readonly sheet = canvas(250, 124);
  private stroke = 0;
  private done = 0;

  constructor(private scale: number) {}

  /** Paint up to `seconds` into the piece. Only new paint is added, so it costs little. */
  paint(seconds: number): void {
    const pace = 0.17;
    while (this.stroke < STROKES.length) {
      const goal = Math.min(1, (seconds - this.stroke * pace) / (pace * 1.25));
      if (goal <= this.done) return;
      this.dab(STROKES[this.stroke]!, this.stroke, this.done, goal);
      this.done = goal;
      if (goal < 1) return;
      this.stroke++;
      this.done = 0;
    }
  }

  private dab(s: Stroke, id: number, from: number, to: number): void {
    const c = this.sheet;
    c.fillStyle = PAPER;
    for (let k = from; k < to; k += 0.0035) {
      const [x, y, w] = between(s, k);
      const [nx, ny] = between(s, Math.min(1, k + 0.01));
      const a = Math.atan2(ny - y, nx - x) + Math.PI / 2;
      for (let b = -w / 2; b <= w / 2; b += 0.6) {
        const hair = Math.round(b * 1.6);
        // Each hair of the brush runs out of ink at its own moment.
        const dry = 1 - noise(hair * 7 + id * 31) * 0.36;
        if (k > dry && noise(hair * 3 + Math.floor(k * 46) + id) > 0.3) continue;
        const px = (x + Math.cos(a) * b) * this.scale + 8;
        const py = (y + Math.sin(a) * b) * this.scale + 80;
        c.fillRect(Math.round(px), Math.round(py), 1, 1);
      }
    }
  }
}

// ------------------------------------------------------------------ Picture

/** Where the storm's cord goes, in px from its middle: off the left edge, through eight places, off the right. */
const CORD: readonly Pt[] = [[-150, 14], [-130, 42], [-106, 73], [-79, 100], [-46, 96], [48, 100], [79, 103], [112, 87], [140, 63], [168, 34]];
/** The places along it that hold a drum, and the one that is empty, right above the cat. */
const DRUM_PLACES = [1, 2, 6, 7, 8];
const HOOP_AT = 3;
/** Between these two it runs behind the storm's chin. */
const CHIN_AT = 4;
const DRUM_R_PX = 13;
const HOOP_R_PX = 14;
/** The hoop never changes, so it is painted once: its sheet, with room for the edge and the ends of cord, and its middle on that. */
const HOOP_SHEET = { w: 38, h: 44, x: 19, y: 19 };

/** Light on the storm between flashes, as a share of a full one. */
const REST_LIGHT = 0.4;

/** Where its pupils can go, as shares of the eye from the middle. */
const LOOK: Record<"player" | "bed" | "cat", Pt> = { player: [0, 0.12], bed: [-0.55, 0.86], cat: [-0.72, 0.6] };
/** It stares out of the picture this long, at the start and after each flash, then its eyes slide down to the bed. */
const STARE_S = 1.2;
const SLIDE_S = 0.3;

/** The tail beats the bed twice, and a moment later the drums on the cord answer. */
const THUMP = { firstS: 1.6, everyS: 4.1, answerS: 0.25, shiverS: 0.5 };
/** How far down the tail is, by seconds from the first beat: a small lift, two slaps, a rest. 1 is on the drum. */
const TAIL_BEAT: Keys = [[-0.24, 0], [-0.08, -0.55], [0, 1], [0.09, 0.1], [0.18, 1], [0.34, 0.92], [0.85, 0]];
const SLAPS_S = [0, 0.18];
/** How far the pupils have strayed from the bed, by seconds from a beat, so that each one brings them down again. */
const STRAY: Keys = [[-1.1, 0], [-0.7, 0.5], [THUMP.answerS, 0.5], [THUMP.answerS + 0.1, 0]];

const BED = { rx: 34, tall: 17, edgePx: 2 };
/** Where it stands on its own sheet. */
const BED_CEL = { x: BED.rx + 5, base: BED.tall + 12 };
/** The drum let down in front of the cat, on a cord from the hoop. The wind holds it out to one side. */
const LURE = { cordPx: 57, lean: 0.72, swayPx: 4, r: 15 };

/** Values to pass through at given times. */
type Keys = readonly (readonly [number, number])[];
const keyed = (keys: Keys, t: number): number => {
  const next = keys.findIndex(([at]) => at > t);
  if (next < 0) return keys[keys.length - 1]![1];
  const [t1, b] = keys[next]!;
  const [t0, a] = keys[Math.max(0, next - 1)]!;
  return next === 0 ? b : a + ((b - a) * (t - t0)) / (t1 - t0);
};

export class Poster {
  /** The storm has been beaten before, so it has its drum back and swings it at the cat. */
  again = false;
  /** Room the notch takes at the left, in game pixels. The title keeps clear of it. */
  notchLeft = 0;
  /** The share of the rain that is drawn. */
  rainK = 1;
  private back: HTMLCanvasElement | null = null;
  private front: HTMLCanvasElement | null = null;
  private bed: HTMLCanvasElement | null = null;
  private letters: Lettering | null = null;
  private w = 0;
  private h = 0;
  private top = 0;
  private spin = 0;
  private bolt = 0;
  private nextBolt = 2.4;
  private glance = 0;
  /** When the storm last looked out at the player. */
  private stareAt = 0;
  /** Seconds this picture has been up. */
  age = 0;

  reset(): void {
    this.age = 0;
    this.letters = null;
    this.nextBolt = 2.4;
    this.bolt = 0;
    this.stareAt = 0;
  }

  /** Middle of the umbrella, where the opening wipe starts. */
  hub(w: number, h: number, notch: number): Pt {
    // With the title above it, the cat and its umbrella stand in the middle.
    const x = isTall(h) ? Math.round(w / 2) + 36 : Math.round(w * (w < 440 ? 0.7 : 0.67)) + 10;
    return [x, 158 + pictureTop(h, notch)];
  }

  private ridge(x: number): number {
    return ridgeAt(x, this.w);
  }

  private build(w: number, h: number, top: number): void {
    this.w = w;
    this.h = h;
    this.top = top;
    const b = canvas(w, H, false);
    wash(b, w, H, SKY);
    mountain(b, Math.round(w * 0.23), 142, "#6d8fa0", PAPER, SKY[3]![1]);
    townFar(b, w, "#86a3a8", 0);
    // A bank of mist, cut into flat bands.
    b.fillStyle = "#ecd2a4";
    for (let i = 0; i < 7; i++) {
      const y = 199 + noise(i) * 14;
      const x = noise(i * 3) * w - 60;
      b.fillRect(Math.round(x), Math.round(y), 80 + noise(i * 5) * 110, 3);
    }
    townMid(b, w, "#34506b", "#e8a874");
    this.back = b.canvas;

    const f = canvas(w, Math.max(H, h - top));
    paintRoof(f, w, NIGHT_ROOF);
    this.front = f.canvas;

    const drum = canvas(BED.rx * 2 + 10, BED.tall + 20);
    inked(drum, BED.edgePx, (q) => bed(q, BED_CEL.x, BED_CEL.base, BED.rx, BED.tall, { corner: true }));
    this.bed = drum.canvas;
  }

  /** Where place i of the storm's cord is now. */
  private place(i: number, cx: number, t: number): Pt {
    const [dx, dy] = CORD[i]!;
    return [cx + dx, dy + Math.sin(t * 1.1 + i) * 1.6];
  }

  /**
   * The storm: lobes of cloud, a cord of drums with one missing, and a face that lightning brings out.
   * beat is seconds from the nearest thump of the tail, or null when there is no bed to thump.
   */
  private storm(c: Ctx, cx: number, t: number, lit: number, beat: number | null): void {
    const deep = mix("#0a1530", "#2a4a74", lit * 0.6);
    const body = mix("#13264a", "#3c6a94", lit * 0.6);
    const rim = mix("#2f5b82", "#cfe6e6", lit);
    const lobes: [number, number, number][] = [
      [-168, 4, 34], [-132, 22, 32], [-98, 40, 32], [-62, 58, 34], [62, 58, 34], [98, 42, 33], [134, 26, 34], [172, 8, 36],
      [-34, 72, 33], [34, 72, 33], [0, 76, 34], [-110, 0, 40], [-60, 14, 44], [60, 14, 44], [112, 2, 42], [0, 24, 58],
    ];
    const at = ([dx, dy, r]: [number, number, number], i: number): [number, number, number] => [
      cx + dx + Math.sin(t * 0.5 + i) * 2,
      dy + Math.sin(t * 0.8 + i * 1.7) * 1.8,
      r,
    ];
    // The cord goes on first, so the cloud hides where it is tied.
    const twist = mix(STRAW, INK, 0.25);
    for (let i = 0; i + 1 < CORD.length; i++) {
      if (i === CHIN_AT) continue;
      const [x0, y0] = this.place(i, cx, t);
      const [x1, y1] = this.place(i + 1, cx, t);
      const along = (k: number): Pt => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 3];
      // Nothing crosses the empty hoop.
      const from = i === HOOP_AT ? (HOOP_R_PX - 1) / Math.abs(x1 - x0) : 0;
      const to = i + 1 === HOOP_AT ? 1 - (HOOP_R_PX + 1) / Math.hypot(x1 - x0, y1 - y0) : 1;
      for (const edge of [1, 0])
        for (let n = 0; n <= 16; n++) {
          const [x, y] = along(from + ((to - from) * n) / 16);
          box(c, x - edge, y - edge, 3 + edge * 2, 3 + edge * 2, edge ? INK : n % 2 ? STRAW : twist);
        }
    }
    // In a tall picture the cloud goes on up behind the title, and out to both sides.
    if (isTall(this.h)) {
      c.fillStyle = deep;
      c.fillRect(0, -this.top, this.w, this.top);
      for (let i = 0; i * 34 < this.w + 40; i++) {
        const [x, y, r] = [i * 34, Math.sin(i * 1.9) * 6 + 2, 24 + noise(i) * 8];
        disc(c, x, y + 2, r, mix(rim, deep, 0.5));
        disc(c, x, y, r, deep);
      }
    }
    // One line of light under the whole cloud, then the cloud.
    lobes.forEach((l, i) => {
      const [x, y, r] = at(l, i);
      disc(c, x, y + 2, r, rim);
    });
    lobes.forEach((l, i) => {
      const [x, y, r] = at(l, i);
      disc(c, x, y, r, i < 8 ? deep : body);
      if (i >= 8 && i < 11) disc(c, x, y - 5, r - 3, mix(body, deep, 0.4));
    });
    c.fillStyle = deep;
    // There the head has room to be round. Otherwise the cloud fills the picture's upper edge.
    if (!isTall(this.h)) c.fillRect(0, -Math.max(0, this.top), this.w, Math.max(0, this.top) + 8);

    const answer = beat === null ? -1 : beat - THUMP.answerS;
    const shivers = answer >= 0 && answer < THUMP.shiverS;
    for (const i of DRUM_PLACES) {
      const [x, y] = this.place(i, cx, t);
      // One pixel to and fro, each drum against its neighbour.
      const shake = shivers ? (Math.floor(answer * 22) + i) % 2 : 0;
      drumFace(c, x + shake, y, DRUM_R_PX, i * 0.7 + Math.sin(t * 0.6 + i) * 0.12, mix("#b9ad94", PAPER, Math.min(1, lit + 0.2)));
    }
    const [hx, hy] = this.place(HOOP_AT, cx, t);
    const ring = kept("poster hoop", HOOP_SHEET.w, HOOP_SHEET.h, (s) => hoop(s, HOOP_SHEET.x, HOOP_SHEET.y, HOOP_R_PX));
    c.drawImage(ring, Math.round(hx) - HOOP_SHEET.x, Math.round(hy) - HOOP_SHEET.y);

    // Horns, brows, eyes, and a row of teeth over the umbrella.
    scowl(c, cx, 48 + Math.sin(t * 0.8) * 1.6, 1, this.gaze(t, beat), {
      bone: mix("#cbbd9c", "#fff6e0", lit),
      white: mix("#f0dca6", "#ffffff", lit),
      brow: mix(deep, rim, 0.4),
      nose: mix(body, rim, 0.45),
      shut: Math.sin(t * 0.7 + 1) > 0.992,
    });
  }

  /** Where the storm looks. It would rather nobody saw it looking at the bed. */
  private gaze(t: number, beat: number | null): Pt {
    if (beat === null) return LOOK.cat;
    const slid = Math.min(1, Math.max(0, (t - this.stareAt - STARE_S) / SLIDE_S));
    // The first beat comes straight after the first look down, before the eyes have had time to stray.
    const stray = t < THUMP.firstS + THUMP.everyS / 2 ? 0 : keyed(STRAY, beat);
    const k = slid * slid * (3 - 2 * slid) * (1 - stray);
    return [LOOK.player[0] + (LOOK.bed[0] - LOOK.player[0]) * k, LOOK.player[1] + (LOOK.bed[1] - LOOK.player[1]) * k];
  }

  /** slap is how far down the tail is, 1 when it lies on the drum. */
  private cat(c: Ctx, x: number, y: number, t: number, wary: boolean, slap: number): void {
    const { white: WHITE, black: BLACK, ginger: GINGER } = CALICO;
    const SHADE = "#d9cdb6";
    const breath = Math.sin(t * 2) * 0.8;
    // Tail: a slow, irritated curl along the ridge. On a slap it comes down round the edge of the drum.
    const down = Math.max(0, slap);
    const tail: Pt[] = Array.from({ length: 15 }, (_, i): Pt => {
      const k = i / 14;
      const curl = Math.sin(k * 2.5) * 3 + k ** 3 * (16 + Math.sin(t * 1.6) * 7);
      return [x - 14 - k * (40 - 13 * down) + Math.sin(t * 1.6 - k * 3) * 2 * k, y - 4 - curl * (1 - slap) + k ** 3 * 11 * down];
    });
    for (const [grow, col] of [[2, INK], [0, WHITE]] as const)
      tail.forEach(([tx, ty], i) => disc(c, tx, ty, 4 + grow * 0.7, col === INK || i < 10 ? col : BLACK));
    // Seated body, seen from behind.
    const shape = (grow: number): Pt[] => [
      [x - 11 - grow, y - 50 - breath], [x - 18 - grow, y - 30], [x - 22 - grow, y - 12], [x - 19 - grow, y + 1 + grow],
      [x + 20 + grow, y + 1 + grow], [x + 23 + grow, y - 12], [x + 18 + grow, y - 32], [x + 11 + grow, y - 50 - breath],
    ];
    poly(c, shape(1.6), INK);
    poly(c, shape(0), WHITE);
    poly(c, [[x + 4, y - 49], [x + 11, y - 49], [x + 18, y - 32], [x + 22, y - 12], [x + 19, y + 1], [x + 9, y + 1], [x + 12, y - 20]], SHADE);
    oval(c, x - 9, y - 23, 8, 11, GINGER);
    oval(c, x + 6, y - 9, 8, 7, BLACK);
    for (const d of [-1, 1]) oval(c, x + d * 12, y - 1, 7, 3, d < 0 ? WHITE : SHADE);

    const hy = y - 62 - breath * 1.4;
    box(c, x - 12, hy + 12, 24, 4, RED_LO);
    box(c, x - 12, hy + 12, 24, 2, RED);
    // Head, turned to look at whoever is holding the controls.
    const ear = (d: number, twitch: number): void => {
      poly(c, [[x + d * 19, hy - 1], [x + d * (18 + twitch), hy - 23], [x + d * 4, hy - 12]], INK);
      poly(c, [[x + d * 17, hy - 3], [x + d * (16.5 + twitch), hy - 19], [x + d * 6, hy - 11]], d < 0 ? BLACK : GINGER);
      if (!wary) poly(c, [[x + d * 15, hy - 5], [x + d * (15 + twitch), hy - 14], [x + d * 9, hy - 9]], "#e8a39a");
    };
    const flick = Math.sin(t * 0.9) > 0.93 ? Math.sin(t * 40) * 2 : 0;
    ear(-1, flick);
    ear(1, 0);
    oval(c, x, hy, 21.5, 16.5, INK);
    oval(c, x, hy, 20, 15, WHITE);
    if (wary) {
      // Looking up at the storm: the back of the head.
      oval(c, x - 9, hy - 5, 9, 8, BLACK);
      oval(c, x + 10, hy - 4, 8, 8, GINGER);
      return;
    }
    poly(c, [[x - 19, hy - 4], [x - 15, hy - 11], [x - 5, hy - 15], [x - 3, hy - 9], [x - 8, hy - 2], [x - 17, hy + 1]], BLACK);
    poly(c, [[x + 19, hy - 4], [x + 15, hy - 11], [x + 7, hy - 14], [x + 9, hy - 8]], GINGER);
    // Half-closed eyes. It has seen storms before.
    const shut = Math.sin(t * 1.3 + 2) > 0.985;
    for (const d of [-1, 1]) {
      const ex = x + d * 8.5;
      const fur = d < 0 ? BLACK : WHITE;
      if (!shut) {
        oval(c, ex, hy + 1, 5, 4.4, INK);
        oval(c, ex, hy + 1, 4, 3.6, "#d9c36a");
        box(c, ex - 1, hy, 3, 4, INK);
      }
      box(c, ex - 5, hy - 4, 10, 4, fur);
      line(c, ex - 5, hy + (shut ? 2 : 0), ex + 5, hy + (shut ? 2 : 0), INK, 2);
    }
    poly(c, [[x - 2.5, hy + 5], [x + 2.5, hy + 5], [x, hy + 8]], "#d9766b");
    line(c, x, hy + 8, x, hy + 9, INK);
    line(c, x - 5, hy + 11, x - 1, hy + 9, INK);
    line(c, x + 1, hy + 9, x + 5, hy + 11, INK);
    for (const d of [-1, 1]) {
      line(c, x + d * 14, hy + 5, x + d * 27, hy + 3, INK);
      line(c, x + d * 14, hy + 8, x + d * 27, hy + 10, INK);
    }
  }

  private rain(c: Ctx, t: number, front: boolean): void {
    // Hiroshige's shower: long, thin, nearly parallel, at two slightly different angles.
    const n = (front ? 46 : 130) * this.rainK;
    for (const [set, slope] of [[0, 0.26], [1, 0.17]] as const) {
      c.fillStyle = front ? "#e6f0ea" : "#15294a";
      c.globalAlpha = front ? 0.55 : 0.42;
      for (let i = 0; i < n / 2; i++) {
        const s = i + set * 500 + (front ? 2000 : 0);
        const len = (front ? 40 : 26) + noise(s) * 34;
        const y = ((noise(s * 3) * (this.h + 230) + t * (front ? 560 : 380) * (0.9 + noise(s * 5) * 0.2)) % (this.h + 110)) - 80;
        const x = noise(s * 7) * (this.w + 90) - y * slope;
        for (let j = 0; j < len; j += 4) c.fillRect(Math.round(x - j * slope), Math.round(y + j), 1, 4);
      }
    }
    c.globalAlpha = 1;
  }

  draw(c: Ctx, w: number, h: number, notch: number, dt: number, flash: number, prompt: string, dare: string): void {
    const top = pictureTop(h, notch);
    if (this.w !== w || this.h !== h || this.top !== top || !this.back || !this.front) {
      this.build(w, h, top);
      this.letters = null;
    }
    this.age += dt;
    const t = this.age;
    this.bolt = Math.max(0, this.bolt - dt * 1.9);
    if (t > this.nextBolt) {
      this.bolt = 1;
      this.glance = 1.5;
      this.stareAt = t;
      this.nextBolt = t + 5.5 + Math.random() * 4;
    }
    this.glance = Math.max(0, this.glance - dt);
    // Two beats of light, dimmed by the flash setting.
    const lit = (this.bolt > 0.75 || this.bolt < 0.55 ? this.bolt : this.bolt * 0.3) * (0.25 + 0.75 * flash);

    const tall = isTall(h);
    c.setTransform(1, 0, 0, 1, 0, top);
    c.drawImage(this.back!, 0, 0);
    const [ux, hubY] = this.hub(w, h, notch);
    const uy = hubY - top;
    const cx = ux - 10;
    const beats = Math.max(0, Math.round((t - THUMP.firstS) / THUMP.everyS));
    const beat = this.again ? null : t - THUMP.firstS - beats * THUMP.everyS;
    this.storm(c, cx, t, REST_LIGHT + (1 - REST_LIGHT) * lit, beat);
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.rain(c, t, false);
    c.setTransform(1, 0, 0, 1, 0, top);

    this.letters ??= new Lettering(tall ? Math.min(1.08, (top - notch - 6) / 112) : Math.min(1.08, Math.max(0.84, w / 480)) * 0.9);
    this.letters.paint(t - 0.35);
    // Far enough left to clear the drums.
    // Upright it keeps clear of the pause button.
    const tx = tall ? Math.round(Math.min((w - 236) / 2, w - 296)) : Math.round(Math.max(w * 0.02, this.notchLeft));
    const ty = tall ? 2 + notch - top : 44;
    c.drawImage(this.letters.sheet.canvas, tx, ty);
    if (t > 2.1) {
      // The maker's seal, pressed on once the brush is down.
      const k = Math.min(1, (t - 2.1) * 7);
      const s = Math.round(18 + (1 - k) * 12);
      const x = tx + (tall ? 206 : 20);
      const y = ty + 104;
      box(c, x - s / 2, y - s / 2, s, s, RED);
      poly(c, [[x - 6, y + 5], [x - 7, y - 6], [x - 3, y - 2], [x + 3, y - 2], [x + 7, y - 6], [x + 6, y + 5]], PAPER);
      box(c, x - 4, y + 1, 2, 2, RED);
      box(c, x + 2, y + 1, 2, 2, RED);
    }

    c.drawImage(this.front!, 0, 0);
    this.splashes(c, t);
    const catX = cx - 72;
    const seat = this.ridge(catX) - 2;
    const wary = this.glance > 0.2 && this.glance < 1.3;
    if (beat === null) {
      this.cat(c, catX, seat, t, wary, 0);
      this.lure(c, cx, t);
    } else {
      c.drawImage(this.bed!, Math.round(catX) - BED_CEL.x, Math.round(seat + 2) - BED_CEL.base);
      this.cat(c, catX, seat - BED.tall, t, wary, keyed(TAIL_BEAT, beat));
      this.slaps(c, catX - BED.rx, seat - BED.tall, beat);
    }
    // Turns idly on the cat's shoulder, and gives a quick twirl now and then.
    const twirl = Math.max(0, Math.sin(t * 0.55 - 0.6) - 0.9) * 90;
    this.spin += dt * (0.22 + twirl);
    canopy(c, ux, uy, POSTER_CANOPY_PX, this.spin, true);
    this.drips(c, ux, uy, t, twirl);
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.rain(c, t, true);

    if (tall) {
      // Low on the roof, where the thumb already is.
      const y = Math.round((top + H + h) / 2) - 12;
      if (t > 2.6 && dare && prompt) write(dare, w / 2, y - 24, 11, PAPER, { edge: INK });
      if (t > 2.6) write(prompt, w / 2, y, 18, PAPER, { edge: INK, alpha: 0.86 + Math.sin(t * 2.6) * 0.14 });
      return;
    }
    const left = Math.max(w * 0.05, this.notchLeft) + 8;
    if (t > 2.6 && dare && prompt) write(dare, left, h - 36, 11, PAPER, { align: "left", edge: INK });
    if (t > 2.6) write(prompt, left, h - 16, 13, PAPER, { align: "left", edge: INK, alpha: 0.86 + Math.sin(t * 2.6) * 0.14 });
  }

  /** Let down on a cord and swung under the cat's nose. */
  private lure(c: Ctx, cx: number, t: number): void {
    const [hx, hy] = this.place(HOOP_AT, cx, t);
    const top: Pt = [hx - 1, hy + HOOP_R_PX + 1];
    const sway = Math.sin(t * 1.5) * 0.8 + Math.sin(t * 2.3 + 1) * 0.2;
    const a = LURE.lean + (sway * LURE.swayPx) / LURE.cordPx;
    const x = top[0] - Math.sin(a) * LURE.cordPx;
    const y = top[1] + Math.cos(a) * LURE.cordPx;
    for (const [w, col] of [[3, INK], [1, mix(STRAW, PAPER, 0.7)]] as const) line(c, ...top, x, y, col, w);
    drumFace(c, x, y, LURE.r, 0.5 + sway * 0.1);
  }

  /** Rain knocked off the drum where the tail comes down. */
  private slaps(c: Ctx, x: number, y: number, beat: number): void {
    for (const at of SLAPS_S) {
      const k = (beat - at) / 0.3;
      if (k < 0 || k >= 1) continue;
      for (const [dx, up] of [[-9, 10], [-4, 15], [2, 13], [7, 8]] as const) box(c, x + dx * (0.5 + k), y - 4 - up * 4 * k * (1 - k) + k * k * 8, 1, 2, "#ffffff");
    }
  }

  private drips(c: Ctx, x: number, y: number, t: number, twirl: number): void {
    for (let i = 0; i < 9; i++) {
      const k = (t * (0.7 + noise(i) * 0.4) + noise(i * 9)) % 1;
      const a = 0.35 + (i / 8) * 2.4;
      const px = x + Math.cos(a) * 63;
      const py = y + Math.sin(a) * 63 + k * k * 60;
      if (py < this.ridge(px)) box(c, px, py, 1, 3 + k * 3, "#e6f0ea");
    }
    if (twirl > 0.5)
      for (let i = 0; i < 26; i++) {
        const k = (t * 2.2 + noise(i * 3)) % 1;
        const a = noise(i) * Math.PI * 2 + this.spin * 0.3;
        const r = 64 + k * 46;
        box(c, x + Math.cos(a) * r, y + Math.sin(a) * r + k * k * 16, 2, 2, "#ffffff");
      }
  }

  private splashes(c: Ctx, t: number): void {
    for (let i = 0; i < this.w / 16; i++) {
      const beat = t * 7 + i * 0.41;
      const x = noise(Math.floor(beat) * 7 + i * 13) * this.w;
      const y = this.ridge(x) - 3;
      const k = beat % 1;
      if (k < 0.45) box(c, x, y - 3, 1, 3, "#e6f0ea");
      else for (const d of [-1, 1]) box(c, x + d * (1 + k * 3), y - 2 - k * 2, 1, 1, "#e6f0ea");
    }
  }
}
