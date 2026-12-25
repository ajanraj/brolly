import type { Find } from "./story";
import { box, disc, INK, line, mix, oval, PAPER, poly, RED, WATER, type Ctx, type Pt } from "./gfx";

/** The storm's belongings: its drums, the hoop one of them fell out of, the drum the cat has made its bed on, and the line it fishes with. */
export const WOOD = "#7a3b34";
export const STRAW = "#a98a63";
/** The skin of a drum that has been slept on. It stays a shade darker than the others, on the roof and on the ring. */
export const WORN_SKIN = "#e4d6b8";
/** Drums bigger than this have tacks round the rim and tails to their commas. */
const PLAIN_R_PX = 8;
const TACKS = 14;
/** The rope and iron in front of play: grey straw, so nobody takes it for a yellow warning. */
const FRONT_LINE = { edge: INK, col: "#85796a", hi: "#cfc6b4" };
/** From the bend of the hook up to the eye the cord is tied to. */
export const SHANK_PX = 19;

/** A drum seen face on, with the three-comma drum crest. */
export const drumFace = (c: Ctx, x: number, y: number, r: number, spin = 0, skin = PAPER): void => {
  disc(c, x, y, r + 1, INK);
  disc(c, x, y, r, WOOD);
  disc(c, x, y, r * 0.8, skin);
  const big = r > PLAIN_R_PX;
  if (big)
    for (let i = 0; i < TACKS; i++) {
      const a = (i / TACKS) * Math.PI * 2;
      box(c, x + Math.cos(a) * r * 0.9 - 0.5, y + Math.sin(a) * r * 0.9 - 0.5, 1, 1, mix(WOOD, PAPER, 0.55));
    }
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    const comma = (turn: number, out: number, size: number): void => disc(c, x + Math.cos(a + turn) * r * out, y + Math.sin(a + turn) * r * out, size, INK);
    comma(0, 0.36, Math.max(1, r * 0.21));
    if (big) for (let k = 1; k < 6; k++) comma(k * 0.2, 0.38 + k * 0.045, r * 0.17 * (1 - k / 6.5));
  }
};

/** The one empty place on the storm's ring: a hoop with nothing in it, and two worn ends of cord. */
export const hoop = (c: Ctx, x: number, y: number, r: number, col = mix(STRAW, PAPER, 0.6)): void => {
  const thick = r > 11 ? 3 : 2;
  const wrap = mix(col, INK, 0.4);
  for (const edge of [1, 0])
    for (let j = -r - 3; j <= r + 3; j++)
      for (let i = -r - 3; i <= r + 3; i++) {
        const q = Math.hypot(i, j);
        if (q > r + edge || q < r - thick - edge) continue;
        // Bound with a turn of darker straw every so often.
        box(c, x + i, y + j, 1, 1, edge ? INK : Math.floor((Math.atan2(j, i) + 9) * 5) % 4 === 0 ? wrap : col);
      }
  if (r < PLAIN_R_PX) return;
  const s = r > 11 ? 1 : 0.6;
  for (const [ink, w] of [[INK, 3], [col, 1]] as const) {
    line(c, x - 2 * s, y + r, x - 4 * s, y + r + 6 * s, ink, w);
    line(c, x + 2 * s, y + r, x + 3 * s, y + r + 4 * s, ink, w);
  }
};

/** A drum on its edge, turned a little, so that both its staves and its face show. deep is how much of the staves, in px towards one side. */
export const drumOnEdge = (c: Ctx, x: number, y: number, r: number, deep: number, spin: number, skin: string): void => {
  const way = Math.sign(deep);
  const far = Math.round(Math.abs(deep));
  for (const [ink, edge] of [[INK, 1], [WOOD, 0]] as const) for (let i = far; i > 0; i--) disc(c, x + way * i, y, r + edge, ink);
  // Tacks round the far rim.
  for (let i = -2; i <= 2; i++) box(c, x + way * (Math.cos(i / 2) * r + far - 2) - 0.5, y + Math.sin(i / 2) * r - 0.5, 1, 1, mix(PAPER, WOOD, 0.2));
  drumFace(c, x, y, r, spin, skin);
};

/** The same drum lying on the tiles, without what the cat keeps over it. rx is half its width, base the tiles under it. dim is a colour to mix in by k, to set it back behind the fighters. It has no outline of its own. */
export const lyingDrum = (c: Ctx, x: number, base: number, rx: number, h: number, dim: string, k: number): void => {
  const t = (col: string): string => mix(col, dim, k);
  const ry = rx * 0.16;
  const top = base - h - ry * 0.4;
  const [wood, lit, shade, tack] = [t(WOOD), t(mix(WOOD, "#f4704c", 0.22)), t(mix(WOOD, INK, 0.3)), t(mix(PAPER, WOOD, 0.2))];
  for (let j = 0; j < h + ry; j++) {
    // Staves swell in the middle, and the foot is round.
    const w = rx * (0.94 + 0.08 * Math.sin(Math.min(1, j / h) * Math.PI)) * (j > h ? Math.sqrt(1 - ((j - h) / ry) ** 2) : 1);
    box(c, x - w, top + j, w * 2, 1, wood);
    box(c, x - w * 0.72, top + j, w * 0.5, 1, lit);
    box(c, x + w * 0.55, top + j, w * 0.45, 1, shade);
  }
  oval(c, x, top, rx * 0.97, ry, t(WORN_SKIN));
  const n = Math.max(6, Math.round(rx / 2.6));
  for (let i = 1; i < n; i++) {
    const a = (i / n) * Math.PI;
    for (const d of [ry * 0.5 + 1.5, h - 1]) box(c, x - Math.cos(a) * rx * 0.95 - 0.5, top + d + Math.sin(a) * ry * 0.9, 1, 1, tack);
  }
};

/** The cat's blanket: its cloth, the stripe woven into it, and how far its folds are shaded. The drums' red and cream only show under its turned-up corner. */
const CLOTH = { col: "#94708c", stripe: "#d6b6c4", fold: 0.28, lit: 0.22 };
/** Stuffed out round a hollow where the cat sleeps, it is this much higher than what it lies over, and the hollow this deep, as shares of rx. It is this much wider. Fallen flat it keeps this share of its height, and spreads. */
const BLANKET = { puff: 0.2, hollow: 0.1, wide: 1.08, flat: 0.38, spreads: 0.16, folds: 5 };
/** Its left corner, by the cat's tail, turned up: how much of half the bed that takes, how high it goes as a share of the bed, and how it curves. Under it are the studs along the drum's foot: their size and how far apart, as shares of rx. */
const CORNER = { wide: 0.46, high: 0.52, curve: 1.2, stud: 0.06, studsApart: 0.18 };

/**
 * The cat's bed as everybody knows it: something low and soft with a blanket over it, down to the tiles. Sizes are
 * those of the drum under it, which nobody is to guess before the last blow. sunk is how far it has fallen flat with nothing under it, 0 to 1.
 * corner turns one corner of the blanket up, a hint to smile at afterwards. It takes the size of the opening picture to read as one.
 */
export const bed = (c: Ctx, x: number, base: number, rx: number, h: number, { sunk = 0, dim = INK, k = 0, corner = false } = {}): void => {
  const [col, stripe, fold, lit] = [CLOTH.col, CLOTH.stripe, mix(CLOTH.col, INK, CLOTH.fold), mix(CLOTH.col, PAPER, CLOTH.lit)].map((ink) => mix(ink, dim, k)) as [string, string, string, string];
  const half = Math.round(rx * BLANKET.wide * (1 + BLANKET.spreads * sunk));
  const tall = (h + rx * BLANKET.puff) * (1 - (1 - BLANKET.flat) * sunk);
  /** Stripes run round it, one px wide on the roofs and three on the opening picture. */
  const band = Math.max(1, Math.round(rx / 12));
  for (let i = -half; i <= half; i++) {
    const u = i / (half + 0.5);
    const round = Math.sqrt(1 - Math.abs(u) ** 4.5) - (BLANKET.hollow * rx * Math.max(0, 1 - (u / 0.6) ** 2)) / tall;
    const wave = Math.sin(u * BLANKET.folds * Math.PI + 0.6 + sunk * 2);
    const top = Math.round(base - tall * round + (sunk > 0 ? wave * sunk : 0));
    // The hem hangs in folds, and rounds towards the eye.
    const hem = Math.round(base + rx * 0.09 * Math.sqrt(1 - u * u) + (wave * rx) / 30);
    const turned = corner ? Math.max(0, (CORNER.wide - 1 - u) / CORNER.wide) : 0;
    const edge = hem - Math.round(tall * CORNER.high * turned ** CORNER.curve);
    box(c, x + i, top, 1, hem - top, col);
    // From the shoulder down each fold has a dark side.
    const shoulder = Math.round(top + tall * 0.34);
    if (wave < -0.55 || u > 0.86) box(c, x + i, shoulder, 1, hem - shoulder, fold);
    if (u < 0.5) box(c, x + i, top, 1, Math.max(1, band - 1), lit);
    for (const up of [1.6, 3.6]) if (tall * round > (up + 1.2) * band + 1) box(c, x + i, hem - Math.round((up + 1) * band), 1, band, wave < -0.55 || u > 0.86 ? mix(stripe, fold, 0.4) : stripe);
    if (edge < hem) {
      // What it lies over is a little narrower than the blanket.
      c.clearRect(Math.round(x + i), edge, 1, hem + band - edge);
      if (i > -rx) box(c, x + i, edge, 1, hem - edge, WOOD);
      box(c, x + i, edge - band + 1, 1, band, lit);
    }
  }
  if (!corner) return;
  const stud = Math.max(1, Math.round(rx * CORNER.stud));
  for (let i = -rx + stud; i < -half * (1 - CORNER.wide) - stud * 2; i += Math.round(rx * CORNER.studsApart))
    box(c, x + i, Math.round(base + rx * 0.09 * Math.sqrt(1 - (i / rx) ** 2)) - stud * 2, stud, stud, mix(PAPER, WOOD, 0.2));
};

/**
 * The storm in anger, as on the opening picture and over the town: horns, brows, eyes, and a row of teeth.
 * (x, y) is between its eyes and k its size. look is where the pupils are, as shares of the eye from the middle.
 */
export const scowl = (c: Ctx, x: number, y: number, k: number, look: Pt, o: { bone: string; white: string; brow: string; nose: string; shut?: boolean }): void => {
  const at = (dx: number, dy: number): Pt => [x + dx * k, y + dy * k];
  for (const d of [-1, 1]) {
    poly(c, [at(d * 30, -22), at(d * 53, -50), at(d * 47, -18)], INK);
    poly(c, [at(d * 32, -23), at(d * 51, -46), at(d * 45, -20)], o.bone);
    const ex = x + d * 25 * k;
    const lids = o.shut ? 0.15 : 1;
    oval(c, ex, y, 17 * k, 11.5 * k * lids + 1, INK);
    oval(c, ex, y, 15 * k, 10 * k * lids, o.white);
    if (!o.shut) {
      const px = ex + look[0] * 9 * k;
      const py = y + look[1] * 5.4 * k;
      disc(c, px, py, 5.2 * k, RED);
      disc(c, px, py, 2.5 * k, INK);
      disc(c, px - 1.5 * k, py - 2 * k, k, "#ffffff");
    }
    poly(c, [at(d * 4, 1), at(d * 7, -10), at(d * 48, -24), at(d * 45, -12), at(d * 20, -6)], INK);
    poly(c, [at(d * 8, -5), at(d * 9, -9), at(d * 44, -21), at(d * 42, -15)], o.brow);
  }
  oval(c, x, y + 18 * k, 8 * k, 4 * k, INK);
  oval(c, x, y + 17 * k, 6 * k, 2.6 * k, o.nose);
  oval(c, x, y + 36 * k, 34 * k, 12 * k, INK);
  for (let i = -4; i <= 4; i++) {
    const top = 26 + Math.abs(i) * 0.9;
    poly(c, [at(i * 7 - 3.5, top), at(i * 7 + 3.5, top), at(i * 7, Math.abs(i) === 3 ? 40 : 33)], o.bone);
  }
};

/** A twisted cord. at gives its place from 0, the top, to 1. */
export const cord = (c: Ctx, at: (k: number) => Pt, col: string, hi: string): void => {
  const n = 26;
  let p = at(0);
  for (let i = 1; i <= n; i++) {
    const q = at(i / n);
    line(c, ...p, ...q, col, 2);
    if (i % 2) line(c, ...p, ...q, hi);
    p = q;
  }
};

/** The iron on the end of the line: an eye, a shank and two barbed arms. (x, y) is the bend, and the shank points along (ux, uy), which is one long: up, unless something pulls it. */
export const barb = (c: Ctx, x: number, y: number, col: string, hi: string, [ux, uy]: Pt = [0, -1]): void => {
  /** From the bend of an upright one to where that is on this one. */
  const at = (dx: number, dy: number): Pt => [x - dx * uy - dy * ux, y + dx * ux - dy * uy];
  /** A square dot, w px wide. */
  const dot = ([px, py]: Pt, w: number, ink: string): void => box(c, px - w / 2, py - w / 2, w, w, ink);
  disc(c, ...at(0.5, -18), 3, col);
  dot(at(0, -18), 2, hi);
  for (let i = 0; i < 14; i++) dot(at(0.5, i - 14.5), 3, col);
  for (let i = 0; i < 14; i++) dot(at(-0.5, i - 15.5), 1, hi);
  for (const d of [-1, 1]) {
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * 1.5;
      const [px, py] = at(0.5 + d * Math.sin(a) * 11, Math.cos(a) * 9 - 9);
      box(c, px - 1.5, py - 1.5, 3, 3, col);
      if (d < 0) box(c, px - 1, py - 1.5, 1, 1, hi);
    }
    poly(c, [at(0.5 + d * 7, -8), at(0.5 + d * 15, -8), at(0.5 + d * 11, -16)], col);
  }
};

/** The storm's fishing line, from (x0, y0) to the bend of the hook at (x, y). slack bows the cord out of its straight line, in px: to the right of one that hangs down. */
export const hook = (c: Ctx, x0: number, y0: number, x: number, y: number, col: string, hi: string, slack = 0): void => {
  const [dx, dy] = [x - x0, y - SHANK_PX - y0];
  const bow = slack / Math.max(1, Math.hypot(dx, dy));
  cord(c, (k) => [x0 + dx * k + Math.sin(k * Math.PI) * dy * bow, y0 + dy * k - Math.sin(k * Math.PI) * dx * bow], col, hi);
  barb(c, x, y, col, hi);
};

/** Anything on the line that is in front of the clouds: pale with a dark edge, so it shows. draw is called for the edge first. */
export const inFront = (draw: (dx: number, dy: number, col: string, hi: string) => void, { edge, col, hi } = FRONT_LINE): void => {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) draw(dx, dy, edge, edge);
  draw(0, 0, col, hi);
};

/** The same line in front of play. */
export const frontHook = (c: Ctx, x0: number, y0: number, x: number, y: number, slack = 0): void =>
  inFront((dx, dy, col, hi) => hook(c, x0 + dx, y0 + dy, x + dx, y + dy, col, hi, slack));

/** Something round that turned out to be the wrong thing, big and plain enough to be named at a glance. Hung by its top at (x, y). The Kettle draws itself. */
export const drawFind = (c: Ctx, what: Exclude<Find, "kettle">, x: number, y: number, col: string, hi: string): void => {
  const lo = mix(col, INK, 0.4);
  if (what === "hat") {
    // A wide sedge hat, with the strings it is tied on by.
    for (const d of [-1, 1]) {
      line(c, x + d * 13, y + 20, x + d * 8, y + 29, lo);
      line(c, x + d * 8, y + 29, x + d * 1, y + 33, lo);
    }
    oval(c, x, y + 20, 26, 4, lo);
    poly(c, [[x - 2, y], [x + 2, y], [x + 10, y + 7], [x + 26, y + 19], [x + 22, y + 22], [x - 22, y + 22], [x - 26, y + 19], [x - 10, y + 7]], col);
    for (const k of [-16, -8, 0, 8, 16]) line(c, x + k * 0.12, y + 2, x + k, y + 20, hi);
    for (const [j, w] of [[7, 9], [14, 18]] as const) box(c, x - w, y + j, w * 2, 1, lo);
  } else if (what === "tub") {
    // A wash tub on a rope through its two ears, with suds over the brim.
    for (const d of [-1, 1]) {
      line(c, x, y, x + d * 20, y + 9, lo, 2);
      box(c, x + d * 21 - 3, y + 5, 6, 12, col);
      box(c, x + d * 21 - 1, y + 8, 2, 2, INK);
    }
    poly(c, [[x - 24, y + 15], [x + 24, y + 15], [x + 20, y + 37], [x - 20, y + 37]], col);
    oval(c, x, y + 37, 20, 3, col);
    oval(c, x, y + 15, 24, 4, lo);
    for (const k of [-15, -8, 0, 8, 15]) line(c, x + k, y + 19, x + k * 0.85, y + 38, lo);
    for (const [j, w] of [[22, 22.5], [32, 20.5]] as const) box(c, x - w, y + j, w * 2, 2, hi);
    for (const [dx, dy, q] of [[-13, 13, 4], [-6, 11, 5], [3, 12, 4], [10, 11, 5], [16, 14, 3]] as const) disc(c, x + dx, y + dy, q, "#ffffff");
    for (const [dx, dy] of [[-5, 10], [11, 10]] as const) disc(c, x + dx, y + dy, 1.5, "#bfe3e6");
  } else if (what === "bucket") {
    // A small pail, full to the brim, on its bow.
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI + (i / 16) * Math.PI;
      box(c, x + Math.cos(a) * 9 - 1, y + 13 + Math.sin(a) * 13, 2, 2, lo);
    }
    poly(c, [[x - 11, y + 13], [x + 11, y + 13], [x + 8, y + 32], [x - 8, y + 32]], col);
    box(c, x - 6, y + 15, 3, 16, hi);
    oval(c, x, y + 13, 11, 3, lo);
    oval(c, x, y + 13, 9, 2, WATER);
    for (const [j, w] of [[18, 10], [28, 8.5]] as const) box(c, x - w, y + j, w * 2, 1, lo);
    box(c, x + 8, y + 17, 1, 4, WATER);
  } else if (what === "wheel") {
    // Off a cart: an iron tyre, a wooden rim, eight spokes and a hub.
    const y0 = y + 24;
    const ring = (r: number, w: number, ink: string): void => {
      for (let i = 0; i < 72; i++) disc(c, x + Math.cos((i / 72) * Math.PI * 2) * r, y0 + Math.sin((i / 72) * Math.PI * 2) * r, w, ink);
    };
    for (let i = 0; i < 8; i++) {
      const [dx, dy] = [Math.cos(i * 0.785 + 0.2), Math.sin(i * 0.785 + 0.2)];
      line(c, x + dx * 4, y0 + dy * 4, x + dx * 18, y0 + dy * 18, i % 2 ? hi : col, 2);
    }
    ring(19, 2.6, col);
    ring(22, 1, lo);
    ring(18, 0.5, hi);
    disc(c, x, y0, 5.5, col);
    disc(c, x, y0, 4, hi);
    disc(c, x, y0, 2, INK);
  } else {
    // An old umbrella, open and out of shape, with a hole in it.
    line(c, x, y + 4, x, y + 44, lo, 2);
    line(c, x, y + 44, x + 5, y + 44, lo, 2);
    line(c, x + 5, y + 44, x + 5, y + 41, lo, 2);
    const rib = (k: number): Pt => [x + k * 27, y + 25 - Math.abs(k) * 3 + (k > 0.6 ? 3 : 0)];
    const folds = [-1, -0.6, -0.2, 0.2, 0.6, 1];
    for (const [i, k] of folds.slice(1).entries()) {
      const from = folds[i]!;
      const [l, r] = [rib(from), rib(k)];
      const over = (q: number): Pt => [x + q * 19, y + 4 + q * q * 9];
      poly(c, [[x, y], over(from), l, [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 - 4], r, over(k)], i % 2 ? hi : col);
    }
    poly(c, [[x + 9, y + 11], [x + 15, y + 13], [x + 12, y + 19]], INK);
    box(c, x - 1, y - 3, 2, 5, lo);
  }
};
