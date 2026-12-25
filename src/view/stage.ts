import { newEnemy, type Enemy } from "../sim/enemies";
import { clamp } from "../sim/types";
import { drawEnemy, drawLidCrab, KASA } from "./actors";
import { actor, box, CX, CY, disc, INK, line, mix, oval, PAPER, poly, RED, RED_HI, stillActor, type Ctx, type Pt } from "./gfx";
import { CAM_Y, MORE_SKY_PX, type Scene } from "./scenery";
import { barb, bed, cord, drawFind, drumFace, drumOnEdge, frontHook, hook, hoop, inFront, lyingDrum, scowl, SHANK_PX, STRAW, WOOD, WORN_SKIN } from "./storm";
import { EDGE, HOOK_TO_FEET_PX, HOOP_PLACE, MOON, place8, RING, SEEKER, TUMBLE, type EndStage, type Find, type HungView, type LineView, type RestingView, type SeekerView, type Story } from "./story";

// ------------------------------------------------------------------ The line behind the town

/** The cord comes out of the solid part of the cloud bank, this far down the view and this far to one side. */
const LINE_FROM = { y: 40, dx: 8 };
/** What it fishes up, dark and light. */
const FIND_INKS: Record<Exclude<Find, "kettle">, readonly [string, string]> = {
  hat: ["#c4a477", "#f1e6cb"],
  tub: ["#7a5a48", "#c9a878"],
  bucket: ["#8b9fac", "#e0eaea"],
  // The very paper of the ones that hop.
  umbrella: [KASA.paper, mix(KASA.paper, PAPER, 0.35)],
  wheel: ["#8f6a4a", "#d2b48a"],
};
/** Small strokes either side of something that has just been knocked: how many, how far down each starts, and how long. findHalfPx is half the room they leave for a find in the hoop. */
const KNOCK_LINES = { n: 3, stepPx: 9, longPx: 5, findHalfPx: 32 };
/** And all round the moon when it is tugged at: how many, how far from its middle, and how long. */
const MOON_LINES = { n: 14, fromPx: 41, longPx: 8 };
/** A rope that has been let go: how much of it comes down past the view, and how it wriggles once it is this far out of the storm's teeth. */
const FALLEN_ROPE = { longPx: 190, waves: 2.6, px: 11, freePx: 40 };

/** y is where the strokes start. */
const knockLines = (c: Ctx, x: number, y: number, halfW: number, col: string): void => {
  for (const d of [-1, 1])
    for (let i = 0; i < KNOCK_LINES.n; i++) {
      const from = halfW + (d > 0 ? i * 2 : 0);
      line(c, x + d * from, y + i * KNOCK_LINES.stepPx, x + d * (from + KNOCK_LINES.longPx), y - 2 + i * KNOCK_LINES.stepPx, col);
    }
};

/** Strokes over the town are nearly white. */
const strokes = (p: Scene["palette"]): string => mix(p.cloud[2], PAPER, 0.7);
/** The clouds' own inks, for whatever hangs over the town: dark and light. */
const farInks = (p: Scene["palette"]): [string, string] => [mix(p.cloud[0], p.cloud[1], 0.4), mix(p.cloud[2], PAPER, 0.25)];

/** How much of the resting line is left once it has faded back behind a fight. */
const FAINT_ALPHA = 0.3;
/** The line at rest, between the sky and the clouds. View space. */
export const drawLine = (c: Ctx, l: RestingView, p: Scene["palette"]): void =>
  actor(c, l.x, l.y, (q) => hook(q, CX + LINE_FROM.dx, CY + LINE_FROM.y - l.y, CX, CY, ...farInks(p), l.slack), { outline: "none", alpha: 1 - (1 - FAINT_ALPHA) * l.faint });

/** Where the hook has hold of the Kettle, from its middle towards its face. */
const KETTLE_HELD_PX = 4;
/** Legs that find no roof under them paddle as if walking this fast, in px a second. */
const PADDLE_PX_S = 10;
const HELD_KETTLE: Enemy = { ...newEnemy(-1, "kettle", 0, 0, 0.3), state: "roam", vx: PADDLE_PX_S };

/** The old umbrella wakes as big as it hangs there: one eye, a tongue, and a leg in the place of its handle. (x, y) is the hook. */
const wokenUmbrella = (c: Ctx, x: number, y: number, face: 1 | -1, t: number): void => {
  const kick = Math.sin(t * 14) * 1.5;
  line(c, x, y + 24, x + kick, y + 41, KASA.leg, 3);
  box(c, x + kick - 5, y + 42, 11, 3, INK);
  const ex = x + 3 * face;
  disc(c, ex, y + 14, 7, INK);
  disc(c, ex, y + 14, 6, PAPER);
  disc(c, ex + 2 * face, y + 14, 2.5, INK);
  poly(c, [[x + face, y + 22], [x + 7 * face, y + 22], [x + 9 * face, y + 33 + kick], [x + 4 * face, y + 30]], RED);
};

/** What it has fished up, on the hook. Until somebody wakes in it, a kettle is only a kettle and an umbrella only an umbrella. */
const drawHung = (c: Ctx, { what, x, y, awake, face }: HungView, t: number): void => {
  if (what === "kettle") drawEnemy(c, { ...HELD_KETTLE, face }, { x: x - KETTLE_HELD_PX * face, y: y + HOOK_TO_FEET_PX, t, solid: null, squash: false, empty: !awake });
  else
    actor(c, x, y, (q) => {
      drawFind(q, what, CX, CY, ...FIND_INKS[what]);
      if (awake) wokenUmbrella(q, CX, CY, face, t);
    });
};

/** The same line once the storm has it in its teeth at (x0, y0), and whatever is on it: in front of the clouds, so in front's colours. */
const drawHeld = (c: Ctx, l: LineView, x0: number, y0: number, t: number): void => {
  const x = l.x + l.shake;
  if (l.falling) {
    // What has not yet run out is still behind its teeth.
    const end = l.y - SHANK_PX;
    const top = Math.max(y0, end - FALLEN_ROPE.longPx);
    const at = (k: number): Pt => {
      const y = top + (end - top) * k;
      const loose = Math.min(1, (y - y0) / FALLEN_ROPE.freePx);
      return [x + Math.sin(((end - y) / FALLEN_ROPE.longPx) * Math.PI * 2 * FALLEN_ROPE.waves) * FALLEN_ROPE.px * loose, y];
    };
    inFront((dx, dy, col, hi) => {
      cord(c, (k) => [at(k)[0] + dx, at(k)[1] + dy], col, hi);
      barb(c, x + dx, l.y + dy, col, hi);
    });
    return;
  }
  frontHook(c, x0, y0, x, l.y, l.slack);
  const { find } = l;
  if (find) drawHung(c, { ...find, x: find.x + l.shake }, t);
};

/** Something that did not fit, left hanging from above the clouds once the storm has gone back up. View space. */
export const drawKept = (c: Ctx, l: LineView, p: Scene["palette"], t: number): void => {
  drawHeld(c, l, l.x, SEEKER.eyesY + SEEKER.teeth - SEEKER.fromPx, t);
  if (l.shake !== 0) knockLines(c, l.x, l.y + HOOK_TO_FEET_PX / 2, KNOCK_LINES.findHalfPx, strokes(p));
};

/** The storm over the town: the one from the opening picture, further off. Its size, its lobes of cloud from between its eyes, and the light under them. */
const SEEKER_K = 0.56;
const SEEKER_LOBES = [[-46, -26, 24], [46, -26, 24], [-29, -4, 22], [29, -4, 22], [-13, 14, 18], [13, 14, 18], [0, 17, 18], [0, -20, 40]] as const;
/** Its cord of drums runs through these places, from between its eyes, and comes out of the cloud just above the first and the last. The hoop hangs lowest, clear of the chin. */
const SEEKER_CORD: readonly Pt[] = [[-58, -10], [-67, 7], [-57, 31], [SEEKER.hoop.dx, SEEKER.hoop.dy], [-12, 31], [16, 31], [38, 41], [57, 31], [67, 7], [58, -10]];
const SEEKER_HOOP_AT = 3;
const SEEKER_DRUMS_AT = [1, 2, 6, 7, 8];
/** The drum beside the hoop is pulled along by this share of the way the hoop goes. */
const SEEKER_PULLED = { at: 2, share: 0.3 };
const SEEKER_DRUM_R = 8;
/** Its bone, the white of its eyes and its drums, a little duller than on the opening picture. */
const SEEKER_INKS = { bone: "#e0d3b0", white: "#f3e4bd", skin: "#d8cba9" };
/** The empty hoop is the palest thing on it, or nobody would miss a drum there. */
const SEEKER_HOOP = mix(STRAW, PAPER, 0.88);
/** Steam from where its ears would be, three puffs to a side: from where, how far out and up they go, and how big they get. */
const FUMES = { dx: 44, dy: -8, outPx: 34, upPx: 8, r: 6, lags: [0, 0.16, 0.32] };
/** The cloud above its brows, up to the top of the view: half its width, and how far above its eyes it begins. */
const SEEKER_NECK = { halfPx: 60, upPx: 30 };

/** The storm leaning out of the clouds with the line in its teeth. Only the bucket is small enough to go into the hoop. Everything else ends up on top of it, and hides part of it. View space. */
export const drawSeeker = (c: Ctx, s: SeekerView, l: LineView | null, p: Scene["palette"], t: number): void => {
  const deep = mix(p.cloud[0], p.cloud[1], 0.25);
  const at = (i: number): Pt => {
    const [dx, dy] = SEEKER_CORD[i]!;
    const shaken = i === SEEKER_HOOP_AT ? 0 : s.tremor * (i % 2 ? 1 : -1);
    const pulled = i === SEEKER_HOOP_AT ? 1 : i === SEEKER_PULLED.at ? SEEKER_PULLED.share : 0;
    return [s.x + dx + (s.hoop[0] - SEEKER.hoop.dx) * pulled, s.y + dy + (s.hoop[1] - SEEKER.hoop.dy) * pulled + shaken];
  };
  for (let i = 0; i + 1 < SEEKER_CORD.length; i++) {
    const ends: [Pt, Pt] = [at(i), at(i + 1)];
    // Nothing crosses the empty hoop.
    const into = [i + 1, i].indexOf(SEEKER_HOOP_AT);
    if (into >= 0) {
      const [[x0, y0], [x1, y1]] = into === 0 ? ends : [ends[1], ends[0]];
      const k = 1 - s.hoopR / Math.hypot(x1 - x0, y1 - y0);
      ends[into === 0 ? 1 : 0] = [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
    }
    for (const [ink, w] of [[INK, 4], [STRAW, 2]] as const) line(c, ...ends[0], ...ends[1], ink, w);
  }
  for (const [dx, dy, r] of SEEKER_LOBES) disc(c, s.x + dx, s.y + dy + 1.5, r, mix(p.cloud[2], PAPER, 0.3));
  for (const [dx, dy, r] of SEEKER_LOBES) disc(c, s.x + dx, s.y + dy, r, deep);
  box(c, s.x - SEEKER_NECK.halfPx, -MORE_SKY_PX, SEEKER_NECK.halfPx * 2, MORE_SKY_PX + Math.max(0, s.y - SEEKER_NECK.upPx), deep);
  for (const i of SEEKER_DRUMS_AT) drumFace(c, ...at(i), SEEKER_DRUM_R, i * 0.7, SEEKER_INKS.skin);
  const lit = mix(deep, p.cloud[2], 0.6);
  scowl(c, s.x, s.y, SEEKER_K, s.look, { bone: SEEKER_INKS.bone, white: SEEKER_INKS.white, brow: lit, nose: lit, shut: s.strains });
  const { fumes } = s;
  if (fumes !== null)
    for (const d of [-1, 1])
      for (const lag of FUMES.lags) {
        const k = clamp((fumes - lag) / (1 - lag), 0, 1);
        const out = 1 - (1 - k) ** 2;
        if (k > 0) disc(c, s.x + d * (FUMES.dx + FUMES.outPx * out), s.y + FUMES.dy - FUMES.upPx * k, FUMES.r * (0.5 + k) * (1 - k ** 3), strokes(p));
      }
  const drawHoop = (): void => hoop(c, ...at(SEEKER_HOOP_AT), s.hoopR, SEEKER_HOOP);
  const inside = l?.find?.what === "bucket";
  if (!inside) drawHoop();
  if (l) drawHeld(c, l, s.x, s.y + SEEKER.teeth, t);
  if (inside) drawHoop();
  if (!l || l.shake === 0) return;
  if (!l.onMoon) {
    knockLines(c, s.x + s.hoop[0], s.y + s.hoop[1] - KNOCK_LINES.stepPx, KNOCK_LINES.findHalfPx, strokes(p));
    return;
  }
  const { n, fromPx, longPx } = MOON_LINES;
  for (let i = 0; i < n; i++) {
    const [dx, dy] = [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)];
    const far = longPx * (i % 2 ? 1 : 0.6);
    line(c, l.x - l.shake + dx * fromPx, MOON.y + dy * fromPx, l.x - l.shake + dx * (fromPx + far), MOON.y + dy * (fromPx + far), strokes(p));
  }
};

// ------------------------------------------------------------------ On the roofs

/** The bed on the roofs: half its width, its height, and how far it is set back towards the wall behind, without its cover and with it. */
const BED = { rx: 15, h: 8, dim: 0.3, coverDim: 0.22, sunk: 1 };

/** The bed with its foot at (x, foot), or only its cover, as far as that has sunk with no bed under it, 0 to 1. */
const drawBed = (c: Ctx, x: number, foot: number, p: Scene["palette"], sunk = 0): void => {
  const paint = (q: Ctx): void => bed(q, CX, CY, BED.rx, BED.h, { sunk, dim: p.near, k: BED.coverDim * (1 - sunk) });
  const outline = mix(p.near, INK, 0.5);
  if (sunk === 0) stillActor(c, x, foot + BED.sunk, `bed/${p.near}`, paint, outline);
  else actor(c, x, foot + BED.sunk, paint, { outline });
};
/** What was under it. lit is how far it has come out of the dim that keeps the bed behind the fighters, 0 to 1. */
const drawUncovered = (c: Ctx, x: number, foot: number, p: Scene["palette"], lit: number): void =>
  actor(c, x, foot + BED.sunk * (1 - lit), (q) => lyingDrum(q, CX, CY, BED.rx, BED.h, p.near, BED.dim * (1 - lit)), { outline: mix(p.near, INK, 0.5 + 0.5 * lit) });

/** The bed, and the crab that is moving out. World space, behind the fighters. */
export const drawBehind = (c: Ctx, s: Story, p: Scene["palette"], t: number): void => {
  const b = s.bed;
  if (b) drawBed(c, b.x, b.y - b.up, p);
  const crab = s.crab;
  if (crab) drawLidCrab(c, crab.x, crab.y, t, crab.face, crab.lid);
};

/** The strokes of a knock beside something lowered: half the room they leave, and how far below the hook they start. */
const LOWERED_LINES = { halfW: 46, downPx: 14 };
/** The cord bows a little on its way up. */
const HANG_SLACK = 3;

/** The rest of a cord, up to where the clouds of a tall picture hide it. */
const cordAbove = (c: Ctx, x: number, y: number): void => {
  box(c, x - 1, y - MORE_SKY_PX, 3, MORE_SKY_PX, INK);
  box(c, x, y - MORE_SKY_PX, 1, MORE_SKY_PX, STRAW);
};

/** One thing being let down on the hook, with left and top the corner of the view it is drawn in. */
const drawLowered = (c: Ctx, h: Story["hanging"][number], left: number, top: number, t: number, col: string): void => {
  const x = h.x + h.swing - left;
  const y = h.y - HOOK_TO_FEET_PX - top;
  const what = h.kind === "kettle" ? "kettle" : "umbrella";
  const hung: HungView = { what, x: x + h.shake, y, awake: h.awake, face: h.face };
  if (what === "umbrella") drawHung(c, hung, t);
  cordAbove(c, h.cordX - left, CAM_Y - top);
  frontHook(c, h.cordX - left, CAM_Y - top, x + h.shake, y, HANG_SLACK);
  if (what === "kettle") drawHung(c, hung, t);
  if (h.shake !== 0) knockLines(c, x, y + LOWERED_LINES.downPx, LOWERED_LINES.halfW, col);
};

/** The Kettle being lowered on the hook, and the hook on its way back up. World space, in front. */
export const drawHanging = (c: Ctx, s: Story, t: number): void => {
  for (const h of s.hanging) if (h.kind === "kettle") drawLowered(c, h, 0, 0, t, PAPER);
  for (const l of s.loose) {
    if (l.kind !== "kettle") continue;
    cordAbove(c, l.x + LINE_FROM.dx, CAM_Y);
    frontHook(c, l.x + LINE_FROM.dx, CAM_Y, l.x, l.y, HANG_SLACK);
  }
};

/** The same for lost umbrellas: over the town, just in front of the clouds. View space, with the camera at camX. */
export const drawFarHanging = (c: Ctx, s: Story, camX: number, p: Scene["palette"], t: number): void => {
  for (const h of s.hanging) if (h.kind === "kasa") drawLowered(c, h, camX, CAM_Y, t, strokes(p));
  for (const l of s.loose) {
    if (l.kind !== "kasa") continue;
    cordAbove(c, l.x - camX + LINE_FROM.dx, 0);
    frontHook(c, l.x - camX + LINE_FROM.dx, 0, l.x - camX, l.y - CAM_Y, HANG_SLACK);
  }
};

// ------------------------------------------------------------------ The ending

/** Radius of the empty hoop on the storm's ring. */
const HOOP_R_PX = 11;
/** Its body is still drawn up as small as it fought until it sits. */
const DRAWN_UP = 0.78;
/** A loose drum this close to its place, in px, has not let go yet. */
const HANGS_PX = 1.5;
/**
 * The bed on its edge, as a drum: its radius, and how much of its staves shows on the side away from the storm.
 * story.ts turns it over from flat. Its half width and its height change on the way.
 */
const TIPPED_R_PX = 11;
const TIPPED_DEEP_PX = 6;
const STORM = { rim: "#a9b9c4", body: "#54708a", dark: "#3f5870", horn: "#cdbd98" };
const PUFFS = [[-40, 15, 17], [40, 15, 17], [-27, -5, 18], [27, -5, 18], [0, -13, 22], [-18, 20, 18], [18, 20, 18], [0, 8, 29], [-52, 27, 10], [53, 27, 10]] as const;
const FOLDS = [[-30, 32, 12], [32, 32, 12], [4, 37, 16], [-10, 36, 12]] as const;
/** Its edges still stir as they did in the fight, but slower. Its face does not. */
const BREATH = { px: 0.8, perS: 1.4 };
/** The brush stroke of the gift: how wide it ends after it has gone this far or further, how long it stays whole once the drum is home, and how long it takes to dry up after that. */
const STROKE = { widePx: 7, wideFromPx: 90, steps: 26, holdsS: 0.3, driesS: 0.5 };
/** White dotted rings from the drum coming home: how far, how many dots, how big, and when each starts. */
const RINGS = [
  { r: 34, dots: 40, size: 3, fromS: 0 },
  { r: 70, dots: 70, size: 2, fromS: 0.08 },
  { r: 118, dots: 96, size: 1, fromS: 0.16 },
] as const;
const RING_LIFE_S = 0.9;

const sizeOf = ({ settled }: EndStage["storm"]): number => DRAWN_UP + (1 - DRAWN_UP) * settled;
/** Hanging place i from the middle of the ring. The empty one is always on the cat's side. */
const placeOf = (storm: EndStage["storm"], i: number): Pt => {
  const [dx, dy] = place8(i, RING.rx, RING.ry);
  return [-dx * storm.face, dy];
};
const middleOf = (storm: EndStage["storm"]): number => storm.y - storm.up - RING.up;
/** The place a loose drum is still hanging in, or -1. */
const hangsIn = (storm: EndStage["storm"], d: { x: number; y: number }): number => {
  for (let i = 0; i < 8; i++) {
    const [dx, dy] = placeOf(storm, i);
    if (Math.hypot(d.x - storm.x - dx, d.y - middleOf(storm) - dy) < HANGS_PX) return i;
  }
  return -1;
};

/** After the last blow: the same storm, with the anger gone out of it. hung says which places have a drum. */
const sitting = (c: Ctx, { storm }: EndStage, hung: readonly boolean[], t: number): void => {
  const k = sizeOf(storm);
  const y = CY - RING.up;
  actor(
    c,
    storm.x,
    storm.y - storm.up,
    (s) => {
      const at = (i: number): Pt => {
        const [dx, dy] = placeOf(storm, i);
        return [CX + dx, y + dy];
      };
      const [hx, hy] = at(HOOP_PLACE);
      let p = at(0);
      for (let i = 1; i <= 70; i++) {
        const n = at(i / 10);
        if (hung[HOOP_PLACE] || Math.hypot(n[0] - hx, n[1] - hy) > HOOP_R_PX) line(s, ...p, ...n, i % 2 ? STRAW : mix(STRAW, INK, 0.3), 2);
        p = n;
      }
      for (let i = 0; i < 8; i++) {
        if (hung[i]) drumFace(s, ...at(i), RING.drum, i * 0.8 + 0.3, i === HOOP_PLACE ? WORN_SKIN : PAPER);
        else if (i === HOOP_PLACE) hoop(s, hx, hy, HOOP_R_PX);
      }
      for (const d of [-1, 1]) {
        poly(s, [[CX + d * 17 * k, y - 24 * k], [CX + d * 29 * k, y - 48 * k], [CX + d * 7 * k, y - 31 * k]], PAPER);
        line(s, CX + d * 28 * k, y - 45 * k, CX + d * 17 * k, y - 26 * k, STORM.horn);
      }
      const puffs = PUFFS.map(([dx, dy, r]) => [CX + dx * k, y + dy * k + Math.sin(t * BREATH.perS + dx) * BREATH.px, r * k] as const);
      for (const [px, py, r] of puffs) disc(s, px, py, r, STORM.rim);
      for (const [px, py, r] of puffs) disc(s, px, py + 2.5 * k, r - 2 * k, STORM.body);
      for (const [dx, dy, r] of FOLDS) disc(s, CX + dx * k, y + dy * k, r * k, STORM.dark);
      // Round underneath in the air, and flat on the tiles.
      s.clearRect(0, Math.round(CY + storm.up), s.canvas.width, s.canvas.height);
      face(s, CX + 6 * k * storm.face, y + k, k, storm);
    },
    { sx: 2 - storm.squash, sy: storm.squash },
  );
};

/** The boss's own face: the same brows and fangs, with nothing pulling on them. */
const face = (s: Ctx, x: number, y: number, k: number, { look, lid }: EndStage["storm"]): void => {
  for (const d of [-1, 1]) {
    const ex = x + d * 14 * k;
    const ry = 7 * k;
    oval(s, ex, y - k, 9 * k, ry, INK);
    oval(s, ex, y - k, 7.6 * k, 5.6 * k, PAPER);
    disc(s, ex + look[0] * 4.2 * k, y + (look[1] * 2.4 - 0.5) * k, 2.8 * k, INK);
    // A heavy lid.
    const down = Math.round(y - ry + lid * 11 * k);
    for (let j = Math.floor(y - 9 * k); j < down; j++) {
      const q = (j + 0.5 - (y - k)) / ry;
      if (Math.abs(q) >= 1) continue;
      const w = Math.ceil(9 * k * Math.sqrt(1 - q * q)) + 1;
      box(s, ex - w, j, w * 2 + 1, 1, STORM.body);
    }
    box(s, ex - 8 * k, down, 17 * k, 1, INK);
    // The brow, thinner at its ends, the outer one a little lower.
    const brow = (from: number, to: number, drop: number, tall: number): void => box(s, x + (d > 0 ? from : -to) * k, y + (drop - 13) * k, (to - from) * k, tall * k, INK);
    brow(5, 7, 0, 3);
    brow(7, 23, 0, 4);
    brow(23, 25, 1, 4);
    brow(25, 28, 1, 3);
  }
  box(s, x - 9 * k, y + 13 * k, 18 * k, 2, INK);
  for (const d of [-1, 1]) {
    box(s, x + (d < 0 ? -11 : 8) * k, y + 14 * k, 3 * k, 2, INK);
    box(s, x + d * 6 * k - 1, y + 15 * k, 3 * k, 3 * k, PAPER);
    box(s, x + d * 6 * k, y + 18 * k, 1, 1, PAPER);
  }
};

const gift = (c: Ctx, { x0, y0, k, arc }: NonNullable<EndStage["stroke"]>, x1: number, y1: number, homeS: number | null): void => {
  const at = (q: number): Pt => [x0 + (x1 - x0) * q, y0 + (y1 - y0) * q - Math.sin(q * Math.PI) * arc];
  const wide = STROKE.widePx * Math.min(1, Math.hypot(x1 - x0, y1 - y0) / STROKE.wideFromPx);
  const dry = clamp(((homeS ?? 0) - STROKE.holdsS) / STROKE.driesS, 0, 1);
  for (let i = Math.floor(dry * STROKE.steps); i < k * STROKE.steps; i++) {
    const q = i / STROKE.steps;
    const w = Math.max(1, Math.round(wide * q * (1 - dry * 0.6)));
    line(c, ...at(q), ...at(Math.min(k, q + 1 / STROKE.steps)), q > 0.55 ? RED_HI : RED, w);
  }
};

const homeRings = (c: Ctx, x: number, y: number, roof: number, s: number): void => {
  for (const { r, dots, size, fromS } of RINGS) {
    const q = (s - fromS) / RING_LIFE_S;
    if (q <= 0 || q >= 1) continue;
    const out = r * (1 - (1 - Math.min(1, q * 2)) ** 3);
    const dot = q > 0.7 ? size - 1 : size;
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * Math.PI * 2;
      const py = y + Math.sin(a) * out;
      if (py < roof - 2) box(c, x + Math.cos(a) * out, py, dot, dot, "#ffffff");
    }
  }
};

/** The dots the bed leaves behind on its way over the storm's head, when they are fresh. */
const WAKE_R_PX = 2.5;
/** On the roofs the lid of the drum is seen a little from above, by this angle in radians. */
const FROM_ABOVE = 0.16;

/**
 * What was under the blanket turning over in the air, until it stands on its edge. Its plain lid tips away, and on the side that has always
 * been down is what it was all along.
 */
const tumbling = (c: Ctx, { x, y, lit, left }: NonNullable<EndStage["drum"]>, p: Scene["palette"]): void => {
  const tipped = 1 - left / TUMBLE.rad;
  if (tipped <= 0) {
    drawUncovered(c, x, y + BED.h / 2, p, lit);
    return;
  }
  const r = BED.rx + (TIPPED_R_PX - BED.rx) * tipped;
  // Below 0 the lid is still in sight, above it the other side.
  const angle = -FROM_ABOVE + (TUMBLE.rad + FROM_ABOVE) * tipped;
  const ry = r * Math.abs(Math.sin(angle));
  // Half of how much of its staves shows, between its two ends.
  const half = (BED.h / 2) * Math.cos(angle);
  const lid = angle < 0;
  actor(c, x, y, (s) => {
    const end = Math.max(1, ry);
    oval(s, CX, CY - half, r, end, WOOD);
    oval(s, CX, CY + half, r, end, WOOD);
    box(s, CX - r, CY - half, r * 2, half * 2, WOOD);
    box(s, CX - r * 0.7, CY - half, r * 0.5, half * 2, mix(WOOD, "#f4704c", 0.22));
    box(s, CX + r * 0.55, CY - half, r * 0.45, half * 2, mix(WOOD, INK, 0.3));
    if (lid) oval(s, CX, CY - half, r * 0.97, end, WORN_SKIN);
    // A row of tacks round each end, and only the far one once the other side faces the eye.
    for (const row of lid ? [-1, 1] : [-1])
      for (let i = -2; i <= 2; i++) box(s, CX + i * r * 0.4, CY + row * (half - 2) + Math.sign(angle) * -ry * Math.sqrt(1 - (i * 0.4) ** 2), 1, 1, mix(PAPER, WOOD, 0.2));
  });
  if (!lid) actor(c, x, y + half, (s) => drumFace(s, CX, CY, r, EDGE.spin, WORN_SKIN), { sy: ry / r, outline: "none" });
};

/** The storm's own line to the drum, from behind it at (x0, y0) and out through the empty hoop at (hx, hy). The hook always lies along the end of the cord, or iron and cord would look like one bent pipe. */
const haul = (c: Ctx, x0: number, y0: number, hx: number, hy: number, { x, y, viaX, viaY }: NonNullable<EndStage["cord"]>): void => {
  const far = Math.hypot(viaX - x, viaY - y) || 1;
  const along: Pt = [(viaX - x) / far, (viaY - y) / far];
  const [eyeX, eyeY] = [x + along[0] * SHANK_PX, y + along[1] * SHANK_PX];
  const at = (q: number, from: number, via: number, to: number): number => (1 - q) ** 2 * from + 2 * q * (1 - q) * via + q ** 2 * to;
  inFront((dx, dy, col, hi) => {
    cord(c, (q) => [x0 + (hx - x0) * q + dx, y0 + (hy - y0) * q + dy], col, hi);
    cord(c, (q) => [at(q, hx, viaX, eyeX) + dx, at(q, hy, viaY, eyeY) + dy], col, hi);
    barb(c, x + dx, y + dy, col, hi, along);
  });
};

/** Everything after the last blow but the cat. World space, just behind it. */
export const drawEnd = (c: Ctx, e: EndStage, p: Scene["palette"], t: number, particles: boolean): void => {
  const { storm, drum, stroke, cord: line, cover } = e;
  if (cover) drawBed(c, cover.x, cover.y, p, cover.sunk);
  const [dx, dy] = placeOf(storm, HOOP_PLACE);
  const [hx, hy] = [storm.x + dx, middleOf(storm) + dy];
  // The rings, the stroke and its own line pass behind the storm, to keep its face clear.
  if (particles && e.homeS !== null) homeRings(c, hx, hy, storm.y, e.homeS);
  if (line) haul(c, storm.x, middleOf(storm), hx, hy, line);
  if (particles && stroke) gift(c, stroke, hx, hy, e.homeS);
  const hung = Array.from({ length: 8 }, (_, i) => (i === HOOP_PLACE ? e.full : (i < HOOP_PLACE ? i : i - 1) < e.back));
  for (const d of e.loose) {
    const place = hangsIn(storm, d);
    if (place < 0) drumFace(c, d.x, d.y, RING.drum, d.spin);
    else hung[place] = true;
  }
  sitting(c, e, hung, t);
  if (particles) for (const { x, y, k } of e.wake) disc(c, x, y, WAKE_R_PX * (1 - k) + 0.5, "#ffffff");
  if (!drum) return;
  if (drum.left > 0) tumbling(c, drum, p);
  else drumOnEdge(c, drum.x, drum.y, TIPPED_R_PX, storm.face * TIPPED_DEEP_PX * drum.aside, drum.spin, WORN_SKIN);
};
