import type { CharmId } from "../sim/levels";
import { box, canvas, disc, dither, INK, line, mix, noise, oval, PAPER, poly, RED, RED_HI, RED_LO, wash, type Ctx, type Pt } from "./gfx";
import { charmIcon } from "./icons";
import { CALICO, inked, paintRoof, pictureTop, ridgeAt, type RoofInks } from "./poster";
import { mountain } from "./scenery";
import { WOOD } from "./storm";

/** What the last picture takes from the run that earned it. */
export interface MorningLook {
  /** Pasted on the umbrella as mending. */
  charms: readonly CharmId[];
  /** How wet the cat got. */
  coat: "sleek" | "ruffled" | "wrapped";
  /** A typhoon has had most of the paper. */
  torn: boolean;
  /** Umbrellas out to dry on the roofs, one for each feat earned so far. */
  drying: number;
}

/**
 * The last picture: the drum has gone home, the rain has stopped, and the cat sleeps in
 * its upturned umbrella. The still parts are painted once onto sheets. After that only the
 * cat's breath, its tail, the water, a swallow and the storm on its way home move.
 */
const H = 270;
const HORIZON = 168;
/** The sea is painted down to here, just behind the lowest end of the ridge. */
const SEA_END = 238;
const SUN = { y: 104, r: 66 };
const SHADE = "#dccbb0";

/** One slow breath, in seconds. The head follows the back up. */
const BREATH_S = 4.4;
const HEAD_LAG_S = 0.5;
const TAIL_SWAY_PX = 4;
/** The sheet of sea is this much wider than the view on each side, so its bands can slide. */
const SWELL_PX = 3;
const STORM_PX_S = 1.5;
/** The swallow: its pace, how far it goes before it comes round again, and where it is when the picture opens. */
const SWALLOW = { pxS: 30, lapPx: 900, startsPx: -128, y: 100, dipPx: 15 };

// ------------------------------------------------------------------ The umbrella

/** An umbrella lying open on its back. pitch tips its rim towards the viewer, tilt leans it to one side. */
interface Bowl {
  x: number;
  y: number;
  r: number;
  deep: number;
  pitch: number;
  tilt: number;
  spin: number;
}
const PANELS = 20;
/** Length of the handle inside it, px. */
const HANDLE_PX = 158;
/** A point on its paper: rho is 0 at the hub and 1 at the rim, a goes round, up is px along the handle. */
const on = (u: Bowl, rho: number, a: number, up = 0): Pt => {
  const x = Math.cos(a) * rho * u.r;
  const z = Math.sin(a) * rho * u.r;
  const y = u.deep * rho ** 1.75 + up;
  const across = x * Math.cos(u.tilt) + y * Math.sin(u.tilt);
  const tall = y * Math.cos(u.tilt) - x * Math.sin(u.tilt);
  return [u.x + across, u.y - tall * Math.cos(u.pitch) + z * Math.sin(u.pitch)];
};

/** The panels on the near side, seen from outside, or on the far side, seen from inside. */
const panels = (c: Ctx, u: Bowl, near: boolean, torn: boolean): void => {
  const paper = near ? "#efe0bd" : "#e2cda2";
  for (let i = 0; i < PANELS; i++) {
    const a = u.spin + (i / PANELS) * Math.PI * 2;
    const b = a + (Math.PI * 2) / PANELS;
    const mid = (a + b) / 2;
    if (Math.sin(mid) > 0 !== near) continue;
    const gone = torn && noise(i * 7 + 3) > 0.3;
    const lit = 0.5 + 0.5 * Math.cos(near ? mid - 2.2 : mid + 1.2);
    const red = near ? mix(RED, lit > 0.6 ? RED_HI : RED_LO, lit > 0.6 ? (lit - 0.6) * 1.6 : (0.6 - lit) * 0.8) : mix("#a82a2a", RED_LO, 0.55 * (1 - lit));
    const band = mix(paper, "#b98f76", near ? 0.32 * (1 - lit) : 0.28);
    for (const [from, to, col] of [[0.05, 0.48, red], [0.48, 0.69, band], [0.69, 1, red]] as const) {
      // A few scraps are left near the hub.
      if (gone && !(to < 0.5 && noise(i) > 0.4)) continue;
      const pts: Pt[] = [];
      for (let k = 0; k <= 4; k++) pts.push(on(u, from + ((to - from) * k) / 4, a));
      // The rim sags between two ribs.
      if (to === 1) pts.push(on(u, 0.965, mid));
      for (let k = 4; k >= 0; k--) pts.push(on(u, from + ((to - from) * k) / 4, b));
      poly(c, pts, col);
    }
  }
  const rib = torn ? "#7c5236" : near ? RED_LO : "#5f1a24";
  for (let i = 0; i < PANELS; i++) {
    const a = u.spin + (i / PANELS) * Math.PI * 2;
    if (Math.sin(a) > 0 !== near) continue;
    for (let k = 1; k < 10; k++) line(c, ...on(u, k / 10, a), ...on(u, (k + 1) / 10 + (torn && k === 9 ? 0.05 : 0), a), rib);
  }
};

/** Light along the near rim, dipping between the ribs as the paper does. */
const rimLight = (c: Ctx, u: Bowl): void => {
  const at = (i: number): Pt => {
    const a = (i / 60) * Math.PI;
    const panel = ((a - u.spin) / (Math.PI * 2)) * PANELS;
    return on(u, 1 - 0.035 * (1 - Math.abs((panel - Math.floor(panel)) * 2 - 1)), a);
  };
  for (let i = 0; i < 60; i++) line(c, ...at(i), ...at(i + 1), "#ff9d78");
};

/** Which panel each charm is pasted on, best seen first. */
const PATCHES = [4, 6, 2, 5, 3, 7, 1, 8];
/** This run's charms, pasted on as mending. With the paper gone they are tied to the ribs as tags. */
const patches = (c: Ctx, u: Bowl, charms: readonly CharmId[], torn: boolean): void => {
  const paper = mix(PAPER, "#caa27c", 0.12);
  charms.slice(0, PATCHES.length).forEach((id, n) => {
    const a = u.spin + ((PATCHES[n]! + 0.5) / PANELS) * Math.PI * 2;
    const [x, y] = on(u, torn ? 0.5 + (n % 2) * 0.2 : 0.86, a);
    const w = torn ? 6 : Math.max(4, 8 * Math.abs(Math.sin(a)));
    const lean = torn ? (n % 3) - 1 : (x - on(u, 0.7, a)[0]) * 0.35;
    poly(c, [[x - w + lean, y - 7], [x + w + lean, y - 7], [x + w - lean, y + 7], [x - w - lean, y + 7]], paper);
    if (torn) line(c, x, y - 11, x, y - 7, INK);
    charmIcon(c, id, x, y, RED_LO, w > 6 ? 0.62 : 0.45);
  });
};

const handle = (c: Ctx, u: Bowl): void => {
  const [x0, y0] = on(u, 0, 0);
  const [x1, y1] = on(u, 0, 0, HANDLE_PX);
  line(c, x0, y0, x1, y1, INK, 5);
  line(c, x0, y0, x1, y1, "#c99a5b", 3);
  line(c, x0 + 1, y0, x1 + 1, y1, "#8a5f38");
  // Bound with thread where a hand would hold it.
  for (let k = 0.72; k < 0.9; k += 0.03) box(c, x0 + (x1 - x0) * k - 2, y0 + (y1 - y0) * k, 5, 2, RED_LO);
};

// ------------------------------------------------------------------ The cat

/** Its back, as two ovals around (x, y): [dx, dy, rx, ry]. */
const BACK = [[34, -6, 45, 27], [56, 2, 26, 22]] as const;
/** Every pixel inside its back, let out by grow px, from its own corner. */
const eachOfBack = (grow: number, paint: (dx: number, dy: number) => void): void => {
  for (let dy = -34; dy < 26; dy++)
    for (let dx = -14; dx < 86; dx++) if (BACK.some(([x, y, rx, ry]) => ((dx - x) / (rx + grow)) ** 2 + ((dy - y) / (ry + grow)) ** 2 < 1)) paint(dx, dy);
};

const back = (c: Ctx, x: number, y: number, coat: MorningLook["coat"]): void => {
  const { white, black, ginger } = CALICO;
  const body = (grow: number, col: string): void => {
    for (const [dx, dy, rx, ry] of BACK) oval(c, x + dx, y + dy, rx + grow, ry + grow, col);
  };
  /** Wet fur, dried on end. */
  const tufts = (grow: number, col: string): void => {
    for (let i = 0; i < 13; i++) {
      const a = -Math.PI * 0.93 + (i / 12) * Math.PI * 0.96;
      const r = 1 + noise(i * 3) * 0.05;
      const px = x + 34 + Math.cos(a) * 44 * r;
      const py = y - 6 + Math.sin(a) * 26 * r;
      poly(c, [[px - 4 - grow, py + 3], [px + Math.cos(a) * 6 + 2 + grow, py + Math.sin(a) * 7 - grow], [px + 4 + grow, py + 3]], col);
    }
  };
  for (const [grow, col] of [[1.6, INK], [0, white]] as const) {
    if (coat === "ruffled") tufts(grow, col);
    body(grow, col);
  }
  if (coat === "wrapped") {
    towel(c, x, y);
    return;
  }
  oval(c, x + 38, y - 21, 17, 10.5, ginger);
  oval(c, x + 66, y - 8, 11, 12, black);
  eachOfBack(0, (dx, dy) => {
    if (dy > 2 + Math.sin(dx * 0.08) * 3) box(c, x + dx, y + dy, 1, 1, SHADE);
  });
  if (coat === "ruffled")
    for (let i = 0; i < 9; i++) {
      const px = x + 6 + noise(i * 5) * 60;
      const py = y - 22 + noise(i * 9) * 22;
      line(c, px, py, px + 3, py - 2, SHADE);
      line(c, px + 3, py - 2, px + 4, py + 1, SHADE);
    }
  else for (let k = -0.95; k < 0.75; k += 0.02) box(c, x + 34 + Math.sin(k) * 44, y - 6 - Math.cos(k) * 26, 2, 1, "#ffffff");
};

const STRIPE = "#2d5f94";
/** The striped cloth off the first roof's washing line, tucked right round it. */
const towel = (c: Ctx, x: number, y: number): void => {
  const wrapAt = (n: number, every: number): number => ((n % every) + every) % every;
  eachOfBack(1, (dx, dy) => {
    const fold = dx + dy * 0.55 + Math.sin(dy * 0.16) * 4;
    const dark = dy > 4 ? 0.18 : wrapAt(fold, 30) > 27 ? 0.12 : 0;
    box(c, x + dx, y + dy, 1, 1, mix(wrapAt(fold, 15) < 5 ? STRIPE : PAPER, INK, dark));
  });
  for (const [dx, dy] of [[-6, -24], [14, -31]] as const) line(c, x + dx, y + dy, x + dx + 16, y + dy + 34, mix(PAPER, INK, 0.35));
};

/** Asleep, chin on the rim, and rather pleased about it. */
const head = (c: Ctx, x: number, y: number, coat: MorningLook["coat"]): void => {
  const { white, black, ginger } = CALICO;
  if (coat === "wrapped") {
    oval(c, x + 2, y - 1, 28.5, 21.5, INK);
    oval(c, x + 2, y - 1, 27, 20, PAPER);
    for (let i = -2; i < 3; i++) line(c, x + 4 + i * 10, y - 20 + Math.abs(i) * 3, x + 6 + i * 9, y - 12, STRIPE, 3);
  } else
    for (const [d, col] of [[-1, black], [1, ginger]] as const) {
      poly(c, [[x + d * 20, y + 1], [x + d * 21, y - 21], [x + d * 4, y - 12]], INK);
      poly(c, [[x + d * 18, y - 2], [x + d * 19, y - 17], [x + d * 6, y - 11]], col);
      poly(c, [[x + d * 16.5, y - 5], [x + d * 17.5, y - 13], [x + d * 10, y - 9]], "#e8a39a");
    }
  oval(c, x, y, 23.5, 15.5, INK);
  oval(c, x, y, 22, 14, white);
  poly(c, [[x - 21, y - 3], [x - 17, y - 9], [x - 6, y - 13.5], [x - 3, y - 8], [x - 7, y - 2], [x - 19, y - 0.5]], black);
  poly(c, [[x + 21, y - 3], [x + 17, y - 9], [x + 8, y - 13], [x + 10, y - 7]], ginger);
  for (const d of [-1, 1]) shutEye(c, x + d * 9.5, y + 1, 5, 3, 2);
  poly(c, [[x - 2.5, y + 5], [x + 2.5, y + 5], [x, y + 8]], "#d9766b");
  line(c, x - 5, y + 9, x - 1, y + 10, INK);
  line(c, x + 1, y + 10, x + 5, y + 9, INK);
  for (const d of [-1, 1]) {
    line(c, x + d * 15, y + 6, x + d * 29, y + 5, INK);
    line(c, x + d * 15, y + 9, x + d * 28, y + 12, INK);
  }
};
/** A closed eye: a curve that hangs in the middle. */
const shutEye = (c: Ctx, x: number, y: number, half: number, deep: number, thick: number): void => {
  for (let i = -half; i <= half; i++) box(c, x + i, y + Math.round((1 - (i / half) ** 2) * deep), 1, thick, INK);
};

/** One paw over the edge. */
const paw = (c: Ctx, x: number, y: number): void => {
  oval(c, x, y, 6.6, 5.4, INK);
  oval(c, x, y - 0.4, 5.4, 4.2, CALICO.white);
  for (const dx of [-2, 1]) box(c, x + dx, y + 1, 1, 3, SHADE);
};

/** Its tail hangs over the side. Only the black tip stirs. */
const tail = (c: Ctx, x: number, y: number, ageS: number): void => {
  const pts = Array.from({ length: 26 }, (_, i): Pt => {
    const k = i / 25;
    const loose = Math.max(0, (k - 0.4) / 0.6) ** 2;
    const sway = Math.sin(ageS * 0.9 - k * 1.4) * TAIL_SWAY_PX * loose;
    return [x + Math.sin(k * 2.6) * 16 + sway, y + k * 42 + Math.sin(k * 3.1) * 3 - 6 * Math.sin(k * Math.PI) - Math.abs(sway) * 0.25];
  });
  for (const [x1, y1] of pts) disc(c, x1, y1, 5.9, INK);
  pts.forEach(([x1, y1], i) => disc(c, x1, y1, 4.4, i < 17 ? CALICO.white : CALICO.black));
};

// ------------------------------------------------------------------ The neighbours

/** A paper umbrella set out to dry: a flat cone with straight ribs, stood on its rim. */
const dryingOne = (c: Ctx, x: number, y: number, r: number, col: string): void => {
  const top = y - r * 0.72;
  poly(c, [[x, top - 1.6], [x + r + 1.4, y - 1], [x + r + 1.4, y + 1.5], [x - r - 1.4, y + 1.5], [x - r - 1.4, y - 1]], INK);
  poly(c, [[x, top], [x + r, y - 0.5], [x + r, y + 0.5], [x - r, y + 0.5], [x - r, y - 0.5]], col);
  poly(c, [[x - r * 0.36, top + r * 0.26], [x + r * 0.36, top + r * 0.26], [x + r * 0.62, top + r * 0.45], [x - r * 0.62, top + r * 0.45]], PAPER);
  poly(c, [[x + r * 0.1, top + 1], [x + r, y], [x + r * 0.45, y]], mix(col, PAPER, 0.22));
  for (const k of [-0.6, -0.2, 0.2, 0.6]) line(c, x, top, x + r * k, y, mix(col, INK, 0.35));
  box(c, x, top - 3, 1, 3, INK);
};
const DRYING_INKS = ["#7a6aa6", "#3f7f8c", "#5f8a5a", "#a4596e", "#4c6ea6"] as const;
/** Where they stand on the roofs, first to last: x and y in a view 480 wide, and size. More than nine, as a narrow view loses some. */
const DRYING_PLACES = [
  [128, 207, 11], [46, 204, 11], [424, 197, 10], [152, 208, 8], [18, 203, 10], [70, 204, 8], [104, 208, 8],
  [460, 198, 8], [116, 219, 8], [140, 219, 8], [96, 219, 8], [164, 219, 8],
] as const;
const DRYING_MOST = 9;

const farRoof = (c: Ctx, x: number, y: number, w: number): void => {
  const col = "#5c7592";
  poly(c, [[x + 8, y], [x + w - 8, y], [x + w + 6, y + 22], [x - 6, y + 22]], col);
  box(c, x + 6, y - 2, w - 12, 3, mix(col, "#fbe6bd", 0.6));
  for (let i = 0; i < w; i += 6) line(c, x + 8 + i * 0.86, y + 2, x - 4 + i * 1.08, y + 21, mix(col, INK, 0.2));
  box(c, x + 4, y + 22, w - 8, 60, mix(col, INK, 0.35));
};

/** The Kettle's crab. It has kept the lid. */
const lidCrab = (c: Ctx, x: number, y: number): void => {
  const skin = "#c4705a";
  const lit = "#e09078";
  const dark = "#2f3746";
  inked(c, 1, (s) => {
    for (const d of [-1, 1])
      for (const k of [0, 1, 2]) {
        line(s, x + d * (12 + k * 2), y - 9 + k * 2, x + d * (21 + k * 2), y - 11 + k * 3, skin, 2);
        line(s, x + d * (21 + k * 2), y - 11 + k * 3, x + d * (24 + k), y - 1, skin);
      }
    oval(s, x, y - 10, 16, 9, skin);
    oval(s, x - 3, y - 12, 10, 4, lit);
    // The lid, a little crooked.
    poly(s, [[x - 18, y - 15], [x + 17, y - 20], [x + 18, y - 17], [x - 17, y - 12]], dark);
    poly(s, [[x - 15, y - 16], [x - 9, y - 21], [x + 8, y - 24], [x + 15, y - 20]], "#4b5566");
    line(s, x + 1, y - 22, x + 9, y - 21, "#8f9cab");
    line(s, x - 1, y - 24, x - 1, y - 26, dark, 2);
    box(s, x - 3, y - 30, 4, 5, RED);
    box(s, x - 4, y - 29, 6, 3, RED);
  });
  // Claws folded under its chin.
  for (const d of [-1, 1]) {
    oval(c, x + d * 9, y - 3.5, 8, 5, INK);
    oval(c, x + d * 9, y - 3.5, 7, 4, lit);
    poly(c, [[x + d * 1, y - 6], [x + d * 7, y - 3], [x + d * 1, y - 1.5]], INK);
    shutEye(c, x + d * 5, y - 11, 2, 1, 1);
  }
};

/** The last lost umbrella, stood on its leg to dry, its eye shut. */
const lostOne = (c: Ctx, x: number, y: number): void => {
  const col = "#7a6aa6";
  const r = 25;
  const top = y - 44;
  const rim = y - 24;
  line(c, x, rim, x, y - 3, INK, 4);
  line(c, x, rim, x, y - 3, "#e8c9a0", 2);
  box(c, x - 7, y - 3, 14, 2, INK);
  box(c, x - 5, y - 1, 2, 2, INK);
  box(c, x + 3, y - 1, 2, 2, INK);
  const canopy = (g: number): Pt[] => [
    [x, top - g], [x + r * 0.6, top + 8 - g], [x + r + g, rim + g],
    ...[0.66, 0.33, 0, -0.33, -0.66].flatMap((k): Pt[] => [[x + r * (k + 0.16), rim - 2.5 + g], [x + r * k, rim + g]]),
    [x - r - g, rim + g], [x - r * 0.6, top + 8 - g],
  ];
  poly(c, canopy(1.6), INK);
  poly(c, canopy(0), col);
  for (const k of [-0.62, -0.25, 0.25, 0.62]) line(c, x, top + 1, x + r * k, rim - 2, "#4d4179");
  poly(c, [[x + 1, top + 1], [x + r * 0.6, top + 8], [x + r, rim - 1], [x + r * 0.7, rim - 2]], mix(col, "#fbe6bd", 0.28));
  line(c, x, top, x, top - 4, INK, 2);
  disc(c, x - 5, rim - 9, 7, INK);
  disc(c, x - 5, rim - 9, 6, mix(col, PAPER, 0.5));
  shutEye(c, x - 5, rim - 9, 4, 2, 2);
};

/** Size of the sheet the storm is painted on, and where its middle is. */
const STORM_CEL = { w: 164, h: 76, x: 134, y: 40 };
/** Its middle in the picture, and the tips of its horns. */
const STORM_Y = 50;
export const STORM_HORNS_Y = STORM_Y - 31;
/** The storm going home over the sea: small, its back to us, eight drums on the cord behind it. */
const goingHome = (c: Ctx): void => {
  const { x, y } = STORM_CEL;
  const string = (k: number): Pt => [x - 25 - k * 98, y + 4 + Math.sin(k * Math.PI) * 9 - k * 22];
  for (let i = 0; i < 40; i++) line(c, ...string(i / 40), ...string((i + 1) / 40), INK);
  for (let i = 0; i < 8; i++) {
    const [px, py] = string((i + 0.75) / 7.8);
    disc(c, px, py, 5.4, INK);
    disc(c, px, py, 4.4, WOOD);
    disc(c, px, py, 3.4, PAPER);
    // Too small for commas: three dots.
    for (const [dx, dy] of [[0, -2], [-2, 0], [1, 1]] as const) box(c, px + dx, py + dy, 1, 1, INK);
  }
  const lobes = [[-20, 5, 9], [20, 5, 9], [-11, -4, 12], [11, -4, 12], [0, -8, 13], [0, 6, 13], [-11, 9, 8], [12, 9, 8]] as const;
  inked(c, 1, (s) => {
    for (const d of [-1, 1]) poly(s, [[x + d * 6, y - 12], [x + d * 17, y - 31], [x + d * 16, y - 7]], PAPER);
    for (const [dx, dy, r] of lobes) disc(s, x + dx, y + dy, r, "#c3d0cf");
    for (const [dx, dy, r] of lobes) disc(s, x + dx, y + dy + 1.8, r - 1.5, "#5f7f96");
  }, "#22384f");
};
/** Its own rain goes with it. */
const itsRain = (c: Ctx, x: number, y: number, ageS: number): void => {
  for (let i = 0; i < 40; i++) {
    const px = x - 16 + noise(i * 7) * 42;
    const py = y + 10 + ((noise(i * 3) * 28 + ageS * 16) % 28);
    line(c, px, py, px - 2, py + 6, "#4f738b");
  }
};

/** A swallow on the wing, seen from below. a is its heading, s its size, spread how far its wings are open. */
const swallow = (c: Ctx, x: number, y: number, a: number, s: number, spread: number): void => {
  const at = (l: number, w: number): Pt => [x + (Math.cos(a) * l - Math.sin(a) * w) * s, y + (Math.sin(a) * l + Math.cos(a) * w) * s];
  for (const d of [-1, 1]) {
    // It banks, so the wing on one side looks shorter.
    const k = d * spread * (d < 0 ? 1 : 0.7);
    poly(c, [at(5, d), at(3, 7 * k), at(-3, 14 * k), at(-11, 19 * k), at(-5, 11 * k), at(-3, 5 * k), at(-4, d)], INK);
    poly(c, [at(-6, 0), at(-10, d * 1.6), at(-19, d * 5), at(-10, d * 0.2)], INK);
  }
  poly(c, [at(10, 0), at(6, -2.4), at(-3, -2.2), at(-9, 0), at(-3, 2.2), at(6, 2.4)], INK);
  const [tx, ty] = at(6.5, 0);
  box(c, tx - 1, ty - 1, 2, 2, "#b0503c");
};
const perched = (c: Ctx, x: number, y: number): void => {
  poly(c, [[x + 5, y - 6], [x + 15, y + 6], [x + 18, y + 12], [x + 10, y + 5], [x + 11, y + 12], [x + 2, y + 1]], INK);
  oval(c, x + 1, y - 6, 6, 6.5, INK);
  oval(c, x - 1.5, y - 4, 3.4, 4.4, CALICO.white);
  disc(c, x - 2, y - 12, 4.6, INK);
  poly(c, [[x - 6, y - 13], [x - 10, y - 11.5], [x - 6, y - 10.5]], INK);
  oval(c, x - 3.5, y - 9.5, 2.5, 2, "#b0503c");
  box(c, x - 4, y - 14, 1, 1, "#ffffff");
};

// ------------------------------------------------------------------ Sky, sea and roofs

interface SkyInks {
  wash: [number, string][];
  sun: string;
  mountain: string;
  mist: string;
}
const CLEAR: SkyInks = {
  wash: [[0, "#3f86a6"], [0.3, "#8fc4c4"], [0.52, "#f3e3b9"], [0.68, "#f7bd8c"], [1, "#ea8a68"]],
  sun: "#e2523a",
  mountain: "#7d90b0",
  mist: "#f6c998",
};
/** The plum sky a typhoon leaves behind. */
const PLUM: SkyInks = {
  wash: [[0, "#4d5f94"], [0.35, "#a48fae"], [0.6, "#efd0b4"], [0.78, "#ec9f86"], [1, "#c9645e"]],
  sun: "#cf4a3e",
  mountain: "#8a83a8",
  mist: "#efb59b",
};
const DAY_ROOF: RoofInks = {
  base: "#3a5874",
  tile: mix("#3a5874", "#8fb0b8", 0.2),
  glint: mix("#3a5874", "#f6d9a8", 0.55),
  shade: "#22384f",
  cap: mix("#3a5874", "#8fb0b8", 0.4),
  edge: "#fbe6bd",
  crest: mix("#3a5874", "#8fb0b8", 0.45),
};
/** Flat bars of cloud: x and y in a view 480 wide, and width. */
const CLOUDS = [[-14, 40, 88], [150, 58, 74], [214, 98, 72], [352, 126, 96], [-10, 104, 60], [60, 74, 90], [500, 66, 90], [560, 112, 70]] as const;
const FAR_ROOFS = [[-18, 206, 86], [92, 210, 74], [408, 200, 92], [520, 204, 80], [-130, 204, 90]] as const;
const BOATS = [[196, 180, 0.62], [226, 174, 0.4], [160, 173, 0.3]] as const;

/** hub is the middle of the umbrella, and of the sun behind it. slide moves what was placed for a view 480 wide. */
const paintSky = (c: Ctx, w: number, hub: number, slide: number, inks: SkyInks): void => {
  wash(c, w, H, inks.wash);
  disc(c, hub, SUN.y, SUN.r, inks.sun);
  // Haze over the lower half of a plain flat disc.
  for (let y = SUN.y + 4; y < SUN.y + SUN.r; y++)
    for (let x = hub - SUN.r; x < hub + SUN.r; x++) if (Math.hypot(x - hub, y - SUN.y) < SUN.r && dither(x, y, (y - SUN.y - 10) / 62)) box(c, x, y, 1, 1, "#f39a68");
  mountain(c, 96 + slide * 0.5, 118, inks.mountain, "#fff6e2", inks.mist);
  for (const [at, y, wide] of CLOUDS) {
    const x = at + slide * 0.6;
    box(c, x + 4, y, wide - 8, 7, "#f4e8cb");
    for (const end of [x + 4, x + wide - 4]) disc(c, end, y + 3.5, 3.5, "#f4e8cb");
    box(c, x + 16, y + 6, wide * 0.55, 4, "#fbf3df");
  }
};

/** Long flat ripples, with the sun lying on them. The sheet starts SWELL_PX left of the view and at the horizon. */
const paintSea = (c: Ctx, hub: number, slide: number): void => {
  const { width, height } = c.canvas;
  for (let d = 0; d < height; d++) {
    const y = HORIZON + d;
    const water = d < 5 ? "#93b9bd" : d < 24 ? "#6fa0b2" : "#57899f";
    box(c, 0, d, width, 1, water);
    for (let i = 0; i < width; i++) {
      const x = i - SWELL_PX;
      const ripple = Math.sin(d * 1.1 + Math.sin((x - slide) * 0.028 + d * 0.7) * 1.3);
      const glow = Math.max(0, 1 - Math.abs(x - hub + 4) / (40 + d * 1.6));
      if (ripple > 0.1 && dither(x, y, glow)) box(c, i, d, 1, 1, "#f0966a");
      else if (ripple > 0.7) box(c, i, d, 1, 1, "#c4d8cc");
    }
  }
};

const boat = (c: Ctx, x: number, y: number, s: number): void => {
  const [hull, sail, seam] = ["#3f5c7c", "#fbf3df", "#d8c9a6"];
  poly(c, [[x - 17 * s, y - 5 * s], [x + 20 * s, y - 8 * s], [x + 13 * s, y + 2 * s], [x - 12 * s, y + 2 * s]], hull);
  box(c, x, y - 38 * s, 1, 33 * s, hull);
  poly(c, [[x - 11 * s, y - 36 * s], [x + 12 * s, y - 36 * s], [x + 10 * s, y - 9 * s], [x - 9 * s, y - 9 * s]], sail);
  for (const dx of [-4, 5]) box(c, x + dx * s, y - 36 * s, 1, 26 * s, seam);
};

// ------------------------------------------------------------------ Picture

interface Sheets {
  key: string;
  /** Middle of the umbrella. Everything else is placed from here. */
  hub: number;
  /** How far the cat is up or down from where it was drawn, as the ridge slopes. */
  drop: number;
  sky: HTMLCanvasElement;
  sea: HTMLCanvasElement;
  /** Boats, roofs, the crab and the lost umbrella. */
  land: HTMLCanvasElement;
  storm: HTMLCanvasElement;
  /** The far side of the umbrella, its handle and the swallow on it. */
  behind: HTMLCanvasElement;
  back: HTMLCanvasElement;
  /** The near side, with its patches. */
  front: HTMLCanvasElement;
  head: HTMLCanvasElement;
}
const sheet = (w: number, h: number, paint: (c: Ctx) => void): HTMLCanvasElement => {
  const c = canvas(w, h);
  paint(c);
  return c.canvas;
};
const keyOf = (w: number, h: number, notch: number, look: MorningLook): string => [w, h, notch, look.coat, look.torn, look.drying, ...look.charms].join();

/** How far down a view h px tall this picture starts. Lower than the first one: there is no title over it, and with a third of the roof below it given to the sky the card and the storm keep apart. */
export const morningTop = (h: number, notch: number): number => {
  const top = pictureTop(h, notch);
  return top + Math.max(0, Math.round((h - top - H) / 3));
};

export class Morning {
  private sheets: Sheets | null = null;

  /** Paint the still parts, so that nothing has to wait for them when the picture opens. */
  prepare(w: number, h: number, notch: number, look: MorningLook): void {
    this.sheets = this.sheetsFor(w, h, notch, look);
  }

  private sheetsFor(w: number, h: number, notch: number, look: MorningLook): Sheets {
    const key = keyOf(w, h, notch, look);
    if (this.sheets?.key === key) return this.sheets;
    // The picture is cropped on the left in a narrow view, and has more on both sides in a wide one.
    const hub = Math.round(w < 480 ? w - 138 : w * 0.68);
    const slide = hub - 326;
    const u: Bowl = { x: hub, y: ridgeAt(hub, w) - 3, r: 88, deep: 60, pitch: 0.2, tilt: -0.09, spin: 0.1 };
    const drop = u.y - 219;
    const edge = look.torn ? 1 : 2;
    return {
      key,
      hub,
      drop,
      sky: sheet(w, H, (c) => paintSky(c, w, hub, slide, look.torn ? PLUM : CLEAR)),
      sea: sheet(w + SWELL_PX * 2, SEA_END - HORIZON, (c) => paintSea(c, hub, slide)),
      land: sheet(w, Math.max(H, h - morningTop(h, notch)), (c) => this.paintLand(c, w, hub, slide, look.drying)),
      storm: sheet(STORM_CEL.w, STORM_CEL.h, goingHome),
      behind: sheet(w, H, (c) => {
        inked(c, edge, (s) => panels(s, u, false, look.torn));
        handle(c, u);
        perched(c, ...on(u, 0, 0, HANDLE_PX));
      }),
      back: sheet(w, H, (c) => back(c, hub - 30, 164 + drop, look.coat)),
      front: sheet(w, H, (c) => {
        inked(c, edge, (s) => {
          panels(s, u, true, look.torn);
          if (look.torn) return;
          rimLight(s, u);
          // Pasted on the paper, so nothing sticks out past it.
          s.globalCompositeOperation = "source-atop";
          patches(s, u, look.charms, false);
          s.globalCompositeOperation = "source-over";
        });
        if (look.torn) patches(c, u, look.charms, true);
        const [x, y] = on(u, 0, 0);
        disc(c, x, y + 1, 6, INK);
        disc(c, x, y, 4.5, RED_LO);
      }),
      head: sheet(w, H, (c) => head(c, hub - 49, 154 + drop, look.coat)),
    };
  }

  private paintLand(c: Ctx, w: number, hub: number, slide: number, drying: number): void {
    for (const [x, y, s] of BOATS) boat(c, x + slide, y, s);
    for (const [x, y, wide] of FAR_ROOFS) farRoof(c, x + slide, y, wide);
    DRYING_PLACES.filter(([x, , r]) => x + slide - r > -4 && x + slide + r < w + 4)
      .slice(0, Math.min(drying, DRYING_MOST))
      .forEach(([x, y, r], i) => {
        // The second time through starts further on, so that neighbours differ.
        const ink = (i + 2 * Math.floor(i / DRYING_INKS.length)) % DRYING_INKS.length;
        dryingOne(c, x + slide, y, r, DRYING_INKS[ink]!);
      });
    paintRoof(c, w, DAY_ROOF);
    // The umbrella's shadow, on the tiles only.
    const foot = ridgeAt(hub, w) + 2;
    for (let y = 214; y < H; y++)
      for (let x = hub - 96; x < hub + 104; x++) {
        const inside = ((x - hub - 8 - (y - foot) * 0.5) / 70) ** 2 + ((y - foot - 4) / 26) ** 2 < 1;
        if (inside && y > ridgeAt(x, w) - 2 && dither(x, y, 0.62)) box(c, x, y, 1, 1, INK);
      }
    lidCrab(c, hub - 118, ridgeAt(hub - 118, w) - 3);
    lostOne(c, hub + 118, ridgeAt(hub + 118, w) - 3);
  }

  draw(c: Ctx, w: number, h: number, notch: number, look: MorningLook, ageS: number): void {
    const s = (this.sheets = this.sheetsFor(w, h, notch, look));
    const top = morningTop(h, notch);
    // A tall picture has more sky, where the card hangs.
    if (top > 0) box(c, 0, 0, w, top, (look.torn ? PLUM : CLEAR).wash[0]![1]);
    c.setTransform(1, 0, 0, 1, 0, top);
    c.drawImage(s.sky, 0, 0);
    this.water(c, s, ageS);
    this.goneBy(c, s, w, ageS);
    c.drawImage(s.land, 0, 0);
    this.flier(c, s, w, ageS);

    c.drawImage(s.behind, 0, 0);
    this.sleeper(c, s, ageS);
    const breath = Math.sin(((ageS - HEAD_LAG_S) / BREATH_S) * Math.PI * 2);
    c.drawImage(s.front, 0, 0);
    c.drawImage(s.head, 0, breath > 0 ? -1 : 0);
    if (look.coat !== "wrapped") paw(c, s.hub - 23, 171 + s.drop);
    tail(c, s.hub + 56, 160 + s.drop, ageS);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Bands of water slide past each other, a little further the nearer they are. */
  private water(c: Ctx, s: Sheets, ageS: number): void {
    const { width, height } = s.sea;
    for (let d = 0; d < height; d++) {
      const slide = Math.round(Math.sin(ageS * 0.8 + d * 0.5) * Math.min(SWELL_PX, 1 + d / 20));
      c.drawImage(s.sea, 0, d, width, 1, slide - SWELL_PX, HORIZON + d, width, 1);
    }
  }

  /** The storm drifts off to the right, with all eight. */
  private goneBy(c: Ctx, s: Sheets, w: number, ageS: number): void {
    const x = Math.round(s.hub + (w < 440 ? 104 : 116) + ageS * STORM_PX_S);
    if (x - STORM_CEL.x > w) return;
    itsRain(c, x, STORM_Y, ageS);
    c.drawImage(s.storm, x - STORM_CEL.x, STORM_Y - STORM_CEL.y);
  }

  private flier(c: Ctx, s: Sheets, w: number, ageS: number): void {
    const start = s.hub + SWALLOW.startsPx;
    const enters = w + 30;
    const x = enters - ((enters - start + ageS * SWALLOW.pxS) % SWALLOW.lapPx);
    if (x < -30) return;
    // It climbs on quick wingbeats and slips down again with them still.
    const wave = (start - x) / 29;
    const climb = Math.cos(wave);
    const beat = climb > 0 ? 0.75 + 0.25 * Math.cos(ageS * 22) : 1;
    swallow(c, x, SWALLOW.y - Math.sin(wave) * SWALLOW.dipPx, Math.atan2(-climb * 0.5, -1), 0.8, beat);
  }

  /** The back swells by a pixel, from the middle outwards. */
  private sleeper(c: Ctx, s: Sheets, ageS: number): void {
    c.drawImage(s.back, 0, 0);
    const swell = Math.sin((ageS / BREATH_S) * Math.PI * 2);
    if (swell <= 0) return;
    const half = Math.round(50 * Math.min(1, swell * 1.6));
    const left = s.hub + 6 - half;
    const tall = 160 + s.drop;
    c.drawImage(s.back, left, 0, half * 2, tall, left, -1, half * 2, tall);
  }
}
