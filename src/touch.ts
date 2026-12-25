/**
 * Two thumbs on glass. The left half of the screen is the stick and the right half the three buttons, or the other way round.
 * Everything is in CSS px (about 0.16 mm on a phone). Nothing here knows about the page or the rules,
 * so tests can play it with plain numbers.
 */
export type Press = "jump" | "dash" | "guard";
export interface Spot {
  a: Press;
  x: number;
  y: number;
  /** Radius as drawn. */
  r: number;
}
/** What the thumbs ask for, read by Input. x and y are -1, 0 or 1. */
export interface Asked {
  x: number;
  y: number;
  jump: boolean;
  guard: boolean;
  /** Where the stick really points, in radians, while it steers. */
  thumb?: number;
}

export const THUMB = {
  /** A drag this long steers. Shorter ones are the thumb settling. */
  deadPx: 8,
  /** The stick's middle is towed this far behind the thumb, so turning back is always the same short way. */
  towPx: 30,
  /** Half the width of the sectors left, right, up and down. The diagonals get what is left between them. */
  straightDeg: 25,
  /** How far into the next sector the thumb goes before the direction changes, so that a tremor does not flicker. */
  stickyDeg: 3,
  /** A press this far from every button is a palm or a stray. */
  reachPx: 110,
  /** The hand that holds the phone lies this close to the side of the glass. A press there only counts within so many radii of a button's middle. */
  edgePx: 12,
  edgeReach: 1.5,
  /** To slide on to another button, the thumb has to be nearer to it than this share of the way from its own. */
  slideShare: 0.8,
  /** A finger that lands while another steers takes the stick once it has dragged this far. That is further than a palm rolls. */
  takePx: 20,
  /** A thumb that let go of Jump and is on its way to Lunge keeps the umbrella open this long. */
  swoopGraceMs: 130,
};

/** A finger on the stick's half: where its drag counts from, and where it is now. */
interface Drag {
  ox: number;
  oy: number;
  x: number;
  y: number;
}
interface Held {
  /** The button the thumb landed on, and the one it is on now. */
  home: Press;
  on: Press;
  /** From where it landed to the middle of that button. Thumbs miss, so a slide is judged by its own movement. */
  dx: number;
  dy: number;
}

const DEG = 180 / Math.PI;

/** The nearest of eight ways to an angle, as -1, 0 or 1 each way. The way it `was` is a little wider. */
const eightWay = (angle: number, wasX: number, wasY: number): [number, number] => {
  const [x, y] = [Math.cos(angle), Math.sin(angle)];
  const [sx, sy] = [Math.sign(x), Math.sign(y)];
  /** Degrees up or down from flat, 0 to 90. */
  const tilt = Math.asin(Math.min(1, Math.abs(y))) * DEG;
  const edge = (straight: boolean): number => {
    if (!wasX && !wasY) return THUMB.straightDeg;
    return THUMB.straightDeg + (straight ? THUMB.stickyDeg : -THUMB.stickyDeg);
  };
  if (tilt < edge(wasY === 0)) return [sx, 0];
  if (90 - tilt < edge(wasX === 0)) return [0, sy];
  return [sx, sy];
};

export class Thumbs {
  /** The middles of the buttons on show. Measured by the page whenever they move. */
  spots: Spot[] = [];
  /** Where the left half ends. */
  middle = 0;
  /** The stick is on the right and the buttons are on the left. */
  swapped = false;
  /** The stick's middle and the thumb on it, for drawing. Null with no thumb there. */
  stick: (Drag & { id: number; steered: boolean }) | null = null;
  /** The other fingers on the stick's half, the latest last. Palms, a thumb that came too early, and one that stayed down through a pause. */
  private resting = new Map<number, Drag>();
  /** The thumbs on the buttons. */
  private pressing = new Map<number, Held>();
  private jumpId: number | null = null;
  private graceTill = 0;
  /** The umbrella is open, so a lunge now would be a swoop. Told by the page every frame. */
  private ready = false;

  constructor(
    readonly asked: Asked,
    private press: (a: Press) => void,
  ) {}

  /** Whether any thumb is on the stick or on a button. */
  get busy(): boolean {
    return this.stick !== null || this.pressing.size > 0;
  }

  /** Whether a place is on the half of the stick. */
  steers(x: number): boolean {
    return x < this.middle !== this.swapped;
  }

  /** Whether a thumb is on this button. */
  on(a: Press): boolean {
    return [...this.pressing.values()].some((h) => h.on === a);
  }

  down(id: number, x: number, y: number): void {
    const near = this.nearest(x, y);
    // Large buttons on a narrow phone reach past the middle, and are still buttons there.
    if (this.steers(x) && !(near && near.d < near.s.r)) {
      this.resting.set(id, { ox: x, oy: y, x, y });
      // A palm that rests on the glass hardly ever steers, so it gives way to the thumb that comes after it.
      if (!this.stick?.steered) this.take(id);
      return;
    }
    if (!near || near.d > THUMB.reachPx) return;
    const fromSide = this.swapped ? x : this.middle * 2 - x;
    if (fromSide < THUMB.edgePx && near.d > near.s.r * THUMB.edgeReach) return;
    this.pressing.set(id, { home: near.s.a, on: near.s.a, dx: near.s.x - x, dy: near.s.y - y });
    this.begin(id, near.s.a);
  }

  move(id: number, x: number, y: number): void {
    if (this.stick?.id === id) this.steer(x, y);
    const other = this.resting.get(id);
    if (other) {
      Object.assign(other, { x, y });
      if (!this.stick || Math.hypot(x - other.ox, y - other.oy) > THUMB.takePx) this.take(id);
    }
    const r = this.pressing.get(id);
    if (!r) return;
    const [vx, vy] = [x + r.dx, y + r.dy];
    const here = this.spots.find((s) => s.a === r.on);
    // Jump lies close to the way between the other two, so a thumb that did not come from it has to go right on to it.
    const near = this.nearest(vx, vy, r.home === "jump");
    if (!here || !near || near.s.a === r.on) return;
    if (near.d > Math.hypot(here.x - vx, here.y - vy) * THUMB.slideShare) return;
    r.on = near.s.a;
    this.begin(id, near.s.a);
  }

  /** `now` in milliseconds, on the same clock as step(). */
  up(id: number, now: number): void {
    if (this.stick?.id === id) {
      this.stick = null;
      this.asked.x = this.asked.y = 0;
      this.asked.thumb = undefined;
      const last = [...this.resting.keys()].at(-1);
      if (last !== undefined) {
        this.rest(last, this.resting.get(last)!);
        this.take(last);
      }
    }
    this.resting.delete(id);
    this.pressing.delete(id);
    if (this.jumpId === id) {
      this.jumpId = null;
      this.graceTill = this.ready ? now + THUMB.swoopGraceMs : 0;
      this.asked.jump = this.ready;
    }
    this.asked.guard = this.on("guard");
  }

  /** The page says no other finger is down. Any still counted here was lifted out of its sight. */
  alone(now: number): void {
    this.ready = false;
    this.resting.clear();
    if (this.stick) this.up(this.stick.id, now);
    for (const id of [...this.pressing.keys()]) this.up(id, now);
  }

  /** Let go of everything. A thumb still on a button does nothing until it presses again, and one on the stick steers again once it moves. */
  drop(): void {
    if (this.stick) this.rest(this.stick.id, this.stick);
    this.stick = null;
    this.pressing.clear();
    this.jumpId = null;
    this.graceTill = 0;
    Object.assign(this.asked, { x: 0, y: 0, jump: false, guard: false, thumb: undefined });
  }

  /** Once a frame, before the presses are read. */
  step(now: number, cat: { ready: boolean; grounded: boolean }): void {
    this.ready = cat.ready;
    if (this.jumpId === null) {
      if (now >= this.graceTill) this.asked.jump = false;
      return;
    }
    // A thumb that slid off Jump holds it for the rest of the flight. Down on the roof it has to press again.
    if (cat.grounded && this.pressing.get(this.jumpId)?.on !== "jump") {
      this.jumpId = null;
      this.asked.jump = false;
    }
  }

  /** This finger has the stick from now on. Whoever had it rests. */
  private take(id: number): void {
    const from = this.resting.get(id);
    if (!from) return;
    this.resting.delete(id);
    if (this.stick) this.rest(this.stick.id, this.stick);
    this.stick = { ...from, id, steered: false };
    this.steer(from.x, from.y);
  }

  /** The finger lies where it is, and only a new drag from there counts. */
  private rest(id: number, { x, y }: Drag): void {
    this.resting.delete(id);
    this.resting.set(id, { ox: x, oy: y, x, y });
  }

  private begin(id: number, a: Press): void {
    this.asked.guard = this.on("guard");
    if (a === "jump") {
      // Back on Jump in the same flight: it was never let go.
      if (this.jumpId === id) return;
      this.jumpId = id;
      this.asked.jump = true;
    }
    this.press(a);
  }

  /** Without `wideJump`, Jump is only there within its own circle. */
  private nearest(x: number, y: number, wideJump = true): { s: Spot; d: number } | null {
    let best: { s: Spot; d: number } | null = null;
    for (const s of this.spots) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (s.a === "jump" && !wideJump && d > s.r) continue;
      if (!best || d < best.d) best = { s, d };
    }
    return best;
  }

  private steer(x: number, y: number): void {
    const s = this.stick;
    if (!s) return;
    s.x = x;
    s.y = y;
    const [dx, dy] = [x - s.ox, y - s.oy];
    const n = Math.hypot(dx, dy);
    if (n > THUMB.towPx) {
      s.ox = x - (dx / n) * THUMB.towPx;
      s.oy = y - (dy / n) * THUMB.towPx;
    }
    if (n < THUMB.deadPx) {
      this.asked.x = this.asked.y = 0;
      this.asked.thumb = undefined;
      return;
    }
    this.asked.thumb = Math.atan2(dy, dx);
    [this.asked.x, this.asked.y] = eightWay(this.asked.thumb, this.asked.x, this.asked.y);
    s.steered = true;
  }
}
