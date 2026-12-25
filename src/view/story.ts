import { SHAPES } from "../sim/enemies";
import type { Arrival, Game } from "../sim/game";
import { WORLD_H, WORLD_W, type Block, type EnemyKind, type Ledge } from "../sim/levels";
import { stepPlayer, type Player } from "../sim/player";
import { clamp, NO_INPUT, type GameEvent } from "../sim/types";
import { TUNING as T } from "../tuning";

/**
 * The storm has lost one of its eight drums and fishes the town for it. The cat sleeps on it.
 * This file decides when and where all of that happens. It reads the game and never changes it,
 * and it draws and plays nothing: the painters read the views below, the effects and the sound get the cues.
 */
export type Find = "hat" | "tub" | "bucket" | "kettle" | "umbrella" | "wheel";
/** Something to hear or feel, once. x and y are in the world. */
export type Cue =
  /** paws: the cat has only stepped or dropped onto it. */
  | { t: "bed"; x: number; y: number; paws?: "step" | "drop" }
  | { t: "knock"; on: Find | "moon"; x: number; y: number }
  /** A lunge at an enemy while it still hangs. dx is the way the lunge goes. */
  | { t: "clank"; x: number; y: number; dx: number }
  | { t: "ropeFalls" }
  | { t: "crab"; x: number; y: number }
  | { t: "drumsFall"; x: number; y: number }
  | { t: "sits"; x: number; y: number }
  | { t: "drumBack"; n: number; x: number; y: number }
  /** The umbrella meets the drum, or the storm lets down its hook for it. */
  | { t: "gift"; x: number; y: number; hauled: boolean }
  | { t: "home"; x: number; y: number }
  | { t: "leaves"; x: number; y: number }
  | { t: "sleep" };

/** The line hanging by itself behind the clouds. View px. y is the bend of the hook. faint is how far it has faded back behind a fight, 0 to 1. */
export interface RestingView {
  x: number;
  y: number;
  slack: number;
  faint: number;
}
/** Something on the hook, hanging by its top at (x, y). awake: whoever lives in it has shown, and face is the way that one looks. */
export interface HungView {
  what: Find;
  x: number;
  y: number;
  awake: boolean;
  face: 1 | -1;
}
/** The same line in the storm's teeth, or let down from above the clouds with something on it. shake is px sideways. heave is how far the storm hauls itself up on it, in px. falling: the rope has been let go. */
export interface LineView extends Omit<RestingView, "faint"> {
  shake: number;
  find: HungView | null;
  onMoon: boolean;
  heave: number;
  falling: boolean;
}
/** The storm itself, leaning out of the clouds with the line in its teeth. View px. (x, y) is between its eyes. */
export interface SeekerView {
  x: number;
  y: number;
  /** Where its pupils are, as shares of the eye from the middle. */
  look: [number, number];
  /** The middle of the empty hoop, in px from between its eyes, and its radius: it is swung out towards us to try things on. */
  hoop: [number, number];
  hoopR: number;
  /** How far its drums tremble, in px. */
  tremor: number;
  /** It hauls with its eyes shut. */
  strains: boolean;
  /** It steams at what it could not have: how far that has got, 0 to 1, or null. */
  fumes: number | null;
}
/** World px, all below. y is the feet. The Kettle hangs in front of the roof, and a lost umbrella behind it, over the town. A jump and a lunge reach both. */
export interface HangingView {
  kind: "kettle" | "kasa";
  x: number;
  y: number;
  face: 1 | -1;
  shake: number;
  /** How far a blow has swung it on its cord, in px sideways. */
  swing: number;
  /** Until then it is only an old kettle, or an old umbrella. */
  awake: boolean;
  /** Where its cord comes into the view. */
  cordX: number;
}
export interface BedView {
  x: number;
  y: number;
  up: number;
}
/** A hook going up without its load: its bend, and what it had on it. */
export interface EmptyHookView {
  kind: HangingView["kind"];
  x: number;
  y: number;
}
/** lid: px above the crab's back, 0 once it is on. */
export interface CrabView {
  x: number;
  y: number;
  face: 1 | -1;
  age: number;
  lid: number;
}
export interface CatStage {
  x: number;
  y: number;
  face: 1 | -1;
  look: "open" | "shut" | "glad";
  lying: "asleep" | null;
  airborne: boolean;
  angle: number;
  open: number;
}
export interface EndStage {
  /** y is the roof it sits on; up is px above its seat. face points at the cat. settled goes from 0, still drawn up to fight, to 1. squash 1 is at rest. */
  storm: { x: number; y: number; up: number; face: 1 | -1; look: [number, number]; lid: number; settled: number; squash: number };
  /** Drums loose on the tiles or in the air. */
  loose: { x: number; y: number; spin: number }[];
  /** How many of the seven hang in place, and whether the eighth does. */
  back: number;
  full: boolean;
  /**
   * The bed, tipped up: its middle. lit is how far it has come out of the dim of the roofs, 0 to 1. left is how far
   * it still has to turn over before its face shows, in radians, and aside is how far it has then turned to show its
   * staves too, 0 to 1. Null before it tips and once home.
   */
  drum: { x: number; y: number; spin: number; lit: number; left: number; aside: number } | null;
  /** What the cat had over its bed, left on the tiles when that hops up: its middle, and how far it has sunk, 0 to 1. */
  cover: { x: number; y: number; sunk: number } | null;
  /** Where the bed has just been on its way over the storm's head, and how old that is, 0 to 1. Empty on any other way. */
  wake: { x: number; y: number; k: number }[];
  /** Brush stroke from the cat to the hoop, 0 to 1, and how far it rises above a straight line in px. */
  stroke: { x0: number; y0: number; k: number; arc: number } | null;
  /** The storm's own line, if it has to fetch the drum itself: the bend of the hook, and the point the cord from the hoop curves by on its way there. */
  cord: { x: number; y: number; viaX: number; viaY: number } | null;
  /** Where the key goes, and the middle of the drum under it. */
  key: { x: number; y: number; drumY: number } | null;
  /** Seconds since home, or null. */
  homeS: number | null;
}

/** The place on the ring of eight that has nothing in it. */
export const HOOP_PLACE = 1;
/** Middle of hanging place i of eight, from the middle of the ring. */
export const place8 = (i: number, rx: number, ry: number): [number, number] => {
  const a = Math.PI * (0.965 + (i / 7) * 1.07);
  return [Math.cos(a) * rx, Math.sin(a) * ry - 2];
};

// ------------------------------------------------------------------ Curves

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** How far v has got from one number to the other, 0 to 1. A start still to be decided is Infinity, and gives 0. */
const share = (v: number, from: number, to: number): number => (v <= from ? 0 : clamp((v - from) / (to - from), 0, 1));
const smooth = (k: number): number => k * k * (3 - 2 * k);
const easeOut = (k: number): number => 1 - (1 - k) ** 3;
/** Up and back down again, for a hop or a bounce. */
const hump = (k: number): number => Math.sin(k * Math.PI);
/** A knock, still trembling this many seconds after it. */
const TREMBLE = { px: 2, perS: 70, fadeS: 0.22 };
const tremble = (sinceS: number): number =>
  sinceS < 0 ? 0 : TREMBLE.px * Math.cos(sinceS * TREMBLE.perS) * (1 - share(sinceS, 0, TREMBLE.fadeS));

// ------------------------------------------------------------------ The line

/** Top of the view, in the world. */
const VIEW_TOP = WORLD_H - 270;
/** The bend of the hook, down the view: at rest, and behind the rooftops. */
const LINE_Y = { rest: 98, town: 215 };
/** How far the hook and its cord swing at rest, in px, and how fast. */
const SWAY = { px: 3, slackPx: 6, perS: 1.4 };
/** Held out to one side the cord sags by this share of the way. */
const SAGS = 0.16;
/** Whenever this very hook is needed elsewhere it is drawn up out of the sky: this far, this quickly. */
const CALLED = { upPx: 70, s: 0.25 };
/** In a fight the resting hook fades back in this many seconds. */
const FAINT_S = 0.6;
/**
 * One look for the drum, in seconds from the end of the wave: the find comes up, the empty hoop is swung over to it, it does
 * not fit, and the hoop is taken off it again. The find stays on the hook.
 */
const FISH_S = { down: 0.24, up: 0.5, over: 0.44, knock: 0.62, off: 1.14, end: 1.4 };
/**
 * What the storm has no use for hangs in the sky until the first enemies of the next wave are on their way. Then it slips off the hook
 * and falls behind the town, and the hook goes up after a moment. If that wave begins with one of its own kind, somebody turns out to
 * live in it, this long before, and the same hook then carries it over to where it is let go.
 */
const DROPPED = { fallPxS2: 900, hookUpS: [0.12, 0.45], upPx: 150 } as const;
const WAKES_S = 0.45;
/**
 * While the cat chooses a charm the find is drawn up until its foot is this far down the view, above the signs, and is let down again after.
 * A bargain has a taller sign. perS is how quickly.
 */
const OVER_SIGNS = { footPx: 86, bargainFootPx: 64, perS: 14 };
/** From the point each find hangs by to its middle, so that it is held up level with the hoop. That is half of it. */
const FIND_MIDDLE_PX: Record<Find, number> = { hat: 13, tub: 22, bucket: 20, kettle: 23, umbrella: 17, wheel: 24 };
/**
 * None of them fits. sagPx is how far its weight pulls it and the hoop down, and offPx how far under its middle the hoop ends up.
 * The bucket is so small that it rattles about in the hoop. The rest sit on top of it: too wide, too heavy, or with a spout or a handle in the way.
 */
const FIT: Record<Find, { sagPx: number; offPx: number }> = {
  hat: { sagPx: 3, offPx: 18 },
  tub: { sagPx: 12, offPx: 20 },
  bucket: { sagPx: 1, offPx: 3 },
  kettle: { sagPx: 9, offPx: 15 },
  umbrella: { sagPx: 4, offPx: 17 },
  wheel: { sagPx: 11, offPx: 18 },
};
/** It drops onto the hoop this fast and settles like a spring. The storm's head goes down by this share of the way. */
const SAG = { perS: 21, fades: 7, headShare: 0.4 };
/**
 * The storm over the town, in px of the view: how far down its eyes are, and from between them to its teeth and to the empty hoop.
 * It comes down out of the clouds from fromPx higher in this many seconds, and goes back up in as many. It and its drums reach
 * halfPx to each side, and it keeps all of that clear of the clock, and where there is room of the hearts, which end at heartsPx.
 */
export const SEEKER = { eyesY: 30, teeth: 22, hoop: { dx: -38, dy: 60, r: 13 }, fromPx: 125, s: 0.28, halfPx: 78, heartsPx: 84 };
/** It swings the hoop in under its teeth for whatever hangs there, this far below its eyes, and out towards us, so that it looks this big. */
const TRY_ON = { dy: 66, r: 20 };
/** On the first roof the high washing would hide what it has found. It keeps the middle of that this far from the end of the line, where it can. */
const CLEAR_OF_CLOTH_PX = 28;
/** Cloth hung higher than this, in the world, is in the way. */
const HIGH_CLOTH_Y = 220;
/** The washing under it, poles and all, reaches this far up from its ledge, this far down, and this far past either end. */
const WASHING_PX = { up: 16, down: 46, past: 4 };
/** When it goes back up: from the end of a wave, and from the hush before the last fight. */
const SEEKER_LEAVES_S = { fishing: 1.4, hush: 0.95 };
/** After dropping a find it looks at the empty hoop this long, then at the cat. */
const RUEFUL_S = 0.2;
/** Its pupils are at the edge of the eye for anything this far off, in px, and get there about this fast. */
const STARE = { farPx: 55, x: 0.72, y: 0.86, perS: 16 };
/** A knock on the hoop swings it this far. */
const HOOP_SWING_PX = 5;
/** Free of its load the hook jumps up and swings to and fro, in px. It never gets as high as the storm's face. */
const RECOIL = { upPx: 12, swingPx: 6, highestY: 79 };
/** The middle of the moon, down the view and from the resting hook. */
export const MOON = { dx: 2, y: 118 };
/**
 * The two tries at the moon. First it does what it does with everything: the hook at the top (bendPx from the middle), the hoop held
 * against it, which is too small (hoopR), and a tug or two. The second time it means it. It leans down, forces the hoop round the whole
 * moon, gets the hook under it, and hauls with its eyes shut until something gives, which is never the moon.
 * tugsS is when it pulls and tugS how long, heavePx how far that lifts the storm, slipS when the hook slips off, and swingPx how far that and the hoop swing then.
 */
const TRIES = {
  patient: { bendPx: -21, hoopR: 23, leansPx: 0, tugsS: [0.5, 0.85], tugS: 0.26, heavePx: 7, slipS: 1.16, swingPx: 14, hauls: false },
  angry: { bendPx: 33, hoopR: 34, leansPx: 8, tugsS: [0.44], tugS: 0.12, heavePx: 15, slipS: 1.02, swingPx: 32, hauls: true },
};
type Try = (typeof TRIES)[keyof typeof TRIES];
/** The hoop is swung over to the moon between these, and is back this long after the hook has slipped. */
const MOON_HOOP_S = { from: 0.24, to: 0.44, back: 0.24 };
/** Hauling, the line hums: this far, this fast. */
const HUM = { px: 1.6, perS: 80 };
/** When nothing holds it any more the storm shoots up this much further, and is down again after this long. */
const LETS_FLY = { px: 9, s: 0.34 };
/** It steams between these, in seconds after the hook has slipped. */
const FUMES_S = [0.04, 0.6] as const;
/** The hook is lifted this far before it comes down on the moon. */
const MOON_LIFT_PX = 14;
/** The rope is let go this long into the hush, falls, and has this much of itself to follow. */
const LET_GO = { afterS: 0.5, fallPxS2: 1700, ropePx: 210 };

type Bait = { what: Find | "empty" } | { what: "moon"; try: Try };
/** What it finds after each wave. A wave that is not here has something else to look at. */
const FINDS: Partial<Record<number, Bait>> = {
  0: { what: "hat" },
  2: { what: "tub" },
  3: { what: "bucket" },
  4: { what: "moon", try: TRIES.patient },
  5: { what: "moon", try: TRIES.angry },
  6: { what: "kettle" },
  8: { what: "umbrella" },
  9: { what: "wheel" },
  10: { what: "empty" },
};
const knocksOf = (bait: Bait): readonly number[] => (bait.what === "moon" ? bait.try.tugsS : bait.what === "empty" ? [] : [FISH_S.knock]);

// ------------------------------------------------------------------ Lowered on the hook

/** How far down the view their feet come, in px: clear of the hearts, the charms and the scroll with the wave's name, hook and all. */
const LOWERED_PX: Record<HangingView["kind"], number> = { kettle: 122, kasa: 114 };
const isLowered = (kind: EnemyKind): kind is HangingView["kind"] => kind in LOWERED_PX;
/** Shares of the warning before they arrive: lowered, or carried over, then awake, and pulled up to be thrown down. */
const LOWERED = { down: 0.3, over: 0.6, wakes: 0.45, up: 0.8 };
/** From the hook down to its feet, and how far to one side of it the cord comes into the view. */
export const HOOK_TO_FEET_PX = 44;
const CORD_DX = 14;
/**
 * The Kettle passes the hearts, the charms and the clock on its way in and out of the view, so up there it keeps this far to the
 * inside of them, legs and spout and all. Below this height of its feet, in px of the view, it comes across to where it lands.
 */
const KETTLE_CLEAR = { halfPx: 42, feetPx: 104 };
/** Feet at this height are out of view, and so is everything above them. */
const OUT_OF_VIEW_PX = -12;
/** The short warning of a retry has no time for a knock, and everybody knows by then who is in there. */
const KNOCK_NEEDS_S = 0.5;
/** Rid of its load the hook swings down into view once, empty, and goes up. */
const EMPTY_HOOK = { downPx: 58, s: 0.5 };
/** The middle of the cat above its feet, as the rules have it for a lunge. */
const CAT_MIDDLE_PX = 9;
/** A lunge at whoever still hangs does nothing but ring, and swing it this far and back, this fast, for this long. */
const STRUCK = { px: 22, perS: 11, fadeS: 0.6 };

// ------------------------------------------------------------------ The bed

/** Where the bed lies on each roof. On the practice roof it is out of the way of the lanterns. */
const BED_X = { title: 196, laundry: 320, towers: 180, mast: 284 };
/** Its height, so how high a cat sleeps on it. */
const BED_TALL_PX = 8;
/** Paws within this much of its middle are on it. */
const BED_HALF_PX = 15;
/** The storm's hanging drums answer the cat's step on it: after this long they tremble this far, this fast, for this long. */
const ANSWER = { afterS: 0.25, px: 1, perS: 45, fadeS: 0.5 };
/** With no bed under it the cover sinks to the tiles in this long. */
const COVER_SINKS_S = 0.26;
/** What a slam does to it. */
const BED_HOP = { px: 6, s: 0.25 };
/** The roofs the cat arrives on early enough to lie down, by their first wave. */
const NAP_WAVES: readonly number[] = [0, 4];
const NAP_S = 0.9;
/** Getting down from the bed. */
const GET_UP_S = 0.1;
/** The umbrella held overhead by a standing cat, and lowered behind its back, for a cat that faces right. */
const UMBRELLA_UP = -Math.PI / 2 + 0.12;
const UMBRELLA_LOW = 2.75 - Math.PI * 2;
/** Slid under the edge of the last drum, and swung up after it: a toss, not a blow. */
const UMBRELLA_UNDER = 0.3;
const UMBRELLA_AFTER = -0.95;
const TOSS_S = 0.16;

// ------------------------------------------------------------------ The Kettle's crab

/** Seconds after the last blow: it comes out from under the kettle, the lid lands on it, and it sets off again. */
const CRAB_S = { out: 0.5, lid: 0.75, on: 0.92 };
const CRAB = { pxS: 90, fromPx: 18, fallPxS2: 900 };
/** Where the lid has got to when the crab comes out, in px above its back. It is on its way down. */
const LID_UP_PX = 66;

// ------------------------------------------------------------------ The ending

/** When everything happens, in seconds since the last blow. */
interface Beats {
  /** From the first drum letting go to the last one lying still. */
  drop: [number, number];
  fall: [number, number];
  /** From the first drum hopping up to the last one in place. */
  back: [number, number];
  /** The bed hops as well, when all of them are back and nothing else moves. It has nowhere to go. */
  tip: [number, number];
  /** When its eyes go to the drum, and when the key appears. Null when nobody is asked. */
  glance: number | null;
  key: number | null;
  /** When the cat gives the drum, unasked or not at all. */
  gift: number;
  /** From the lunge to the blow, and from the blow to the hoop. */
  lungeS: number;
  flyS: number;
  /** From home to the sky beginning to clear, and to the umbrella swinging up. */
  clearsS: number;
  restS: number;
}
const FIRST: Beats = {
  drop: [0.1, 0.8],
  fall: [0.45, 0.95],
  back: [1.15, 1.85],
  tip: [2.2, 2.95],
  glance: 3.05,
  key: 3.6,
  gift: Infinity,
  lungeS: 0.2,
  flyS: 0.8,
  clearsS: 0.55,
  restS: 2.2,
};
const LATER: Beats = {
  drop: [0.1, 0.5],
  fall: [0.35, 0.7],
  back: [0.7, 0.95],
  tip: [0.97, 1.2],
  glance: null,
  key: null,
  gift: 1.25,
  lungeS: 0.08,
  flyS: 0.32,
  clearsS: 0,
  restS: 0.45,
};

/** Presses do nothing before this. Then they hurry the scene along, this many times as fast. */
const PRESS_FROM_S = 0.9;
const HURRY = 8;
/** The key has to be up this long before a press gives the drum, so a hammered one never does. */
const KEY_READ_S = 0.35;
/** With no press for this long the storm lets its hook down and hauls the drum up itself. */
const PATIENCE_S = 6;
export const HAUL_S = { catches: 0.4, hook: 0.56, up: 1.2 };
/** Hand over hand: along the tiles to the foot of the hoop, and then up into it. */
export const HEAVES = 3;
/** Shares of a heave: the cord is tight from here, and the drum has come as far as it will. The rest is for a new grip, with the cord slack. */
const GRIP = { tight: 0.15, pulled: 0.7 };
/**
 * How the hook is thrown and the drum fetched, in px: how high the throw rises over the higher end, how far the bend of the hook is
 * from the drum's middle, how far short of the hoop the drum is lifted from, how far it bows out to clear the drum hanging
 * below, and how far it goes while it falls off a higher roof. A slack cord drops this share of the way out, and then lies nearly level.
 */
const HAUL = { throwPx: 44, holdsPx: 6, footPx: 22, bowPx: 8, fallsPx: 16, dropsAt: 0.3 };
/** The canopy wipe, and the share of it at which the view is covered and the picture changes. */
const WIPE_S = 1.05;
const COVERED = 0.45;
/** On a first finish the picture has this long to itself. The result card goes by its own clock and unrolls at 3. */
const PICTURE_ALONE_S = 1.4;
const CARD_AT_S = 3;
/**
 * Everything on the card is in place, the seal last, and the way back to the title is offered. Once the card has unrolled, a press before
 * this brings the rest up at once, and a jump after it leaves: no press goes unanswered in between.
 */
export const CARD_FULL_S = 4.75;
const CARD_UNROLLS_S = 0.5;
/** A card that a press has completed can be read this long before a jump takes it away, but never longer than it would have taken to fill by itself. */
const CARD_READ_S = 1;

/** The cat is taken to where it will stand, looked for at most this long after the last blow. */
const SETTLE_S = 1.6;
/** It sits about this far from the cat, and never nearer than leastPx, with this much of the middle roof under it either way. The bed is clear of its drums, so that everybody sees that move. */
const SEAT = { fromCatPx: 190, leastPx: 117, left: 203, right: 437, fromBedPx: 81 };
/** Middle of its ring above the tiles, half its width and height, and how big the drums on it are. */
export const RING = { up: 36, rx: 62, ry: 50, drum: 10 };
/** With less than this between the cat and the storm there is no room for a throw. Then the bed coming down makes the cat hop back as far as that, or further if the lightning rod is in the way: how high, and between these shares of the bed's way. */
const STARTLED = { roomPx: 155, hopPx: 11, over: [0.5, 0.95] } as const;
/** The bed on its edge: how far from the cat, never nearer than leastPx, its middle above the tiles, and how it is turned. */
export const EDGE = { fromCatPx: 34, leastPx: 24, upPx: 12, spin: 0.4 };
/** The lightning rod is no place for the drum or its key: this far clear of the middle of it. */
const ROD_CLEAR_PX = 26;
/** Room beside a step in the roofs, or their end, for a drum and for a cat. */
const STEP_ROOM_PX = { drum: 13, cat: 8 };
/** Thrown up by the last blow, at least this high, before it falls. */
const THROWN_PX = 56;
const STUNNED = { px: 2, perS: 70 };
const SQUASH = { by: 0.08, perS: 22, fades: 9 };
/** The seven places with a drum, from the hoop's side round, and the order they let go in, from the outside in. */
const PLACES = [0, 2, 3, 4, 5, 6, 7];
const LETS_GO = [0, 6, 1, 5, 2, 4, 3];
/** Where each would come to lie, in px from the storm. Below 0 is on the cat's side. */
const LIES_PX = [-76, -118, -98, 76, 134, 98, 118];
/** They roll on until they are this clear of the storm, of the bed and where it will stand, of the cat, and of each other. */
const LIES_CLEAR = { stormPx: 70, bedPx: 27, catPx: 20, apartPx: 16 };
/** Shares of the drop: one drum's fall, and its bounce. And its hop back up, as a share of all seven. */
const DROP = { fall: 0.4, bounce: 0.2, bouncePx: 9, hop: 0.23, hopPx: 24 };
/** How a drum on the ring is turned. */
const hungSpin = (place: number): number => place * 0.8 + 0.3;
/**
 * The bed goes up as the bed it was, out of the dim, and turns over once, slowly, between these shares of its way: a quarter
 * turn, from its side to the face it has been lying on. It goes higher the further it has to go, and bows away from the storm.
 */
export const TUMBLE = { rad: Math.PI / 2, litS: 0.16, over: [0.22, 0.72], px: 46, perPx: 0.12, asidePx: 10, bouncePx: 4, bounceS: 0.14 } as const;
/**
 * In a narrow view the storm can end up between the bed and the cat. Then the bed turns over above its own place, and
 * goes over the storm's head, this high above the tiles. That takes this much longer. The shares are of its whole way,
 * passes is when it is right over the storm. clears is a share of the way up, and falls one of the way across.
 */
const OVERHEAD = { s: 0.5, upPx: 113, archPx: 8, rises: 0.42, clears: 0.35, passes: 0.65, over: [0.1, 0.42], falls: 0.5 } as const;
/** With the storm's head in its way, the bed takes longer, and everything after it waits. */
const FIRST_OVERHEAD: Beats = { ...FIRST, tip: [2.2, 2.95 + OVERHEAD.s], glance: 3.05 + OVERHEAD.s, key: 3.6 + OVERHEAD.s };
/** On a later finish the card cannot wait, so there is less rest after that long way instead. */
const LATER_OVERHEAD: Beats = { ...LATER, back: [0.7, 0.9], tip: [0.92, 1.62], gift: 1.63, restS: 0.26 };
/** Going over the storm's head the bed leaves dots behind, so that the eye can follow it: one this often, each for this long. */
const WAKE = { everyS: 0.035, s: 0.42 };
/** The bed stirs at each of the seven coming back, a little higher every time: the first hop and what each adds, in px, and how long one takes. */
const STIR = { px: 1, addPx: 0.5, s: 0.09 };
/** While it is waiting to be given back it rocks towards the hoop with each look at it, this far in px. */
const ROCK = { px: 3, s: 0.45 };
/** How far the drum's way home rises above a straight line, in px: a share of how far off the hoop is, within these. The brush stroke follows it. */
const FLIGHT_ARC = { share: 0.55, leastPx: 14, mostPx: 62 };
/** The cat takes this long to lower its umbrella, or to put it up. */
const RAISE_S = 0.25;
/** It stays pointed at the last drum this long after that is home. */
const POINTS_S = 0.3;
/** It puts all of itself into the toss: where it stands from the drum, and the small hop after. */
const FOLLOW = { fromDrumPx: 15, hopPx: 6, s: 0.4 };
/** From a higher roof it hops down to the drum: how high, and the shares of the lunge when it is across and when it starts to drop. */
const HOP_DOWN = { px: 9, across: 0.7, drops: 0.5 };
/** The key hangs over the drum: its middle is this far above the drum's. */
const KEY_UP_PX = 46;

/** Where its pupils go, towards the cat and down, -1 to 1, and how long they take. */
type Gaze = readonly [towards: number, down: number];
const GAZE = { ahead: [0, 0.15], drum: [0.95, 0.75], away: [-0.8, -0.1], follow: [0.4, 0], hoop: [0.75, -0.55], off: [-0.3, -0.7] } satisfies Record<string, Gaze>;
const SLIDE_S = 0.08;
const GLANCE_S = 0.42;
/** All seven back, it looks at the place that is still empty, this soon after the last. */
const MISSES_AFTER_S = 0.08;
/** It cannot help looking again, this often, while it waits. */
const GLANCE_EVERY_S = 2;
/** Its lids as it sits, and as it sees its drum come. It shuts its eyes this long when that is home. */
const LIDS = { tired: 0.42, hoping: 0.12, dropS: 0.25, shutS: 0.9 };
/** Seconds after home: it lifts off, looks back once, and goes. */
const LEAVE = { s: 0.7, liftPx: 12, liftS: 0.35, backS: 0.3, goS: 0.62, upPxS2: 950, asidePx: 46 };

/** Rain left while it sits, and how soon it stops for good. */
const THIN_RAIN = { share: 0.4, s: 0.5 };
const RAIN_ENDS_S = 0.5;
const SUNRISE_S = 1.4;
/** The camera shifts this long, until all of the ring and the cat are this far inside the view. */
const PAN = { s: 0.4, ringPx: 84, catPx: 24 };

/** What was settled at the last blow, and what the player has done since. All times are on the ending's own clock. */
interface Ending {
  beats: Beats;
  /** From the cat to the storm. */
  dir: 1 | -1;
  /** Where the cat comes down, and where it watches from. */
  catX: number;
  standX: number;
  seat: number;
  /** Where the last blow caught it. up is from its seat. */
  from: { x: number; up: number };
  drum: { x: number; y: number };
  /** The bed has to go over the storm's head to get there. */
  overhead: boolean;
  lies: { x: number; y: number }[];
  /** How far presses have put this clock ahead of the game's. */
  aheadS: number;
  hurried: boolean;
  /** The cat has its feet on something and has lowered its umbrella since then. */
  standsAt: number | null;
  gift: { at: number; hauled: boolean; x: number; y: number } | null;
  homeAt: number;
  wipeAt: number;
  cardAt: number;
  /** A jump has asked for the title. It is granted from readAt on. */
  leaving: boolean;
  readAt: number;
  told: Set<string>;
}

/** Somebody on the way down on the hook. */
interface Lowered {
  kind: HangingView["kind"];
  /** The warning it came with, in seconds. */
  warnS: number;
  knocked: boolean;
  /** Where it hung already, by its feet in the world. */
  from: { x: number; y: number } | null;
  /** The last lunge at it: how long ago, and which way that went. */
  struck: { s: number; dx: number } | null;
}

/** How far the sky with its moon has moved to the left with the camera. It ends with the world, though the camera may look a little past that. */
export const skyShift = (camX: number, viewW: number): number => Math.round((clamp(camX, 0, WORLD_W - viewW) * 0.05) % 60);

export class Story {
  /** Set before the win event is passed on. True once a run has been finished before. */
  brief = false;
  cues: Cue[] = [];
  /** Where the clock and the wave's number begin, in px of the view. The storm keeps its face clear of them, unless it leans out below them, as in a tall picture. */
  clockX = Infinity;
  leansBelow = false;
  /** Where the hearts and the charms end, in px of the view. */
  heartsEndX = 0;
  /** The swing of the resting hook. It stops while something is about to strike. */
  private swayS = 0;
  /** How far the resting hook has left the sky, 0 to 1. */
  private calledAway = 0;
  /** after is the wave it fishes after. wokeS is how long whoever lives in the find has been up, and goneS how long ago it was dropped. */
  private fishing: { bait: Bait; after: number; s: number; wokeS: number | null; goneS: number | null } | null = null;
  /** How far the find is drawn up out of the way of the signs, in px. */
  private raisedPx = 0;
  /** How far the resting hook has faded back, 0 to 1. */
  private faint = 0;
  /** The storm over its line: where, on which side of the high washing, how far out of the clouds from 0 to 1, and where it looks. */
  private leaning = { x: 0, side: "right" as "left" | "right", out: 0, look: [0, 0] as [number, number] };
  /** Seconds since the hush before the last fight. */
  private hushS: number | null = null;
  /** Everything being lowered. */
  private lowered = new Map<Arrival, Lowered>();
  /** The lunge that is going on has rung something already. */
  private rung = false;
  private emptyHooks: { kind: HangingView["kind"]; x: number; s: number }[] = [];
  private hopS: number | null = null;
  /** Whether the cat's paws are on the bed, whether they were on anything, and how long ago they came down on the bed. */
  private paws = { onBed: true, grounded: true, sinceS: Infinity };
  /** The last wave begun since the title. Trying one again is not arriving. */
  private lastWave = -1;
  private arrived = false;
  /** The nap on arriving, and how long the cat has been up from it. */
  private nap: { upS: number | null } | null = null;
  private tenant: { x: number; y: number; face: 1 | -1; edge: number; floor: number; s: number } | null = null;
  private ending: Ending | null = null;
  private lastModeS = 0;

  constructor(private game: Game) {}

  on(e: GameEvent): void {
    if (e.t === "arena") this.newRoof();
    else if (e.t === "wave") {
      if (this.arrived && NAP_WAVES.includes(e.index) && e.index !== this.lastWave) this.nap = { upS: null };
      this.arrived = false;
      this.lastWave = e.index;
    } else if (e.t === "clear") {
      const bait = FINDS[e.index];
      this.fishing = bait ? { bait, after: e.index, s: 0, wokeS: null, goneS: null } : null;
    } else if (e.t === "hush" && this.game.lastFight) this.hushS = 0;
    else if (e.t === "slam") this.hopS = 0;
    else if (e.t === "spawn" && isLowered(e.kind)) this.emptyHooks.push({ kind: e.kind, x: e.x, s: 0 });
    else if (e.t === "kill" && e.kind === "kettle") this.evict(e.x);
    else if (e.t === "win") this.finish(e.x, e.y);
  }

  /** The cat is on another roof, or on the same one again. What the storm last found comes along to the next one. */
  private newRoof(): void {
    const { mode, waveIndex } = this.game;
    const kept = mode === "wave" && this.fishing?.after === waveIndex - 1 ? this.fishing : null;
    this.clear();
    this.fishing = kept;
  }

  private clear(): void {
    this.fishing = null;
    this.calledAway = 0;
    this.leaning.out = 0;
    this.hushS = null;
    this.lowered.clear();
    this.emptyHooks = [];
    this.hopS = null;
    // One that starts out on it has not stepped on it.
    this.paws = { onBed: true, grounded: true, sinceS: Infinity };
    this.nap = null;
    this.tenant = null;
    this.ending = null;
    this.arrived = true;
    if (this.game.mode === "title") this.lastWave = -1;
  }

  /** Once a frame, after game.advance and on(). */
  step(dt: number): void {
    const g = this.game;
    if (!g.enemies.some((e) => e.state === "windup")) this.swayS += dt;
    this.stepLine(dt);
    this.stepSeeker(dt);
    this.stepLowered(dt);
    this.stepBed(dt);
    // The body it comes out from under is held through the hit stop as well.
    this.stepTenant(g.freezeS > 0 ? 0 : dt);
    this.stepEnding();
  }

  private inWorld(x: number, y: number): { x: number; y: number } {
    return { x: this.game.camX + x, y: VIEW_TOP + y };
  }

  // ---------------------------------------------------------------- The line

  private stepLine(dt: number): void {
    const { mode, enemies, arrivals } = this.game;
    const needed = this.seeking || this.fishing !== null || this.lowered.size > 0 || this.emptyHooks.length > 0;
    this.calledAway = clamp(this.calledAway + ((needed ? 1 : -1) * dt) / CALLED.s, 0, 1);
    const fight = mode === "wave" && enemies.length + arrivals.length > 0;
    this.faint = clamp(this.faint + ((fight ? 1 : -1) * dt) / FAINT_S, 0, 1);
    if (this.hushS !== null) {
      const was = this.hushS;
      this.hushS += dt;
      if (was < LET_GO.afterS && this.hushS >= LET_GO.afterS) this.cues.push({ t: "ropeFalls" });
    }
    this.raisedPx = mix(this.raisedPx, this.overSignsPx, 1 - Math.exp(-dt * OVER_SIGNS.perS));
    const f = this.fishing;
    if (!f) return;
    const was = f.s;
    f.s += dt;
    const { what } = f.bait;
    if (what !== "empty")
      for (const at of knocksOf(f.bait)) if (was < at && f.s >= at) this.cues.push({ t: "knock", on: what, ...this.inWorld(this.leaning.x, MOON.y) });
    // With nothing on the hook it stays out, until the hush in which it lets go of the rope.
    if (what === "moon" && f.s >= FISH_S.end) this.fishing = null;
    if (what === "moon" || what === "empty") return;
    if (this.comesAlive) {
      if (f.wokeS !== null) f.wokeS += dt;
      else if (this.game.modeS >= this.firstArrivalS - WAKES_S) {
        f.wokeS = 0;
        this.cues.push({ t: "knock", on: what, ...this.inWorld(this.leaning.x, this.heldY(what)) });
      }
    } else if (f.goneS !== null) f.goneS += dt;
    else if (fight) f.goneS = 0;
    if (f.goneS !== null && f.goneS >= DROPPED.hookUpS[1]) this.fishing = null;
  }

  /** The wave begins with something that is let down on the hook, so its name must not be in the way. */
  get lowersFirst(): boolean {
    return this.game.wave.groups[0]?.some(isLowered) ?? false;
  }

  /** What hangs there is what the wave begins with. */
  private get comesAlive(): boolean {
    return this.game.mode === "wave" && this.lowersFirst;
  }

  private get firstArrivalS(): number {
    return this.game.bigWave ? T.hushS : T.firstGroupWaitS;
  }

  /** Where the line hangs in the view. On the second roof that is over the moon, which moves a little with the camera. */
  private get restX(): number {
    const { arena, viewW, camX } = this.game;
    if (arena.id === "towers") return 370 - skyShift(camX, viewW);
    return this.clearOfHud(Math.round(viewW * (arena.id === "mast" ? 0.74 : 0.79)));
  }

  /** The nearest place to x for the storm and all its drums, short of the clock, and past the hearts if there is room. */
  private clearOfHud(x: number): number {
    const [left, right] = this.seekerRoom;
    return clamp(x, left, right);
  }
  private get seekerRoom(): [number, number] {
    const right = Math.min(this.game.viewW, this.leansBelow ? Infinity : this.clockX) - SEEKER.halfPx;
    return [Math.min(SEEKER.heartsPx + SEEKER.halfPx, right), right];
  }

  private get highCloth(): Ledge | undefined {
    return this.game.arena.ledges.find((l) => l.spring && l.y < HIGH_CLOTH_Y);
  }

  /**
   * The high washing, in the world, while the storm holds something out over it: in there that is drawn in front. A cat that runs
   * brings the washing along faster than the storm can make way, and a narrow view has no room for both.
   */
  get heldOver(): Block | null {
    const cloth = this.highCloth;
    const f = this.fishing;
    if (!cloth || !f || f.s < FISH_S.up || f.s >= FISH_S.off) return null;
    const { up, down, past } = WASHING_PX;
    return { x: cloth.x - past, y: cloth.y - up, w: cloth.w + past * 2, h: up + down };
  }

  /** The nearest places to either side of the high washing where that hides nothing the storm holds up, with the camera at camX. Null on a roof without. */
  private besideCloth(camX: number): [number, number] | null {
    const cloth = this.highCloth;
    return cloth ? [cloth.x - CLEAR_OF_CLOTH_PX - camX, cloth.x + cloth.w + CLEAR_OF_CLOTH_PX - camX] : null;
  }

  /** Which side of the washing to keep to once the view has come to rest: the one with room for it, or the most, and then the nearer one to x. */
  private sideOfCloth(x: number): "left" | "right" {
    const sides = this.besideCloth(this.game.camRestX);
    if (!sides) return "right";
    const [left, right] = this.seekerRoom;
    const [shortL, shortR] = [Math.max(0, left - sides[0]), Math.max(0, sides[1] - right)];
    return shortL < shortR || (shortL === shortR && x - sides[0] < sides[1] - x) ? "left" : "right";
  }

  /** The nearest place to x on that side of the washing, as far as there is room for it. */
  private clearOfCloth(x: number, side: "left" | "right", camX: number): number {
    const sides = this.besideCloth(camX);
    if (!sides) return x;
    return this.clearOfHud(side === "left" ? Math.min(x, sides[0]) : Math.max(x, sides[1]));
  }

  private hangs(x: number): Omit<RestingView, "faint"> {
    const swing = Math.sin(this.swayS * SWAY.perS);
    return { x: x + swing * SWAY.px, y: LINE_Y.rest, slack: SWAY.slackPx + swing * 2 };
  }

  /** The line behind the clouds. While the storm is out with it in its teeth it is not here, and before the last fight the rope was let go. */
  get resting(): RestingView | null {
    if (this.game.lastFight) return null;
    const rest = this.hangs(this.restX);
    return { ...rest, y: rest.y - CALLED.upPx * smooth(this.calledAway), faint: this.faint };
  }

  /**
   * The line in the storm's teeth. It comes and goes with the storm, unless there is something on it: then the storm goes back up into the
   * clouds, and lets it hang there from above. After a loss the storm lets down another one, in front.
   */
  get line(): LineView | null {
    const { out, x } = this.leaning;
    const kept = this.keptOn;
    if (this.game.mode === "dead" || (out === 0 && !kept)) return null;
    const rest: LineView = { ...this.hangs(x), shake: 0, find: null, onMoon: false, heave: 0, falling: false };
    if (this.hushS !== null && this.hushS > LET_GO.afterS) {
      const y = LINE_Y.rest + (LET_GO.fallPxS2 * (this.hushS - LET_GO.afterS) ** 2) / 2;
      return y > WORLD_H - VIEW_TOP + LET_GO.ropePx ? null : { ...rest, y, falling: true };
    }
    if (kept) {
      const held = this.kept(rest, kept.what, kept.f);
      return kept.f.goneS === null ? held : this.dropped(held, kept.f.goneS);
    }
    const l = this.hushS === null && this.fishing ? this.fished(rest, this.fishing) : rest;
    return { ...l, y: l.y - this.tuckedPx };
  }

  /** The find that is still on the hook although it did not fit. */
  private get keptOn(): { f: NonNullable<Story["fishing"]>; what: Find } | null {
    const f = this.fishing;
    if (!f || f.bait.what === "moon" || f.bait.what === "empty" || f.s < FISH_S.off) return null;
    return { f, what: f.bait.what };
  }

  private fished(rest: LineView, { bait, s }: { bait: Bait; s: number }): LineView {
    return bait.what === "moon" ? this.onMoon(rest, bait.try, s) : this.triedOn(rest, bait.what, s);
  }

  /** The point a find hangs by while it is in the hoop, before its weight tells. */
  private heldY(what: Find | "empty"): number {
    return SEEKER.eyesY + (what === "empty" ? SEEKER.hoop.dy : TRY_ON.dy - FIND_MIDDLE_PX[what]);
  }

  /** How far its weight has pulled the find and the hoop down, in px. */
  private get sagPx(): number {
    const f = this.fishing;
    if (!f || f.bait.what === "moon" || f.bait.what === "empty" || f.s < FISH_S.knock) return 0;
    const s = f.s - FISH_S.knock;
    return FIT[f.bait.what].sagPx * (1 - Math.exp(-s * SAG.fades) * Math.cos(s * SAG.perS)) * (1 - smooth(share(f.s, FISH_S.off, FISH_S.end)));
  }

  /** How far up the find has to go to clear the signs of the charms, in px. */
  private get overSignsPx(): number {
    const { mode, choices } = this.game;
    const what = this.keptOn?.what;
    if (mode !== "choose" || !what) return 0;
    const footPx = choices.some((ch) => ch.also) ? OVER_SIGNS.bargainFootPx : OVER_SIGNS.footPx;
    return Math.max(0, this.heldY(what) + 2 * FIND_MIDDLE_PX[what] - footPx);
  }

  /** Down behind the town, and straight up with something. The hoop swings in for it, one knock, and it does not fit. */
  private triedOn(rest: LineView, what: Find | "empty", s: number): LineView {
    const heldY = this.heldY(what);
    if (s < FISH_S.down) {
      const k = share(s, 0, FISH_S.down);
      return { ...rest, y: mix(LINE_Y.rest, LINE_Y.town, k ** 2), slack: rest.slack + 8 * k };
    }
    // With something on it, it hangs plumb.
    const x = mix(rest.x, this.leaning.x, share(s, FISH_S.down, FISH_S.up));
    const y = mix(LINE_Y.town, heldY, smooth(share(s, FISH_S.down, FISH_S.up))) + this.sagPx;
    if (what !== "empty") return { ...rest, x, y, slack: 0, shake: tremble(s - FISH_S.knock), find: { what, x, y, awake: false, face: 1 } };
    return s < FISH_S.off ? { ...rest, x, y, slack: 0 } : this.recoil(rest, x, heldY, share(s, FISH_S.off, FISH_S.end));
  }

  /** Out of the hoop, and left to hang. It comes up again as the hoop lets go of it, and then sways like the hook alone. */
  private kept(rest: LineView, what: Find, { s, wokeS }: { s: number; wokeS: number | null }): LineView {
    const k = share(s, FISH_S.off, FISH_S.end);
    const x = mix(this.leaning.x, rest.x, smooth(k));
    const y = this.heldY(what) + this.sagPx - this.raisedPx;
    const awake = wokeS !== null;
    return { ...rest, x, y, slack: rest.slack * smooth(k), shake: awake ? tremble(wokeS) : 0, find: { what, x, y, awake, face: awake ? this.facing(x + this.game.camX) : 1 } };
  }

  /** From x in the world to the cat. */
  private facing(x: number): 1 | -1 {
    return this.game.player.x > x ? 1 : -1;
  }

  /** And gone, behind the town. */
  private dropped(l: LineView, s: number): LineView {
    const y = l.y + (DROPPED.fallPxS2 * s ** 2) / 2;
    return { ...l, y: l.y - DROPPED.upPx * share(s, ...DROPPED.hookUpS) ** 2, find: l.find && y < LINE_Y.town ? { ...l.find, y } : null };
  }

  /** The roundest thing of all, and it will not come. */
  private onMoon(rest: LineView, q: Try, s: number): LineView {
    const settled = smooth(share(s, 0, FISH_S.down));
    // Holding on to something that does not sway, it cannot sway either.
    const x = mix(rest.x, this.moonX, settled);
    const bendY = MOON.y + q.bendPx;
    const flies = LETS_FLY.px * hump(share(s, q.slipS, q.slipS + LETS_FLY.s));
    const leans = q.leansPx * settled;
    if (s >= q.slipS) {
      const left = 1 - smooth(share(s, q.slipS, q.slipS + LETS_FLY.s));
      return { ...this.recoil(rest, x, bendY, share(s, q.slipS, FISH_S.end), q.swingPx), heave: ((q.hauls ? q.heavePx : 0) - leans) * left + flies };
    }
    const tug = q.tugsS.findLast((at) => s >= at);
    const k = tug === undefined ? 0 : share(s, tug, tug + q.tugS);
    const pull = q.hauls ? easeOut(k) : hump(k ** 0.5);
    return {
      ...rest,
      x,
      y: mix(LINE_Y.rest, bendY, share(s, 0, FISH_S.down) ** 3) - MOON_LIFT_PX * hump(settled),
      slack: mix(rest.slack, -SWAY.slackPx - Math.abs(x - this.leaning.x) * SAGS, settled) * (1 - pull),
      shake: tug === undefined ? 0 : q.hauls ? Math.cos((s - tug) * HUM.perS) * HUM.px : tremble(s - tug),
      onMoon: s >= FISH_S.down,
      heave: mix(-leans, q.heavePx, pull),
    };
  }

  /** Let go by whatever held it at (x, y), the hook jumps and swings back to rest, with the cord trailing after it. */
  private recoil(rest: LineView, x: number, y: number, k: number, swingPx = RECOIL.swingPx): LineView {
    const swing = Math.sin(k * Math.PI * 2) * swingPx * (1 - k);
    return {
      ...rest,
      x: mix(x, rest.x, smooth(k)) + swing,
      y: Math.max(RECOIL.highestY, mix(y, LINE_Y.rest, smooth(k)) - RECOIL.upPx * hump(k ** 0.6)),
      slack: rest.slack * smooth(k) - (x - rest.x) * (1 - smooth(k)) * SAGS - swing / 3,
    };
  }

  // ---------------------------------------------------------------- The storm over its line

  /** Whether it has a reason to be out of the clouds: to fish, to let go of the rope, or to take the beaten cat's umbrella. */
  private get seeking(): boolean {
    // In the last fight it is out already, and in no need of an umbrella.
    if (this.game.mode === "dead") return !this.game.lastFight;
    if (this.hushS !== null) return this.hushS < SEEKER_LEAVES_S.hush;
    return this.fishing !== null && (this.fishing.bait.what === "empty" || this.fishing.s < SEEKER_LEAVES_S.fishing);
  }

  private stepSeeker(dt: number): void {
    const { mode, player, camX, camRestX } = this.game;
    const l = this.leaning;
    // What hangs from it stays where it is.
    if (l.out === 0 && (mode === "dead" || !this.keptOn)) {
      const x = this.clearOfHud(mode === "dead" ? player.x - camX : this.restX);
      l.side = this.sideOfCloth(x);
      l.x = mode === "dead" ? x : this.clearOfCloth(x, l.side, camRestX);
    }
    // Until it lets go of what it holds up, the washing pushes it along as the view moves on.
    if (mode !== "dead" && !this.keptOn) l.x = this.clearOfCloth(l.x, l.side, camX);
    l.out = clamp(l.out + ((this.seeking ? 1 : -1) * dt) / SEEKER.s, 0, 1);
    const [x, y] = this.stareAt;
    const [dx, dy] = [x - l.x, y - SEEKER.eyesY];
    const far = Math.max(STARE.farPx, Math.hypot(dx, dy));
    const k = 1 - Math.exp(-dt * STARE.perS);
    l.look = [mix(l.look[0], (dx / far) * STARE.x, k), mix(l.look[1], (dy / far) * STARE.y, k)];
  }

  /** What it is looking at, in the view: the hook and what is on it, then the hoop that is still empty, then the cat. */
  private get stareAt(): [number, number] {
    const { player, camX, mode } = this.game;
    const cat: [number, number] = [player.x - camX, player.y - VIEW_TOP];
    if (this.hushS !== null && mode !== "dead") return [this.bedPlace.x - camX, this.bedPlace.y - VIEW_TOP];
    const f = this.fishing;
    const { line } = this;
    if (!f || !line) return cat;
    // The moon it glares at to the last.
    if (f.bait.what === "moon") return [this.moonX, MOON.y];
    const freeS = FISH_S.off;
    if (f.s < freeS) return [line.x, line.y];
    const [hoopX, hoopY] = this.hoopAt;
    return f.s < freeS + RUEFUL_S ? [this.leaning.x + hoopX, SEEKER.eyesY + hoopY] : cat;
  }

  /** The middle of the moon in the view. */
  private get moonX(): number {
    return this.restX + MOON.dx;
  }

  /** The empty hoop from between its eyes: at rest, or swung over to a find, or knocked by one. And how big it looks. */
  private get hoopAt(): [dx: number, dy: number, r: number] {
    const { dx, dy, r } = SEEKER.hoop;
    const f = this.fishing;
    if (!f || f.bait.what === "empty") return [dx, dy, r];
    if (f.bait.what === "moon") {
      const { hoopR, slipS, swingPx } = f.bait.try;
      const back = share(f.s, slipS, slipS + MOON_HOOP_S.back);
      const over = smooth(share(f.s, MOON_HOOP_S.from, MOON_HOOP_S.to)) - smooth(back);
      const swung = Math.sin(share(f.s, slipS, FISH_S.end) * Math.PI * 3) * swingPx * 0.3 * (1 - share(f.s, slipS, FISH_S.end));
      // Held against the moon it stays there, whatever the storm does.
      return [mix(dx, this.moonX - this.leaning.x, over) + swung, mix(dy, MOON.y - this.eyesY, over), mix(r, hoopR, over)];
    }
    const over = smooth(share(f.s, FISH_S.over, FISH_S.knock)) - smooth(share(f.s, FISH_S.off, FISH_S.end));
    const swung = (tremble(f.s - FISH_S.knock) / TREMBLE.px) * HOOP_SWING_PX;
    return [dx * (1 - over) + swung, mix(dy, TRY_ON.dy + FIT[f.bait.what].offPx + this.sagPx * (1 - SAG.headShare), over), mix(r, TRY_ON.r, over)];
  }

  /** How much of the way down out of the clouds it still has to come, in px. */
  private get tuckedPx(): number {
    return SEEKER.fromPx * (1 - easeOut(this.leaning.out));
  }

  /** How far down the view its eyes are: pulled down by what hangs on the hoop, or hauling itself up. */
  private get eyesY(): number {
    return SEEKER.eyesY - this.tuckedPx - (this.line?.heave ?? 0) + this.sagPx * SAG.headShare;
  }

  get seeker(): SeekerView | null {
    const { x, out, look } = this.leaning;
    if (out === 0) return null;
    const [dx, dy, hoopR] = this.hoopAt;
    const f = this.fishing;
    const q = f?.bait.what === "moon" && f.bait.try.hauls ? f.bait.try : null;
    const sinceS = f && q ? f.s - q.slipS : -Infinity;
    const fumes = share(sinceS, ...FUMES_S);
    return {
      x,
      y: this.eyesY,
      look: [look[0], look[1]],
      hoop: [dx, dy],
      hoopR,
      tremor: this.tremor,
      strains: f !== null && q !== null && f.s >= q.tugsS[0]! && sinceS < 0,
      fumes: fumes > 0 && fumes < 1 ? fumes : null,
    };
  }

  // ---------------------------------------------------------------- Lowered on the hook

  private stepLowered(dt: number): void {
    const { arrivals } = this.game;
    for (const a of this.lowered.keys()) if (!arrivals.includes(a)) this.lowered.delete(a);
    for (const a of arrivals) {
      if (!isLowered(a.kind)) continue;
      const from = this.lowered.has(a) ? null : this.handedOver();
      const own = this.lowered.get(a) ?? { kind: a.kind, warnS: a.inS, knocked: from !== null || a.inS < KNOCK_NEEDS_S, from, struck: null };
      this.lowered.set(a, own);
      if (own.struck) own.struck.s += dt;
      if (own.knocked || 1 - a.inS / own.warnS < LOWERED.wakes) continue;
      own.knocked = true;
      this.cues.push({ t: "knock", on: a.kind === "kettle" ? "kettle" : "umbrella", x: this.lowering(a, own).x, y: VIEW_TOP + LOWERED_PX[a.kind] });
    }
    this.ringLowered();
    for (const h of this.emptyHooks) h.s += dt;
    this.emptyHooks = this.emptyHooks.filter((h) => h.s < EMPTY_HOOK.s);
  }

  /** What has been hanging from the clouds all the while, by its feet in the world: from now on it is the first of those to be let down. */
  private handedOver(): { x: number; y: number } | null {
    const hung = this.keptOn && this.comesAlive ? this.line?.find : null;
    if (!hung) return null;
    this.fishing = null;
    return this.inWorld(hung.x, hung.y + HOOK_TO_FEET_PX);
  }

  /** They hang within reach, so a lunge at one has to be answered: with the usual clang, though the rules know nothing of it yet. */
  private ringLowered(): void {
    const { player: p } = this.game;
    if (p.dashS <= 0) this.rung = false;
    if (p.dashS <= 0 || this.rung) return;
    for (const [a, own] of this.lowered) {
      const h = this.lowering(a, own);
      const { halfW, tall } = SHAPES[h.kind];
      const [x, y] = [h.x + h.swing, h.y - tall / 2];
      if (Math.abs(x - p.x) >= halfW + T.dashReachPx || Math.abs(y - p.y + CAT_MIDDLE_PX) >= tall / 2 + T.dashReachPx) continue;
      this.rung = true;
      own.struck = { s: 0, dx: Math.sign(p.dashX) || p.face };
      this.cues.push({ t: "clank", x: (x + p.x) / 2, y, dx: p.dashX });
      return;
    }
  }

  get hanging(): readonly HangingView[] {
    return [...this.lowered].map(([a, own]) => this.lowering(a, own));
  }

  private lowering(a: Arrival, { kind, warnS, from, struck }: Lowered): HangingView {
    const k = 1 - a.inS / warnS;
    const hangsY = VIEW_TOP + LOWERED_PX[kind];
    const outY = VIEW_TOP + OUT_OF_VIEW_PX;
    const y = k < LOWERED.up ? mix(from?.y ?? outY, hangsY, easeOut(share(k, 0, LOWERED.down))) : mix(hangsY, outY, share(k, LOWERED.up, 1) ** 2);
    const over = smooth(share(k, 0, LOWERED.over));
    const to = kind === "kettle" ? this.kettleX(a.x, y) : a.x;
    const x = mix(from?.x ?? to, to, over);
    const wakesUp = !from && warnS >= KNOCK_NEEDS_S;
    const awake = !wakesUp || k >= LOWERED.wakes;
    const swing = struck ? struck.dx * STRUCK.px * Math.sin(struck.s * STRUCK.perS) * (1 - share(struck.s, 0, STRUCK.fadeS)) : 0;
    return { kind, x, y, face: awake ? this.facing(x) : 1, shake: wakesUp ? tremble((k - LOWERED.wakes) * warnS) : 0, swing, awake, cordX: mix(from?.x ?? to + CORD_DX, to + CORD_DX, over) };
  }

  /** Where the Kettle is seen with its feet at y, when it is to land at x. Only a picture: the rules drop it straight down, and nothing can touch it before it lands. */
  kettleX(x: number, y: number): number {
    const { camX, viewW } = this.game;
    const [left, right] = [this.heartsEndX + KETTLE_CLEAR.halfPx, Math.min(viewW, this.clockX) - KETTLE_CLEAR.halfPx];
    const clear = camX + clamp(x - camX, Math.min(left, right), right);
    return mix(clear, x, smooth(share(y, VIEW_TOP + KETTLE_CLEAR.feetPx, this.game.floorAt(x))));
  }

  /** Hooks going up empty. */
  get loose(): readonly EmptyHookView[] {
    return this.emptyHooks.map(({ kind, x, s }) => {
      const y = VIEW_TOP + OUT_OF_VIEW_PX + EMPTY_HOOK.downPx * hump((s / EMPTY_HOOK.s) ** 0.6);
      return { kind, x: kind === "kettle" ? this.kettleX(x, y) : x, y };
    });
  }

  // ---------------------------------------------------------------- The bed

  private stepBed(dt: number): void {
    const { x, y } = this.bedPlace;
    if (this.hopS !== null && (this.hopS += dt) >= BED_HOP.s) {
      this.hopS = null;
      this.cues.push({ t: "bed", x, y });
    }
    this.treadBed(dt, x, y);
    const n = this.nap;
    if (!n) return;
    if (n.upS !== null) {
      n.upS += dt;
      // Anything quick is shown as it is, at once.
      if (n.upS >= GET_UP_S || this.acting) this.nap = null;
    } else if (this.stirred) {
      n.upS = 0;
      this.cues.push({ t: "bed", x, y: y - BED_TALL_PX });
      if (this.acting) this.nap = null;
    }
  }

  /** To the eye it is something soft under a blanket. Under paws it sounds like what it is. */
  private treadBed(dt: number, x: number, y: number): void {
    const { player: p, mode } = this.game;
    const { onBed, grounded, sinceS } = this.paws;
    const on = p.grounded && p.y === y && Math.abs(p.x - x) < BED_HALF_PX;
    const trod = on && !onBed && mode !== "win" && mode !== "dead";
    if (trod) this.cues.push({ t: "bed", x, y: y - BED_TALL_PX, paws: grounded ? "step" : "drop" });
    this.paws = { onBed: on, grounded: p.grounded, sinceS: trod ? 0 : sinceS + dt };
  }

  /** How far the storm's hanging drums tremble in answer, in px. */
  get tremor(): number {
    const s = this.paws.sinceS - ANSWER.afterS;
    return s <= 0 || s >= ANSWER.fadeS ? 0 : ANSWER.px * Math.cos(s * ANSWER.perS) * (1 - share(s, 0, ANSWER.fadeS));
  }

  private get acting(): boolean {
    const p = this.game.player;
    return p.dashS > 0 || p.guarding || p.gliding || p.liftS > 0;
  }

  private get stirred(): boolean {
    const { player: p, mode, modeS } = this.game;
    return mode !== "wave" || modeS >= NAP_S || p.vx !== 0 || !p.grounded || this.acting;
  }

  private get bedPlace(): { x: number; y: number } {
    const g = this.game;
    const x = BED_X[g.mode === "title" ? "title" : g.arena.id];
    return { x, y: g.floorAt(x) };
  }

  get bed(): BedView | null {
    const end = this.now;
    if (end && this.clock(end) >= end.beats.tip[0]) return null;
    if (end) return { ...this.bedPlace, up: this.answer(end) };
    return { ...this.bedPlace, up: this.hopS === null ? 0 : BED_HOP.px * hump(this.hopS / BED_HOP.s) };
  }

  // ---------------------------------------------------------------- The Kettle's crab

  /** Whoever lived in the kettle has to leave, by the edge of the roof on the side away from the cat. */
  private evict(x: number): void {
    const g = this.game;
    const face = x < g.player.x ? -1 : 1;
    const off = (b: { x: number; w: number }): number => Math.max(b.x - x, x - b.x - b.w, 0);
    const roof = g.arena.roofs.reduce((a, b) => (off(b) < off(a) ? b : a));
    const from = clamp(x + face * CRAB.fromPx, roof.x, roof.x + roof.w);
    this.tenant = { x: from, y: roof.y, face, edge: face > 0 ? roof.x + roof.w : roof.x, floor: roof.y, s: 0 };
  }

  private stepTenant(dt: number): void {
    const c = this.tenant;
    if (!c) return;
    const was = c.s;
    c.s += dt;
    if (was < CRAB_S.out && c.s >= CRAB_S.out) this.cues.push({ t: "crab", x: c.x, y: c.y });
    // The lid stops it for a moment.
    if (c.s < CRAB_S.out || (c.s >= CRAB_S.lid && c.s < CRAB_S.on)) return;
    c.x += c.face * CRAB.pxS * dt;
    const overS = ((c.x - c.edge) * c.face) / CRAB.pxS;
    if (overS > 0) c.y = c.floor + (CRAB.fallPxS2 * overS ** 2) / 2;
    if (c.y > WORLD_H + 30) this.tenant = null;
  }

  get crab(): CrabView | null {
    const c = this.tenant;
    if (!c || c.s < CRAB_S.out) return null;
    return { x: c.x, y: c.y, face: c.face, age: c.s - CRAB_S.out, lid: LID_UP_PX * (1 - share(c.s, CRAB_S.out, CRAB_S.lid) ** 1.6) };
  }

  // ---------------------------------------------------------------- The ending: when

  /** The ending, for as long as the game is in it. */
  private get now(): Ending | null {
    return this.game.mode === "win" ? this.ending : null;
  }

  private clock(end: Ending): number {
    return this.game.modeS + end.aheadS;
  }

  /** The last blow has landed. Everything about the place of what follows is settled here. */
  private finish(x: number, y: number): void {
    const g = this.game;
    this.clear();
    const catX = this.landingX();
    const seat = this.seatFor(catX);
    const dir = seat > catX ? 1 : -1;
    const standX = this.backsTo(catX, seat, dir);
    const drumX = this.drumBy(standX, dir);
    const overhead = this.hidesBed(seat, catX);
    const lies = this.rollTo(seat, dir, drumX, catX).map((at) => ({ x: at, y: g.floorAt(at) - RING.drum - 1 }));
    this.ending = {
      beats: this.brief ? (overhead ? LATER_OVERHEAD : LATER) : overhead ? FIRST_OVERHEAD : FIRST,
      dir,
      catX,
      standX,
      seat,
      from: { x, up: g.floorAt(seat) - RING.up - y },
      drum: { x: drumX, y: g.floorAt(drumX) - EDGE.upPx },
      overhead,
      lies,
      aheadS: 0,
      hurried: false,
      standsAt: null,
      gift: null,
      homeAt: Infinity,
      wipeAt: Infinity,
      cardAt: this.brief ? CARD_AT_S : Infinity,
      leaving: false,
      readAt: 0,
      told: new Set(),
    };
    this.lastModeS = g.modeS;
  }

  /** With the storm there, the bed would be on its far side from the cat. */
  private hidesBed(seat: number, catX: number): boolean {
    return (this.bedPlace.x - seat) * (catX - seat) < 0;
  }

  /** Where the storm sits. In a narrow view it may have to hide the bed, or it would be out of the picture itself. */
  private seatFor(catX: number): number {
    const { x } = this.bedPlace;
    const widest = this.game.viewW - PAN.ringPx - PAN.catPx;
    const free = [[SEAT.left, x - SEAT.fromBedPx], [x + SEAT.fromBedPx, SEAT.right]] as const;
    const seats = free.flatMap(([from, to]) => [1, -1].map((d) => clamp(catX + d * SEAT.fromCatPx, from, to))).filter((s) => Math.abs(s - catX) >= SEAT.leastPx);
    const worse = (s: number): number => {
      const far = Math.abs(s - catX);
      return (far > widest ? 2 * WORLD_W : 0) + (this.hidesBed(s, catX) ? WORLD_W : 0) + Math.abs(far - SEAT.fromCatPx);
    };
    return seats.reduce((a, b) => (worse(b) < worse(a) ? b : a), seats[0] ?? SEAT.left);
  }

  /** Where the cat will stand once it is down. Nobody steers it any more, so a copy of it can be sent ahead. */
  private landingX(): number {
    const g = this.game;
    const cat: Player = { ...g.player, struck: new Set(g.player.struck) };
    const world = { arena: g.arena, on: g.on, charms: g.charms, wind: 0, emit: () => {}, aim: (x: number, y: number): [number, number] => [x, y], landedLunge: () => {} };
    for (let s = g.modeS; s < SETTLE_S; s += T.stepS) {
      if (cat.grounded && cat.vx === 0 && cat.dashS <= 0) return cat.x;
      if (cat.y > WORLD_H) break;
      stepPlayer(cat, NO_INPUT, world, T.stepS);
    }
    return cat.safeX;
  }

  /** Where the cat gives the storm and the lightning rod room, if it has to and its own roof goes on that far. */
  private backsTo(catX: number, seat: number, dir: 1 | -1): number {
    const room = seat - STARTLED.roomPx * dir;
    let back = (catX - room) * dir > 0 ? room : catX;
    const rod = this.game.arena.rod?.x ?? Infinity;
    if (Math.abs(back + EDGE.fromCatPx * dir - rod) < ROD_CLEAR_PX) back = rod - (ROD_CLEAR_PX + EDGE.fromCatPx) * dir;
    return this.steps.some((s) => (s - back) * dir > -STEP_ROOM_PX.cat && (catX - s) * dir > 0) ? catX : back;
  }

  /** Where one roof meets a higher one. */
  private get steps(): number[] {
    const g = this.game;
    return g.arena.roofs.flatMap((b) => [b.x, b.x + b.w]).filter((s) => g.floorAt(s - 1) !== g.floorAt(s + 1));
  }

  /** Where the drum lands in front of the cat, with room behind it for the cat to stand and toss it: before a step in the roofs, or well past it. */
  private drumBy(catX: number, dir: 1 | -1): number {
    const want = catX + EDGE.fromCatPx * dir;
    const behind = FOLLOW.fromDrumPx + STEP_ROOM_PX.cat;
    const step = this.steps.find((s) => (s - want) * dir < STEP_ROOM_PX.drum && (want - s) * dir < behind);
    if (step === undefined) return want;
    const [before, past] = [step - STEP_ROOM_PX.drum * dir, step + behind * dir];
    return (before - catX) * dir >= EDGE.leastPx && Math.abs(before - want) < Math.abs(past - want) ? before : past;
  }

  /** Where the seven roll to: each to the nearest free tiles, and no two in one place. */
  private rollTo(seat: number, dir: 1 | -1, drumX: number, catX: number): number[] {
    const { roofs } = this.game.arena;
    const taken = [[seat, LIES_CLEAR.stormPx], [this.bedPlace.x, LIES_CLEAR.bedPx], [drumX, LIES_CLEAR.bedPx], [catX, LIES_CLEAR.catPx]] as const;
    const lies: number[] = [];
    const free = (x: number): boolean =>
      roofs.some((b) => x >= b.x + STEP_ROOM_PX.drum && x <= b.x + b.w - STEP_ROOM_PX.drum) &&
      taken.every(([at, px]) => Math.abs(x - at) >= px) &&
      lies.every((at) => Math.abs(x - at) >= LIES_CLEAR.apartPx);
    for (const off of LIES_PX) {
      const want = seat + off * dir;
      let on = 0;
      // A little further to one side, then to the other. The roofs are wider than all of them together.
      while (!free(want + on) && Math.abs(on) < WORLD_W) on = on > 0 ? -on : 1 - on;
      lies.push(want + on);
    }
    return lies;
  }

  private stepEnding(): void {
    const end = this.now;
    if (!end) return;
    const { beats } = end;
    const passed = this.game.modeS - this.lastModeS;
    this.lastModeS = this.game.modeS;
    if (end.hurried && beats.key !== null) end.aheadS += Math.min(passed * (HURRY - 1), Math.max(0, beats.key - this.clock(end)));
    const s = this.clock(end);
    if (end.standsAt === null && s >= beats.fall[0] && this.game.player.grounded) end.standsAt = s;
    if (!end.gift) {
      const waited = beats.key === null ? Infinity : beats.key + PATIENCE_S;
      if (s >= beats.gift) this.give(end, beats.gift, false);
      else if (s >= waited) this.give(end, waited, true);
    }
    this.tell(end, s);
  }

  /** Every cue of the ending, each once, as its moment passes. */
  private tell(end: Ending, s: number): void {
    const { beats, drum, gift, homeAt, told } = end;
    const due = (id: string, at: number, cue: () => Cue): void => {
      if (s < at || told.has(id)) return;
      told.add(id);
      this.cues.push(cue());
    };
    const storm = { x: end.seat, y: this.game.floorAt(end.seat) };
    due("drumsFall", this.letsGoAt(end, 0) + DROP.fall * (beats.drop[1] - beats.drop[0]), () => ({ t: "drumsFall", ...storm }));
    due("sits", beats.fall[1], () => ({ t: "sits", ...storm }));
    for (const [n, place] of PLACES.entries())
      due(`drumBack ${n}`, this.backAt(end, n), () => {
        const [x, y] = this.hung(end, place, beats.back[1]);
        return { t: "drumBack", n, x, y };
      });
    // Where the eighth note should be: the eighth drum, on the tiles.
    due("bed", beats.tip[1], () => ({ t: "bed", x: drum.x, y: drum.y + EDGE.upPx }));
    if (!gift) return;
    due("gift", gift.at + (gift.hauled ? 0 : beats.lungeS), () => ({ t: "gift", ...drum, hauled: gift.hauled }));
    due("home", homeAt, () => {
      const [x, y] = this.hung(end, HOOP_PLACE, homeAt);
      return { t: "home", x, y };
    });
    due("leaves", homeAt + LEAVE.s, () => ({ t: "leaves", ...storm }));
    due("sleep", this.coveredAt(end), () => ({ t: "sleep" }));
  }

  private give(end: Ending, at: number, hauled: boolean): void {
    end.gift = { at, hauled, x: end.standX, y: this.game.player.y };
    end.homeAt = at + (hauled ? HAUL_S.hook + HAUL_S.up : end.beats.lungeS + end.beats.flyS);
    end.wipeAt = end.homeAt + end.beats.restS;
    if (end.cardAt === Infinity) end.cardAt = this.coveredAt(end) + PICTURE_ALONE_S;
  }

  private coveredAt(end: Ending): number {
    return end.wipeAt + WIPE_S * COVERED;
  }

  /** A fresh press of anything. Does nothing outside the ending. */
  press(): void {
    const end = this.now;
    if (!end) return;
    const s = this.clock(end);
    const { key } = end.beats;
    const fillsS = CARD_FULL_S - CARD_AT_S;
    if (s >= end.cardAt + fillsS) return;
    if (s >= end.cardAt + CARD_UNROLLS_S) {
      end.readAt = Math.min(s + CARD_READ_S, end.cardAt + fillsS);
      end.cardAt = s - fillsS;
    } else if (s >= this.coveredAt(end)) end.cardAt = Math.min(end.cardAt, s);
    else if (end.gift) {
      // The drum always gets home first. That is what all of this was for.
      const alone = end.cardAt - end.wipeAt;
      end.wipeAt = Math.min(end.wipeAt, Math.max(s, end.homeAt));
      if (key !== null) end.cardAt = end.wipeAt + alone;
    } else if (key === null || s < PRESS_FROM_S) return;
    else if (s < key) end.hurried = true;
    else if (s >= key + KEY_READ_S) this.give(end, s, false);
  }

  get holdsInput(): boolean {
    return this.now !== null;
  }

  // ---------------------------------------------------------------- The ending: where

  /** When drum `n` of the seven lets go, starts back up, and is back. */
  private letsGoAt({ beats: { drop } }: Ending, n: number): number {
    return drop[0] + ((LETS_GO.indexOf(n) * (1 - DROP.fall - DROP.bounce)) / 6) * (drop[1] - drop[0]);
  }
  private hopsAt({ beats: { back } }: Ending, n: number): number {
    return back[0] + ((n * (1 - DROP.hop)) / 6) * (back[1] - back[0]);
  }
  private backAt(end: Ending, n: number): number {
    const { back } = end.beats;
    return this.hopsAt(end, n) + DROP.hop * (back[1] - back[0]);
  }

  /** The middle of a place on the ring at that moment. The empty one is always on the cat's side. */
  private hung(end: Ending, place: number, s: number): [number, number] {
    const { x, y, up } = this.body(end, s);
    const [dx, dy] = place8(place, RING.rx, RING.ry);
    return [x + dx * end.dir, y - up - RING.up + dy];
  }

  /** Thrown up and away by the last blow, then down on its seat. Later it lifts off, waits, and goes. */
  private body(end: Ending, s: number): { x: number; y: number; up: number } {
    const { seat, from, dir, beats, homeAt } = end;
    const [falls, sits] = beats.fall;
    const y = this.game.floorAt(seat);
    if (s < sits) {
      const top = Math.max(THROWN_PX, from.up);
      const up = s < falls ? mix(from.up, top, easeOut(share(s, 0, falls))) : top * (1 - share(s, falls, sits) ** 2);
      const stunned = Math.sin(s * STUNNED.perS) * STUNNED.px * (1 - share(s, 0, falls));
      return { x: mix(from.x, seat, smooth(share(s, 0, sits))) + stunned, y, up };
    }
    const gone = s - homeAt - LEAVE.s;
    if (gone <= 0) return { x: seat, y, up: 0 };
    const off = Math.max(0, gone - LEAVE.goS);
    const up = LEAVE.liftPx * smooth(share(gone, 0, LEAVE.liftS)) + (LEAVE.upPxS2 * off ** 2) / 2;
    return { x: seat + dir * LEAVE.asidePx * share(off, 0, 0.7) ** 2, y, up };
  }

  private squash(end: Ending, s: number): number {
    const [falls, sits] = end.beats.fall;
    if (!this.game.on.squash || s < falls) return 1;
    if (s < sits) return 1 + SQUASH.by * share(s, falls, sits) ** 2;
    return 1 - SQUASH.by * Math.exp((sits - s) * SQUASH.fades) * Math.cos((s - sits) * SQUASH.perS);
  }

  private lid({ gift, homeAt }: Ending, s: number, settled: number): number {
    if (s >= homeAt && s < homeAt + LIDS.shutS) return 1;
    const tired = LIDS.tired * settled;
    return gift && s < homeAt ? mix(tired, LIDS.hoping, smooth(share(s, gift.at, gift.at + LIDS.dropS))) : tired;
  }

  /** How high the bed is off the tiles as it answers the others. */
  private answer(end: Ending): number {
    const s = this.clock(end);
    const n = PLACES.findLastIndex((_, i) => s >= this.backAt(end, i));
    return n < 0 ? 0 : (STIR.px + n * STIR.addPx) * hump(share(s, this.backAt(end, n), this.backAt(end, n) + STIR.s));
  }

  /** Tired, not sorry. Its eyes give it away, and only them. */
  private look(end: Ending, s: number): [number, number] {
    const { beats, gift, homeAt, dir } = end;
    /** Every change of mind so far: from when, and where to. */
    const turns: [number, Gaze][] = [[-1, GAZE.ahead]];
    if (beats.glance !== null) {
      const [jumps, lands] = beats.tip;
      turns.push([beats.back[1] + MISSES_AFTER_S, GAZE.hoop]);
      // Going over its head the bed is behind it first, and then on the cat's side.
      if (end.overhead) turns.push([jumps, GAZE.away], [mix(jumps, lands, OVERHEAD.passes), GAZE.follow]);
      else turns.push([jumps, GAZE.drum]);
      turns.push([lands, GAZE.ahead]);
      for (let at = beats.glance; at <= s; at += GLANCE_EVERY_S) turns.push([at, GAZE.drum], [at + SLIDE_S + GLANCE_S, GAZE.away]);
    }
    if (gift) {
      // From here on it has something better to look at.
      while (turns.at(-1)![0] >= gift.at) turns.pop();
      turns.push([gift.at, GAZE.drum], [gift.hauled ? homeAt : gift.at + beats.lungeS, GAZE.follow]);
      const leaves = homeAt + LEAVE.s;
      turns.push([homeAt + LIDS.shutS, GAZE.ahead], [leaves + LEAVE.liftS - SLIDE_S, GAZE.drum], [leaves + LEAVE.liftS + LEAVE.backS, GAZE.off]);
    }
    const past = turns.filter(([at]) => s >= at);
    const [at, to] = past.at(-1)!;
    const from = past.at(-2)?.[1] ?? to;
    const k = smooth(share(s, at, at + SLIDE_S));
    return [-dir * mix(from[0], to[0], k), mix(from[1], to[1], k)];
  }

  /** Where drum `n` of the seven is while it is off its hook: down, one bounce, and up again. */
  private fallen(end: Ending, n: number, s: number): { x: number; y: number; spin: number } {
    const { drop, back } = end.beats;
    const place = PLACES[n]!;
    const lies = end.lies[n]!;
    const wholeS = drop[1] - drop[0];
    const from = this.letsGoAt(end, n);
    const lands = from + DROP.fall * wholeS;
    const hops = this.hopsAt(end, n);
    const turned = hungSpin(place);
    if (s < hops) {
      const [x, y] = this.hung(end, place, Math.min(s, from));
      const fall = share(s, from, lands);
      const bounce = share(s, lands, lands + DROP.bounce * wholeS);
      const along = fall * 0.75 + bounce * 0.25;
      const px = mix(x, lies.x, along);
      // It rolls with the way it goes.
      return { x: px, y: mix(y, lies.y, fall ** 2) - DROP.bouncePx * hump(bounce), spin: turned + (px - x) / RING.drum };
    }
    const k = share(s, hops, this.backAt(end, n));
    const [x0] = this.hung(end, place, from);
    const [x, y] = this.hung(end, place, back[1]);
    return { x: mix(lies.x, x, k), y: mix(lies.y, y, easeOut(k)) - DROP.hopPx * hump(k), spin: turned + ((lies.x - x0) / RING.drum) * (1 - k) };
  }

  /** How the bed gets to the cat, k from 0 to 1: one hop, bowed away from the storm, or over the storm's head. */
  private bedWay({ overhead, drum, seat }: Ending, k: number): { x: number; y: number } {
    const { x: bedX, y: tiles } = this.bedPlace;
    const bedY = tiles - BED_TALL_PX / 2;
    const aside = Math.sign(bedX - seat) * TUMBLE.asidePx;
    if (!overhead) {
      const top = TUMBLE.px + Math.abs(drum.x - bedX) * TUMBLE.perPx;
      return { x: mix(bedX, drum.x, k) + aside * hump(k), y: mix(bedY, drum.y, k) - top * hump(k) };
    }
    const top = tiles - OVERHEAD.upPx;
    if (k < OVERHEAD.rises) {
      const up = share(k, 0, OVERHEAD.rises);
      return { x: bedX + aside * smooth(share(up, 0, OVERHEAD.clears)), y: mix(bedY, top, 1 - (1 - up) ** 2) };
    }
    const across = share(k, OVERHEAD.rises, 1);
    return { x: mix(bedX + aside, drum.x, across), y: mix(top, drum.y, share(across, OVERHEAD.falls, 1) ** 2) - OVERHEAD.archPx * hump(across) };
  }

  /** The bed once it has hopped off the tiles: over onto its edge, and later home. */
  private tipped(end: Ending, s: number): EndStage["drum"] {
    const { beats, drum, gift, homeAt } = end;
    const [jumps, lands] = beats.tip;
    if (s < jumps || s >= homeAt) return null;
    if (s < lands) {
      const k = share(s, jumps, lands);
      const [turns, turned] = end.overhead ? OVERHEAD.over : TUMBLE.over;
      return { ...this.bedWay(end, k), spin: EDGE.spin, lit: share(s, jumps, jumps + TUMBLE.litS), left: (1 - smooth(share(k, turns, turned))) * TUMBLE.rad, aside: share(k, turned, 1) };
    }
    if (!gift || s < gift.at + (gift.hauled ? HAUL_S.hook : beats.lungeS)) {
      const settles = share(s, lands, lands + TUMBLE.bounceS);
      const asks = beats.glance === null || s < beats.glance || gift ? 0 : ((s - beats.glance) % GLANCE_EVERY_S) / ROCK.s;
      const rolled = end.dir * ROCK.px * hump(Math.min(1, asks));
      return { x: drum.x + rolled, y: drum.y - TUMBLE.bouncePx * hump(settles), spin: EDGE.spin + rolled / EDGE.upPx, lit: 1, left: 0, aside: 1 };
    }
    if (gift.hauled) return { ...this.fetched(end, s), lit: 1, left: 0 };
    const [hx, hy] = this.hung(end, HOOP_PLACE, homeAt);
    const k = this.flown(end, s);
    return { x: mix(drum.x, hx, k), y: mix(drum.y, hy, k) - this.arcPx(end) * hump(k), spin: mix(EDGE.spin, hungSpin(HOOP_PLACE), k) + end.dir * Math.PI * 2 * (1 - k), lit: 1, left: 0, aside: 1 - k };
  }

  /** How many heaves the drum has come, and how slack the cord is, 0 to 1. */
  private heaved({ gift, homeAt }: Ending, s: number): { heaves: number; slack: number } {
    const all = gift ? share(s, gift.at + HAUL_S.hook, homeAt) * HEAVES : 0;
    const done = Math.min(HEAVES - 1, Math.floor(all));
    const k = all - done;
    // The last one goes all the way, and needs no new grip.
    const pulled = done === HEAVES - 1 ? 1 : GRIP.pulled;
    return { heaves: done + smooth(share(k, 0, pulled)), slack: k < pulled ? 1 - share(k, 0, GRIP.tight) : smooth(share(k, pulled, 1)) };
  }

  /** The drum on its way with the hook in it: dragged along the tiles, over the edge of a higher roof if it stood on one, and up into the hoop. */
  private fetched(end: Ending, s: number): { x: number; y: number; spin: number; aside: number } {
    const { drum, dir, homeAt } = end;
    const [hx, hy] = this.hung(end, HOOP_PLACE, homeAt);
    const foot = hx - HAUL.footPx * dir;
    const { heaves } = this.heaved(end, s);
    const drags = HEAVES - 1;
    if (heaves < drags) {
      const x = mix(drum.x, foot, heaves / drags);
      return { x, y: this.dragged(end, x), spin: EDGE.spin, aside: 1 };
    }
    const k = heaves - drags;
    return { x: mix(foot, hx, k) - HAUL.bowPx * dir * hump(k), y: mix(this.dragged(end, foot), hy, k), spin: mix(EDGE.spin, hungSpin(HOOP_PLACE), k), aside: 1 - k };
  }

  /** The height of the drum's middle as it is dragged past x. It rolls over the edge of a higher roof, and drops. */
  private dragged({ drum, dir }: Ending, x: number): number {
    const edge = this.steps.find((at) => (at - drum.x) * dir > 0 && (x - at) * dir > 0);
    if (edge === undefined) return drum.y;
    const past = (x - edge) * dir;
    const r = EDGE.upPx;
    const tiles = drum.y + r;
    if (past < r) return tiles - Math.sqrt(r ** 2 - past ** 2);
    return mix(tiles, this.game.floorAt(x) - r, share(past, r, r + HAUL.fallsPx) ** 2);
  }

  /** How high the drum's way home rises over a straight line. */
  private arcPx(end: Ending): number {
    const [x] = this.hung(end, HOOP_PLACE, end.homeAt);
    return clamp(Math.abs(x - end.drum.x) * FLIGHT_ARC.share, FLIGHT_ARC.leastPx, FLIGHT_ARC.mostPx);
  }

  /** How far along its way home the tossed drum is, 0 to 1. It slows as it comes, and settles in. */
  private flown({ gift, beats, homeAt }: Ending, s: number): number {
    return gift ? 1 - (1 - share(s, gift.at + beats.lungeS, homeAt)) ** 1.5 : 0;
  }

  get end(): EndStage | null {
    const end = this.now;
    if (!end) return null;
    const s = this.clock(end);
    const { beats, drum, gift, homeAt } = end;
    const drop = beats.drop[0];
    const { x, y, up } = this.body(end, s);
    const down = PLACES.map((_, n) => n).filter((n) => s >= drop && s < this.backAt(end, n));
    const settled = smooth(share(s, beats.fall[1], beats.fall[1] + LIDS.dropS));
    const asked = beats.key !== null && s >= beats.key && !gift;
    return {
      storm: { x, y, up, face: end.dir > 0 ? -1 : 1, look: this.look(end, s), lid: this.lid(end, s, settled), settled, squash: this.squash(end, s) },
      loose: down.map((n) => this.fallen(end, n, s)),
      back: PLACES.length - down.length,
      full: s >= homeAt,
      drum: this.tipped(end, s),
      cover: s < beats.tip[0] ? null : { ...this.bedPlace, sunk: easeOut(share(s, beats.tip[0], beats.tip[0] + COVER_SINKS_S)) },
      wake: this.wake(end, s),
      stroke: this.stroke(end, s),
      cord: this.cord(end, s),
      key: asked ? { x: drum.x, y: drum.y - KEY_UP_PX, drumY: drum.y } : null,
      homeS: s >= homeAt ? s - homeAt : null,
    };
  }

  private wake(end: Ending, s: number): EndStage["wake"] {
    const [jumps, lands] = end.beats.tip;
    const dots: EndStage["wake"] = [];
    if (end.overhead)
      for (let at = jumps; at < Math.min(s, lands); at += WAKE.everyS) if (s - at < WAKE.s) dots.push({ ...this.bedWay(end, share(at, jumps, lands)), k: (s - at) / WAKE.s });
    return dots;
  }

  /** The way home of a drum that was given. It grows behind it. */
  private stroke(end: Ending, s: number): EndStage["stroke"] {
    const { gift, drum, beats } = end;
    if (!gift || gift.hauled || s < gift.at + beats.lungeS) return null;
    return { x0: drum.x, y0: drum.y, k: this.flown(end, s), arc: this.arcPx(end) };
  }

  /** Nobody gave it back. The hook goes up out of the empty hoop and comes down on the drum, the cord drops after it, and the storm pulls. */
  private cord(end: Ending, s: number): EndStage["cord"] {
    const { gift, homeAt } = end;
    const drum = this.tipped(end, s);
    if (!gift?.hauled || !drum) return null;
    const [hx, hy] = this.hung(end, HOOP_PLACE, homeAt);
    const far = Math.hypot(hx - drum.x, hy - drum.y);
    const held = Math.min(1, HAUL.holdsPx / far);
    const [x, y] = [mix(drum.x, hx, held), mix(drum.y, hy, held)];
    // The top of the curve is half as high as the point it bends by.
    const [midX, overY] = [(hx + x) / 2, Math.min(hy, y) - HAUL.throwPx * 2];
    const thrown = share(s, gift.at, gift.at + HAUL_S.catches);
    if (thrown < 1) {
      const [viaX, viaY] = [mix(hx, midX, thrown), mix(hy, overY, thrown)];
      return { x: mix(viaX, mix(midX, x, thrown), thrown), y: mix(viaY, mix(overY, y, thrown), thrown), viaX, viaY };
    }
    const { slack } = this.heaved(end, s);
    const drops = share(s, gift.at + HAUL_S.catches, gift.at + HAUL_S.hook) ** 2;
    return { x, y, viaX: mix(midX, mix(hx, x, HAUL.dropsAt), slack * drops), viaY: mix(overY, mix((hy + y) / 2, y, slack), drops) };
  }

  // ---------------------------------------------------------------- The cat

  get cat(): CatStage | null {
    const end = this.now;
    if (end) return this.witness(end, this.clock(end));
    if (!this.nap) return null;
    const { player: p } = this.game;
    const { x, y } = this.bedPlace;
    const { upS } = this.nap;
    if (upS === null) return { x, y: y - BED_TALL_PX, face: p.face, look: "shut", lying: "asleep", airborne: false, angle: UMBRELLA_UP, open: 0 };
    return { x: p.x, y: p.y - BED_TALL_PX * (1 - upS / GET_UP_S), face: p.face, look: "open", lying: null, airborne: true, angle: UMBRELLA_UP, open: upS / GET_UP_S };
  }

  /** The cat after the last blow: it lands as the rules have it, then watches, then gives the drum. */
  private witness(end: Ending, s: number): CatStage | null {
    const { gift, beats, dir, homeAt, wipeAt, drum } = end;
    const { player: p } = this.game;
    /** An angle for a cat that faces right, turned for this one. */
    const turned = (angle: number): number => (dir > 0 ? angle : Math.PI - angle);
    const watching = { face: dir, look: s >= homeAt ? "glad" : "open", lying: null } as const;
    // The umbrella goes up again just before it fills the view.
    const raised = share(s, wipeAt - RAISE_S, wipeAt);
    if (!gift || gift.hauled) {
      if (end.standsAt === null || p.liftS > 0) return null;
      const lowered = share(s, end.standsAt, end.standsAt + RAISE_S) - raised;
      const [jumps, lands] = beats.tip;
      const back = end.standX === end.catX ? 0 : share(share(s, jumps, lands), ...STARTLED.over);
      return { ...watching, x: p.x + (end.standX - end.catX) * back, y: p.y - STARTLED.hopPx * hump(back), airborne: !p.grounded || (back > 0 && back < 1), angle: turned(mix(UMBRELLA_UP, UMBRELLA_LOW, lowered)), open: 1 - lowered };
    }
    const x = drum.x - FOLLOW.fromDrumPx * dir;
    const floor = this.game.floorAt(x);
    const struck = gift.at + beats.lungeS;
    if (s < struck) {
      const k = share(s, gift.at, struck);
      const drops = floor > gift.y;
      const y = drops ? mix(gift.y, floor, share(k, HOP_DOWN.drops, 1) ** 2) - HOP_DOWN.px * hump(k) : gift.y;
      return { ...watching, x: mix(gift.x, x, drops ? share(k, 0, HOP_DOWN.across) : k), y, airborne: drops, angle: turned(UMBRELLA_UNDER), open: 0 };
    }
    const k = share(s, struck, struck + FOLLOW.s);
    // It points after the drum until that is home, then goes back over the shoulder.
    const shouldered = share(s, homeAt + POINTS_S, homeAt + POINTS_S + RAISE_S);
    const y = floor - FOLLOW.hopPx * hump(k);
    const tossed = mix(UMBRELLA_UNDER, UMBRELLA_AFTER, easeOut(share(s, struck, struck + TOSS_S)));
    return { ...watching, x, y, airborne: k > 0 && k < 1, angle: turned(mix(mix(tossed, UMBRELLA_LOW, shouldered), UMBRELLA_UP, raised)), open: raised };
  }

  // ---------------------------------------------------------------- Weather, camera and clocks

  /** 0 storm to 1 sunrise. */
  get dawn(): number {
    const end = this.now;
    if (!end) return 0;
    // The drum first. Then the sky.
    const from = end.homeAt + end.beats.clearsS;
    return smooth(share(this.clock(end), from, from + SUNRISE_S));
  }

  /** The share of rain still falling, 1 outside the ending. */
  get rain(): number {
    const end = this.now;
    if (!end) return 1;
    const s = this.clock(end);
    return mix(1, THIN_RAIN.share, share(s, 0, THIN_RAIN.s)) * (1 - share(s, end.homeAt, end.homeAt + RAIN_ENDS_S));
  }

  /** Px to add to the camera, so that the cat and the whole ring are in view. A window made narrower since may have no room for both: then the cat and the drum come first, and after the gift the ring. */
  get pan(): number {
    const end = this.now;
    if (!end) return 0;
    const { camX, viewW } = this.game;
    const { seat, catX, standX, beats } = end;
    const left = Math.min(seat - PAN.ringPx, Math.min(catX, standX) - PAN.catPx);
    const right = Math.max(seat + PAN.ringPx, Math.max(catX, standX) + PAN.catPx);
    const [first, last] = end.dir > 0 ? [left, right - viewW] : [right - viewW, left];
    const fits = right - left <= viewW;
    const want = clamp(fits ? clamp(camX, right - viewW, left) : mix(first, last, this.followed(end)), 0, WORLD_W - viewW);
    return (want - camX) * smooth(share(this.clock(end), beats.fall[0], beats.fall[0] + PAN.s));
  }

  /** How far the eye has gone with the drum from the cat to the hoop, 0 to 1. */
  private followed(end: Ending): number {
    const { gift, beats, homeAt } = end;
    if (!gift) return 0;
    return smooth(share(this.clock(end), gift.at + (gift.hauled ? HAUL_S.hook : beats.lungeS), homeAt));
  }

  /** The charge left in the lightning rod, in seconds. It goes out as the storm sits down. */
  get rodS(): number {
    const { rodS } = this.game;
    const end = this.now;
    return end ? clamp(end.beats.fall[1] - this.clock(end), 0, rodS) : rodS;
  }

  /** Canopy wipe, 0 when none, then 0 to 1. The view is covered at 0.45. */
  get wipe(): number {
    const end = this.now;
    if (!end) return 0;
    const k = share(this.clock(end), end.wipeAt, end.wipeAt + WIPE_S);
    return k < 1 ? k : 0;
  }

  get pictureUp(): boolean {
    const end = this.now;
    return end !== null && this.clock(end) >= this.coveredAt(end);
  }

  get pictureS(): number {
    const end = this.now;
    return end && this.pictureUp ? this.clock(end) - this.coveredAt(end) : 0;
  }

  /** The clock the result card goes by: it unrolls at 3, and is complete at CARD_FULL_S. */
  get cardS(): number {
    const end = this.now;
    if (!end) return 0;
    const s = this.clock(end);
    return s < end.cardAt ? Math.min(s, CARD_AT_S - 0.001) : CARD_AT_S + (s - end.cardAt);
  }

  /** Jump leads back to the title from now on, and the page says so. */
  get offersTitle(): boolean {
    return this.cardS > CARD_FULL_S;
  }

  /** A jump, once the title is offered. */
  leave(): void {
    if (this.now && this.offersTitle) this.now.leaving = true;
  }

  /** The way back to the title has been taken. */
  get left(): boolean {
    const end = this.now;
    return end !== null && end.leaving && this.clock(end) >= end.readAt;
  }
}
