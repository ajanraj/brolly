import { CONE, divePath, enemyMiddle, type Enemy } from "../sim/enemies";
import { BOLT_HALF_W, type Choice, type Game, type Shot } from "../sim/game";
import type { EnemyKind } from "../sim/levels";
import { surfaceAt, type Player } from "../sim/player";
import { angleGap, RAD, type GameEvent } from "../sim/types";
import type { Press } from "../touch";
import { TUNING as T } from "../tuning";

/** The block prompt watches hail from this far off. */
export const HAIL_WATCH_PX = 110;
/** An umbrella held to the side is not trusted with hail this close to the edge of its cover, in radians. */
const COVER_MARGIN = 10 * RAD;

export interface BlockCue {
  /** How far off the hail is, in px. */
  far: number;
  /** What to do: turn to the hail first, or open the umbrella as the cat stands, or open it while aiming up. */
  ask: "left" | "right" | "open" | "openUp";
  /** Opening the umbrella at this moment is a perfect block. */
  now: boolean;
  /** Seconds until that moment, below zero once it has come. */
  dueS: number;
}

/**
 * What the block prompt should ask for, or null when no hail is on its way to the cat.
 * Judged by where the hail will meet the umbrella, which covers less than a half circle.
 */
export const blockCue = (p: Pick<Player, "x" | "y" | "face">, shots: readonly Shot[]): BlockCue | null => {
  const next = shots
    .filter((s) => !s.mine)
    .flatMap((s) => {
      const [dx, dy] = [s.x - p.x, s.y - (p.y - 9)];
      const speed = Math.hypot(s.vx, s.vy);
      const [ux, uy] = [s.vx / speed, s.vy / speed];
      // How far along its path it is nearest to the cat, and by how much it misses the middle.
      const nearest = -(dx * ux + dy * uy);
      const miss = Math.abs(dx * uy - dy * ux);
      if (nearest <= 0 || miss >= T.guardReachPx) return [];
      const travel = Math.max(0, nearest - Math.sqrt(T.guardReachPx ** 2 - miss ** 2));
      return [{ far: Math.hypot(dx, dy), leftS: travel / speed, x: dx + ux * travel, y: dy + uy * travel }];
    })
    .sort((a, b) => a.leftS - b.leftS)[0];
  if (!next || next.far > HAIL_WATCH_PX) return null;
  const { far, x, y } = next;
  const side = x < 0 ? -1 : 1;
  const steep = angleGap(Math.atan2(y, x), side < 0 ? Math.PI : 0) > CONE - COVER_MARGIN;
  // Nothing covers the cat from straight below.
  if (steep && y > 0) return null;
  const dueS = next.leftS - T.perfectGuardMs / 1000;
  if (!steep && side !== p.face) return { far, ask: side < 0 ? "left" : "right", now: false, dueS };
  return { far, ask: steep ? "openUp" : "open", now: dueS <= 0, dueS };
};

/** What each roof has to offer, and the lunge out of a held jump. Explained by keys over the cat or under the rod, until it has been done once. */
export const LESSON_IDS = ["cloth", "draft", "rod", "swoop"] as const;
export type LessonId = (typeof LESSON_IDS)[number];

/** The alley is explained from this far off, and counts as learned after this long a ride. */
const ALLEY_NEAR_PX = 34;
const RIDDEN_S = 0.5;
/** The swoop is explained while something that needs one is this close. */
const SWOLLEN_NEAR_PX = 170;
/** How far above the cat's feet the middle of the key hangs, and what the key and its words take up around it. */
const OVER_CAT_PX = 56;
const KEY_ROOM = { up: 25, down: 12 };
/** The rod's key has a place of its own, on the wall this far below the tiles the rod stands on. Nothing fights there, so it is up for as long as the rod glows. It ends above the captions, pressed or not. */
const UNDER_ROD_PX = 25;
/** Outside the big fights the plate of a caption begins this far above the foot of the view. */
export const CAPTION_UP_PX = 24;
/** Whatever it must not cover is given this much room all round. */
const KEY_MARGIN_PX = 5;

/** The roof's feature the cat could use right now and has not used yet. Big fights are left alone. */
export const lessonDue = (g: Game, learned: readonly LessonId[]): LessonId | null => {
  const p = g.player;
  const { draft, rod } = g.arena;
  const due = (id: LessonId, here: boolean): boolean => here && !learned.includes(id);
  if ((g.mode !== "wave" && g.mode !== "title") || g.bigWave) return null;
  // Held upright the view can be away from the rod.
  if (due("rod", g.rodS > 0 && rod !== undefined && rod.x > g.camX && rod.x < g.camX + g.viewW)) return "rod";
  if (p.liftS > 0) return null;
  if (due("draft", draft !== undefined && p.x > draft.x - ALLEY_NEAR_PX && p.x < draft.x + draft.w + ALLEY_NEAR_PX)) return "draft";
  if (due("cloth", p.grounded && surfaceAt(g.arena, p.x, p.y) === "cloth")) return "cloth";
  const swollen = g.enemies.some((e) => e.swollen && e.hp > 0 && e.state !== "arriving" && Math.abs(e.x - p.x) < SWOLLEN_NEAR_PX);
  return due("swoop", swollen) ? "swoop" : null;
};

/** The lessons that the last moments of play show to be learned. */
export const lessonsDone = (g: Game, events: readonly GameEvent[]): LessonId[] => {
  const offCloth = (e: GameEvent): boolean => e.t === "spring" || (e.t === "jump" && !e.air && surfaceAt(g.arena, e.x, e.y) === "cloth");
  const done: Record<LessonId, boolean> = {
    cloth: events.some(offCloth),
    draft: g.arena.draft !== undefined && T.draftRideS - g.player.draftS > RIDDEN_S,
    rod: events.some((e) => e.t === "rod" && e.taken),
    // A lantern gives way to any lunge, so only a blow teaches this one.
    swoop: g.player.swoop && events.some((e) => (e.t === "hit" || e.t === "kill") && g.player.struck.has(e.enemy.id)),
  };
  return LESSON_IDS.filter((id) => done[id]);
};

/** A box in the world. */
interface Area {
  x: number;
  halfW: number;
  top: number;
  bottom: number;
}
const around = (x: number, y: number, half: number): Area => ({ x, halfW: half, top: y - half, bottom: y + half });

/** How far a drawing reaches from the middle of the body: to either side, up and down, in px. */
type Reach = readonly [side: number, up: number, down: number];
/** The most yellow each light enemy shows while it attacks, tail and horns included. Measured from the drawings in actors.ts. */
export const YELLOW_REACH: Partial<Record<EnemyKind, { plain: Reach; swollen?: Reach }>> = {
  drip: { plain: [12, 17, 8], swollen: [21, 28, 9] },
  puff: { plain: [21, 16, 12], swollen: [31, 22, 20] },
  crab: { plain: [23, 14, 12] },
  zap: { plain: [11, 13, 19], swollen: [16, 17, 31] },
  swift: { plain: [18, 17, 17], swollen: [22, 22, 16] },
  gust: { plain: [21, 29, 12] },
  kasa: { plain: [18, 19, 9] },
};

/** The box around the yellow of an attacking enemy. The big ones have none: there are no lessons in their fights. */
const yellowOf = (e: Enemy): Area[] => {
  const size = YELLOW_REACH[e.kind];
  if (!size || e.hp <= 0 || (e.state !== "windup" && e.state !== "strike")) return [];
  const [halfW, up, down] = (e.swollen && size.swollen) || size.plain;
  const y = enemyMiddle(e);
  return [{ x: e.x, halfW, top: y - up, bottom: y + down }];
};

/** Everything yellow outside the big fights: bodies about to strike, the line of a dive, hail and lightning. */
const warnings = (g: Game): Area[] => [
  ...g.enemies.flatMap(yellowOf),
  ...g.enemies.flatMap((e) => (e.kind === "swift" && e.state === "windup" && e.hp > 0 ? divePath(g, e) : [])).map(([x, y]) => around(x, y, 2)),
  ...g.shots.filter((s) => !s.mine).map((s) => around(s.x, s.y, 7)),
  ...g.bolts.map((b) => ({ x: b.x, halfW: BOLT_HALF_W, top: 0, bottom: b.y })),
];

/** The key hangs only where nothing has been in the way for this long. */
const PLACE_FREE_S = 0.3;

/** Places the key for a lesson so that it does not jump about: over the cat, or in the rod's own place. */
export class LessonKey {
  /** How long the place over the cat has been free. */
  private freeS = 0;

  /**
   * Where its middle goes, in the world, or null while there is no place for it. Over the cat it is in view with
   * its words, `halfW` to either side, and covers nothing yellow, and nothing above `fromY`, where
   * the wave's name hangs. The rod's keeps in view as well, and inside `clear`, beside the touch buttons. Call it once a frame while the lesson is due.
   */
  place(g: Game, id: LessonId, halfW: number, fromY: number, dt: number, clear = { from: -Infinity, to: Infinity }): { x: number; y: number } | null {
    const { player: p, arena } = g;
    if (id === "rod") {
      if (!arena.rod) return null;
      const [from, to] = [Math.max(clear.from, g.camX), Math.min(clear.to, g.camX + g.viewW)];
      return { x: Math.max(from + halfW + KEY_MARGIN_PX, Math.min(arena.rod.x, to - halfW - KEY_MARGIN_PX)), y: g.floorAt(arena.rod.x) + UNDER_ROD_PX };
    }
    const [x, y] = [p.x, p.y - OVER_CAT_PX];
    const [top, bottom] = [y - KEY_ROOM.up, y + KEY_ROOM.down];
    const covers = (a: Area): boolean => Math.abs(a.x - x) < a.halfW + halfW + KEY_MARGIN_PX && a.bottom + KEY_MARGIN_PX > top && a.top - KEY_MARGIN_PX < bottom;
    const free = x - halfW >= g.camX && x + halfW <= g.camX + g.viewW && top >= fromY && !warnings(g).some(covers);
    this.freeS = free ? this.freeS + dt : 0;
    return this.freeS >= PLACE_FREE_S ? { x, y } : null;
  }
}

/** The lantern closest to the cat. */
export const nearestChoice = (g: Game): Choice | undefined => [...g.choices].sort((a, b) => Math.abs(a.x - g.player.x) - Math.abs(b.x - g.player.x))[0];

/** What a drawn thumb shows on each side: which way to drag the stick, and what to do with a button. A slide goes from Jump to Lunge without lifting. */
export interface ThumbAsk {
  left?: readonly [number, number];
  right?: { at: Press; how: "tap" | "hold" | "slide" };
}

/** What the drawn thumbs teach. Each is shown until it has been done once, in any run. */
export const THUMB_IDS = ["walk", "glide", "slide", "lunge", "strike", "aim", "block"] as const;
export type ThumbId = (typeof THUMB_IDS)[number];

/** Walking counts once the cat is this far from where it stood. */
const WALKED_PX = 26;
/** From this close a lunge gets there: straight ahead from the ground, or at a slant. */
const LUNGE_REACH_PX = { flat: 76, slanted: 60 };
/** This close to the middle of a lantern, a lunge to either side goes through it. */
const UNDER_PX = 14;
/** To the side of a lantern overhead by more than this, a slanted lunge gets there. */
const SLANT_PX = 24;
/** Level with a target, give or take this much, a lunge straight ahead gets there. */
const LEVEL_PX = 22;
/** Whoever has stood still on the title for this long is shown the way once more, learned or not. */
const LOST_S = 4;
/** A flier this far above the cat is out of reach of a lunge from the ground, and worth a jump from this far to the side. */
const HIGH = { upPx: 34, sidePx: 100 };
/** Jumping and sliding come up in the middle of a fight. So they are offered for this many flights each, and then no more until the page is opened again. */
const TRIES = 2;
/** A flight counts as a try only if there was time to see the thumb through from beginning to end. */
const SEEN_S = 1.9;
/** In a fight nothing is shown before it would have helped for this long, so whoever knows what to do never sees it. Hail does not wait, so the umbrella does not either. */
const HESITATES_S = 0.4;

/** Hold Jump, and the umbrella opens. */
const GLIDE = { at: "jump", how: "hold" } as const;
/** The lunge out of a glide, with one thumb. */
const SLIDE = { at: "jump", how: "slide" } as const;
const LUNGE = { at: "dash", how: "tap" } as const;
const OPEN = { at: "guard", how: "tap" } as const;
/** Where to drag while the umbrella opens, so that it meets the hail. */
const TOWARDS: Record<BlockCue["ask"], ThumbAsk["left"]> = { left: [-1, 0], right: [1, 0], openUp: [0, -1], open: undefined };
const ROOF_ASKS: Record<LessonId, NonNullable<ThumbAsk["right"]>> = {
  cloth: { at: "jump", how: "tap" },
  draft: { at: "jump", how: "hold" },
  rod: LUNGE,
  swoop: SLIDE,
};

/**
 * Decides which gesture the drawn thumbs show on a touch screen. It only reads the game. On the title that is the way into the
 * storm and nothing else. The rest comes in the fights, each where it helps.
 */
export class Coach {
  ask: ThumbAsk | null = null;
  private fromX: number | null = null;
  /** Where the cat last stood. Lunges are judged from there, or the thumbs would point elsewhere with every jump. */
  private footY = 0;
  private flying = false;
  private stillS = 0;
  private wanted: ThumbAsk["right"];
  private wantedS = 0;
  private lost = false;
  /** For how long each has been shown since its last try, and the tries. */
  private offers = { glide: { seenS: 0, tries: 0 }, slide: { seenS: 0, tries: 0 } };

  constructor(public learned: readonly ThumbId[] = []) {}

  /** Once a frame. `roof` are the lessons about roof features that have been learned. Returns what has just been learned. */
  step(g: Game, events: readonly GameEvent[], roof: readonly LessonId[], dt: number): ThumbId[] {
    const p = g.player;
    if (g.mode !== "title") this.fromX = null;
    else this.fromX ??= p.x;
    if (p.grounded) this.footY = p.y;
    this.stillS = g.mode === "title" && p.grounded && p.vx === 0 && !p.guarding ? this.stillS + dt : 0;
    // It stays up until a lantern has been taken: it must not go away with the first step.
    this.lost = g.mode === "title" && (this.lost || this.stillS > LOST_S);
    const done: Record<ThumbId, boolean> = {
      walk: this.fromX !== null && Math.abs(p.x - this.fromX) > WALKED_PX,
      glide: p.gliding,
      slide: events.some((e) => e.t === "dash" && e.swoop),
      // It is the way into the storm, so no lunge before that will do, or nothing would show the way any more.
      lunge: g.mode === "wave",
      strike: g.mode === "wave" && events.some((e) => e.t === "hit" || e.t === "kill"),
      aim: events.some((e) => e.t === "charm"),
      block: events.some((e) => e.t === "parry"),
    };
    const got = THUMB_IDS.filter((id) => done[id] && !this.learned.includes(id));
    if (got.length) this.learned = [...this.learned, ...got];
    this.count(p.grounded, dt);
    const ask = this.next(g, roof);
    this.wantedS = ask?.right === this.wanted ? this.wantedS + dt : 0;
    this.wanted = ask?.right;
    const waits = g.mode === "wave" && !this.ask && ask?.right !== OPEN && this.wantedS < HESITATES_S;
    this.ask = waits ? null : ask;
    return got;
  }

  /** Keep count of the flights that did not do what was shown. */
  private count(grounded: boolean, dt: number): void {
    const landed = grounded && this.flying;
    this.flying = !grounded;
    for (const [offer, shown] of [[this.offers.glide, GLIDE], [this.offers.slide, SLIDE]] as const) {
      if (this.ask?.right === shown) offer.seenS += dt;
      if (!landed || offer.seenS < SEEN_S) continue;
      offer.tries++;
      offer.seenS = 0;
    }
  }

  private next(g: Game, roof: readonly LessonId[]): ThumbAsk | null {
    const p = g.player;
    const due = (id: ThumbId): boolean => !this.learned.includes(id);
    const near = nearestChoice(g);
    if (g.mode === "choose") return near && due("aim") ? this.lungeAt(p, near.x, near.y) : null;
    // To the first lantern: Continue or a new storm. The ones after it are harder.
    const [first] = g.choices;
    if (g.mode === "title") return first && (due("lunge") || this.lost) ? this.lungeAt(p, first.x, first.y) : null;
    if (g.mode !== "wave") return null;
    // The umbrella is learned from the first hail that comes close.
    const cue = due("block") ? blockCue(p, g.shots) : null;
    if (cue) return { left: TOWARDS[cue.ask], right: OPEN };
    // In a big fight that is all: a thumb over a button is in the way there, and a try would be wasted. The rest waits for the next wave.
    if (g.bigWave) return null;
    const slides = this.offers.slide.tries < TRIES;
    const id = lessonDue(g, roof);
    if (id && (id !== "swoop" || slides)) return { right: ROOF_ASKS[id] };
    const targets = g.enemies.filter((e) => e.hp > 0 && e.state !== "arriving" && !e.shell).map((e) => ({ x: e.x, far: Math.abs(e.x - p.x), dy: enemyMiddle(e) - (this.footY - 9) }));
    const [level] = targets.filter((o) => Math.abs(o.dy) <= LEVEL_PX && o.far < LUNGE_REACH_PX.flat).sort((a, b) => a.far - b.far);
    if (level && due("strike")) return this.lungeAt(p, level.x, this.footY - 9);
    // A cloud out of reach is what a jump is for, and up there the umbrella opens and a slide lunges at it.
    if (!targets.some((o) => o.dy < -HIGH.upPx && o.far < HIGH.sidePx)) return null;
    // It stays up through the jump, until the umbrella opens.
    if (due("glide")) return (p.grounded || this.ask?.right === GLIDE) && this.offers.glide.tries < TRIES ? { right: GLIDE } : null;
    return due("slide") && slides && p.gliding ? { right: SLIDE } : null;
  }

  /** Drag towards it, and lunge as soon as that gets there. Only with its back to it does the cat have to be turned as well. */
  private lungeAt(p: Player, x: number, y: number): ThumbAsk {
    const [dx, dy] = [x - p.x, y - (this.footY - 9)];
    const side = Math.sign(dx) || p.face;
    const up = Math.abs(dy) > LEVEL_PX ? Math.sign(dy) : 0;
    if (Math.abs(dx) > (up ? LUNGE_REACH_PX.slanted : LUNGE_REACH_PX.flat)) return { left: [side, 0] };
    if (up) return { left: [Math.abs(dx) > SLANT_PX ? side : 0, up], right: LUNGE };
    return p.face === side || Math.abs(dx) < UNDER_PX ? { right: LUNGE } : { left: [side, 0], right: LUNGE };
  }
}
