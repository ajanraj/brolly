import { GRAVITY, TUNING as T } from "../tuning";
import { BIG, WORLD_H, WORLD_W, type Arena, type EnemyKind, type Ledge } from "./levels";
import type { Game } from "./game";
import { CAT_HALF_W, floorBetween } from "./player";
import { shuffled } from "./storm";
import { approach, clamp, RAD, type Cause } from "./types";

export type EnemyState =
  | "arriving"
  | "roam"
  /** About to attack. Always drawn in yellow. */
  | "windup"
  | "strike"
  /** Open to any hit. */
  | "stunned";

export type BigMove = "hail" | "bolts" | "slam" | "call" | "flood" | "ring" | "charge" | "lob" | "leap" | "steam" | "sweep";

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  hp: number;
  maxHp: number;
  state: EnemyState;
  /** Seconds in this state. */
  age: number;
  /** Length of the current wind-up or stun. */
  span: number;
  coolS: number;
  grounded: boolean;
  flashS: number;
  /** Seconds this enemy has been in view, so it never attacks from off screen. */
  seenS: number;
  /** A fixed number for this enemy, to keep a crowd out of step. */
  seed: number;
  move: BigMove;
  moveIndex: number;
  shots: number;
  phase: number;
  sinceHitS: number;
  /** Wrapped in wind: only returned hail or a loaded lunge gets through. */
  shell: boolean;
  /** Quick hits taken in a row, for enemies that push back. */
  pressed: number;
  /** Damage taken in the current opening. */
  taken: number;
  /** Landings on the lid since it last vented. */
  lid: number;
  /** Landings on the lid forced its last steam out, and it has not chosen a move since. */
  vented: boolean;
  /** Where a dive is aimed. */
  aimX: number;
  aimY: number;
  /** The moves ahead, for enemies that follow a script. */
  script: BigMove[];
  /** Seconds spent unable to reach the cat. */
  idleS: number;
  /** A light enemy that takes two hits, and does not flinch from the first once it is attacking. */
  swollen: boolean;
  /** Seconds it still hangs high over the roof's feature. 0 for all others. */
  highS: number;
  /** Where along the roof it arrived. A high one hangs there. */
  homeX: number;
}

export interface EnemyShape {
  halfW: number;
  tall: number;
  /** Flyers are placed by their middle, walkers by their feet. */
  flies: boolean;
  hp: number;
}

export const SHAPES: Record<EnemyKind, EnemyShape> = {
  drip: { halfW: 9, tall: 16, flies: false, hp: 1 },
  puff: { halfW: 13, tall: 18, flies: true, hp: 1 },
  crab: { halfW: 14, tall: 22, flies: false, hp: 2 },
  zap: { halfW: 9, tall: 18, flies: true, hp: 1 },
  swift: { halfW: 11, tall: 12, flies: true, hp: 1 },
  gust: { halfW: 14, tall: 20, flies: true, hp: 2 },
  kasa: { halfW: 11, tall: 28, flies: false, hp: 2 },
  kettle: { halfW: 27, tall: 40, flies: false, hp: 34 },
  boss: { halfW: 40, tall: 48, flies: true, hp: 82 },
};

export const enemyMiddle = (e: Enemy): number => (SHAPES[e.kind].flies ? e.y : e.y - SHAPES[e.kind].tall / 2);

export const newEnemy = (id: number, kind: EnemyKind, x: number, y: number, seed: number): Enemy => ({
  id,
  kind,
  x,
  y,
  px: x,
  py: y,
  vx: 0,
  vy: 0,
  face: x > WORLD_W / 2 ? -1 : 1,
  hp: SHAPES[kind].hp,
  maxHp: SHAPES[kind].hp,
  state: "arriving",
  age: 0,
  span: 0,
  coolS: 0.25 + seed * 0.45,
  grounded: false,
  flashS: 0,
  seenS: 0,
  seed,
  move: "hail",
  moveIndex: 0,
  shots: 0,
  phase: 0,
  sinceHitS: 9,
  shell: kind === "gust",
  pressed: 0,
  taken: 0,
  lid: 0,
  vented: false,
  aimX: 0,
  aimY: 0,
  idleS: 0,
  script: [],
  swollen: false,
  highS: 0,
  homeX: x,
});

const enter = (e: Enemy, state: EnemyState, span = 0): void => {
  e.state = state;
  e.age = 0;
  e.span = span;
};

export const stun = (e: Enemy, seconds: number): void => {
  e.taken = 0;
  enter(e, "stunned", seconds);
};

/** Leave it open for this long, without cutting short an opening it already had. */
export const daze = (e: Enemy, seconds: number): void => stun(e, Math.max(seconds, e.state === "stunned" ? e.span - e.age : 0));

const isMelee = (kind: EnemyKind): boolean => kind === "drip" || kind === "crab" || kind === "swift" || kind === "kasa";

/**
 * Attack tokens: only a few enemies may wind up at once, and fewer when the cat
 * is down to its last heart.
 */
const mayAttack = (g: Game, e: Enemy): boolean => {
  if (e.coolS > 0 || e.seenS < T.onScreenBeforeAttackS || g.player.liftS > 0) return false;
  if (!g.on.tokens) return true;
  const melee = isMelee(e.kind);
  const busy = g.enemies.filter(
    (o) => o !== e && isMelee(o.kind) === melee && (o.state === "windup" || o.state === "strike"),
  ).length;
  const from = melee ? T.secondMeleeFromWave : T.secondRangedFromWave;
  const allowed =
    (melee ? T.meleeTokens : T.rangedTokens) + (g.waveIndex >= from ? 1 : 0) + (!melee && g.waveIndex >= T.thirdRangedFromWave ? 1 : 0) + (g.has("crowd") ? 1 : 0) - (g.player.hearts === 1 ? 1 : 0);
  return busy < Math.max(1, allowed);
};

/** Rest between attacks. Shrinks as the run goes on, and with quick tempers. */
const cool = (g: Game, seconds: number): number => seconds * g.restFactor;

const windUp = (g: Game, e: Enemy, seconds: number): void => {
  enter(e, "windup", seconds * g.windUpFactor);
  g.emit({ t: "warn", x: e.x, y: enemyMiddle(e), kind: e.kind, move: BIG[e.kind] ? e.move : undefined });
};

/** Walkers count a roof as ending this far short of its edge. */
const EDGE_PX = 6;
const roofUnder = (g: Game, x: number, short = EDGE_PX): boolean => g.arena.roofs.some((b) => x > b.x + short && x < b.x + b.w - short);

/** Gravity and floors for walkers. Returns true on the step it lands. */
const fall = (g: Game, e: Enemy, dt: number, ledges = true): boolean => {
  const shape = SHAPES[e.kind];
  const was = e.grounded;
  if (e.grounded && floorBetween(g.arena, e.x, shape.halfW * 0.5, e.y, e.y + 1, ledges) !== null) return false;
  e.vy = Math.min(e.vy + GRAVITY * dt, T.fallCapPxS);
  const ny = e.y + e.vy * dt;
  const floor = e.vy > 0 ? floorBetween(g.arena, e.x, shape.halfW * 0.5, e.y, ny, ledges) : null;
  e.grounded = floor !== null;
  e.y = floor ?? ny;
  if (e.grounded) e.vy = 0;
  return e.grounded && !was;
};

/** Returns true when a wall stopped it. */
const moveWalker = (g: Game, e: Enemy, dt: number): boolean => {
  const nx = clamp(e.x + e.vx * dt, 10, WORLD_W - 10);
  const wall = g.arena.roofs.some((b) => nx > b.x - 4 && nx < b.x + b.w + 4 && e.y > b.y + 2 && e.y - 4 < b.y + b.h);
  if (wall) e.vx = 0;
  else e.x = nx;
  return wall;
};

/** How far and how hard walkers hop to cross an alley. */
const HOP_PX = 104;
const HOP_SPEED = 330;

/** At a roof's edge: hop across when there is a roof on the far side. */
const hop = (g: Game, e: Enemy): boolean => {
  if (!roofUnder(g, e.x + e.face * HOP_PX)) return false;
  e.vx = (e.face * HOP_PX * GRAVITY) / (2 * HOP_SPEED);
  e.vy = -HOP_SPEED;
  e.grounded = false;
  return true;
};

const onLedge = (g: Game, e: Enemy): boolean => e.grounded && !g.arena.roofs.some((b) => b.y === e.y);

/** Drop off a ledge when the cat has been out of reach below for a while. */
const comeDown = (g: Game, e: Enemy, dt: number): boolean => {
  if (!onLedge(g, e)) return false;
  e.idleS = g.player.y > e.y + T.outOfReachPx ? e.idleS + dt : 0;
  if (e.idleS < 1.2) return false;
  e.idleS = 0;
  e.grounded = false;
  e.y += 2;
  e.vy = 40;
  return true;
};

/**
 * Go up onto the ledge nearest a cat that has stayed overhead for a while. Otherwise a cat
 * that never comes down could not be reached, or reach anything, and the wave would not end.
 */
const climb = (g: Game, e: Enemy, dt: number, walkPxS: number): boolean => {
  if (onLedge(g, e)) return false;
  const p = g.player;
  e.idleS = p.y < e.y - T.outOfReachPx ? e.idleS + dt : 0;
  if (e.idleS < T.climbAfterS) return false;
  const hopPx = T.climbHopPxS ** 2 / (2 * GRAVITY);
  const off = (l: Ledge, x: number): number => l.x + l.w / 2 - x;
  const ledge = g.arena.ledges
    .filter((l) => l.y < e.y && e.y - l.y < hopPx)
    .sort((a, b) => Math.abs(off(a, p.x)) - Math.abs(off(b, p.x)))[0];
  if (!ledge) return false;
  const to = off(ledge, e.x);
  if (Math.abs(to) > ledge.w / 2 - T.climbInsetPx) {
    // At a roof's edge it carries on as usual, which takes it across the alley.
    const side = Math.sign(to);
    if (!roofUnder(g, e.x + side * 14)) return false;
    e.vx = side * walkPxS;
    return true;
  }
  e.idleS = 0;
  e.vx = 0;
  e.vy = -T.climbHopPxS;
  e.grounded = false;
  return true;
};

const stepDrip = (g: Game, e: Enemy, dt: number): void => {
  const p = g.player;
  const dx = p.x - e.x;
  if (e.state === "roam" && e.grounded) {
    e.face = dx > 0 ? 1 : -1;
    const near = Math.abs(dx) < T.dripTriggerPx && Math.abs(p.y - e.y) < 70;
    if (near && mayAttack(g, e)) {
      e.vx = 0;
      windUp(g, e, T.dripWindUpS);
    } else if (!comeDown(g, e, dt) && !climb(g, e, dt, T.dripAdvancePxS)) {
      // Wait for a turn just out of the lunge's reach, so more of them live to leap.
      const far = Math.abs(dx) > T.dripWaitPx + T.dripWaitFurtherPx;
      const close = Math.abs(dx) < T.dripWaitPx - T.dripWaitNearerPx;
      const want = far ? e.face : close ? -e.face : 0;
      e.vx = approach(e.vx, want * (far ? T.dripAdvancePxS : T.dripRetreatPxS), 400 * dt);
      if (!onLedge(g, e) && !roofUnder(g, e.x + Math.sign(e.vx) * 14) && !(want === e.face && hop(g, e))) e.vx = 0;
    }
  } else if (e.state === "windup" && e.age >= e.span) {
    enter(e, "strike");
    // The leap goes where the cat was, not where it is now.
    const reach = clamp(dx, -120, 120);
    const airS = (2 * 250) / GRAVITY;
    e.vx = roofUnder(g, e.x + reach) ? reach / airS : (reach / airS) * 0.4;
    e.vy = -250;
    e.grounded = false;
  } else if (e.state === "stunned" && e.age >= e.span && e.grounded) enter(e, "roam");

  if (moveWalker(g, e, dt) && e.state === "roam" && e.grounded) {
    e.vy = -260;
    e.grounded = false;
  }
  if (fall(g, e, dt) && (e.state === "strike" || e.state === "roam")) {
    e.vx = 0;
    if (e.state === "strike") {
      e.coolS = cool(g, 1 + e.seed * 0.7);
      stun(e, 0.45);
    }
  }
};

const stepCrab = (g: Game, e: Enemy, dt: number): void => {
  const p = g.player;
  const dx = p.x - e.x;
  if (e.state === "roam" && e.grounded) {
    // Turns slowly, so getting behind it works.
    if (Math.sign(dx) !== e.face && Math.abs(dx) > 6 && e.age > 0.55) {
      e.face = dx > 0 ? 1 : -1;
      e.age = 0;
    }
    const level = Math.abs(p.y - e.y) < 44;
    if (level && Math.abs(dx) < 190 && Math.sign(dx) === e.face && mayAttack(g, e)) {
      e.vx = 0;
      windUp(g, e, T.crabWindUpS);
    } else if (!comeDown(g, e, dt) && !climb(g, e, dt, T.crabWalkPxS)) {
      const edge = !onLedge(g, e) && !roofUnder(g, e.x + e.face * 18);
      e.vx = edge ? 0 : e.face * T.crabWalkPxS;
      // Follows the cat over the alley, once it has turned to face it.
      if (edge && Math.sign(dx) === e.face && Math.abs(dx) > 60) hop(g, e);
    }
    if (Math.sign(dx) === e.face) e.age = Math.min(e.age, 0.2);
  } else if (e.state === "windup" && e.age >= e.span) {
    enter(e, "strike");
  } else if (e.state === "strike") {
    e.vx = e.face * 235;
    // It skids to a stop at an edge and needs a moment.
    if (e.age > 0.95 || !roofUnder(g, e.x + e.face * 16)) {
      e.vx = 0;
      e.coolS = cool(g, 1.3 + e.seed);
      stun(e, 1.1);
    }
  } else if (e.state === "stunned") {
    e.vx = approach(e.vx, 0, 500 * dt);
    if (e.age >= e.span) enter(e, "roam");
  }
  if (moveWalker(g, e, dt) && e.state === "roam" && e.grounded) {
    e.vy = -260;
    e.vx = e.face * 60;
    e.grounded = false;
  }
  if (fall(g, e, dt) && e.state === "roam") e.vx = 0;
};

/** A lost umbrella on one leg. Leaps high, opens over the cat and floats down on it. */
const stepKasa = (g: Game, e: Enemy, dt: number): void => {
  const p = g.player;
  const dx = p.x - e.x;
  if (e.state === "roam" && e.grounded) {
    e.face = dx > 0 ? 1 : -1;
    e.vx = 0;
    if (Math.abs(dx) < 170 && mayAttack(g, e)) windUp(g, e, T.kasaWindUpS);
    else if (!comeDown(g, e, dt) && e.age > 0.45) {
      // It only has the one leg, so it gets about in hops.
      const want = Math.abs(dx) > 90 ? e.face : Math.abs(dx) < 50 ? -e.face : 0;
      if (want && (onLedge(g, e) || roofUnder(g, e.x + want * 34) || hop(g, e))) {
        if (e.grounded) {
          e.vx = want * 85;
          e.vy = -170;
          e.grounded = false;
        }
      }
      e.age = 0;
    }
  } else if (e.state === "windup" && e.age >= e.span) {
    enter(e, "strike");
    // It leaps at where the cat is going, so walking on is no answer by itself.
    e.vx = clamp(dx + p.vx * T.kasaLeadS, -T.kasaReachPx, T.kasaReachPx) / T.kasaLeadS;
    e.vy = -430;
    e.grounded = false;
  } else if (e.state === "strike" && e.vy > 0) {
    // Opening catches the air: the leap's speed is gone at once, and it can only steer.
    const steer = (vx: number): number => clamp(vx, -T.kasaSteerPxS, T.kasaSteerPxS);
    e.vx = approach(steer(e.vx), steer(dx * T.kasaSteerPerS + p.vx), T.kasaTurnPxS2 * dt);
  } else if (e.state === "stunned" && e.age >= e.span && e.grounded) enter(e, "roam");

  if (moveWalker(g, e, dt) && e.state === "roam" && e.grounded) {
    e.vy = -260;
    e.grounded = false;
  }
  const landed = fall(g, e, dt);
  if (e.state === "strike") e.vy = Math.min(e.vy, T.kasaFallPxS);
  if (landed) {
    e.vx = 0;
    if (e.state === "strike") {
      e.coolS = cool(g, 1.1 + e.seed * 0.7);
      stun(e, 1);
    }
  }
};

const drift = (e: Enemy, tx: number, ty: number, speed: number, dt: number): void => {
  const k = 1 - Math.exp(-1.6 * dt);
  e.vx += (clamp((tx - e.x) * 1.4, -speed, speed) - e.vx) * k * 2;
  e.vy += (clamp((ty - e.y) * 1.8, -speed, speed) - e.vy) * k * 2;
  e.x += e.vx * dt;
  e.y += e.vy * dt;
};

/** Flyers give each other room, so two never blur into one shape. */
const spread = (g: Game, e: Enemy, dt: number): void => {
  for (const o of g.enemies) {
    if (o === e || !SHAPES[o.kind].flies || o.kind === "boss") continue;
    const dx = e.x - o.x;
    const dy = e.y - o.y;
    if (Math.abs(dx) > 34 || Math.abs(dy) > 26) continue;
    e.x += (dx >= 0 ? 1 : -1) * 95 * dt;
    e.y += (dy >= 0 ? 1 : -1) * 50 * dt;
  }
};

/** Whether hail thrown from here would reach the cat before it met a roof. */
const clearShot = (g: Game, x: number, y: number): boolean => {
  const p = g.player;
  for (let i = 1; i < 12; i++) {
    const hx = x + ((p.x - x) * i) / 12;
    const hy = y + ((p.y - 9 - y) * i) / 12;
    if (g.arena.roofs.some((b) => hx > b.x - 4 && hx < b.x + b.w + 4 && hy > b.y - 6)) return false;
  }
  return true;
};

const stepPuff = (g: Game, e: Enemy, dt: number): void => {
  const p = g.player;
  const dx = p.x - e.x;
  if (e.state === "roam") {
    e.face = dx > 0 ? 1 : -1;
    const side = e.seed > 0.5 ? 1 : -1;
    // With a roof in the way it comes closer until it has a clear shot, so its hail can always be returned.
    const clear = clearShot(g, e.x, e.y);
    const high = e.highS > 0 ? g.arena.high : undefined;
    const tx = high ? e.homeX : clamp(p.x + side * (clear ? 105 + e.seed * 40 : 30), 40, WORLD_W - 40);
    const ty = high ? high.y : 172 + e.seed * 46;
    drift(e, tx, ty + Math.sin(g.timeS * 1.7 + e.seed * 9) * 7, 70, dt);
    // High up its warning could be hidden by the hearts or the clock, so it waits until it is lower or the view has moved on.
    const shows = g.clearOfHud(e.x, e.y) === e.x;
    if (clear && shows && Math.abs(dx) < 220 && mayAttack(g, e)) windUp(g, e, T.puffWindUpS);
  } else if (e.state === "windup") {
    e.vx *= 1 - 4 * dt;
    e.vy *= 1 - 4 * dt;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    // The view may move on while it breathes in, and another flyer may push it. One that was below the hearts stays below.
    if (e.py >= T.hudReachesYPx) e.y = Math.max(e.y, T.hudReachesYPx);
    e.x = g.clearOfHud(e.x, e.y);
    e.face = dx > 0 ? 1 : -1;
    if (e.age >= e.span) {
      const y = p.y - 9;
      let a = Math.atan2(y - e.y, dx);
      // Not where the umbrella is being taught: opening it as prompted has to earn a block.
      const lesson = g.mode === "title" || g.waveIndex === 1;
      if (g.on.firstMiss && !g.firstShotFired && !lesson) a += (dx > 0 ? -1 : 1) * 0.24;
      g.firstShotFired = true;
      g.shoot(e.x + Math.cos(a) * 12, e.y + Math.sin(a) * 8, a, T.hailSpeedPxS, e.id);
      e.vx = -Math.cos(a) * 70;
      e.vy = -Math.sin(a) * 50;
      e.coolS = cool(g, ((e.kind === "gust" ? 1 : 1.5) + e.seed) * (e.highS > 0 ? T.highRest : 1));
      e.shots++;
      if (e.kind === "gust" && e.shots % g.shotsPerBreath === 0) {
        // Out of breath: the shell drops for a moment, so patience also works.
        e.shell = false;
        stun(e, 2.2);
      } else stun(e, 0.4);
    }
  } else {
    drift(e, e.x, e.y, 40, dt);
    if (e.age >= e.span) {
      enter(e, "roam");
      e.shell = e.kind === "gust";
    }
  }
};

type Diver = Pick<Enemy, "x" | "y" | "vx" | "vy" | "age">;

/** Sets off along the aim. */
export const startDive = (e: Diver & Pick<Enemy, "aimX" | "aimY">): void => {
  const a = Math.atan2(e.aimY - e.y, e.aimX - e.x);
  e.vx = Math.cos(a) * T.swiftSpeedPxS;
  e.vy = Math.sin(a) * T.swiftSpeedPxS;
};

/** One step of a dive: straight on, then skimming the tiles. True when it is over. The yellow line follows it too. */
export const stepDive = (g: Pick<Game, "floorAt">, e: Diver, dt: number): boolean => {
  e.x += e.vx * dt;
  e.y += e.vy * dt;
  const skim = g.floorAt(e.x) - T.swiftSkimPx;
  if (e.y > skim) {
    e.y = skim;
    e.vy = 0;
  }
  return e.age > T.swiftDiveS || e.x <= 34 || e.x >= WORLD_W - 34;
};

/** The whole way of a dive that is still being aimed, step by step. */
export const divePath = (g: Pick<Game, "floorAt">, e: Enemy): [number, number][] => {
  const ghost = { x: e.x, y: e.y, vx: 0, vy: 0, age: 0, aimX: e.aimX, aimY: e.aimY };
  startDive(ghost);
  const path: [number, number][] = [[ghost.x, ghost.y]];
  for (let over = false; !over; ) {
    ghost.age += T.stepS;
    over = stepDive(g, ghost, T.stepS);
    path.push([ghost.x, ghost.y]);
  }
  return path;
};

const stepSwift = (g: Game, e: Enemy, dt: number): void => {
  const p = g.player;
  if (e.state === "roam") {
    // Circles wide of the cat, high up, always on the move.
    const side = Math.sin(g.timeS * 0.9 + e.seed * 11) > 0 ? 1 : -1;
    drift(e, clamp(p.x + side * 150, 30, WORLD_W - 30), 158 + e.seed * 30 + Math.sin(g.timeS * 4 + e.seed * 5) * 9, 130, dt);
    if (Math.abs(e.vx) > 8) e.face = e.vx > 0 ? 1 : -1;
    if (Math.abs(p.x - e.x) > 40 && Math.abs(p.x - e.x) < 230 && mayAttack(g, e)) windUp(g, e, T.swiftWindUpS);
  } else if (e.state === "windup") {
    e.vx *= 1 - 6 * dt;
    e.vy *= 1 - 6 * dt;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    // The line follows the cat, then locks. What it shows is where it goes.
    if (e.age < e.span * T.swiftLocksAt) {
      e.aimX = p.x;
      e.aimY = p.y - 8;
      e.face = p.x > e.x ? 1 : -1;
    }
    if (e.age >= e.span) {
      enter(e, "strike");
      startDive(e);
    }
  } else if (e.state === "strike") {
    // Has to climb back afterwards.
    if (stepDive(g, e, dt)) {
      e.coolS = cool(g, 1.5 + e.seed);
      stun(e, 0.7);
    }
  } else {
    e.vx = approach(e.vx, 0, 700 * dt);
    e.vy = approach(e.vy, 0, 700 * dt);
    e.x = clamp(e.x + e.vx * dt, 20, WORLD_W - 20);
    e.y += e.vy * dt;
    if (e.age >= e.span) enter(e, "roam");
  }
};

/**
 * The next move. Each phase opens with the move that is new to it, then the rest are
 * shuffled, with a slam at least every third move, because the slam opens the shell.
 */
const nextMove = (g: Game, e: Enemy, scripts: BigMove[][]): BigMove => {
  if (!e.script.length) {
    const list = scripts[e.phase] ?? [];
    const opener = e.moveIndex++ === 0 && (e.phase > 0 || e.kind === "kettle") ? list[0] : undefined;
    const rest = shuffled(list.filter((m) => m !== "slam" && m !== (opener ?? (e.moveIndex > 1 ? e.move : null))), g.dice);
    const order = opener ? [opener, ...rest] : rest;
    e.script = list.includes("slam") ? order.flatMap((m, i): BigMove[] => (i % 2 ? [m, "slam"] : [m])) : order;
  }
  return e.script.shift() ?? "slam";
};

const KETTLE_MOVES: BigMove[][] = [
  ["charge", "leap", "lob"],
  ["steam", "charge", "lob", "leap", "charge"],
];

/** The place on a roof closest to the cat that the Kettle can land on whole. */
const landingSpot = (g: Game): number =>
  g.arena.roofs
    .map((b) => clamp(g.player.x, b.x + 34, b.x + b.w - 34))
    .sort((a, b) => Math.abs(a - g.player.x) - Math.abs(b - g.player.x))[0] ?? g.player.x;

/** The lid has been jumped on too often: rattle, then a jet of steam straight up. */
export const ventSteam = (g: Game, e: Enemy): void => {
  e.lid = 0;
  e.vented = true;
  e.vx = 0;
  e.move = "steam";
  windUp(g, e, T.steamWindUpS);
};

/** End an opening early, throwing the cat clear. */
export const shakeOff = (g: Game, e: Enemy): void => {
  if (e.kind === "boss") rest(g, e, 0.5);
  else {
    enter(e, "roam");
    e.coolS = cool(g, 0.4);
  }
};

const chargeSpeed = (e: Enemy): number => T.kettleChargePxS + e.phase * T.kettleChargePerPhasePxS;

/** How far the Kettle's charge still has to run, in px, before time or the roof stops it. */
export const chargeLeft = (arena: Arena, e: Enemy): number => {
  const far = chargeSpeed(e) * (T.kettleChargeS - (e.state === "strike" ? e.age : 0));
  const room = Math.max(...arena.roofs.filter((b) => e.x > b.x && e.x < b.x + b.w).map((b) => (e.face > 0 ? b.x + b.w - e.x : e.x - b.x)));
  return clamp(room - EDGE_PX - T.kettleStopsShortPx, 0, far);
};

/** The mid-run boss: a crab under an iron kettle. Armoured in front, winded after a charge. */
const stepKettle = (g: Game, e: Enemy, dt: number): void => {
  const p = g.player;
  const dx = p.x - e.x;
  const quick = 1 - e.phase * 0.1;
  if (e.state === "roam" && e.grounded) {
    if (Math.sign(dx) !== e.face && Math.abs(dx) > 10 && e.age > 0.7) {
      e.face = dx > 0 ? 1 : -1;
      e.age = 0;
    }
    e.vx = roofUnder(g, e.x + e.face * 30) ? e.face * 22 : 0;
    if (e.coolS <= 0 && p.liftS <= 0) {
      e.move = nextMove(g, e, KETTLE_MOVES);
      e.vented = false;
      const sameRoof = g.arena.roofs.some((b) => b.y === e.y && e.x > b.x && e.x < b.x + b.w && p.x > b.x && p.x < b.x + b.w);
      if (e.move === "charge" && !sameRoof) {
        // Come over first, then charge.
        e.move = "leap";
        e.script.unshift("charge");
      }
      e.face = dx > 0 ? 1 : -1;
      e.vx = 0;
      e.shots = 0;
      e.aimX = landingSpot(g);
      windUp(g, e, T.kettleWindUpS * quick);
    }
  } else if (e.state === "windup" && e.age < e.span) {
    // The landing spot follows the cat, then locks, and is marked on the roof throughout.
    if (e.move === "leap" && e.age < e.span * T.kettleLeapLocksAt) e.aimX = landingSpot(g);
  } else if (e.state === "windup") {
    enter(e, "strike");
    if (e.move === "steam") g.emit({ t: "steam", x: e.x, y: e.y - 40 });
    if (e.move === "leap") {
      const to = e.aimX;
      const up = 470;
      e.vx = ((to - e.x) * GRAVITY) / (2 * up);
      e.vy = -up;
      e.grounded = false;
    }
  } else if (e.state === "strike") {
    if (e.move === "charge") {
      e.vx = e.face * chargeSpeed(e);
      if (e.age > T.kettleChargeS || !roofUnder(g, e.x + e.face * T.kettleStopsShortPx)) {
        e.vx = 0;
        e.coolS = cool(g, 0.7 * quick);
        stun(e, 2 * quick);
      }
    } else if (e.move === "steam") {
      if (e.age >= T.steamS) {
        e.coolS = cool(g, 0.3);
        // Only its own steam is an opening. Pounding on the iron lid must not earn one.
        if (e.vented) enter(e, "roam");
        else stun(e, T.kettleSteamWindedS);
      }
    } else if (e.move === "lob") {
      const n = 3 + e.phase * 2;
      if (e.age >= e.shots * 0.13 && e.shots < n) {
        // Lands around the cat, not on it: the middle one is the true shot.
        const to = p.x + (e.shots - (n - 1) / 2) * 38;
        const airS = 1.35;
        g.lob(e.x + e.face * 20, e.y - 34, (to - e.x) / airS, airS, e.id);
        e.shots++;
      }
      if (e.shots >= n && e.age > n * 0.13 + 0.4) {
        e.coolS = cool(g, 0.8 * quick);
        enter(e, "roam");
      }
    }
  } else if (e.state === "stunned") {
    e.vx = approach(e.vx, 0, 700 * dt);
    if (e.age >= e.span) enter(e, "roam");
  }
  moveWalker(g, e, dt);
  if (fall(g, e, dt, false) && e.state === "strike" && e.move === "leap") {
    e.vx = 0;
    g.emit({ t: "slam", x: e.x, y: e.y });
    g.sendWaves(e, e.y);
    e.coolS = cool(g, 0.6 * quick);
    stun(e, 1.1 * quick);
  }
};

const stepZap = (g: Game, e: Enemy, dt: number): void => {
  const p = g.player;
  // Quick tempers leave lightning alone: the time to walk clear is the whole defence.
  const quickly = (factor: number): number => (g.has("quick") ? factor : 1);
  if (e.state === "roam") {
    e.face = p.x > e.x ? 1 : -1;
    const side = Math.sin(g.timeS * 0.6 + e.seed * 12) > 0 ? 1 : -1;
    drift(e, clamp(p.x + side * 90, 40, WORLD_W - 40), 186 + Math.sin(g.timeS * 3 + e.seed * 7) * 22, 95, dt);
    // Strikes roofs only, right to the last tile the cat can stand on, so a cat crossing a gap is not turned back into it.
    const x = p.x + p.vx * 0.12;
    const mayStrike = roofUnder(g, x, -CAT_HALF_W) && mayAttack(g, e);
    // Comes down within reach first. Quick rests would otherwise leave it hanging too high to hit.
    if (e.y > 160 && mayStrike) {
      windUp(g, e, T.zapWindUpS / quickly(T.quickWindUp));
      const gap = [-1, 1].find((way) => !roofUnder(g, x + way * T.zapNearGapPx)) ?? 0;
      g.warnBolt(x + gap * T.zapLeansPx, e.span);
    }
  } else if (e.state === "windup") {
    e.vx = 0;
    e.vy = 0;
    if (e.age >= e.span) {
      e.coolS = cool(g, 1.6 + e.seed) / quickly(T.quickRest);
      stun(e, 0.8);
    }
  } else if (e.age >= e.span) enter(e, "roam");
};

// The first third can be won with the lunge alone. After that the storm wraps itself
// in wind, and the umbrella, the glide and the ledges all have to help.
const BOSS_MOVES: BigMove[][] = [
  ["bolts", "hail", "sweep", "call", "slam"],
  ["flood", "hail", "sweep", "call", "bolts", "slam"],
  ["ring", "bolts", "sweep", "flood", "hail", "call", "slam"],
];
const BOSS_HOVER_Y = 160;
/** Where it hangs before a slam. High, but still fully in view. */
const BOSS_RISE_Y = 134;
const BOSS_SLAM_OPEN_S = 1.75;
/** Its feet are this far below its middle. */
const BOSS_FOOT_PX = 24;

/** The first roof under any part of the storm's feet on its way down to `y`, or null. That can be a raised one beside it. */
export const slamFloor = (arena: Arena, e: Enemy, y: number): number | null => floorBetween(arena, e.x, 30, e.y + BOSS_FOOT_PX, y + BOSS_FOOT_PX, false);

const stepBoss = (g: Game, e: Enemy, dt: number): void => {
  const p = g.player;
  const quick = 1 - e.phase * 0.12;
  if (e.state === "roam") {
    drift(e, clamp(p.x + Math.sin(g.timeS * 0.8) * 110, 90, WORLD_W - 90), BOSS_HOVER_Y + Math.sin(g.timeS * 1.6) * 8, 105, dt);
    e.face = p.x > e.x ? 1 : -1;
    // Its last lightning has to land before it does anything else, or two patterns would close each other's gaps.
    if (e.coolS <= 0 && p.liftS <= 0 && !g.lightningDue) {
      e.move = nextMove(g, e, BOSS_MOVES);
      e.shots = 0;
      const spans: Partial<Record<BigMove, number>> = { hail: 0.75, bolts: 0.95, sweep: 0.9, slam: 0.85, call: 0.6, ring: 0.9 };
      windUp(g, e, (spans[e.move] ?? 0.8) * quick);
      if (e.move === "flood") g.warnFlood();
      // Two threats at once in the worst weather. They land together, so the lightning only closes the way
      // out behind the cat. On top of it there would be no blocking the hail, nor a way up to the crown.
      const away = Math.sign(p.x - e.x) || 1;
      if (g.has("crowd") && (e.move === "hail" || e.move === "ring")) g.warnBolt(p.x + away * T.bossExtraBoltPx, 1.2);
      if (e.move === "sweep") {
        // Lightning walks the whole roof from the cat's side. The gaps between are safe.
        const from = p.x < WORLD_W / 2 ? 1 : -1;
        const first = p.x - from * 150;
        for (let i = 0; i < 9; i++) g.warnBolt(first + from * i * 66, e.span + i * 0.17);
      }
      if (e.move === "bolts") {
        const n = 3 + e.phase;
        for (let i = 0; i < n; i++) {
          const spread = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 74;
          g.warnBolt(p.x + spread, e.span + (e.phase === 2 ? i * 0.16 : 0));
        }
      }
    }
  } else if (e.state === "windup") {
    if (e.move === "slam") {
      // Hangs over the cat, then commits.
      const track = e.age < e.span * T.slamLocksAt ? 1 : 0;
      e.x += clamp(p.x - e.x, -230 * dt, 230 * dt) * track;
      e.y += (BOSS_RISE_Y - e.y) * (1 - Math.exp(-7 * dt));
    } else {
      e.vx *= 1 - 3 * dt;
      e.vy *= 1 - 3 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }
    if (e.age >= e.span) {
      enter(e, "strike");
      e.vy = e.move === "slam" ? 180 : 0;
    }
  } else if (e.state === "strike") {
    if (e.move === "slam") {
      e.vy += 1500 * dt;
      const ny = e.y + e.vy * dt;
      const floor = slamFloor(g.arena, e, ny);
      if (floor !== null) {
        e.y = floor - BOSS_FOOT_PX;
        e.vy = 0;
        g.emit({ t: "slam", x: e.x, y: floor });
        g.sendWaves(e, floor);
        e.shell = false;
        stun(e, BOSS_SLAM_OPEN_S * quick);
      } else e.y = ny;
    } else if (e.move === "hail") {
      const volleys = 1 + (e.phase > 0 ? 1 : 0);
      if (e.age >= e.shots * 0.5) {
        const a = Math.atan2(p.y - 9 - e.y, p.x - e.x);
        const wide = e.shots % 2 ? 0.17 : 0;
        for (const off of [-0.34, 0, 0.34]) g.shoot(e.x, e.y + 14, a + off + wide, T.hailSpeedPxS * 1.05, e.id);
        e.shots++;
      }
      if (e.shots >= volleys && e.age > volleys * 0.5) rest(g, e, 0.9 * quick);
    } else if (e.move === "ring") {
      // All seven drums at once. The gaps are wide enough to stand in.
      const rings = 2;
      if (e.age >= e.shots * 0.75 && e.shots < rings) {
        for (let i = 0; i < 9; i++) g.shoot(e.x, e.y, ((i + e.shots * 0.5) / 9) * Math.PI * 2, T.hailSpeedPxS * 0.85, e.id);
        e.shots++;
      }
      if (e.shots >= rings && e.age > rings * 0.75) rest(g, e, 0.8 * quick);
    } else if (e.move === "flood") {
      // Keeps the pressure on while the roof is live.
      if (e.phase > 1 && e.shots === 0) {
        g.shoot(e.x, e.y + 14, Math.atan2(p.y - 9 - e.y, p.x - e.x), T.hailSpeedPxS, e.id);
        e.shots = 1;
      }
      if (e.age > T.floodLiveS + 0.5) rest(g, e, 0.4);
    } else if (e.move === "call") {
      g.spawn("drip", clamp(e.x - 90, 160, 480));
      if (e.phase > 1) g.spawn("puff", clamp(e.x + 90, 160, 480));
      else g.spawn("drip", clamp(e.x + 90, 160, 480));
      rest(g, e, 1.4);
    } else rest(g, e, 0.8 * quick);
  } else if (e.age >= e.span) rest(g, e, 0.7 * quick);
};

const rest = (g: Game, e: Enemy, seconds: number): void => {
  enter(e, "roam");
  e.vx = 0;
  e.vy = 0;
  e.coolS = cool(g, seconds);
  // The wind closes again whenever it has caught its breath.
  e.shell = e.phase > 0 || g.has("shells");
};

/** Flyers come down to this height before they do anything. */
export const FLYER_ARRIVES_Y = 178;

/** Where this flyer comes to rest as it arrives. */
const arrivalY = (g: Game, e: Enemy): number => (e.kind === "boss" ? BOSS_HOVER_Y : ((e.highS > 0 ? g.arena.high?.y : undefined) ?? FLYER_ARRIVES_Y));

export const stepEnemy = (g: Game, e: Enemy, dt: number): void => {
  e.px = e.x;
  e.py = e.y;
  e.age += dt;
  e.flashS = Math.max(0, e.flashS - dt);
  e.coolS = Math.max(0, e.coolS - dt);
  e.sinceHitS += dt;
  if (e.sinceHitS > 1.1) e.pressed = 0;
  e.seenS = g.inView(e.x, enemyMiddle(e)) ? e.seenS + dt : 0;

  if (e.state === "arriving") {
    if (SHAPES[e.kind].flies) {
      const goal = arrivalY(g, e);
      const perS = e.kind !== "boss" ? 3 : g.again ? T.retryBossDescentPerS : T.bossDescentPerS;
      e.y += (goal - e.y) * (1 - Math.exp(-perS * dt));
      if (Math.abs(goal - e.y) < 4) enter(e, "roam");
    } else {
      e.vy = Math.min(e.vy, 300);
      if (fall(g, e, dt)) enter(e, "roam");
    }
    return;
  }
  e.highS = Math.max(0, e.highS - dt);
  if (SHAPES[e.kind].flies && e.kind !== "boss" && !(e.kind === "swift" && e.state === "strike")) spread(g, e, dt);
  if (e.kind === "drip") stepDrip(g, e, dt);
  else if (e.kind === "crab") stepCrab(g, e, dt);
  else if (e.kind === "kasa") stepKasa(g, e, dt);
  else if (e.kind === "puff" || e.kind === "gust") stepPuff(g, e, dt);
  else if (e.kind === "swift") stepSwift(g, e, dt);
  else if (e.kind === "kettle") stepKettle(g, e, dt);
  else if (e.kind === "zap") stepZap(g, e, dt);
  else stepBoss(g, e, dt);
  // Nothing that flies may drift where the cat, or its own hail, cannot reach.
  if (SHAPES[e.kind].flies) e.x = clamp(e.x, 34, WORLD_W - 34);
  if (e.y > WORLD_H + 30) e.hp = 0;
};

/** Whether this enemy can hurt the cat by touching it right now, and as what. */
export const touchDamage = (e: Enemy): Cause | null => {
  if (e.state !== "strike") return null;
  if (e.kind === "drip") return "drip";
  if (e.kind === "crab") return "crab";
  if (e.kind === "kasa") return "kasa";
  if (e.kind === "swift") return "swift";
  if (e.kind === "kettle" && (e.move === "charge" || e.move === "leap")) return "kettle";
  if (e.kind === "boss" && e.move === "slam") return "slam";
  return null;
};

/**
 * While it breathes in for hail the top of the storm's shell is open. A lunge down
 * onto its head gets through, for anyone who has not mastered the perfect block.
 */
export const crownOpen = (e: Enemy): boolean =>
  e.kind === "boss" && e.shell && (e.move === "hail" || e.move === "ring") && (e.state === "windup" || e.state === "strike");

/** Tin and iron turn away anything that comes from the front, unless it is stunned. */
export const armoured = (e: Enemy, dx: number, dy: number): boolean =>
  e.state !== "stunned" &&
  ((e.kind === "crab" && dy < 0.4 && Math.sign(dx) === -e.face && Math.abs(dx) > 0.3) ||
    // A lost umbrella only covers its top.
    (e.kind === "kasa" && dy > 0.4) ||
    // The Kettle is iron on top as well. Only its back is bare.
    (e.kind === "kettle" && (dy > 0.4 || (Math.sign(dx) === -e.face && Math.abs(dx) > 0.3))));

export const CONE = T.guardConeDeg * RAD;
