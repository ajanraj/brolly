import { enemyMiddle, type Enemy } from "../sim/enemies";
import type { Shot } from "../sim/game";
import { clamp } from "../sim/types";
import { TUNING as T } from "../tuning";
import { actor, box, CX, CY, DANGER, DANGER_LO, disc, INK, kept, line, mix, oval, PAPER, poly, RED, RED_HI, RED_LO, stamp, WATER, type Ctx, type Pt } from "./gfx";
import { hoop } from "./storm";
import { HOOP_PLACE, place8 } from "./story";

// ------------------------------------------------------------------ Umbrella

export interface UmbrellaInk {
  paper: string;
  rib: string;
  shine: string;
  ring: string;
}
/** How far a spent umbrella fades towards wet grey, 0 to 1. Its ring fades less, to stay a ring. */
const SPENT_MIX = 0.55;
const SPENT_RING_MIX = 0.45;
const WET_GREY = "#5b6f86";
/** The umbrella says whether a lunge is ready: red, drained once it is spent, white as it comes back. */
export const UMBRELLA = {
  ready: { paper: RED, rib: RED_LO, shine: RED_HI, ring: PAPER },
  spent: { paper: mix(RED, WET_GREY, SPENT_MIX), rib: mix(RED_LO, WET_GREY, SPENT_MIX), shine: mix(RED_HI, WET_GREY, SPENT_MIX), ring: mix(PAPER, WET_GREY, SPENT_RING_MIX) },
  earned: { paper: "#ffffff", rib: "#ffffff", shine: "#ffffff", ring: "#ffffff" },
} satisfies Record<string, UmbrellaInk>;

/**
 * An oil-paper umbrella. `open` runs from 0 (furled, a point) to 1 (a dome), and
 * one outline covers everything between, so it can stop and turn back anywhere.
 * `snap` widens the canopy, in px a side.
 */
const umbrella = (c: Ctx, hx: number, hy: number, angle: number, open: number, spin: number, ink: UmbrellaInk, snap: number): void => {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const half = 2.6 + 14.4 * open + snap;
  const tip = 23 - 6.5 * open;
  const rim = 6 + 1.5 * open;
  const at = (along: number, across: number): Pt => [hx + ux * along - uy * across, hy + uy * along + ux * across];
  const top = (k: number): number => tip - (tip - rim) * Math.abs(k) ** (1 + open * 1.1);

  const [ax, ay] = at(-5, 0);
  const [bx, by] = at(tip + 2, 0);
  line(c, ax, ay, bx, by, "#c99a5b", 1);

  const outer: Pt[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const k = (i / steps) * 2 - 1;
    outer.push(at(top(k), k * half));
  }
  const inner: Pt[] = [];
  for (let i = steps; i >= 0; i--) {
    const k = (i / steps) * 2 - 1;
    inner.push(at(rim + Math.abs(Math.sin(k * Math.PI * 2)) * 2.4 * open - 0.4, k * half));
  }
  poly(c, [...outer, ...inner], ink.paper);

  if (open > 0.35) {
    // The pale ring that gives this kind its name, "snake eye".
    const ring: Pt[] = [];
    for (let i = 0; i <= steps; i++) {
      const k = ((i / steps) * 2 - 1) * 0.72;
      ring.push(at(top(k) - 1.2, k * half));
    }
    for (let i = steps; i >= 0; i--) {
      const k = ((i / steps) * 2 - 1) * 0.72;
      ring.push(at(top(k) - 4.2, k * half));
    }
    poly(c, ring, ink.ring);
    // Ribs slide across the dome when it spins.
    for (const rib of [0, 1, 2, 3]) {
      const k = Math.sin((((rib + spin) % 4) / 4 - 0.5) * Math.PI * 0.94 + 0.35) * 0.9;
      const [sx, sy] = at(tip - 0.5, 0);
      const [ex, ey] = at(rim + 1, k * half);
      line(c, sx, sy, ex, ey, ink.rib);
    }
  } else {
    const [sx, sy] = at(tip - 3, 0);
    const [ex, ey] = at(rim + 1, -half * 0.4);
    line(c, sx, sy, ex, ey, ink.shine);
    const [rx, ry] = at(rim + 5, 0);
    box(c, rx - 1, ry - 1, 2, 2, ink.ring);
  }
};

/** Even a wholly drained umbrella keeps this much of its own colour. */
const DRAINED_MIX = 0.85;
/** The umbrella blown inside out and torn from the cat's paws. x, y is its middle, angle where it points. drained runs from 0, red, to 1, wet grey. */
export const drawLostUmbrella = (c: Ctx, x: number, y: number, angle: number, drained = 0): void => {
  const ink = (col: string): string => mix(col, WET_GREY, drained * DRAINED_MIX);
  actor(c, x, y, (s) => {
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const at = (along: number, across: number): Pt => [CX + ux * along - uy * across, CY + uy * along + ux * across];
    line(s, ...at(-17, 0), ...at(5, 0), ink("#c99a5b"));
    // The rim is now the far end: a cup of torn paper with bare ribs sticking out of it.
    const cup = (k: number): number => 1 + 12 * Math.abs(k) ** 1.5;
    const ks = Array.from({ length: 13 }, (_, i) => (i / 12) * 2 - 1);
    const outer = ks.map((k, i): Pt => at(cup(k) + 6 - (i % 3 === 1 ? 4 : 0), k * 15));
    const inner = ks.map((k): Pt => at(cup(k) - 2, k * 13)).reverse();
    poly(s, [...outer, ...inner], ink(RED));
    poly(s, [...ks.map((k): Pt => at(cup(k * 0.7) + 3, k * 10.5)), ...ks.map((k): Pt => at(cup(k * 0.7), k * 10)).reverse()], ink(PAPER));
    for (const k of [-1, -0.55, 0.1, 0.62, 1]) line(s, ...at(cup(k) - 1, k * 13), ...at(cup(k) + 10, k * 16.5), ink(RED_LO));
  });
};

// ------------------------------------------------------------------ Cat

const HEAD = [
  ".k........w.",
  "kkk......www",
  "kpkk....wwpw",
  "kkkkwwwwwwww",
  "kkkwwwwwwoow",
  "kkwwwwwwwooo",
  "wwwwwwwwwwww",
  "wwwwwwwwwwww",
  "wwwwwwwnwwww",
  ".wwwwwwwwww.",
  "..wwwwwwww..",
];
/** The same head with its ears pressed out sideways. */
const HEAD_EARS_DOWN = ["............", "............", "kk........ww", "kpkkwwwwwwpw", ...HEAD.slice(4)];
/** Left and right eye, from this row of the head down. "." leaves the fur as it is. */
const EYE_ROW = 5;
const EYES: Record<Face, [string, string][]> = {
  open: [["..", ".."], ["ee", "ee"], ["ee", "ee"]],
  shut: [["..", ".."], ["..", ".."], ["ee", "ee"]],
  glad: [["..", ".."], ["ee", "ee"], ["..", ".."]],
  hurt: [["e.", ".e"], [".e", "e."], ["e.", ".e"]],
};
export type Face = "open" | "shut" | "glad" | "hurt";
type CatInk = Record<"w" | "k" | "o" | "p" | "n" | "e", string>;
const CAT: CatInk = { w: "#fdf6e6", k: "#2b2a38", o: "#e08a3c", p: "#e8a39a", n: "#d9766b", e: INK };
/** A lost heart, in the heart row. */
const DROWNED: CatInk = { w: "#33506e", k: "#263f5c", o: "#2b4664", p: "#2b4664", n: "#1a2c45", e: "#16253b" };
/** How far a beaten cat's colours run towards the lost heart's, 0 to 1. */
const SOAKED_MIX = 0.35;
const soak = (key: keyof CatInk): string => mix(CAT[key], DROWNED[key], SOAKED_MIX);
const SOAKED: CatInk = { w: soak("w"), k: soak("k"), o: soak("o"), p: soak("p"), n: soak("n"), e: soak("e") };
/** How far a hit throws the head back, in px. */
const RECOIL_PX = 4;

export interface CatPose {
  face: 1 | -1;
  look: Face;
  /** Stride position in radians. */
  stride: number;
  running: boolean;
  airborne: boolean;
  /** Rotation of the body in pixels of sideways shift at the head. */
  lean: number;
  angle: number;
  open: number;
  /** Points of the tail, relative to the feet. */
  tail: readonly Pt[];
  /** 0 to 1 breathing. */
  breath: number;
  /** Stretched out on the roof: curled up in the sun, or beaten. */
  lying: "asleep" | "beaten" | null;
  /** The way a hit is throwing the cat: 1 right, -1 left, 0 when it is not. */
  recoil: 1 | -1 | 0;
  /** Null once the umbrella has been lost. */
  umbrella: UmbrellaInk | null;
  /** Turns of the open umbrella, for the Pinwheel charm. */
  spin: number;
  /** Extra width of the canopy in px a side, as a swoop becomes ready. */
  snap: number;
}

export const drawCat = (c: Ctx, x: number, y: number, q: CatPose, o: { sx: number; sy: number; solid: string | null; alpha: number }): void => {
  actor(
    c,
    x,
    y,
    (s) => {
      const f = q.face;
      const at = (dx: number, dy: number): Pt => [CX + dx * f, CY + dy];
      if (q.lying === "beaten") {
        // Flat out: legs and tail where they fell, ears down, wet through.
        line(s, ...at(-10, -4), ...at(-19, -2), SOAKED.w, 2);
        line(s, ...at(-19, -2), ...at(-23, -3), SOAKED.k, 2);
        for (const dx of [-8, 11, 15]) box(s, at(dx, 0)[0] - 2, CY - 3, 5, 3, SOAKED.w);
        oval(s, CX - 2 * f, CY - 4, 12, 4.5, SOAKED.w);
        oval(s, CX - 6 * f, CY - 6, 5, 2.6, SOAKED.o);
        stamp(s, faceRows("hurt", HEAD_EARS_DOWN), CX + (f > 0 ? 3 : -15), CY - 12, SOAKED, f < 0);
        return;
      }
      if (q.lying === "asleep") {
        oval(s, CX, CY - 5, 13, 6, CAT.w);
        oval(s, CX - 5 * f, CY - 7, 5, 4, CAT.o);
        oval(s, CX - 11 * f, CY - 3, 4, 3, CAT.k);
        const bob = Math.round(q.breath);
        stamp(s, faceRows("shut"), CX + (f > 0 ? 1 : -13), CY - 13 + bob, CAT, f < 0);
        return;
      }
      q.tail.forEach(([tx, ty], i) => {
        const next = q.tail[i + 1];
        if (next) line(s, CX + tx, CY + ty, CX + next[0], CY + next[1], i > q.tail.length - 3 ? CAT.k : CAT.w, 2);
      });
      const behind = q.angle > 0.4 || q.angle < -Math.PI - 0.4 || q.open < 0.35;
      // Thrown back, the paws and the umbrella are left reaching for whatever hit it.
      const hand: Pt = q.recoil ? [CX - 6 * q.recoil, CY - 9] : at(5 + q.lean * 0.4, -7);
      const hold = (): void => {
        if (q.umbrella) umbrella(s, hand[0], hand[1], q.angle, q.open, q.spin, q.umbrella, q.snap);
      };
      if (behind) hold();
      // Legs
      const swing = q.running ? Math.sin(q.stride) * 4 : 0;
      const lift = q.running ? Math.max(0, Math.cos(q.stride)) * 2 : 0;
      if (q.recoil) {
        for (const [dx, dy] of [[-9, -5], [-7, -1]] as const) line(s, CX - 2 * q.recoil, CY - 4, CX + dx * q.recoil, CY + dy, CAT.w, 3);
      } else if (q.airborne) {
        const [ax, ay] = at(-4, -3);
        const [bx, by] = at(2, -2);
        box(s, ax - 1, ay, 3, 3, CAT.w);
        box(s, bx - 1, by - 1, 3, 3, CAT.w);
      } else {
        const [ax, ay] = at(-2 + swing, -3 - lift);
        const [bx, by] = at(2 - swing, -3 - (q.running ? 2 - lift : 0));
        box(s, ax - 1, ay, 3, 3, CAT.w);
        box(s, bx - 1, by, 3, 3, "#e6dcc8");
      }
      // Body, with a calico patch, then the red collar.
      const mid = q.lean * 0.4 * f;
      oval(s, CX + mid, CY - 6, 5.5, 4.6 + q.breath * 0.3, CAT.w);
      oval(s, CX + mid - 2.5 * f, CY - 6.5, 2.8, 2.6, CAT.o);
      const headX = CX + (q.recoil ? q.recoil * RECOIL_PX : q.lean * f) - 6;
      const headY = CY - 20 + Math.round(q.breath * 0.7 + (q.running ? Math.abs(Math.cos(q.stride)) : 0));
      box(s, headX + 2, headY + 10, 8, 2, RED);
      stamp(s, faceRows(q.look), headX, headY, CAT, f < 0);
      if (!behind) hold();
      disc(s, hand[0], hand[1], 1.6, CAT.w);
    },
    o,
  );
};

const faceRows = (look: Face, head = HEAD): string[] =>
  head.map((row, j) => {
    const eyes = EYES[look][j - EYE_ROW];
    if (!eyes) return row;
    const put = (at: number, e: string): string => [...e].map((ch, i) => (ch === "." ? row[at + i]! : ch)).join("");
    return row.slice(0, 4) + put(4, eyes[0]) + row.slice(6, 9) + put(9, eyes[1]) + row.slice(11);
  });

/** The cat's face on its own, for the heart row. A lost heart is a soaked, sleeping face. */
export const drawFace = (c: Ctx, x: number, y: number, lost: boolean): void => {
  const face = kept(lost ? "lost heart" : "heart", HEAD[0]!.length + 2, HEAD.length + 2, (s) => {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
      stamp(s, HEAD, 1 + dx, 1 + dy, { w: INK, k: INK, o: INK, p: INK, n: INK, e: INK });
    stamp(s, faceRows(lost ? "shut" : "open"), 1, 1, lost ? DROWNED : CAT);
  });
  c.drawImage(face, x - 1, y - 1);
};

// ------------------------------------------------------------------ Storm

const CLOUD = "#dbe8e4";
const CLOUD_LO = "#8fb0ba";
const TIN = "#c6d2d2";
/** A lost umbrella's paper, its folds and its one leg. */
export const KASA = { paper: "#7a6aa6", fold: "#4d4179", leg: "#e8c9a0" };
/** The iron of the lid, and the crab under it. */
const LID_IRON = "#363f50";
const CRAB_SKIN = "#b8654f";

const eye = (c: Ctx, x: number, y: number, dizzy: boolean): void => {
  if (dizzy) {
    line(c, x - 1, y - 1, x + 1, y + 1, INK);
    line(c, x + 1, y - 1, x - 1, y + 1, INK);
  } else box(c, x - 1, y - 1, 2, 3, INK);
};

export interface EnemyLook {
  x: number;
  y: number;
  t: number;
  solid: string | null;
  /** A big enemy giving way under a blow: pressed down a little, with a white edge. */
  dented?: boolean;
  squash: boolean;
  alpha?: number;
  /** Without the lid, once it has come off. */
  bare?: boolean;
  /** The Kettle before anybody shows in it: only an old kettle. */
  empty?: boolean;
  /** What the Thunderhead cannot help looking at while it only drifts. */
  gazeX?: number;
  /** How far its drums tremble, in px. */
  tremor?: number;
}

/** Ovals that make up a body: middle and half size, in px from the body's own middle or feet. */
type Lobe = readonly [dx: number, dy: number, rx: number, ry: number];
/**
 * A swollen enemy is a body of its own: about twice as wide as the ordinary one and sagging, with
 * the same small face. The first hit lets this much of it out. How far each one reaches while it
 * attacks is written down in lesson.ts, YELLOW_REACH.
 */
const SWOLLEN_LOBES = {
  drip: [[0, -9, 15, 9.5], [-1, -17, 10.5, 9]],
  puff: [[-16, 2, 9, 8], [16, 2, 9, 8], [-8, -7, 11, 10], [8, -6, 12, 10], [0, 5, 15, 13], [-10, 9, 8, 7], [10, 9, 8, 7]],
  zap: [[0, 1, 14, 11], [0, 7, 11, 9]],
} satisfies Partial<Record<Enemy["kind"], readonly Lobe[]>>;
const BURST_SIZE = 0.74;
const LADEN = { body: "#b5ced6", rim: "#54798f", glint: "#ffffff" };
/** The body stands clear of its darker rim by this much, more below than above. */
const RIM_PX = 2.2;
/** It wobbles slowly, and drips. */
const WOBBLE = { size: 0.045, perS: 5 };
const LEAK = { drops: 3, fallPx: 20, perS: 1.1 };
const swellOf = (e: Enemy): number => (e.hp >= T.swollenHp ? 1 : BURST_SIZE);

/** A heavy round body: a thicker outline, a dark rim all round and a glint on top, so it reads as full. */
const laden = (s: Ctx, x: number, y: number, lobes: readonly Lobe[], k: number, body: string, rim: string): void => {
  for (const [dx, dy, rx, ry] of lobes) oval(s, x + dx * k, y + dy * k, rx * k + 1, ry * k + 1, INK);
  for (const [dx, dy, rx, ry] of lobes) oval(s, x + dx * k, y + dy * k, rx * k, ry * k, rim);
  for (const [dx, dy, rx, ry] of lobes) oval(s, x + dx * k, y + dy * k - 1, rx * k - RIM_PX, ry * k - RIM_PX, body);
};

/** Water running off a swollen enemy. x, y is the underside of the body. */
const leak = (c: Ctx, e: Enemy, x: number, y: number, halfW: number, t: number): void => {
  for (let i = 0; i < LEAK.drops; i++) {
    const k = (t * LEAK.perS + i / LEAK.drops + e.seed) % 1;
    const dx = ((i + 0.5) / LEAK.drops - 0.5) * 2 * halfW;
    box(c, x + dx - 1, y + k * k * LEAK.fallPx - 1, 3, 5, INK);
    box(c, x + dx, y + k * k * LEAK.fallPx, 1, 3, WATER);
  }
};

export const drawEnemy = (c: Ctx, e: Enemy, o: EnemyLook): void => {
  const f = e.face;
  const wind = e.state === "windup" ? Math.min(1, e.age / Math.max(0.01, e.span)) : 0;
  // Everything that is about to hurt, or hurts, is yellow. Nothing else is.
  const angry = e.state === "windup" || (e.state === "strike" && e.kind !== "boss");
  const body = angry ? DANGER : e.swollen ? LADEN.body : CLOUD;
  const shade = angry ? DANGER_LO : e.swollen ? LADEN.rim : CLOUD_LO;
  const k = swellOf(e);
  const dizzy = e.state === "stunned";
  const shiver = e.state === "windup" ? Math.sin(o.t * 70) * wind * 1.3 : 0;
  const wobble = e.swollen && o.squash ? Math.sin(o.t * WOBBLE.perS + e.seed * 9) * WOBBLE.size : 0;
  const size = 1 + wobble;
  // Flyers are placed by their middle but scaled from their feet, 9 px below it.
  const flyerY = o.y + 9;
  const { solid, alpha } = o;

  if (e.kind === "drip") {
    let sx = size;
    let sy = 2 - size;
    if (o.squash) {
      if (e.state === "windup") [sx, sy] = [1 + wind * 0.28, 1 - wind * 0.3];
      else if (!e.grounded) [sx, sy] = [0.86, 1.18];
    }
    actor(
      c,
      o.x + shiver,
      o.y,
      (s) => {
        if (e.swollen) {
          // Too full to stand up straight: the tip flops over, and the feet are pushed apart.
          const flop = Math.sin(o.t * WOBBLE.perS + e.seed * 9 - 1) * 1.5;
          const tip = (grow: number): Pt[] => [[CX - (7 + grow) * k, CY - 20 * k], [CX - f * (5 + flop) * k, CY - 31 * k - grow], [CX - f * (12 + flop) * k - f * grow, CY - 28 * k], [CX - f * (3 + flop * 0.5) * k, CY - 25 * k], [CX + (7 + grow) * k, CY - 20 * k]];
          poly(s, tip(1), INK);
          for (const d of [-1, 1]) box(s, CX + d * 8 * k - 3, CY - 2, 6, 2, INK);
          laden(s, CX, CY, SWOLLEN_LOBES.drip, k, body, shade);
          poly(s, tip(0), body);
          oval(s, CX - 4 * f * k, CY - 21 * k, 3 * k, 2 * k, LADEN.glint);
          for (const dx of [2, 7]) eye(s, CX + dx * f * k, CY - 15 * k, dizzy);
          if (!dizzy) for (const [x0, y0, x1] of [[0, -20, 3], [9, -20, 6]] as const) line(s, CX + x0 * f * k, CY + y0 * k - 0.5, CX + x1 * f * k, CY + y0 * k + 1.5, INK);
          return;
        }
        const wob = e.grounded ? Math.sin(o.t * 9 + e.seed * 9) * 0.8 : 0;
        poly(s, [[CX - 5, CY - 12], [CX - f * 3 + wob, CY - 21], [CX + 5, CY - 12]], body);
        oval(s, CX, CY - 8, 8.5, 7.5, body);
        oval(s, CX - 3 * f, CY - 5, 5, 3.5, shade);
        oval(s, CX - 1 * f, CY - 7, 5.5, 4, body);
        const step = Math.abs(e.vx) > 5 ? Math.sin(o.t * 14) * 2 : 0;
        box(s, CX - 5 + step, CY - 2, 4, 2, INK);
        box(s, CX + 2 - step, CY - 2, 4, 2, INK);
        eye(s, CX + 2 * f, CY - 9, dizzy);
        eye(s, CX + 6 * f, CY - 9, dizzy);
        if (!dizzy) {
          line(s, CX + 0 * f, CY - 13, CX + 2 * f, CY - 12, INK);
          line(s, CX + 7 * f, CY - 13, CX + 5 * f, CY - 12, INK);
        }
      },
      { sx, sy, solid, alpha },
    );
  } else if (e.kind === "swift") {
    const angle = e.state === "windup" ? Math.atan2(e.aimY - o.y, e.aimX - o.x) : Math.atan2(e.vy, e.vx || f);
    const dive = e.state === "strike" || e.state === "windup";
    actor(
      c,
      o.x + shiver,
      flyerY,
      (s) => {
        const y = CY - 9;
        const a = dive ? angle : f > 0 ? 0 : Math.PI;
        // Flying left it is mirrored, not turned over, so its red throat stays below.
        const over = Math.cos(a) < 0 ? -1 : 1;
        const at = (along: number, across: number): Pt => [CX + Math.cos(a) * along - Math.sin(a) * across * over, y + Math.sin(a) * along + Math.cos(a) * across * over];
        // A swollen one is all belly, on wings that hardly carry it.
        const fat = e.swollen ? 2.3 * k : 1;
        // Folded back for the dive, beating otherwise.
        const beat = dive ? 0.25 : Math.sin(o.t * 16 + e.seed * 9);
        const wing = (d: number, ink: string): void => {
          const lift = (dive ? d * 9 : beat * 9 + d * 2) + (e.swollen ? d * 5 * k : 0);
          poly(s, [at(5, d), at(-2, lift * 0.7 + d), at(-15, lift + (dive ? 0 : d)), at(-5, d * 2)], ink);
        };
        wing(-1, shade);
        if (!e.swollen) wing(1, body);
        poly(s, [at(-8, 0), at(-17, -5), at(-13, 0), at(-17, 5)], INK);
        const belly = (grow: number): Pt[] => [at(15 + grow, 0), at(9, -2.6 * fat - grow), at(1, -3.4 * fat - grow), at(-9 - grow, -1.4 * fat), at(-10 - grow, 1.6 * fat), at(-2, 4.6 * fat + grow), at(6, 4 * fat + grow)];
        if (e.swollen) {
          poly(s, belly(1), INK);
          poly(s, belly(0), shade);
          poly(s, belly(-RIM_PX), body);
          oval(s, ...at(1, -5.5 * k), 3.5, 1.5, LADEN.glint);
          // The near wing is a stub across its side.
          const flap = dive ? 1 : beat * 5;
          poly(s, [at(1, 0), at(-7, flap - 2.5), at(-15, flap + 2), at(-6, 4)], INK);
          poly(s, [at(-1, 0.5), at(-7, flap - 1), at(-13, flap + 1.5), at(-6, 3)], shade);
        } else poly(s, [at(12, 0), at(4, -4), at(-9, -2), at(-9, 2), at(4, 4)], body);
        const low = e.swollen ? 3 * k : 0;
        poly(s, [at(5 + low, 3 + low), at(1 + low, 4 + low), at(-6 + low, 2 + low), at(1 + low, 1 + low)], dizzy ? shade : RED);
        const [ex, ey] = at(6 + low, -1);
        eye(s, ex, ey, dizzy);
      },
      { sx: size, sy: size, solid, alpha },
    );
  } else if (e.kind === "kettle") drawKettle(c, e, o, wind, shiver, angry);
  else if (e.kind === "puff" || e.kind === "gust") {
    const swell = size * (o.squash ? 1 + wind * (e.swollen ? 0.14 : 0.28) : 1);
    actor(
      c,
      o.x + shiver,
      flyerY,
      (s) => {
        const y = CY - 9;
        if (e.swollen) {
          laden(s, CX, y, SWOLLEN_LOBES.puff, k, body, shade);
          oval(s, CX - 8 * k, y - 11 * k, 5 * k, 2 * k, LADEN.glint);
        } else for (const [dx, dy, r] of [[-9, 2, 6], [9, 2, 6], [-4, -4, 7], [5, -3, 7], [0, 3, 8]] as const) disc(s, CX + dx, y + dy, r, body);
        // The shelled kind wears a topknot of wind, so it reads as different at a glance.
        if (e.kind === "gust") {
          poly(s, [[CX - 6, y - 8], [CX - f * 2, y - 21], [CX + f * 7, y - 18], [CX + f * 2, y - 15], [CX + 6, y - 8]], body);
          disc(s, CX + 0.5, y - 9, 2.5, RED);
        }
        if (!e.swollen) for (const [dx, dy, r] of [[-8, 5, 3], [1, 8, 3], [9, 5, 3]] as const) disc(s, CX + dx, y + dy, r, shade);
        eye(s, CX + 1 * f, y - 2, dizzy);
        eye(s, CX + 7 * f, y - 2, dizzy);
        // The mouth opens around a growing ball of hail.
        const m = e.state === "windup" ? 1.5 + wind * 3 : 1.2;
        disc(s, CX + 4 * f, y + 4, m + 1, INK);
        if (e.state === "windup") disc(s, CX + 4 * f, y + 4, m, "#fff6d8");
      },
      { sx: swell, sy: swell, solid, alpha },
    );
  } else if (e.kind === "crab") {
    const low = e.state === "windup" && o.squash ? 1 - wind * 0.18 : 1;
    actor(
      c,
      o.x + shiver,
      o.y,
      (s) => {
        const skin = angry ? DANGER_LO : "#5c8794";
        const step = Math.sin(o.t * (e.state === "strike" ? 40 : 11)) * (Math.abs(e.vx) > 4 ? 2 : 0);
        for (const dx of [-9, -4, 4, 9]) line(s, CX + dx * 0.8, CY - 5, CX + dx + (dx % 2 ? step : -step), CY - 1, skin, 2);
        oval(s, CX, CY - 8, 12, 6, skin);
        // An upturned bucket covers the front and leaves the back bare.
        const tin = angry ? DANGER : TIN;
        const dark = mix(tin, INK, 0.42);
        const tilt = dizzy ? 5 : 0;
        const at = (dx: number, dy: number): Pt => [CX + dx * f, CY + dy - (dizzy ? 3 : 0) + (dx > 3 ? tilt : -tilt) * 0.6];
        poly(s, [at(-5, -9), at(-3, -25), at(10, -25), at(13, -9)], tin);
        poly(s, [at(6, -10), at(6, -25), at(10, -25), at(13, -9)], mix(tin, "#ffffff", 0.55));
        for (const y of [-21, -13]) line(s, ...at(-4, y), ...at(12, y), dark);
        line(s, ...at(-7, -9), ...at(15, -9), dark, 2);
        line(s, ...at(-2, -25), ...at(9, -25), dark);
        eye(s, CX + 3 * f, CY - 5, dizzy);
        eye(s, CX + 8 * f, CY - 5, dizzy);
        disc(s, CX + 15 * f, CY - 6 - wind * 5, 3.4, skin);
        box(s, CX + 15 * f, CY - 8 - wind * 5, 2, 2, INK);
      },
      { sy: low, sx: 2 - low, solid, alpha },
    );
  } else if (e.kind === "kasa") {
    // An old umbrella with one eye, a long tongue and a single leg.
    const air = !e.grounded;
    const open = e.state === "strike" && e.vy > 0 ? 1 : e.state === "windup" ? 0.45 - wind * 0.4 : dizzy ? 0.12 : e.state === "strike" ? 0.08 : 0.5;
    const dip = e.state === "windup" && o.squash ? 1 - wind * 0.2 : 1;
    actor(
      c,
      o.x + shiver,
      o.y,
      (s) => {
        const paper = angry ? DANGER : KASA.paper;
        const fold = angry ? DANGER_LO : KASA.fold;
        const lean = dizzy ? Math.sin(o.t * 9) * 3 : 0;
        const half = 7 + open * 12;
        const rim = CY - 9 - open * 5;
        const top = CY - 34 + open * 5;
        // Leg and sandal.
        const foot = air ? CX - f * 2 : CX;
        line(s, CX, CY - 10, foot, CY - 3, KASA.leg, 2);
        box(s, foot - 4, CY - 2, 8, 2, INK);
        poly(s, [[CX + lean, top], [CX + half * 0.62 + lean, top + 8], [CX + half, rim], [CX - half, rim], [CX - half * 0.62 + lean, top + 8]], paper);
        for (const k of [-0.5, 0, 0.5]) line(s, CX + lean, top + 1, CX + half * k * 1.3, rim - 1, fold);
        // A scalloped hem, with one tear.
        for (let i = -2; i <= 2; i++) if (i !== -f) disc(s, CX + (i * half) / 2.6, rim, 2 + open, fold);
        line(s, CX + lean, top, CX + lean, top - 3, INK, 2);
        const ey = rim - 8;
        disc(s, CX + 2 * f, ey, 4.5, PAPER);
        if (dizzy) eye(s, CX + 2 * f, ey, true);
        else box(s, CX + 3 * f - 1, ey - 1, 3, 3, INK);
        if (!dizzy) poly(s, [[CX + 1 * f, rim - 2], [CX + 5 * f, rim - 2], [CX + 6 * f, rim + 5 + Math.sin(o.t * 7) * 1.5], [CX + 3 * f, rim + 3]], RED);
      },
      { sy: dip, sx: 2 - dip, solid, alpha },
    );
  } else if (e.kind === "zap") {
    actor(
      c,
      o.x + shiver,
      flyerY,
      (s) => {
        const y = CY - 9;
        // A jagged tail and a drum on its back, unlike any other outline here.
        const w = Math.sin(o.t * 8 + e.seed * 6) * 2;
        const low = y + (e.swollen ? 11 * k : 0);
        poly(s, [[CX - 5, low + 4], [CX + 5, low + 4], [CX + 1 + w, low + 10], [CX + 5 + w, low + 10], [CX - 3 + w, low + 19], [CX - 1 + w, low + 12], [CX - 5 + w, low + 12]], body);
        const horn = e.swollen ? 3 * k : 0;
        for (const d of [-1, 1]) poly(s, [[CX + d * (7 + horn), y - 4], [CX + d * (9 + horn), y - 13 - horn], [CX + d * (2 + horn), y - 6]], body);
        if (e.swollen) {
          laden(s, CX, y, SWOLLEN_LOBES.zap, k, body, shade);
          oval(s, CX - 5 * k, y - 6 * k, 4 * k, 2 * k, LADEN.glint);
        } else {
          oval(s, CX, y, 8, 7, body);
          oval(s, CX - 3 * f, y + 3, 4, 2.5, shade);
        }
        eye(s, CX + 0 * f, y - 1, dizzy);
        eye(s, CX + 5 * f, y - 1, dizzy);
        box(s, CX + 1 * f - 1, y + 3, 4, 1, INK);
      },
      { sx: size, sy: size, solid, alpha },
    );
  } else drawBoss(c, e, o, wind, shiver);
  if (e.swollen && e.hp > 0 && e.kind !== "drip") leak(c, e, o.x, o.y + 13 * k, 12 * k, o.t);
};

/** How far a big enemy has moved into its pose, 0 to 1. It gets there early, so the pose can be read. */
const POSE_SHARE = 0.25;
const posed = (wind: number): number => 1 - (1 - Math.min(1, wind / POSE_SHARE)) ** 2;
/** Top of the Kettle's body, forward before a charge and back before a lob (about 12 degrees), in px. */
const CHARGE_TIP_PX = 4;
const LOB_REAR_PX = -8.5;
const SPOUT_UP_PX = 8;
const KETTLE_TOP_PX = 40;

/** The lid lands flat, so its turn is counted back from there, in radians for each px it has still to fall. */
const LID_TUMBLE_RAD_PX = 0.06;
/** The lid and its knob. The knob is at the middle of the lid, y at the lid's own middle. */
const lidParts = (s: Ctx, x: number, y: number, iron: string): void => {
  oval(s, x, y, 13, 3.5, iron);
  disc(s, x, y - 4, 2.5, RED);
};

/** Height and width of a big enemy, and its edge, with the last blow taken into account. */
const dent = (o: EnemyLook, sy: number): { sy: number; sx: number; outline?: string } => {
  const tall = sy * (o.dented && o.squash ? 0.93 : 1);
  return { sy: tall, sx: 2 - tall, outline: o.dented ? "#ffffff" : undefined };
};

const drawKettle = (c: Ctx, e: Enemy, o: EnemyLook, wind: number, shiver: number, angry: boolean): void => {
  const f = e.face;
  const open = e.state === "stunned";
  const winding = e.state === "windup";
  const air = !e.grounded && e.state === "strike";
  const pose = winding ? posed(wind) : 0;
  const charging = winding && e.move === "charge";
  const lobbing = winding && e.move === "lob";
  // Only the leap crouches. The other moves have poses of their own.
  const crouch = e.move === "leap" ? 0.2 : 0.06;
  const sy = !o.squash ? 1 : winding ? 1 - wind * crouch : air ? 1.12 : open ? 0.92 + Math.min(0.08, e.age * 0.3) : 1;
  const tip = (charging ? CHARGE_TIP_PX : lobbing ? LOB_REAR_PX : 0) * pose;
  actor(
    c,
    o.x + shiver * 1.4,
    o.y,
    (s) => {
      const iron = angry ? DANGER : "#5a6474";
      const light = angry ? "#fff1b0" : "#8f9cab";
      const dark = angry ? DANGER_LO : LID_IRON;
      const skin = angry ? DANGER_LO : CRAB_SKIN;
      const step = Math.sin(o.t * (e.state === "strike" ? 34 : 8)) * (Math.abs(e.vx) > 4 ? 3 : 0);
      for (const [i, dx] of (o.empty ? [] : [-22, -12, 12, 22]).entries()) {
        // Before a charge each foot scrapes back along the tiles in turn.
        const scrape = charging ? -f * ((o.t * 4 + i * 0.5) % 1) * 7 : 0;
        line(s, CX + dx * 0.8, CY - 9, CX + dx + scrape + (dx % 4 ? step : -step), CY - 1, skin, 3);
      }
      if (charging)
        for (let i = 0; i < 4; i++) {
          const a = (o.t * 4 + i * 0.25) % 1;
          disc(s, CX - f * (24 + a * 16), CY - 2 - a * (3 + i * 2), 3 * (1 - a) + 0.6, PAPER);
        }
      /** A point on the body, which leans as one piece from the feet. */
      const at = (dx: number, dy: number): Pt => [CX + (dx - (dy / KETTLE_TOP_PX) * tip) * f, CY + dy];
      // Its soft back shows behind the iron.
      if (!o.empty) {
        oval(s, ...at(-15, -12), 13, 9, skin);
        oval(s, ...at(-18, -15), 5, 3, mix(skin, "#ffffff", 0.35));
      }
      const lid = open ? 7 + Math.sin(o.t * 20) : winding ? Math.abs(Math.sin(o.t * 40)) * (e.move === "steam" ? 8 : 3) * wind : 0;
      line(s, ...at(-8, -40), ...at(-5, -50), dark, 3);
      line(s, ...at(16, -40), ...at(13, -50), dark, 3);
      line(s, ...at(-5, -50), ...at(13, -50), dark, 3);
      // Spout, pointing where it means to throw. It lifts with the hail already in it before a lob.
      const up = lobbing ? SPOUT_UP_PX * pose : 0;
      poly(s, [at(18, -24), at(35, -37 - up), at(39, -33 - up), at(23, -13)], iron);
      if (lobbing) {
        const [hx, hy] = at(38, -38 - up);
        disc(s, hx, hy, 5.5, INK);
        disc(s, hx, hy, 4.2, DANGER);
        disc(s, hx - 1, hy - 1, 2, "#fff6d8");
      }
      oval(s, ...at(4, -23), 22, 17, iron);
      oval(s, ...at(10, -27), 13, 9, mix(iron, light, 0.5));
      // Hobnail pattern, as on cast tea kettles.
      for (let j = 0; j < 3; j++) {
        const [x, y] = at(4, -29 + j * 6);
        for (let i = -4; i <= 4; i++) box(s, x + i * 5 - (j % 2) * 2, y, 2, 1, j % 2 ? dark : light);
      }
      const [rim, rimY] = at(4, -10);
      box(s, rim - 19, rimY, 38, 3, dark);
      const [lidX, lidY] = at(4, -39);
      if (!o.bare) lidParts(s, lidX, lidY - lid, dark);
      if (open || winding) {
        // Steam from under the lid.
        for (let i = 0; i < 4; i++) {
          const a = (o.t * 1.6 + i * 0.25) % 1;
          disc(s, lidX - 8 + i * 5, lidY - 5 - lid - a * 14, 3 * (1 - a) + 0.6, "#ffffff");
        }
      }
      if (o.empty) return;
      for (const d of [5, 14]) eye(s, CX + d * f, CY - 6, open);
      disc(s, CX + 30 * f, CY - 9 - wind * 8, 5.5, skin);
      poly(s, [[CX + 31 * f, CY - 10 - wind * 8], [CX + 37 * f, CY - 15 - wind * 8], [CX + 35 * f, CY - 8 - wind * 8]], INK);
    },
    { ...dent(o, sy), solid: o.solid, alpha: o.alpha },
  );
};

/** Slow enough that fewer than three of the five crescents of a wind shell pass any place in a second, or they would flicker. */
const SHELL_TURN_RAD_S = 3;
/** Crescents of wind circling anything a plain lunge cannot reach. They flare when struck, but not around a big enemy: there it would be a strobe. */
export const drawShell = (c: Ctx, x: number, y: number, rx: number, ry: number, t: number, struckS: number, crown = false): void => {
  const flare = struckS < 0.25 ? 1 - struckS / 0.25 : 0;
  const n = 5;
  const wide = Math.max(3, rx * 0.13) + flare * 2;
  for (let i = 0; i < n; i++) {
    const from = t * SHELL_TURN_RAD_S + (i / n) * Math.PI * 2;
    const at = (k: number, off: number): Pt => {
      const a = from + k * 1.05;
      const grow = 1 + flare * 0.12;
      return [x + Math.cos(a) * (rx * grow + off), y + Math.sin(a) * (ry * grow + off)];
    };
    // The top falls away when the crown is open.
    if (crown && Math.sin(from + 0.5) < -0.35) continue;
    // Thin at the tail, thick towards the head.
    const blade = (extra: number): Pt[] => {
      const outer: Pt[] = [];
      const inner: Pt[] = [];
      for (let j = 0; j <= 8; j++) {
        const k = j / 8;
        const w = wide * Math.sin(k ** 1.6 * Math.PI) * 0.5 + extra;
        outer.push(at(k, w));
        inner.unshift(at(k, -w));
      }
      return [...outer, ...inner];
    };
    poly(c, blade(1.2), INK);
    poly(c, blade(0.2), flare > 0.4 || i % 2 ? "#ffffff" : "#bfe3e6");
  }
};

/** Skin and rim of a drum. Calling for help lights them white, because that hurts nobody. */
const DRUM_INK = { still: [PAPER, "#7a3b34"], danger: [DANGER, DANGER_LO], call: ["#ffffff", "#bfe3e6"] } as const;
const DRUMS = 7;
const DRUM_R = 7.5;
/** All the drums move out this far together before a ring of hail, in px. */
const RING_PUSH_PX = 8;
/** Its ring has eight places, as half its width and half its height. One of them has been empty for a while. */
const RING_PX = { x: 47, y: 36 };
const HOOP_R = 8;
/** Where a drum hangs from the middle of the storm, pushed `out` px. The seven of them skip the empty place. */
const drumAt = (i: number, out: number): Pt => place8(i < HOOP_PLACE ? i : i + 1, RING_PX.x + out, RING_PX.y + out);

const drum = (c: Ctx, x: number, y: number, r: number, ink: keyof typeof DRUM_INK, spin: number): void => {
  const [skin, rim] = DRUM_INK[ink];
  disc(c, x, y, r, rim);
  disc(c, x, y, r - 1.6, skin);
  // The three-comma drum crest.
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    disc(c, x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.36, r * 0.24, INK);
  }
};

/** Its pupils go this far, in px, towards the bed on the roof below. They are all the way over at farPx. */
const GAZE = { x: 3, y: 2.4, farPx: 70 };

const drawBoss = (c: Ctx, e: Enemy, o: EnemyLook, wind: number, shiver: number): void => {
  const f = e.face;
  const open = e.state === "stunned";
  const winding = e.state === "windup";
  const slam = e.move === "slam" && (winding || e.state === "strike");
  const sy = o.squash ? (open ? 0.86 + Math.min(0.14, e.age * 0.3) : slam && e.state === "strike" ? 1.14 : 1) : 1;
  actor(
    c,
    o.x + shiver * 1.4,
    o.y + 24,
    (s) => {
      const y = CY - 24;
      const storm = mix("#54708a", "#7f4f63", e.phase * 0.36);
      const light = slam ? DANGER : mix(storm, "#ffffff", 0.45);
      // Seven drums, lit one after another as the wind-up runs out. For a ring they all go at once.
      const ring = winding && e.move === "ring";
      const thrown = e.move === "ring" && e.state === "strike";
      const push = ring ? RING_PUSH_PX * posed(wind) : 0;
      const [hx, hy] = place8(HOOP_PLACE, RING_PX.x + push, RING_PX.y + push);
      hoop(s, CX + hx, y + hy, HOOP_R);
      for (let i = 0; i < DRUMS && !thrown; i++) {
        const lit = winding && (ring || wind * DRUMS > i);
        const [dx, dy] = drumAt(i, ring ? push : lit ? 3 : 0);
        drum(s, CX + dx, y + dy + (o.tremor ?? 0) * (i % 2 ? 1 : -1), DRUM_R, !lit ? "still" : e.move === "call" ? "call" : "danger", o.t * (winding ? 5 : 1.2) + i);
      }
      const puffs = [[-32, 6, 13], [32, 6, 13], [-21, -9, 15], [21, -9, 15], [0, -14, 17], [-14, 12, 15], [14, 12, 15], [0, 4, 24]] as const;
      for (const [dx, dy, r] of puffs) disc(s, CX + dx, y + dy + Math.sin(o.t * 2 + dx) * 1.2, r, light);
      for (const [dx, dy, r] of puffs) disc(s, CX + dx, y + dy + 2.5 + Math.sin(o.t * 2 + dx) * 1.2, r - 2, slam ? DANGER_LO : storm);
      // The face: heavy brows, bared teeth, horns.
      const fx = CX + f * 3;
      poly(s, [[CX - 15, y - 20], [CX - 23, y - 38], [CX - 7, y - 25]], PAPER);
      poly(s, [[CX + 15, y - 20], [CX + 23, y - 38], [CX + 7, y - 25]], PAPER);
      const hot = winding || e.state === "strike";
      const gaze = e.state === "roam" ? o.gazeX : undefined;
      const [lookX, lookY] = gaze === undefined ? [f * 1.5, 1] : [clamp((gaze - o.x) / GAZE.farPx, -1, 1) * GAZE.x, GAZE.y];
      for (const d of [-1, 1]) {
        if (open) {
          line(s, fx + d * 11 - 4, y - 7, fx + d * 11 + 4, y + 1, PAPER, 2);
          line(s, fx + d * 11 + 4, y - 7, fx + d * 11 - 4, y + 1, PAPER, 2);
        } else {
          oval(s, fx + d * 11, y - 3, 6, 5, PAPER);
          disc(s, fx + d * 11 + lookX, y - 3 + lookY, 2.2, hot ? RED : INK);
          poly(s, [[fx + d * 2, y - 4], [fx + d * 20, y - 13], [fx + d * 19, y - 7], [fx + d * 4, y - 1]], INK);
        }
      }
      const gape = e.state === "strike" || (winding && e.move === "hail") ? 6 : open ? 5 : 3;
      oval(s, fx, y + 12, 14, gape + 2, INK);
      for (let i = -2; i <= 2; i++) {
        box(s, fx + i * 5 - 1, y + 12 - gape - 1, 3, i % 2 ? 2 : 4, PAPER);
        box(s, fx + i * 5 - 1, y + 12 + gape - (i % 2 ? 1 : 3), 3, i % 2 ? 2 : 4, PAPER);
      }
    },
    { ...dent(o, sy), solid: o.solid, alpha: o.alpha },
  );
};

// ------------------------------------------------------------------ Beaten

/** A beaten enemy, kept by the view for a moment so the blow can be seen to land. */
export interface Felled {
  enemy: Enemy;
  /** The way the blow went. */
  dx: number;
  dy: number;
  /** Seconds since the hit stop ended, and how long the body lasts. */
  age: number;
  life: number;
}
/** Held through the hit stop, a body is stretched this much along the blow. */
const FELLED_STRETCH = 1.25;
export const FELLED_THROW_PX = 24;
/** What is left of a lost umbrella stays this long, in seconds. */
export const RESTED_S = 1.4;
const FELLED_END_SIZE = 0.3;
const FELLED_TUMBLE_RAD = 1.3;
/** The Kettle tips over instead of flying, and its lid goes up. */
const KETTLE_TIP_RAD = 0.5;
const LID_PX_S = { x: 50, y: -250, fall: 700 };

/** solid: white while held, if flashes are on. The Thunderhead is only held: stage.ts has it from there. */
export const drawFelled = (c: Ctx, b: Felled, t: number, solid: string | null, squash: boolean): void => {
  const e = b.enemy;
  const held = b.age <= 0;
  const k = Math.min(1, b.age / b.life);
  const way = Math.sign(b.dx) || e.face;
  const middle = enemyMiddle(e);
  // Always the plain colours: a beaten enemy is no danger.
  const body: Enemy = { ...e, state: "stunned", age: b.age, grounded: true };
  const place = (x: number, y: number, a: number, size: number): void => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(size, size);
    c.translate(-x, -y);
    drawEnemy(c, body, { x: e.x, y: e.y, t, solid, squash, bare: e.kind === "kettle" });
    c.restore();
  };
  if (held) {
    const a = Math.atan2(b.dy, b.dx);
    c.save();
    c.translate(e.x, middle);
    c.rotate(a);
    c.scale(FELLED_STRETCH, 1 / Math.sqrt(FELLED_STRETCH));
    c.rotate(-a);
    c.translate(-e.x, -middle);
    drawEnemy(c, body, { x: e.x, y: e.y, t, solid, squash });
    c.restore();
  } else if (e.kind === "kettle") {
    place(e.x, e.y, way * KETTLE_TIP_RAD * (1 - (1 - k) ** 3), 1 - (1 - FELLED_END_SIZE) * k ** 4);
    const y = e.y - KETTLE_TOP_PX + LID_PX_S.y * b.age + (LID_PX_S.fall * b.age ** 2) / 2;
    c.save();
    c.translate(e.x + e.face * 4 + way * LID_PX_S.x * b.age, y);
    c.rotate(way * b.age * 9);
    actor(c, 0, 0, (s) => lidParts(s, CX, CY, LID_IRON));
    c.restore();
  } else {
    const far = FELLED_THROW_PX * (1 - (1 - k) ** 3);
    c.save();
    c.translate(b.dx * far, b.dy * far);
    place(e.x, middle, way * FELLED_TUMBLE_RAD * k, 1 - (1 - FELLED_END_SIZE) * k);
    c.restore();
  }
};

/** When a rested umbrella starts to fade, and when it is gone, in seconds. */
const RESTED_FADE_S = { from: 1, to: RESTED_S };

/** A beaten lost umbrella: only an umbrella again, furled, flat on the tiles with its eye shut. y is the tiles, age in seconds. */
export const drawRested = (c: Ctx, x: number, y: number, age: number): void => {
  const alpha = 1 - clamp((age - RESTED_FADE_S.from) / (RESTED_FADE_S.to - RESTED_FADE_S.from), 0, 1);
  if (alpha <= 0) return;
  actor(
    c,
    x,
    y,
    (s) => {
      const mid = CY - 5;
      line(s, CX + 8, mid, CX + 18, mid + 2, KASA.leg, 2);
      line(s, CX - 20, mid + 2, CX - 16, mid + 2, INK, 2);
      // Rolled up tight at the tip, loose at the rim.
      poly(s, [[CX - 17, mid + 1], [CX - 4, mid - 4], [CX + 9, mid - 5], [CX + 11, mid - 1], [CX + 9, mid + 1], [CX + 11, mid + 3], [CX + 9, mid + 5], [CX - 6, mid + 5], [CX - 17, mid + 3]], KASA.paper);
      for (const d of [-2, 2, 4]) line(s, CX - 14, mid + 2, CX + 8, mid + d, KASA.fold);
      disc(s, CX + 2, mid - 0.5, 4, mix(KASA.paper, PAPER, 0.5));
      for (const [dx, dy] of [[-3, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 0]] as const) box(s, CX + 2 + dx, mid + dy, 1, 1, INK);
    },
    { alpha },
  );
};

/** How fast a crab with nowhere to live gets along, in steps, and how far each foot swings. */
const SCUTTLE = { perS: 34, px: 2.5 };
/** It ducks its eyes when the lid comes this close. */
const DUCK_PX = 14;

/** The small bare crab that lived in the kettle, on its way out sideways. lid is how far the lid still is above its back, in px. */
export const drawLidCrab = (c: Ctx, x: number, y: number, t: number, face: 1 | -1, lid: number): void => {
  const bob = Math.round(Math.abs(Math.sin(t * SCUTTLE.perS)));
  const light = mix(CRAB_SKIN, "#ffffff", 0.28);
  actor(c, x, y, (s) => {
    const top = CY - bob;
    const wave = lid > 0 ? Math.sin(t * SCUTTLE.perS * 0.7) : 0;
    for (const d of [-1, 1]) {
      for (const i of [0, 1, 2]) {
        const foot = d * (7 + i * 3) + Math.sin(t * SCUTTLE.perS + i * 2 + d) * SCUTTLE.px;
        line(s, CX + d * (4 + i), top - 4, CX + d * (7 + i * 2), top - 5 + i, CRAB_SKIN);
        line(s, CX + d * (7 + i * 2), top - 5 + i, CX + foot, CY - 1, CRAB_SKIN);
      }
      // Claws in the air for as long as it is bare. Then they hold on to its new roof.
      const claw = top - 10 + wave * d;
      line(s, CX + d * 7, top - 5, CX + d * 12, claw + 2, CRAB_SKIN, 2);
      disc(s, CX + d * 12.5, claw, 3, light);
      poly(s, [[CX + d * 11, claw - 4], [CX + d * 14, claw - 4], [CX + d * 12.5, claw]], INK);
    }
    oval(s, CX, top - 5, 8, 4, CRAB_SKIN);
    oval(s, CX - 2 * face, top - 7, 4, 1.6, light);
    const eyes = top - (lid > DUCK_PX ? 13 : 6);
    for (const d of [-3, 3]) {
      if (lid > DUCK_PX) line(s, CX + d, top - 8, CX + d, eyes, CRAB_SKIN);
      box(s, CX + d - 1, eyes - 1, 3, 3, PAPER);
      box(s, CX + d + (face > 0 ? 0 : -1), eyes, 2, 2, INK);
    }
  });
  c.save();
  c.translate(Math.round(x), Math.round(y - 11 - bob - lid));
  c.rotate(face * lid * LID_TUMBLE_RAD_PX);
  actor(c, 0, 0, (s) => lidParts(s, CX, CY, LID_IRON));
  c.restore();
};

export const drawShot = (c: Ctx, s: Shot, x: number, y: number, t: number): void => {
  if (s.blade) {
    // A crescent, edge first.
    const a = Math.atan2(s.vy, s.vx);
    const at = (r: number, k: number): Pt => [x + Math.cos(a + k) * r - Math.cos(a) * 9, y + Math.sin(a + k) * r - Math.sin(a) * 9];
    const arc = (r0: number, r1: number): Pt[] => [
      ...[-1, -0.6, -0.2, 0.2, 0.6, 1].map((k) => at(r0, k * 1.1)),
      ...[1, 0.6, 0.2, -0.2, -0.6, -1].map((k) => at(r1 + (r0 - r1) * Math.abs(k) ** 2, k * 1.1)),
    ];
    poly(c, arc(16, 6), INK);
    poly(c, arc(14.5, 8), PAPER);
    return;
  }
  if (s.mine) {
    const n = Math.hypot(s.vx, s.vy) || 1;
    for (let i = 4; i > 0; i--) disc(c, x - (s.vx / n) * i * 5, y - (s.vy / n) * i * 5, 5 - i, i % 2 ? RED_HI : PAPER);
    disc(c, x, y, 6, INK);
    disc(c, x, y, 5, RED);
    disc(c, x, y, 2.5, PAPER);
    return;
  }
  disc(c, x, y, 7, INK);
  for (let i = 0; i < 4; i++) {
    const a = t * 6 + (i * Math.PI) / 2;
    disc(c, x + Math.cos(a) * 5, y + Math.sin(a) * 5, 2, INK);
    disc(c, x + Math.cos(a) * 4.4, y + Math.sin(a) * 4.4, 1.2, DANGER);
  }
  disc(c, x, y, 5.6, DANGER);
  disc(c, x - 1, y - 1, 2.8, "#fff6d8");
};
