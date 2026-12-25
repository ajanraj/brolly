import type { Game } from "../sim/game";
import { heading, swoopReady } from "../sim/player";
import type { Controls } from "../sim/types";
import type { Press, Spot, Thumbs } from "../touch";
import { TUNING as T } from "../tuning";
import { box, canvas, disc, dither, INK, line, PAPER, poly, RED, RED_HI, RED_LO, type Ctx, type Pt } from "./gfx";
import { blockCue, HAIL_WATCH_PX, type BlockCue, type ThumbAsk } from "./lesson";

/** Every control is drawn on a square this many pixels wide, whatever its size on the page. */
const PAD_PX = 32;
const MID = PAD_PX / 2;
const FACE = "#ffffff";
/** Rim and picture of a button that would do nothing now. */
const SPENT = "#6d8699";
const PRESSED = "#2f658c";
/** The game shows through a resting button this much. */
const SEE_THROUGH = 0.72;

/** Rest, or: nothing to give now, a double lunge out of a glide, a lunge loaded by a perfect block, and open it now. */
type PadMood = "ready" | "spent" | "swoop" | "loaded" | "now";
interface PadLook {
  mood: PadMood;
  down: boolean;
  /** Which way the lunge would go, in eighths of a turn from the right, clockwise. */
  aim: number;
  /** How much of the rim is lit, in PAD_STEPS: hail on its way, or a hold that is being learned. */
  rim: number;
  /** Lunges loaded. */
  charges: number;
}
const PAD_STEPS = 16;
const AT_REST: PadLook = { mood: "ready", down: false, aim: 0, rim: 0, charges: 0 };

/** A disc in the middle of a sheet, in place of whatever was there. */
const round = (c: Ctx, r: number, col: string, alpha = 1): void => {
  const mid = c.canvas.width / 2;
  c.globalCompositeOperation = "destination-out";
  disc(c, mid, mid, r, "#000");
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = alpha;
  disc(c, mid, mid, r, col);
  c.globalAlpha = 1;
};

/** The umbrella open overhead, as the cat holds it against hail. */
const umbrella = (c: Ctx, x: number, y: number, ink: string, stripe: string): void => {
  const dome: Pt[] = [[x - 10, y + 1], [x - 8, y - 5], [x - 3, y - 8], [x + 3, y - 8], [x + 8, y - 5], [x + 10, y + 1]];
  line(c, x, y - 10, x, y + 8, INK, 4);
  poly(c, dome.map(([px, py]): Pt => [px + Math.sign(px - x), py + (py < y ? -1 : 1)]), INK);
  poly(c, dome, ink);
  poly(c, [[x - 4, y + 1], [x - 2, y - 8], [x + 2, y - 8], [x + 4, y + 1]], stripe);
  line(c, x, y + 2, x, y + 8, PAPER, 2);
  line(c, x, y + 9, x + 4, y + 9, INK, 4);
  line(c, x, y + 8, x + 3, y + 8, PAPER, 2);
};

/** The umbrella shut and thrust forward, with the strokes it leaves behind. */
const thrust = (c: Ctx, x: number, y: number, a: number, ink: string, tip: string, long: boolean): void => {
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  const at = (along: number, side: number): Pt => [x + ux * along - uy * side, y + uy * along + ux * side];
  const cone = (grow: number): Pt[] => [at(-3 - grow, -5 - grow), at(9 + grow, -1 - grow), at(9 + grow, 1 + grow), at(-3 - grow, 5 + grow)];
  line(c, ...at(-7, 0), ...at(12, 0), INK, 4);
  poly(c, cone(1.5), INK);
  line(c, ...at(-7, 0), ...at(12, 0), tip, 2);
  poly(c, cone(0), ink);
  for (const side of [-5, 5]) line(c, ...at(-5, side), ...at(long ? -12 : -9, side), tip, 2);
  if (long) line(c, ...at(-8, 0), ...at(-13, 0), tip, 2);
};

/** An arrow off the tiles. */
const leap = (c: Ctx, x: number, y: number, ink: string): void => {
  const shape = (g: number): void => {
    const col = g ? INK : ink;
    poly(c, [[x, y - 10 - g * 1.5], [x + 8 + g * 1.5, y - 1 + g], [x - 8 - g * 1.5, y - 1 + g]], col);
    box(c, x - 3 - g, y - 2, 6 + g * 2, 8 + g, col);
    for (const d of [-9, 3]) box(c, x + d - g, y + 8 - g, 6 + g * 2, 2 + g * 2, col);
  };
  shape(1);
  shape(0);
};

/** One button, on a clear square. */
const drawPad = (c: Ctx, pad: Press, { mood, down, aim, rim, charges }: PadLook): void => {
  c.clearRect(0, 0, PAD_PX, PAD_PX);
  const lit = mood === "loaded" || mood === "now";
  const dull = mood === "spent";
  round(c, MID - 0.5, INK);
  round(c, MID - 1.5, dull ? SPENT : lit ? FACE : PAPER);
  if (rim)
    for (let i = 0; i < 64; i++) {
      const a = -Math.PI / 2 + (i / 64) * Math.PI * 2;
      box(c, MID + Math.cos(a) * 13.5 - 1.5, MID + Math.sin(a) * 13.5 - 1.5, 3, 3, i / 64 < rim / PAD_STEPS ? RED : INK);
    }
  const face = lit ? FACE : mood === "swoop" ? RED : down ? PRESSED : INK;
  round(c, rim ? 11.5 : down ? 12.5 : 13.5, face, lit || down || mood === "swoop" ? 1 : SEE_THROUGH);
  const y = MID + (down ? 1 : 0);
  if (pad === "guard") umbrella(c, MID, y, RED, PAPER);
  else if (pad === "jump") leap(c, MID, y, PAPER);
  else {
    const ink = dull ? SPENT : mood === "swoop" ? PAPER : RED;
    thrust(c, MID, y, (aim * Math.PI) / 4, ink, dull ? SPENT : lit ? RED_LO : PAPER, mood === "swoop");
    // One notch in the rim for each lunge that is loaded.
    for (let i = 0; i < charges; i++) for (let d = -1; d <= 1; d++) disc(c, MID + (i - (charges - 1) / 2) * 9 + d, 3.5, 2, d ? RED : RED_HI);
  }
};

/** The picture of a button by itself, around (0, 0), for the game's own prompts. */
export const padPicture = (c: Ctx, pad: Press): void => {
  if (pad === "guard") umbrella(c, 0, 0, RED, PAPER);
  else if (pad === "jump") leap(c, 0, 0, PAPER);
  else thrust(c, 0, 0, 0, RED, PAPER, false);
};

/** What each button has to show in this moment of the game. */
const padLooks = (g: Game, c: Controls, down: Record<Press, boolean>, ask: ThumbAsk | null, cue: BlockCue | null): Record<Press, PadLook> => {
  const p = g.player;
  const [x, y] = heading(p, c, g);
  const empty = !p.grounded && p.dashes <= 0 && p.dashS <= 0;
  const hail = cue && (cue.ask === "open" || cue.ask === "openUp") ? cue : null;
  const held = ask?.right?.how === "hold" && ask.right.at === "jump" ? Math.min(1, p.heldS / T.swoopHoldS) : 0;
  return {
    jump: { ...AT_REST, down: down.jump, rim: Math.round(held * PAD_STEPS) },
    dash: {
      ...AT_REST,
      down: down.dash,
      mood: empty ? "spent" : p.charge > 0 ? "loaded" : swoopReady(p) ? "swoop" : "ready",
      aim: (Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8,
      charges: p.charge,
    },
    guard: { ...AT_REST, down: down.guard, mood: hail?.now ? "now" : "ready", rim: hail && !hail.now ? Math.round((1 - hail.far / HAIL_WATCH_PX) * PAD_STEPS) : 0 },
  };
};

/** The stick's ring and its knob, across, at 2 CSS px to a pixel like the buttons. */
const STICK = { ringPx: 48, knobPx: 24, css: 2 };
const paintStick = (ring: Ctx, knob: Ctx): void => {
  round(ring, STICK.ringPx / 2 - 0.5, INK, 0.5);
  round(ring, STICK.ringPx / 2 - 1.5, PAPER, 0.75);
  round(ring, STICK.ringPx / 2 - 3.5, INK, 0.4);
  round(knob, STICK.knobPx / 2 - 0.5, INK);
  round(knob, STICK.knobPx / 2 - 2.5, PAPER);
};

const THUMB = { w: 34, h: 48 } as const;
/** The tip of the drawn thumb on its own sheet. */
const TIP: Pt = [9, 9];
/** A right thumb, coming in from the lower right. */
const paintThumb = (c: Ctx): void => {
  const way = (grow: number, col: string): void => {
    for (let i = 0; i <= 36; i++) disc(c, 9 + i * 0.62, 10 + i * 1.15, 7.5 + i * 0.1 + grow, col);
  };
  way(1.3, INK);
  way(0, PAPER);
  for (let i = 4; i <= 36; i++) disc(c, 14.5 + i * 0.62, 9.5 + i * 1.15, 1.4, "#cdbd98");
  disc(c, 7.5, 7.5, 3.6, "#cdbd98");
  disc(c, 7.5, 8, 2.8, FACE);
  // It comes from nowhere: the wrist fades out in dots.
  for (let y = 26; y < THUMB.h; y++) for (let x = 0; x < THUMB.w; x++) if (!dither(x, y, 1 - (y - 26) / (THUMB.h - 28))) c.clearRect(x, y, 1, 1);
};

/** How long one showing of each gesture takes, and when in it the thumb is down. */
const SHOWN: Record<"tap" | "tapAfter" | "hold" | "slide" | "drag", { s: number; from: number; to: number }> = {
  tap: { s: 1, from: 0.4, to: 0.7 },
  /** Together with a drag of the other thumb, once that has got there. */
  tapAfter: { s: 1.6, from: 0.45, to: 0.7 },
  hold: { s: 1.9, from: 0.25, to: 0.9 },
  slide: { s: 1.9, from: 0.2, to: 0.9 },
  drag: { s: 1.6, from: 0.2, to: 0.85 },
};
/** Over hail the thumb comes down this long before the moment. Whoever moves along with it is in time, and so is whoever only reacts to seeing it. */
const BLOCK_LEAD_S = 0.3;
/** It slows down as it lands, so it looks to be on the button this share of the way through. */
const LOOKS_DOWN = 0.55;
const LIFT_PX = 9;
const DRAG_PX = 30;

const ease = (k: number): number => 1 - (1 - Math.max(0, Math.min(1, k))) ** 3;

/** One drawn thumb over the page's controls. */
class Thumb {
  private el: HTMLCanvasElement;
  constructor(root: HTMLElement, private left: boolean) {
    const c = canvas(THUMB.w, THUMB.h);
    paintThumb(c);
    this.el = c.canvas;
    this.el.className = "thumb";
    this.el.setAttribute("aria-hidden", "true");
    root.append(this.el);
  }

  hide(): void {
    this.el.style.opacity = "0";
  }

  /** Returns how far along the way from `from` to `to` it is. `from` and `to` are where the tip goes, on the page. `k` is how far the showing is. */
  show(from: Pt, to: Pt, how: keyof typeof SHOWN, timeS: number): number {
    const { s, from: down, to: up } = SHOWN[how];
    const k = (timeS % s) / s;
    const press = k < down ? ease(k / down) : k < up ? 1 : 1 - ease((k - up) / (1 - up));
    const along = how === "drag" || how === "slide" ? ease((k - down - (how === "slide" ? 0.3 : 0.05)) / 0.25) : 0;
    const lift = (1 - press) * LIFT_PX;
    const [x, y] = [from[0] + (to[0] - from[0]) * along + (this.left ? -lift : lift), from[1] + (to[1] - from[1]) * along + lift];
    const px = this.el.offsetWidth / THUMB.w;
    // Mirrored for the left hand, about its own tip.
    this.el.style.transform = this.left ? `translate(${x + TIP[0] * px}px, ${y - TIP[1] * px}px) scaleX(-1)` : `translate(${x - TIP[0] * px}px, ${y - TIP[1] * px}px)`;
    this.el.style.opacity = String(Math.min(1, press * 1.4));
    return press * along;
  }
}

/** The pictures on the touch controls, where the thumbs are on them, and the drawn thumbs that show how to use them until each has been done once. */
export class Pads {
  private inks: Record<Press, Ctx>;
  private was: Record<Press, string> = { jump: "", dash: "", guard: "" };
  private drawn: { left: Thumb; right: Thumb };
  private knob: HTMLCanvasElement;
  /** The middle of the pause button and half its width. */
  private corner: Omit<Spot, "a"> = { x: 0, y: 0, r: 0 };
  /** The stick's middle with no thumb on it. */
  private rest: Pt = [0, 0];
  private asked = "";
  private timeS = 0;

  constructor(
    root: HTMLElement,
    private buttons: Record<Press, HTMLElement>,
    private stick: HTMLElement,
    private pause: HTMLElement,
  ) {
    const ink = (pad: Press): Ctx => {
      const c = canvas(PAD_PX, PAD_PX);
      buttons[pad].append(c.canvas);
      return c;
    };
    this.inks = { jump: ink("jump"), dash: ink("dash"), guard: ink("guard") };
    this.drawn = { left: new Thumb(root, true), right: new Thumb(root, false) };
    const [ring, knob] = [canvas(STICK.ringPx, STICK.ringPx), canvas(STICK.knobPx, STICK.knobPx)];
    paintStick(ring, knob);
    this.knob = knob.canvas;
    stick.append(ring.canvas, knob.canvas);
  }

  /** Find out where the page has put everything, for the thumbs and for drawing. Called after whatever can move it. */
  place(thumbs: Thumbs): void {
    const spot = (el: HTMLElement): Omit<Spot, "a"> => {
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 };
    };
    thumbs.spots = (["jump", "dash", "guard"] as const).map((a) => ({ a, ...spot(this.buttons[a]) }));
    this.corner = spot(this.pause);
    // Not its box, which goes along with the thumb.
    this.rest = [this.stick.offsetLeft, this.stick.offsetTop];
  }

  /** Once a frame. `view` knows what of the game lies behind a button. */
  step(g: Game, c: Controls, thumbs: Thumbs, ask: ThumbAsk | null, view: { behind: (x: number, y: number, r: number) => boolean }, dt: number): void {
    const down = { jump: thumbs.on("jump"), dash: thumbs.on("dash"), guard: thumbs.on("guard") };
    // Nothing can be opened once the cat lies beaten.
    const cue = g.mode === "dead" ? null : blockCue(g.player, g.shots);
    const looks = padLooks(g, c, down, ask, cue);
    for (const { a, x, y, r } of thumbs.spots) {
      const key = Object.values(looks[a]).join();
      // Only a change is drawn again, so a resting button costs nothing.
      if (key !== this.was[a]) drawPad(this.inks[a], a, looks[a]);
      this.was[a] = key;
      this.buttons[a].toggleAttribute("data-over", view.behind(x, y, r));
      // The style sheet lets a pressed button swell past the thumb on it, and Lunge jump when it is a double lunge.
      this.buttons[a].toggleAttribute("data-down", looks[a].down);
      this.buttons[a].toggleAttribute("data-swoop", looks[a].mood === "swoop");
    }
    this.pause.toggleAttribute("data-over", view.behind(this.corner.x, this.corner.y, this.corner.r));
    const key = JSON.stringify(ask);
    this.timeS = key === this.asked ? this.timeS + dt : 0;
    this.asked = key;

    const { left: mover, right: presser } = thumbs.swapped ? { left: this.drawn.right, right: this.drawn.left } : this.drawn;
    this.showStick(thumbs.stick, ask?.left, mover);
    const [sx, sy] = thumbs.stick ? [thumbs.stick.ox, thumbs.stick.oy] : this.rest;
    this.stick.toggleAttribute("data-over", view.behind(sx, sy, (STICK.ringPx / 2) * STICK.css));
    const { right } = ask ?? {};
    // A thumb already on the button needs no showing how. One that holds Jump still has to see where to slide.
    if (!right || down[right.how === "slide" ? "dash" : right.at]) {
      presser.hide();
      return;
    }
    // The tip rests below the middle and on the hand's own side, so the picture stays in sight.
    const aside = presser === this.drawn.left ? -0.3 : 0.3;
    const tipOn = (a: Press): Pt => {
      const s = thumbs.spots.find((o) => o.a === a);
      return s ? [s.x + s.r * aside, s.y + s.r * 0.5] : [0, 0];
    };
    // A block has its moment, so there the thumb goes by the hail: it lands just when opening the umbrella is perfect.
    const timeS = right.at === "guard" && cue ? Math.max(0, SHOWN.tap.s * SHOWN.tap.from * LOOKS_DOWN * (1 - cue.dueS / BLOCK_LEAD_S)) : this.timeS;
    const how = right.how === "tap" && right.at !== "guard" && ask?.left ? "tapAfter" : right.how;
    presser.show(tipOn(right.at), tipOn(right.how === "slide" ? "dash" : right.at), how, timeS);
  }

  /** The stick lies under the thumb that steers, with the knob where the thumb is. Without one it rests, and the drawn thumb may show the way to go. */
  private showStick(held: Thumbs["stick"], way: ThumbAsk["left"], mover: Thumb): void {
    const [x, y] = this.rest;
    this.stick.style.translate = held ? `${held.ox - x}px ${held.oy - y}px` : "";
    if (held || !way) {
      mover.hide();
      this.knob.style.translate = held ? `${held.x - held.ox}px ${held.y - held.oy}px` : "";
      return;
    }
    const len = Math.hypot(...way) || 1;
    const [dx, dy] = [(way[0] / len) * DRAG_PX, (way[1] / len) * DRAG_PX];
    const k = mover.show([x, y], [x + dx, y + dy], "drag", this.timeS);
    // The knob goes along with it.
    this.knob.style.translate = `${dx * k}px ${dy * k}px`;
  }
}
