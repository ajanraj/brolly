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
