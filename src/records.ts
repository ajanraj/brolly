import type { Finished } from "./sim/game";
import { WAVES } from "./sim/levels";
import { LESSON_IDS, THUMB_IDS, type LessonId, type ThumbId } from "./view/lesson";

/** Best finished run in each mode, and feats earned and lessons learned across all of them. */
export interface Records {
  normal: Finished | null;
  typhoon: Finished | null;
  /** Best run in the most recent daily storm. */
  today: Finished | null;
  feats: FeatId[];
  /** Roof features already used once, which need no more explaining. */
  lessons: LessonId[];
  /** Touch gestures done once, which the drawn thumbs need not show again. */
  thumbs: ThumbId[];
  /** Story pages read or skipped, by the wave they stand before, 1 to 12. */
  pages: number[];
  /** Best time in each daily storm finished, oldest first. */
  days: { day: number; timeS: number }[];
}

/** There is a story page before every wave. */
export const PAGE_IDS = WAVES.map((_, i) => i + 1);

export const RANKS = ["Bone dry", "Damp", "Dripping", "Soaked"] as const;
export type Rank = (typeof RANKS)[number];

/** How dry the cat stayed. Time is kept apart, so a careful run can still rank high. */
export const rankOf = (f: Finished): Rank =>
  f.hits === 0 ? "Bone dry" : f.losses === 0 && f.hits <= 8 ? "Damp" : f.losses <= 3 ? "Dripping" : "Soaked";

/** Medals for time. The gold time is close to a flawless run. */
export const MEDALS = [
  { name: "Sun", withinS: 300 },
  { name: "Cloud", withinS: 390 },
  { name: "Rain", withinS: 600 },
] as const;
export type Medal = (typeof MEDALS)[number]["name"];
export const medalOf = (f: Finished): Medal | null => MEDALS.find((m) => f.timeS <= m.withinS)?.name ?? null;

const dateOf = (day: number): number => Date.UTC(Math.floor(day / 10000), (Math.floor(day / 100) % 100) - 1, day % 100);

/** Every day in either list with its best time, oldest first. */
const mergeDays = (a: Records["days"], b: Records["days"]): Records["days"] => {
  const best = new Map<number, number>();
  for (const { day, timeS } of [...a, ...b]) best.set(day, Math.min(timeS, best.get(day) ?? Infinity));
  return [...best].map(([day, timeS]) => ({ day, timeS })).sort((p, q) => p.day - q.day);
};

/** The list after finishing this day's storm. An old day can be improved but not filled in later. */
export const addDay = (days: Records["days"], day: number, timeS: number): Records["days"] =>
  day > (days.at(-1)?.day ?? 0) || days.some((d) => d.day === day) ? mergeDays(days, [{ day, timeS }]) : days;

/** Days in a row, counted back from the latest one finished. */
export const streakOf = (days: Records["days"]): number => {
  let n = days.length ? 1 : 0;
  for (let i = days.length - 1; i > 0 && dateOf(days[i]!.day) - dateOf(days[i - 1]!.day) === 86_400_000; i--) n++;
  return n;
};

export const QUICK_S = 270;

export const FEATS = {
  finish: { name: "Dry at last", text: "Beat the Thunderhead. Opens Typhoon." },
  unbroken: { name: "One long breath", text: "Finish without losing a wave." },
  boneDry: { name: "Bone dry", text: "Finish without being hit once." },
  quick: { name: "Ahead of the weather", text: "Finish in under four and a half minutes." },
  chain: { name: "Fifteen in a row", text: "Land 15 hits in one chain." },
  manners: { name: "Return to sender", text: "Make 25 perfect blocks in one run." },
  kettle: { name: "Off the boil", text: "Beat the Kettle on a try with no hits." },
  typhoon: { name: "Eye of it", text: "Finish in Typhoon." },
  daily: { name: "Weather watcher", text: "Finish a daily storm." },
} as const;
export type FeatId = keyof typeof FEATS;
export const FEAT_IDS = Object.keys(FEATS) as FeatId[];

/** The best run to race against, for a run of this kind. */
export const bestFor = (r: Records, run: Pick<Finished, "storm" | "day">): Finished | null =>
  run.storm === "today" ? (r.today?.day === run.day ? r.today : null) : r[run.storm];

const faster = (a: Finished | null, b: Finished | null): Finished | null => (a && b ? (b.timeS < a.timeS ? b : a) : (a ?? b));

/** A later day always wins, so an old challenge cannot push out the best of a newer storm. */
const latest = (a: Finished | null, b: Finished | null): Finished | null => (a && b && a.day !== b.day ? (a.day > b.day ? a : b) : faster(a, b));

/** Two copies of the records as one, keeping the best of each. For records changed in two tabs. */
export const mergeRecords = (a: Records, b: Records): Records => ({
  normal: faster(a.normal, b.normal),
  typhoon: faster(a.typhoon, b.typhoon),
  today: latest(a.today, b.today),
  feats: FEAT_IDS.filter((id) => a.feats.includes(id) || b.feats.includes(id)),
  lessons: LESSON_IDS.filter((id) => a.lessons.includes(id) || b.lessons.includes(id)),
  thumbs: THUMB_IDS.filter((id) => a.thumbs.includes(id) || b.thumbs.includes(id)),
  pages: PAGE_IDS.filter((n) => a.pages.includes(n) || b.pages.includes(n)),
  days: mergeDays(a.days, b.days),
});

/** The records after this run. With damage off, a run leaves them as they were. */
export const addRun = (r: Records, run: Finished): Records =>
  run.assisted
    ? r
    : run.storm === "today"
      ? { ...r, today: latest(r.today, run), days: addDay(r.days, run.day, run.timeS) }
      : { ...r, [run.storm]: faster(r[run.storm], run) };

/** A time in tenths of a second, rounded as it is shown and as a challenge link carries it. */
export const tenths = (s: number): number => Math.round(s * 10);

/** Minutes and seconds, as in 4:07.2. */
export const clock = (s: number): string => {
  // Rounded before it is split, or the last moment of a minute would read 0:60.0.
  const t = tenths(s) / 10;
  return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
};

/** A number of things, as in 1 hit or 2 hits. */
const countOf = (n: number, thing: string): string => `${n} ${thing}${n === 1 ? "" : "s"}`;

/** A result to paste into a chat. */
export const shareText = (f: Finished, url: string): string => {
  const d = String(f.day);
  const storm = { normal: "", typhoon: ", Typhoon", today: `, daily storm ${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` }[f.storm];
  const medal = medalOf(f);
  const link = f.storm === "today" && !f.assisted ? `${url}/?day=${f.day}&beat=${tenths(f.timeS)}` : url;
  return `Brolly${storm}${f.assisted ? " (no damage)" : ""}\n${rankOf(f)} in ${clock(f.timeS)}${medal ? `, ${medal} medal` : ""}\n${countOf(f.hits, "hit")}, ${countOf(f.parries, "perfect block")}, longest chain ${f.bestChain}\n${f.storm === "today" && !f.assisted ? "Beat it: " : ""}${link}`;
};

export interface Progress {
  finished: Finished | null;
  bestChain: number;
  parries: number;
  /** The Kettle has just been beaten, and this many hits were taken on that try. */
  kettleHits: number | null;
  assisted: boolean;
}

export const featsFor = (p: Progress): FeatId[] => {
  // With damage off, only finishing counts. It still opens Typhoon.
  if (p.assisted) return p.finished ? ["finish"] : [];
  const f = p.finished;
  const earned: Record<FeatId, boolean> = {
    finish: f !== null,
    unbroken: f !== null && f.losses === 0,
    boneDry: f !== null && f.hits === 0,
    quick: f !== null && f.timeS < QUICK_S,
    chain: p.bestChain >= 15,
    manners: p.parries >= 25,
    kettle: p.kettleHits === 0,
    daily: f !== null && f.storm === "today",
    typhoon: f !== null && f.storm === "typhoon",
  };
  return FEAT_IDS.filter((id) => earned[id]);
};
