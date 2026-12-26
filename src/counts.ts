import { medalOf, rankOf, type FeatId } from "./records";
import type { Game } from "./sim/game";
import type { StormId } from "./sim/storm";
import type { GameEvent } from "./sim/types";

/**
 * Counts how far players get, with Umami: visits, waves begun, lost and cleared, runs finished, and errors.
 * No cookies and no names. Umami tells visitors apart by a scrambled mix of address and browser that changes every month.
 */

/** The game's public address and its site in Umami. Nothing is loaded or sent anywhere else. */
const HOME = { host: "brolly.ajanraj.com", site: "e623743c-7e63-4ac4-ae89-ca1cea18b2e1" };
const UMAMI = "https://umami.ajanraj.com";

/** What is told of a count beyond its name. */
type Told = Record<string, string | number | boolean>;
type Tracker = { track: (name: string, data: Told) => void };

/** What the counts need to know of a game. */
export type Counted = Pick<Game, "storm" | "waveIndex" | "lossesHere" | "finished" | "assisted">;

const STORM_NAMES: Record<StormId, string> = { normal: "storm", today: "daily", typhoon: "typhoon" };

/** The name of a count: which run, which wave, and what became of it. */
const waveName = (g: Counted, what: string): string => `${STORM_NAMES[g.storm]} ${String(g.waveIndex + 1).padStart(2, "0")} ${what}`;

/** A try at a wave that is over: what ended it, or how the player gave it up. */
export const lostCount = (g: Counted, device: string, cause: string): [name: string, told: Told] => [
  waveName(g, "lost"),
  { device, assisted: g.assisted, cause, attempt: g.lossesHere + 1 },
];

/**
 * The count for something that happened, or null for all that is not counted. The wave is in the name, so a list
 * of names is already the way through the game: "storm 03 begun", "storm 03 lost", "storm 03 cleared".
 */
export const countFor = (e: GameEvent, g: Counted, device: string): [name: string, told: Told] | null => {
  const always = { device, assisted: g.assisted };
  switch (e.t) {
    case "wave":
      // A wave is begun once, however many tries it takes.
      return g.lossesHere ? null : [waveName(g, e.resumed ? "resumed" : "begun"), always];
    case "die":
      return lostCount(g, device, e.cause);
    case "clear":
      return [waveName(g, "cleared"), { ...always, attempt: g.lossesHere + 1 }];
    case "win":
      return g.finished && [`${STORM_NAMES[g.storm]} finished`, { ...always, seconds: Math.round(g.finished.timeS), losses: g.finished.losses, hits: g.finished.hits }];
    default:
      return null;
  }
};

/** Chains worth counting, each once a visit. */
const CHAINS = [5, 10, 15, 20, 30];

/** What somebody finds out or gets done for the first time in a visit, by the event that shows it. */
const FIRSTS: Partial<Record<GameEvent["t"], string>> = {
  glide: "first glide",
  parry: "first perfect block",
  spring: "first cloth bounce",
  ride: "first alley ride",
  shatter: "first shell broken",
  saved: "saved by the eighth life",
};

/** Counts that depend on what has been counted before in this visit. */
export class Visit {
  private done = new Set<string>();

  /** True the first time only. */
  once(name: string): boolean {
    if (this.done.has(name)) return false;
    this.done.add(name);
    return true;
  }

  /** What an event of the game adds beyond its wave. `chain` is the hits in a row so far. */
  on(e: GameEvent, g: Counted, device: string): [name: string, told: Told][] {
    const wave = g.waveIndex + 1;
    const out: [string, Told][] = [];
    const first = (name: string, told: Told = {}): void => {
      if (this.once(name)) out.push([name, { device, wave, ...told }]);
    };
    const name = FIRSTS[e.t];
    if (name) first(name);
    if (e.t === "dash" && e.swoop) first("first double lunge");
    if (e.t === "rod" && e.taken) first("first lightning caught");
    if (e.t === "kill") {
      for (const n of CHAINS) if (e.combo >= n) first(`chain of ${n}`);
      if (e.kind === "kettle") out.push(["kettle beaten", { device, storm: g.storm, attempt: g.lossesHere + 1 }]);
    }
    if (e.t === "charm") out.push([`charm ${e.id}`, { device, wave }]);
    if (e.t === "win" && g.finished) {
      out.push(["thunderhead beaten", { device, storm: g.storm, attempt: g.lossesHere + 1 }]);
      out.push([`rank ${rankOf(g.finished).toLowerCase()}`, { device, storm: g.storm, medal: medalOf(g.finished) ?? "none", chain: g.finished.bestChain, blocks: g.finished.parries }]);
    }
    return out;
  }
}

/** The name a feat is counted under. */
export const featCount = (id: FeatId): string => `feat ${id}`;

/** Counts from before the tracker has come. They follow once it has. */
const early: [string, Told][] = [];
let tracker: Tracker | null = null;
let counting = false;

/** Call once, when the page opens. The tracker counts the visit and any errors by itself. */
export const startCounting = (): void => {
  counting = location.host === HOME.host;
  if (!counting) return;
  const s = document.createElement("script");
  s.src = `${UMAMI}/script.js`;
  s.dataset.websiteId = HOME.site;
  s.dataset.errors = "true";
  s.dataset.doNotTrack = "true";
  s.onload = () => {
    tracker = (window as { umami?: Tracker }).umami ?? null;
    for (const c of early.splice(0)) tracker?.track(...c);
  };
  // Blocked or unreachable, the game goes on without it.
  s.onerror = () => {
    counting = false;
    early.length = 0;
  };
  document.head.append(s);
};

export const count = (name: string, told: Told = {}): void => {
  if (!counting) return;
  if (tracker) tracker.track(name, told);
  else early.push([name, told]);
};
