import { GRAVITY, JUMP_SPEED, TUNING as T, type Switches } from "../tuning";
import type { Arena, CharmId, Ledge } from "./levels";
import { approach, clamp, RAD, type Controls, type GameEvent } from "./types";

/** Half the width of the cat's feet. */
export const CAT_HALF_W = 5;
const TALL = 18;
/** Keeps the rounding of added-up steps from moving a limit by a whole step. */
const ROUNDING_S = 1e-9;

export interface Player {
  /** Middle of the feet. px/py hold the previous step, for drawing between steps. */
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  grounded: boolean;
  coyoteS: number;
  jumpBufS: number;
  dashBufS: number;
  /** Seconds since the current jump began, or -1 when not rising from a jump. */
  risingS: number;
  airJumps: number;
  /** The jump has reached its slow top. Decided once, so letting go there changes nothing. */
  hung: boolean;
  /** Seconds the jump key has been held since this jump began. 0 once it is let go, or used up by a lunge. */
  heldS: number;
  /** Lifts left in the air from the Kite charm. */
  kites: number;
  /** Seconds of draught left before the cat has to land or hit something. */
  draftS: number;
  /** Cloth has thrown the cat up once already. It rests on the next plunge. */
  sprung: boolean;
  dropS: number;
  gliding: boolean;
  /** Seconds the umbrella has been open overhead, 0 when closed. */
  glideS: number;
  /** Seconds left of the current lunge, and seconds since it began. */
  dashS: number;
  dashAge: number;
  dashX: number;
  dashY: number;
  /** The direction asked for when the lunge began, -1, 0 or 1 each way. */
  aimX: number;
  aimY: number;
  /** This lunge has already been turned by a late press. */
  turned: boolean;
  /** The current or last lunge was a swoop. */
  swoop: boolean;
  dashes: number;
  /** Lunges won back in the air so far, by a hit, a perfect block or a spring. Landing does not count. The view flashes on it. */
  earned: number;
  dashCoolS: number;
  /** Enemies already struck by the current lunge. */
  struck: Set<number>;
  guarding: boolean;
  guardAge: number;
  guardAngle: number;
  sinceGuardS: number;
  /** Whether the umbrella was asked for a step ago, to tell a fresh press from a held one. */
  guardWas: boolean;
  /** A fresh press waiting to open the umbrella. */
  guardBufS: number;
  /** The umbrella stays up this much longer, even if let go. */
  guardKeepS: number;
  mercyS: number;
  hearts: number;
  maxHearts: number;
  droplets: number;
  /** Counts down while the wind carries the cat back up after a fall. */
  liftS: number;
  safeX: number;
  safeY: number;
  /** Tells the view to wiggle the umbrella after a refused lunge. */
  refusedS: number;
  /** Loaded lunges earned by perfect blocks, and how long they last. */
  charge: number;
  chargeS: number;
}

export const newPlayer = (x: number, y: number, maxHearts: number): Player => ({
  x,
  y,
  px: x,
  py: y,
  vx: 0,
  vy: 0,
  face: 1,
  grounded: true,
  coyoteS: 0,
  jumpBufS: 0,
  dashBufS: 0,
  risingS: -1,
  airJumps: 0,
  hung: false,
  heldS: 0,
  kites: 0,
  draftS: T.draftRideS,
  sprung: false,
  dropS: 0,
  gliding: false,
  glideS: 0,
  dashS: 0,
  dashAge: 0,
  dashX: 1,
  dashY: 0,
  aimX: 0,
  aimY: 0,
  turned: false,
  swoop: false,
  dashes: 1,
  earned: 0,
  dashCoolS: 0,
  struck: new Set(),
  guarding: false,
  guardAge: 0,
  guardAngle: 0,
  sinceGuardS: 9,
  guardWas: false,
  guardBufS: 0,
  guardKeepS: 0,
  mercyS: 0,
  hearts: maxHearts,
  maxHearts,
  droplets: 0,
  liftS: 0,
  safeX: x,
  safeY: y,
  refusedS: 0,
  charge: 0,
  chargeS: 0,
});

export interface PlayerWorld {
  arena: Arena;
  on: Switches;
  charms: ReadonlySet<CharmId>;
  emit: (e: GameEvent) => void;
  /** Bends a lunge towards a nearby enemy, looking where the thumb points if there is one. Returns the direction to use. */
  aim: (dx: number, dy: number, thumb?: number) => [number, number];
  /** Called where a downward lunge meets the ground. */
  landedLunge: (x: number, y: number) => void;
  /** Sideways push of the wind, in pixels a second. */
  wind: number;
}

export const LIFT_S = 0.55;

const inBlock = (arena: Arena, x: number, y: number): boolean =>
  arena.roofs.some((b) => x + CAT_HALF_W > b.x && x - CAT_HALF_W < b.x + b.w && y > b.y && y - TALL < b.y + b.h);

/** The surface crossed while falling from y0 to y1, or null. */
export const floorBetween = (
  arena: Arena,
  x: number,
  halfW: number,
  y0: number,
  y1: number,
  ledges: boolean,
): number | null => {
  let best: number | null = null;
  const consider = (left: number, w: number, top: number) => {
    if (x + halfW > left && x - halfW < left + w && y0 <= top + 0.01 && y1 >= top && (best === null || top < best))
      best = top;
  };
  for (const b of arena.roofs) consider(b.x, b.w, b.y);
  if (ledges) for (const l of arena.ledges) consider(l.x, l.w, l.y);
  return best;
};

const overlaps = (l: Ledge, x: number): boolean => x + CAT_HALF_W > l.x && x - CAT_HALF_W < l.x + l.w;

/** The ledge a cat with its feet at x, y is standing on, if any. */
export const ledgeAt = (arena: Arena, x: number, y: number): Ledge | undefined =>
  arena.ledges.find((l) => Math.abs(l.y - y) < 0.5 && overlaps(l, x));
const ledgeUnder = (arena: Arena, p: Player): Ledge | undefined => ledgeAt(arena, p.x, p.y);

export type Surface = "tile" | "wood" | "cloth";
/** What is underfoot there, for the sound and the spray of a step. */
export const surfaceAt = (arena: Arena, x: number, y: number): Surface => {
  const ledge = ledgeAt(arena, x, y);
  return !ledge ? "tile" : ledge.spring ? "cloth" : "wood";
};

/** Remember presses. Runs even during hit stop, so a press in a freeze still counts. */
export const rememberPresses = (p: Player, c: Controls, on: Switches): void => {
  if (c.jumpPressed) p.jumpBufS = on.jumpBuffer ? T.jumpBufferMs / 1000 : T.stepS;
  const actionS = on.actionBuffer ? T.actionBufferMs / 1000 : T.stepS;
  if (c.dashPressed) p.dashBufS = actionS;
  if (c.guard && !p.guardWas) p.guardBufS = actionS;
  p.guardWas = c.guard;
};

/** Give back everything that is spent in the air. Landing and hitting something both do. */
export const refillAir = (p: Player, charms: ReadonlySet<CharmId>): void => {
  const full = charms.has("secondWind") ? 2 : 1;
  if (!p.grounded && p.liftS <= 0 && p.dashes < full) p.earned++;
  p.dashes = full;
  p.airJumps = charms.has("puddleJump") ? 1 : 0;
  p.kites = charms.has("kite") ? 1 : 0;
  p.draftS = T.draftRideS;
  p.sprung = false;
};

/** Let go of the ledge underfoot and fall through it. */
const dropThrough = (p: Player): void => {
  p.dropS = T.dropThroughS;
  p.y += 0.5;
  p.grounded = false;
  p.coyoteS = 0;
};

export const closeGlide = (p: Player): void => {
  p.gliding = false;
  p.glideS = 0;
};

const startJump = (p: Player, w: PlayerWorld, air: boolean): void => {
  p.vy = -JUMP_SPEED * (!air && ledgeUnder(w.arena, p)?.spring ? T.springFactor : 1);
  p.hung = false;
  p.heldS = T.stepS;
  p.grounded = false;
  p.coyoteS = 0;
  p.jumpBufS = 0;
  p.risingS = 0;
  closeGlide(p);
  w.emit({ t: "jump", x: p.x, y: p.y, air });
};

/** Close the umbrella and start the wait before it can earn another perfect block. */
export const lowerGuard = (p: Player): void => {
  if (p.guarding) p.sinceGuardS = 0;
  p.guarding = false;
  p.guardKeepS = 0;
};

/** The direction held, as -1, 0 or 1 each way. */
const held = (c: Controls): [number, number] => [
  Math.abs(c.x) > 0.35 ? Math.sign(c.x) : 0,
  Math.abs(c.y) > 0.45 ? Math.sign(c.y) : 0,
];

/** The way asked for, or straight ahead. Never into the floor the cat stands on. */
const wayFrom = (p: Player, x: number, asked: number): [number, number] => {
  const y = p.grounded ? Math.min(asked, 0) : asked;
  return x || y ? [x, y] : [p.face, 0];
};
type Footing = Pick<PlayerWorld, "arena" | "on">;
/** A lunge down from a ledge goes through it. */
const lungesThrough = (p: Player, y: number, w: Footing): boolean => p.grounded && y > 0 && w.on.ledge && ledgeUnder(w.arena, p) !== undefined;

/** Which way a lunge would go now, before magnetism. */
export const heading = (p: Player, c: Controls, w: Footing): [number, number] => {
  const [x, y] = held(c);
  return lungesThrough(p, y, w) ? [x, y] : wayFrom(p, x, y);
};

/** Point the lunge the way asked, or straight ahead, then let magnetism bend it. */
const pointDash = (p: Player, x: number, y: number, w: PlayerWorld, thumb?: number): void => {
  let [dx, dy] = wayFrom(p, x, y);
  const len = Math.hypot(dx, dy);
  dx /= len;
  dy /= len;
  if (w.on.magnet) {
    [dx, dy] = w.aim(dx, dy, thumb);
    if (p.grounded && dy > 0) [dx, dy] = [Math.sign(dx) || p.face, 0];
  }
  p.dashX = dx;
  p.dashY = dy;
  if (Math.abs(dx) > 0.1) p.face = dx > 0 ? 1 : -1;
  if (dy < -0.1) p.grounded = false;
  if (!p.grounded) p.coyoteS = 0;
};

/** A lunge now would be a swoop: the umbrella is open, or jump has been held to the top and it is about to be. */
export const swoopReady = (p: Player): boolean =>
  !p.grounded && !p.guarding && ((p.gliding && p.glideS >= T.swoopAfterS) || (p.heldS >= T.swoopHoldS - ROUNDING_S && p.vy > -JUMP_SPEED * T.hangBelowShare));

const startDash = (p: Player, c: Controls, w: PlayerWorld): void => {
  const [x, y] = held(c);
  p.swoop = swoopReady(p);
  p.heldS = 0;
  if (!p.grounded) p.dashes--;
  // It leaves from the ground, so the air lunge is kept.
  else if (lungesThrough(p, y, w)) dropThrough(p);
  p.dashBufS = 0;
  // An umbrella asked for before the lunge must not cut it short.
  p.guardBufS = 0;
  p.dashS = T.dashS * (w.charms.has("longPoint") ? 1.33 : 1) * (p.swoop ? T.swoopReach : 1);
  p.dashAge = 0;
  p.aimX = x;
  p.aimY = y;
  p.turned = false;
  p.struck.clear();
  lowerGuard(p);
  closeGlide(p);
  p.risingS = -1;
  p.hung = false;
  pointDash(p, x, y, w, c.thumb);
  w.emit({ t: "dash", x: p.x, y: p.y - 9, dx: p.dashX, dy: p.dashY, swoop: p.swoop });
};

/** Fingers rarely land together: a direction pressed just after the lunge still turns it, once. */
const lateAim = (p: Player, c: Controls, w: PlayerWorld): void => {
  if (!w.on.actionBuffer || p.turned || p.struck.size || p.dashAge > T.lungeAimGraceMs / 1000 + ROUNDING_S) return;
  const [x, y] = held(c);
  // Only a way that was empty counts. Letting go or reversing changes nothing.
  const newX = p.aimX ? 0 : x;
  const newY = p.aimY || (p.grounded && y > 0) ? 0 : y;
  if (!newX && !newY) return;
  p.turned = true;
  pointDash(p, p.aimX || newX, p.aimY || newY, w, c.thumb);
};

export const endDash = (p: Player, keep: number = T.dashKeepShare): void => {
  if (p.dashS <= 0) return;
  p.dashS = 0;
  p.dashCoolS = !p.grounded ? 0.06 : p.struck.size ? T.dashHitCooldownS : T.dashMissCooldownS;
  p.vx = p.dashX * T.dashSpeedPxS * keep;
  p.vy = p.dashY * T.dashSpeedPxS * keep;
};

const moveX = (p: Player, w: PlayerWorld, dist: number): void => {
  const nx = clamp(p.x + dist, 6, 634);
  if (!inBlock(w.arena, nx, p.y)) {
    p.x = nx;
    return;
  }
  // The lip of a roof: a lunge pops up onto it, and a fall that just misses scrambles up.
  if (w.on.ledge && (p.dashS > 0 || (!p.grounded && p.vy >= 0)))
    for (let up = 1; up <= (p.dashS > 0 ? T.ledgeCatchPx : T.ledgeGrabPx); up++)
      if (!inBlock(w.arena, nx, p.y - up)) {
        p.x = nx;
        p.y -= up;
        if (p.dashS <= 0) p.vy = 0;
        return;
      }
  p.vx = 0;
  // A diagonal lunge slides along the wall. A flat one stops there.
  if (p.dashS > 0 && Math.abs(p.dashY) > 0.3) p.dashX = 0;
  else if (p.dashS > 0) endDash(p, 0);
};

/** Highest the feet may go, so the cat never leaves the top of the view. */
const CEILING_Y = 102;

const moveY = (p: Player, w: PlayerWorld, dist: number): void => {
  const ny = Math.max(CEILING_Y, p.y + dist);
  if (ny === CEILING_Y && p.dashS <= 0) p.vy = Math.max(0, p.vy);
  if (dist < 0) {
    if (!inBlock(w.arena, p.x, ny)) {
      p.y = ny;
      return;
    }
    if (w.on.corner)
      for (let n = 1; n <= T.cornerNudgePx; n++)
        for (const side of [n, -n])
          if (!inBlock(w.arena, p.x + side, ny)) {
            p.x += side;
            p.y = ny;
            return;
          }
    p.vy = 0;
    if (p.dashS > 0) endDash(p, 0);
    return;
  }
  const floor = floorBetween(w.arena, p.x, CAT_HALF_W, p.y, ny, p.dropS <= 0);
  if (floor === null) {
    p.y = ny;
    p.grounded = false;
    return;
  }
  const speed = p.dashS > 0 ? T.fallCapPxS : p.vy;
  p.y = floor;
  // A steep lunge stops where it lands. A shallow one skims along the tiles.
  const plunged = p.dashS > 0 && p.dashY > 0.4;
  if (plunged) endDash(p, 0.2);
  else if (p.dashS > 0) p.dashY = 0;
  p.vy = 0;
  if (!p.grounded) {
    w.emit({ t: "land", x: p.x, y: p.y, speed });
    if (plunged) w.landedLunge(p.x, p.y);
  }
  p.grounded = true;
  // Once only until the cat lands or hits something, or it could bounce here for ever.
  if (plunged && !p.sprung && ledgeUnder(w.arena, p)?.spring) {
    p.vy = -JUMP_SPEED * T.springFactor;
    p.risingS = -1;
    p.grounded = false;
    refillAir(p, w.charms);
    p.sprung = true;
    w.emit({ t: "spring", x: p.x, y: p.y });
  }
};

/** A jump that tops out just short of a ledge is lifted level with it, so the usual landing runs. */
const stepUp = (p: Player, arena: Arena): void => {
  const ledge = arena.ledges.find((l) => overlaps(l, p.x) && p.y > l.y && p.y - l.y <= T.ledgePopPx);
  if (ledge) p.y = ledge.y;
};

/** Whether the cat, falling freely, touches down before a remembered jump press runs out. */
const landsInTime = (p: Player, arena: Arena): boolean => {
  if (p.jumpBufS <= 0 || p.vy <= 0) return false;
  const drop = p.vy * p.jumpBufS + 0.5 * GRAVITY * T.fallGravityFactor * p.jumpBufS ** 2;
  return floorBetween(arena, p.x, CAT_HALF_W, p.y, p.y + drop + 2, p.dropS <= 0) !== null;
};

/** The draught the cat is in or above, while it has some of its ride left. */
const draftUnder = (p: Player, arena: Arena): Arena["draft"] => {
  const d = arena.draft;
  return d && p.draftS > 0 && p.x > d.x && p.x < d.x + d.w ? d : undefined;
};

export const stepPlayer = (p: Player, c: Controls, w: PlayerWorld, dt: number): void => {
  p.px = p.x;
  p.py = p.y;
  p.mercyS = Math.max(0, p.mercyS - dt);
  p.dropS = Math.max(0, p.dropS - dt);
  p.refusedS = Math.max(0, p.refusedS - dt);
  p.chargeS = Math.max(0, p.chargeS - dt);
  if (p.chargeS <= 0) p.charge = 0;

  if (p.liftS > 0) {
    // The wind returns the cat to the last safe spot after a fall.
    p.liftS -= dt;
    // Presses still run out, or one made early in the lift would act at the end of it.
    p.jumpBufS = Math.max(0, p.jumpBufS - dt);
    p.dashBufS = Math.max(0, p.dashBufS - dt);
    p.guardBufS = Math.max(0, p.guardBufS - dt);
    const k = 1 - Math.max(0, p.liftS) / LIFT_S;
    p.x += (p.safeX - p.x) * Math.min(1, dt * 14);
    p.y = 380 + (p.safeY - 46 - 380) * (1 - (1 - k) ** 2);
    p.vx = 0;
    p.vy = 0;
    return;
  }

  const dir = Math.abs(c.x) > 0.2 ? Math.sign(c.x) : 0;

  // --- Lunge
  p.dashCoolS = Math.max(0, p.dashCoolS - dt);
  if (p.dashBufS > 0 && p.dashS <= 0) {
    if (p.dashCoolS <= 0 && (p.grounded || p.dashes > 0)) startDash(p, c, w);
    else {
      p.dashBufS -= dt;
      if (p.dashBufS <= 0) {
        p.refusedS = 0.18;
        w.emit({ t: "refuse", x: p.x, y: p.y });
      }
    }
  }

  // --- Umbrella as a shield
  p.sinceGuardS += dt;
  p.guardKeepS = Math.max(0, p.guardKeepS - dt);
  if (p.dashS > 0) {
    // A fresh press cuts the lunge short and opens in this same step.
    if (p.guardBufS > 0 && p.dashAge >= T.dashGuardCancelS - ROUNDING_S) endDash(p);
    else lateAim(p, c, w);
  }
  if (p.dashS <= 0 && (c.guard || p.guardBufS > 0 || p.guardKeepS > 0)) {
    if (p.guardBufS > 0) {
      p.guardBufS = 0;
      p.guardKeepS = T.perfectGuardMs / 1000;
    }
    if (!p.guarding) {
      p.guarding = true;
      closeGlide(p);
      // Reopening straight away blocks, but does not earn a perfect block.
      p.guardAge = p.sinceGuardS < T.guardRearmS ? 1 : 0;
      w.emit({ t: "guard", x: p.x, y: p.y });
    } else p.guardAge += dt;
    if (dir) p.face = dir > 0 ? 1 : -1;
    p.guardAngle = c.y < -0.45 ? (dir ? (dir > 0 ? -45 : -135) * RAD : -90 * RAD) : p.face > 0 ? 0 : Math.PI;
  } else lowerGuard(p);
  p.guardBufS = Math.max(0, p.guardBufS - dt);

  if (p.dashS > 0) {
    p.dashAge += dt;
    const run = Math.min(dt, p.dashS);
    moveX(p, w, p.dashX * T.dashSpeedPxS * run);
    if (p.dashS > 0) moveY(p, w, p.dashY * T.dashSpeedPxS * run);
    if (p.dashS > 0) {
      if (p.dashS - dt <= 0) endDash(p);
      else p.dashS -= dt;
    }
    // A lunge may be cut short by a jump, even just after it runs off an edge.
    if (p.jumpBufS > 0 && (p.grounded || p.coyoteS > 0)) {
      const vx = p.dashX * T.dashSpeedPxS * 0.6;
      p.dashS = 0;
      p.dashCoolS = 0.06;
      p.vx = vx;
      startJump(p, w, false);
    } else p.jumpBufS = Math.max(0, p.jumpBufS - dt);
    p.coyoteS = p.grounded && w.on.coyote ? T.coyoteTimeMs / 1000 : Math.max(0, p.coyoteS - dt);
    return;
  }

  // --- Run
  const top = T.runSpeedPxS * (p.guarding && p.grounded ? T.guardWalkShare : 1);
  const goal = dir * top;
  if (w.on.accel) {
    const turning = dir !== 0 && dir * p.vx < 0;
    const time = dir === 0 ? T.runStopS : T.runUpS / (turning ? T.turnFactor : 1);
    let rate = (T.runSpeedPxS / time) * (p.grounded ? 1 : T.airControlShare);
    if (!p.grounded && dir === 0) rate *= 0.3;
    // Speed earned by a lunge fades instead of being clamped.
    if (dir !== 0 && Math.abs(p.vx) > top && !turning) rate = 260;
    p.vx = approach(p.vx, goal, rate * dt);
  } else p.vx = goal;
  if (dir && dir !== p.face) {
    p.face = dir > 0 ? 1 : -1;
    if (p.grounded) w.emit({ t: "turn", x: p.x, y: p.y });
  }

  // --- Jump
  if (p.grounded) {
    p.coyoteS = w.on.coyote ? T.coyoteTimeMs / 1000 : 0;
    refillAir(p, w.charms);
  } else p.coyoteS = Math.max(0, p.coyoteS - dt);

  if (p.jumpBufS > 0) {
    if (c.y > 0.45 && p.grounded && ledgeUnder(w.arena, p)) {
      dropThrough(p);
      p.jumpBufS = 0;
    } else if (p.grounded || p.coyoteS > 0) startJump(p, w, false);
    else if (p.airJumps > 0) {
      p.airJumps--;
      startJump(p, w, true);
    } else p.jumpBufS -= dt;
  }

  // --- Air
  if (!p.grounded) {
    p.heldS = c.jump && p.heldS > 0 ? p.heldS + dt : 0;
    if (p.risingS >= 0) {
      p.risingS += dt;
      if (p.vy >= 0) p.risingS = -1;
      else if (w.on.jumpCut && !c.jump && !p.hung && p.risingS >= T.minHopS) {
        p.vy *= T.shortHopKeep;
        p.risingS = -1;
      }
    }
    p.hung = w.on.hang && Math.abs(p.vy) < JUMP_SPEED * T.hangBelowShare && (p.hung || c.jump);
    let g = GRAVITY;
    // An open umbrella carries the cat's whole weight, and sets its own speed below.
    if (p.gliding) g = 0;
    else if (p.hung) g *= T.hangGravityFactor;
    else if (w.on.fastFall && p.vy > 0) g *= T.fallGravityFactor;
    const rising = p.vy < 0;
    p.vy = Math.min(p.vy + g * dt, T.fallCapPxS);
    if (w.on.ledge && rising && p.vy >= 0 && p.dropS <= 0 && c.y <= 0.45) stepUp(p, w.arena);
    // A draught opens the umbrella at once and lifts it. A crosswind lifts one that is open.
    const draft = draftUnder(p, w.arena);
    const drafted = draft !== undefined && p.y > draft.top && p.vy >= -T.draftLiftPxS;
    // Once open it stays open while jump is held, even when a lift carries the cat on upwards.
    // A press made to jump again on landing must not open it instead.
    const glide = c.jump && !p.guarding && !landsInTime(p, w.arena) && (p.gliding || drafted || p.vy > T.glideOpensAtPxS);
    if (glide && !p.gliding) w.emit({ t: "glide", x: p.x, y: p.y });
    p.gliding = glide;
    p.glideS = glide ? p.glideS + dt : 0;
    // Time spent just above the draught counts too, or bobbing there would stretch the ride.
    if (glide && draft) p.draftS = Math.max(0, p.draftS - dt);
    if (glide && p.kites > 0) {
      p.kites--;
      p.vy = -T.kiteLiftPxS;
      closeGlide(p);
      p.risingS = -1;
    } else if (glide) {
      const goal = drafted ? -T.draftLiftPxS : w.wind !== 0 ? -T.windLiftPxS : T.glideFallPxS;
      // The umbrella brakes a fall hard. A rise only fades, as it would without one.
      p.vy = p.vy > goal ? Math.max(goal, p.vy - T.glideBrakePxS2 * dt) : Math.min(goal, p.vy + GRAVITY * dt);
    }
  } else {
    closeGlide(p);
    p.hung = false;
    p.heldS = 0;
  }

  // Wind carries the glider furthest. A raised umbrella braces on the ground.
  const carried = p.gliding ? 1.7 : !p.grounded ? 0.8 : p.guarding ? 0 : 0.4;
  moveX(p, w, (p.vx + w.wind * carried) * dt);
  if (p.grounded) {
    // Stay on the ground while walking; leave it when the floor ends.
    if (floorBetween(w.arena, p.x, CAT_HALF_W, p.y, p.y + 1, p.dropS <= 0) === null) {
      p.grounded = false;
      p.vy = 0;
    }
  } else {
    moveY(p, w, p.vy * dt);
    if (p.grounded) closeGlide(p);
  }

  const roof = p.grounded && w.arena.roofs.find((b) => b.y === p.y && p.x > b.x + 14 && p.x < b.x + b.w - 14);
  if (roof) {
    // Far enough in to land on, even with the direction still held.
    const inset = Math.min(T.safeInsetPx, roof.w / 2);
    p.safeX = clamp(p.x, roof.x + inset, roof.x + roof.w - inset);
    p.safeY = p.y;
  }
};
