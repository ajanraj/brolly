import type { Action, Keys } from "./settings";
import type { Controls } from "./sim/types";
import { Thumbs, type Asked, type Press } from "./touch";

export type Device = "keys" | "pad" | "touch";

/** What the mouse buttons do, by code. They work beside the chosen keys and are not rebound. */
const MOUSE: Record<string, Action> = { Mouse0: "dash", Mouse2: "guard" };

/** A phone's motor needs this long to come to rest, or two beats feel like one. */
const BETWEEN_BEATS_MS = 45;

/** Round dead zone over the whole stick, then a curve for fine control. */
export const shapeStick = (x: number, y: number): [number, number] => {
  const n = Math.hypot(x, y);
  if (n < 0.22) return [0, 0];
  const k = (Math.min(1, (n - 0.22) / 0.7) ** 1.3) / n;
  return [x * k, y * k];
};

/**
 * Turns keys, the mouse, a gamepad and touch into one set of controls. A press is held here
 * until the simulation has used it, so a tap shorter than one frame still counts.
 */
export class Input {
  private down = new Set<string>();
  /** Direction actions, oldest press first, so the newest one wins. */
  private order: Action[] = [];
  private pressed = { jump: false, dash: false, guard: false };
  private guardOn = false;
  /** Jump, lunge, the umbrella or any gamepad button but Start has been pressed since the presses were last used. */
  tapped = false;
  private pad = { x: 0, y: 0, jump: false, guard: false };
  private touch: Asked = { x: 0, y: 0, jump: false, guard: false };
  /** Any gamepad button but Start is down. */
  padDown = false;
  readonly thumbs = new Thumbs(this.touch, (a) => this.press(a));
  guardToggle = false;
  /** The last lunge or umbrella came from the mouse and not from a key, so prompts name its buttons. */
  mouse = false;
  /** Called on the first press of any kind, for sound. */
  onAny: () => void = () => {};
  onDevice: () => void = () => {};
  onPause: () => void = () => {};
  /** Menu moves from a gamepad. */
  onMenu: (move: "up" | "down" | "left" | "right" | "ok" | "back") => void = () => {};

  constructor(
    private keys: () => Keys,
    /** What the player is using. A guess until the first press. */
    public device: Device = "keys",
  ) {}

  private use(d: Device): void {
    this.onAny();
    if (this.device === d) return;
    this.device = d;
    this.onDevice();
  }

  private actionFor(code: string): Action | undefined {
    const map = this.keys();
    return MOUSE[code] ?? (Object.keys(map) as Action[]).find((a) => map[a].includes(code));
  }

  /** A key or a mouse button ("Mouse" and its number) goes down. Returns whether the game uses it. */
  keyDown(code: string): boolean {
    this.use("keys");
    const a = this.actionFor(code);
    if (!a) return false;
    const mouse = code in MOUSE;
    if ((a === "dash" || a === "guard") && mouse !== this.mouse) {
      this.mouse = mouse;
      this.onDevice();
    }
    if (this.down.has(code)) return true;
    this.down.add(code);
    if (a === "jump" || a === "dash" || a === "guard") this.press(a);
    else this.order = [...this.order.filter((o) => o !== a), a];
    return true;
  }

  keyUp(code: string): void {
    this.down.delete(code);
    const a = this.actionFor(code);
    if (a && !this.held(a)) this.order = this.order.filter((o) => o !== a);
  }

  press(a: Press): void {
    this.tapped = true;
    if (a === "guard" && this.guardToggle) this.guardOn = !this.guardOn;
    else this.pressed[a] = true;
  }

  touched(): void {
    this.use("touch");
  }

  private held(a: Action): boolean {
    return [...this.down].some((code) => (MOUSE[code] ? MOUSE[code] === a : this.keys()[a].includes(code)));
  }

  /** Let go of everything, after losing focus or opening a menu. */
  release(): void {
    this.down.clear();
    this.order = [];
    this.guardOn = false;
    this.used();
    this.thumbs.drop();
  }

  /** A story page has come up. A direction still held goes on counting after it, like a tilted stick. All else has to be pressed anew. */
  turnPage(): void {
    for (const code of this.down) if (["jump", "dash", "guard"].includes(this.actionFor(code) ?? "")) this.down.delete(code);
    this.guardOn = false;
    this.used();
    this.thumbs.drop();
  }

  private last: boolean[] = [];
  /** Pad buttons held since a menu was open. They do nothing in the game until let go. */
  private spent: boolean[] = [];
  private lastDir = "";
  private repeatAt = 0;

  /** inMenu: a menu or a story page lies over the game. */
  pollPad(inMenu: boolean, now: number): void {
    const g = typeof navigator.getGamepads === "function" ? [...navigator.getGamepads()].find((p) => p?.connected) : null;
    if (!g) {
      Object.assign(this.pad, { x: 0, y: 0, jump: false, guard: false });
      this.padDown = false;
      return;
    }
    const b = g.buttons.map((v) => v.pressed || v.value > 0.5);
    const fresh = (...ids: number[]): boolean => ids.some((i) => b[i] && !this.last[i]);
    const any = (...ids: number[]): boolean => ids.some((i) => Boolean(b[i]));
    this.padDown = b.some((down, i) => down && i !== 9);
    this.spent = b.map((down, i) => down && (inMenu || Boolean(this.spent[i])));
    const plays = (...ids: number[]): boolean => ids.some((i) => b[i] && !this.spent[i]);
    let [x, y] = shapeStick(g.axes[0] ?? 0, g.axes[1] ?? 0);
    if (any(14, 15)) x = (b[15] ? 1 : 0) - (b[14] ? 1 : 0);
    if (any(12, 13)) y = (b[13] ? 1 : 0) - (b[12] ? 1 : 0);
    if (Math.abs(x) + Math.abs(y) > 0.3 || b.some(Boolean)) this.use("pad");
    if (fresh(9)) this.onPause();
    else if (inMenu) {
      const dir = y < -0.5 ? "up" : y > 0.5 ? "down" : x < -0.5 ? "left" : x > 0.5 ? "right" : "";
      // Move once, wait, then repeat.
      if (dir && (dir !== this.lastDir || now > this.repeatAt)) {
        this.repeatAt = now + (dir === this.lastDir ? 0.07 : 0.28);
        this.onMenu(dir);
      }
      this.lastDir = dir;
      if (fresh(0)) this.onMenu("ok");
      if (fresh(1)) this.onMenu("back");
    } else {
      if (b.some((down, i) => down && !this.last[i])) this.tapped = true;
      if (fresh(0)) this.press("jump");
      if (fresh(2, 7)) this.press("dash");
      if (fresh(1, 4, 5, 6)) this.press("guard");
    }
    Object.assign(this.pad, { x, y, jump: plays(0), guard: plays(1, 4, 5, 6) });
    this.last = b;
  }

  private axis(neg: Action, pos: Action): number {
    const newest = this.order.filter((o) => o === neg || o === pos).at(-1);
    return newest === neg ? -1 : newest === pos ? 1 : 0;
  }

  read(): Controls {
    const kx = this.axis("left", "right");
    const ky = this.axis("up", "down");
    const guard = this.guardToggle ? this.guardOn : this.pressed.guard || this.held("guard") || this.pad.guard || this.touch.guard;
    return {
      x: kx || this.pad.x || this.touch.x,
      y: ky || this.pad.y || this.touch.y,
      jump: this.held("jump") || this.pad.jump || this.touch.jump,
      guard,
      jumpPressed: this.pressed.jump,
      dashPressed: this.pressed.dash,
      touch: this.device === "touch",
      thumb: kx || ky || this.pad.x || this.pad.y ? undefined : this.touch.thumb,
    };
  }

  /** The simulation has seen the presses. */
  used(): void {
    this.pressed = { jump: false, dash: false, guard: false };
    this.tapped = false;
  }

  /** When the phone's present buzz ends. */
  private buzzTill = 0;

  /** `twice`: on a phone, which has only one strength, as two short beats. */
  rumble(strength: number, ms: number, twice = false): void {
    if (strength <= 0) return;
    if (this.device === "touch") {
      // A phone has one strength, so a weaker blow is a shorter one. A new buzz replaces the one going on,
      // and a light tap must not cut a heavy blow short.
      const beat = Math.round(ms * strength);
      const till = performance.now() + (twice ? beat * 2 + BETWEEN_BEATS_MS : beat);
      if (till <= this.buzzTill) return;
      this.buzzTill = till;
      navigator.vibrate?.(twice ? [beat, BETWEEN_BEATS_MS, beat] : beat);
      return;
    }
    if (this.device !== "pad") return;
    const g = [...navigator.getGamepads()].find((p) => p?.connected);
    void g?.vibrationActuator
      ?.playEffect("dual-rumble", { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.7 })
      .catch(() => {
        // Some pads report a motor they do not have. Play on without it.
      });
  }
}

const NAMES: Record<string, string> = {
  Space: "Space",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ShiftLeft: "Shift",
  ShiftRight: "Right Shift",
  Semicolon: ";",
  Comma: ",",
  Period: ".",
  Slash: "/",
};
export const keyName = (code: string | undefined): string =>
  !code ? "Not set" : (NAMES[code] ?? code.replace(/^Key|^Digit/, "").replace(/^Numpad/, "Num "));
