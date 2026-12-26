import type { PageCue } from "../view/audio";
import type { Book } from "./book";

/**
 * Turns the story pages. It decides when one is due, gets its pictures while the wave before is still being played, and
 * takes the presses while it is up. It never waits for a picture: a page that is late goes up ahead of the next one. The rules of the
 * game know nothing of any of this. What draws the pages comes in a file of its own, after the opening picture.
 */
type Shelf = Pick<Book, "has" | "ready" | "fetch" | "drop" | "open" | "blank" | "close" | "land" | "draw" | "resize" | "onSeal" | "flashK">;

export interface ReaderHooks {
  load: () => Promise<Shelf>;
  /** The switch in the menu. */
  on: () => boolean;
  /** Pages this player has met, 1 to 12. */
  met: () => readonly number[];
  /** This one is over: read to its end, or skipped. */
  learn: (n: number, read: boolean) => void;
  /** The player is using a touch screen. Asked as each page goes up. */
  touch: () => boolean;
  /** Less movement is asked for. */
  still: () => boolean;
  /** Strength of flashes, 0 to 1. */
  flash: () => number;
  heard: (cue: PageCue, afterS: number) => void;
  /** Something has been laid over the game, or taken off it. */
  covers: (up: boolean) => void;
  /** The last of the pages read again is over. */
  closed: () => void;
}

/** Presses this soon after a page has come up were still meant for the fight. */
export const GUARD_S = 0.35;
/** The same for thumbs, which take longer to leave it. On a touch screen the seal is pale until they count, and gives way to them all the same. */
export const THUMB_GUARD_S = 0.8;
/** Thumbs that are still fighting go on pressing, so each such press puts that moment off until there has been a pause this long, but not for ever. */
export const PAUSE_S = 0.35;
export const GUARD_MOST_S = 2;
const putOff = (tillS: number, ageS: number): number => Math.max(tillS, Math.min(GUARD_MOST_S, ageS + PAUSE_S));
/** On a touch screen a panel that has just landed is safe for this long from a press that was meant to bring it. Held down, that press still skips the page. */
export const PANEL_S = 0.5;
/** How long the seal stays down after a tap. */
const DIP_S = 0.14;
/** A finger that has gone this far, in CSS px, is steering. */
const STRAY_PX = 12;
/** A press, for as long as it is down: it counts, it has done its work or never had any, or it is a finger that still may be a tap, with where and when it landed. */
type Hold = "counts" | "idle" | { x: number; y: number; ageS: number };
/** Held this long, a press skips the page. The ring begins a little after the press, so that a tap does not show it. */
export const SKIP_S = 0.5;
const RING_FROM_S = 0.1;
/** Somebody who has asked for a page waits this long for it, no longer. */
const PATIENCE_S = 5;

export class Reader {
  private book: Shelf | null = null;
  private coming: Promise<Shelf | null> | null = null;
  /** The page that is up. `before`: a wave waits for it. */
  private up: { n: number; before: boolean; touch: boolean; starts: number[]; t: number; ageS: number; /** The age from which presses are no longer meant for the fight, and the one from which they bring the next panel. */ opensS: number; turnsS: number } | null = null;
  /** The page a wave waits for, while older ones are read again. */
  private kept: { n: number; t: number } | null = null;
  /** Pages still to be read again, or null when that is not what is going on. */
  private queue: number[] | null = null;
  private waitS = 0;
  /** What is pressed at the moment, by names of its caller. */
  private held = new Map<string, Hold>();
  private holdS = 0;
  private dipS = 0;
  /** Held still by a developer. */
  private frozen = false;
  /** This player has started a run at the first wave since the page was opened. */
  private begun = false;
  /** The wave that began last in this run. */
  private last: number | null = null;
  /** The page of the wave before, if it was due but its pictures came too late. It goes up ahead of the next one. */
  private missed: number | null = null;

  constructor(private hooks: ReaderHooks) {}

  /** Whether a page, or the paper for one, covers the game. */
  get isOpen(): boolean {
    return this.up !== null || this.queue !== null;
  }
  /** A wave waits until a page has been read. */
  get holdsWave(): boolean {
    return this.kept !== null || (this.up?.before ?? false);
  }
  /** Pages met before are being read again. */
  get rereads(): boolean {
    return this.queue !== null;
  }

  /** Whether the page before wave n should be shown to this player. A story that has not been followed from its beginning makes no sense, so it waits for a run that begins there. */
  private due(n: number): boolean {
    const met = this.hooks.met();
    return this.hooks.on() && !met.includes(n) && (n === 1 || this.begun || met.length > 0);
  }

  private canOpen(n: number): boolean {
    return this.due(n) && (this.book?.ready(n) ?? false);
  }

  private load(): Promise<Shelf | null> {
    this.coming ??= this.hooks.load().then(
      (book) => (this.book = book),
      () => {
        // No connection. The next page asks again.
        this.coming = null;
        return null;
      },
    );
    return this.coming;
  }

  /** Get page n while there is time, if it is going to be shown, and the one that was missed. */
  prepare(n: number): void {
    if (this.missed !== null && this.missed !== n) this.get(this.missed);
    this.get(n);
  }

  private get(n: number): void {
    // At the title nobody knows yet whether the run will be a new one.
    if (n < 1 || !this.hooks.on() || this.hooks.met().includes(n)) return;
    void this.load().then((book) => book?.fetch(n));
  }

  /** The wave with this index begins. Returns whether its page has gone up: then nothing else may move until isOpen is false again. */
  wave(index: number): boolean {
    const again = this.last === index;
    this.last = index;
    if (index === 0) this.begun = true;
    if (again) return false;
    const n = index + 1;
    const late = this.missed === index && this.canOpen(index);
    this.missed = this.due(n) && !this.canOpen(n) ? n : null;
    if (!late && !this.canOpen(n)) return false;
    this.open(late ? index : n, true, 0);
    return true;
  }

  /** The run is over, or has been left. */
  leaveRun(): void {
    this.last = this.missed = this.kept = this.queue = null;
    if (this.up) this.takeDown();
    this.hooks.covers(false);
  }

  /** Show pages met before, one after another. A page that a wave waits for comes back after them. */
  again(pages: readonly number[]): void {
    if (this.up) {
      if (this.up.before) this.kept = { n: this.up.n, t: this.up.t };
      this.up = null;
    }
    this.queue = [...pages];
    this.waitS = 0;
    this.letGo();
    this.hooks.covers(true);
    this.book?.blank(this.hooks.still());
    this.nextAgain();
  }

  /** Stop reading old pages. */
  stopAgain(): void {
    if (!this.queue) return;
    this.queue = null;
    if (this.up) this.takeDown();
    const { kept } = this;
    this.kept = null;
    if (kept && this.book?.ready(kept.n)) this.open(kept.n, true, kept.t);
    else {
      this.book?.close();
      this.hooks.covers(false);
    }
  }

  private nextAgain(): void {
    const n = this.queue?.[0];
    if (n === undefined) {
      this.stopAgain();
      this.hooks.closed();
      return;
    }
    const { queue } = this;
    this.waitS = 0;
    void this.load().then(async (book) => {
      if (this.queue !== queue || this.up) return;
      book?.blank(this.hooks.still());
      const came = (await book?.fetch(n)) ?? false;
      if (this.queue !== queue || this.up || queue?.[0] !== n) return;
      queue.shift();
      if (came) this.open(n, false, 0);
      else this.nextAgain();
      const next = queue[0];
      if (came && next !== undefined) void book?.fetch(next);
    });
  }

  private open(n: number, before: boolean, t: number): void {
    const book = this.book!;
    book.flashK = this.hooks.flash();
    const touch = this.hooks.touch();
    const starts = book.open(n, this.hooks.still(), touch);
    this.up = { n, before, touch, starts, t, ageS: 0, opensS: touch ? THUMB_GUARD_S : GUARD_S, turnsS: 0 };
    this.letGo();
    this.hooks.covers(true);
    book.draw(t, 0, "pale");
    // With everything there at once, once is enough to hear it.
    const there = starts.slice(0, -1).filter((s) => s <= t).length;
    for (let i = 0; i < there; i++) {
      const cues = book.land(i);
      if (i === 0) this.play(cues);
    }
  }

  private play(cues: readonly (readonly [PageCue, number])[]): void {
    for (const [cue, afterS] of cues) this.hooks.heard(cue, afterS);
  }

  private takeDown(): void {
    const { up } = this;
    this.up = null;
    this.letGo();
    this.book?.close();
    if (up && this.kept?.n !== up.n) this.book?.drop(up.n);
  }

  /** The page has been read to its end, or skipped. */
  private done(read: boolean): void {
    const { up } = this;
    if (!up) return;
    if (up.before) {
      this.hooks.learn(up.n, read);
      // After a page that came late, the wave's own.
      const own = (this.last ?? 0) + 1;
      if (up.n < own && this.canOpen(own)) {
        this.up = null;
        this.book!.drop(up.n);
        this.open(own, true, 0);
        return;
      }
      this.takeDown();
      this.hooks.covers(false);
      return;
    }
    if (!this.queue) {
      this.takeDown();
      this.hooks.covers(false);
      return;
    }
    this.up = null;
    if (this.kept?.n !== up.n) this.book?.drop(up.n);
    this.nextAgain();
  }

  // ---------------------------------------------------------------- Presses

  /**
   * Something is pressed: a key, a mouse button, a finger or the gamepad. A finger on the stick's side comes with its place
   * on the page, in CSS px. It may be a thumb on its way back to the stick, so there only a tap counts, once it is over.
   */
  down(what: string, at?: { x: number; y: number }): void {
    if (this.held.has(what)) return;
    const { up } = this;
    this.held.set(what, "idle");
    if (!up) return;
    this.dipS = DIP_S;
    if (up.ageS < up.opensS) {
      if (up.touch) up.opensS = putOff(up.opensS, up.ageS);
    } else if (at && !this.book?.onSeal(at.x, at.y)) this.held.set(what, { ...at, ageS: up.ageS });
    else {
      this.held.set(what, "counts");
      this.turn();
    }
  }

  /** That finger has moved. */
  move(what: string, x: number, y: number): void {
    const from = this.held.get(what);
    if (typeof from === "object" && Math.hypot(x - from.x, y - from.y) > STRAY_PX) this.held.set(what, "idle");
  }

  lift(what: string): void {
    const from = this.held.get(what);
    this.held.delete(what);
    if (typeof from === "object" && this.up && this.up.ageS - from.ageS < SKIP_S) this.turn();
    if (!this.holds) this.holdS = 0;
  }

  /** A press that counts, unless the panel it was meant to bring has just come by itself. */
  private turn(): void {
    const { up } = this;
    if (!up) return;
    if (up.ageS < up.turnsS) up.turnsS = putOff(up.turnsS, up.ageS);
    else this.go();
  }

  /** A press is down that skips the page if it stays down. */
  private get holds(): boolean {
    return [...this.held.values()].includes("counts");
  }

  /** Forget every press, after losing sight of the page. */
  letGo(): void {
    // A press that has just turned or skipped a page is still down, and must not do the same to the next one.
    for (const what of this.held.keys()) this.held.set(what, "idle");
    this.holdS = 0;
  }
  /** None of them will be heard to end: the window has lost its keys. */
  forget(): void {
    this.held.clear();
    this.letGo();
  }

  /** The next panel now, or the end of the page. */
  private go(): void {
    const { up } = this;
    if (!up) return;
    const next = up.starts.slice(0, -1).find((s) => s > up.t);
    if (next === undefined) this.done(true);
    else this.moveTo(next);
  }

  private moveTo(t: number): void {
    const { up } = this;
    if (!up) return;
    up.starts.slice(0, -1).forEach((s, i) => {
      if (s <= up.t || s > t) return;
      this.play(this.book!.land(i));
      if (up.touch) up.turnsS = up.ageS + PANEL_S;
    });
    up.t = t;
  }

  // ---------------------------------------------------------------- Every frame

  step(dt: number, padDown: boolean): void {
    if (padDown) this.down("pad");
    else this.lift("pad");
    const { up } = this;
    if (!up) {
      if (!this.queue) return;
      // Bare paper: the next page is on its way, but not for ever.
      this.waitS += dt;
      if (this.waitS > PATIENCE_S) {
        this.queue.shift();
        this.nextAgain();
      }
      return;
    }
    if (this.frozen) return;
    // Turned off in the menu while it was up.
    if (up.before && !this.hooks.on()) {
      this.done(false);
      return;
    }
    up.ageS += dt;
    this.dipS = Math.max(0, this.dipS - dt);
    if (this.holds) this.holdS += dt;
    if (this.holdS >= SKIP_S) {
      this.done(false);
      return;
    }
    this.moveTo(up.t + dt);
    if (up.t >= up.starts.at(-1)! && !this.holds) {
      this.done(true);
      return;
    }
    const seal = this.dipS > 0 || this.holds ? "down" : up.ageS < Math.max(up.opensS, up.turnsS) ? "pale" : "up";
    this.book!.draw(up.t, Math.max(0, (this.holdS - RING_FROM_S) / (SKIP_S - RING_FROM_S)), seal);
  }

  /** The window has another size. */
  resize(): void {
    if (!this.isOpen || !this.book) return;
    this.book.resize();
    this.book.draw(this.up?.t ?? 0, 0, "pale");
  }

  /** For development: page n, held at a moment of it, or running when none is given. Without a page everything goes away. */
  async show(n?: number, t?: number): Promise<boolean> {
    this.frozen = false;
    this.queue = this.kept = null;
    if (this.up) this.takeDown();
    this.hooks.covers(false);
    if (n === undefined || !(await (await this.load())?.fetch(n))) return false;
    this.open(n, false, t ?? 0);
    this.frozen = t !== undefined;
    return true;
  }
}
