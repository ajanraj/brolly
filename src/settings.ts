import { allSwitches, PATTERN_KEYS, TUNING, type Switches } from "./tuning";
import { CHARM_IDS, WAVES } from "./sim/levels";
import { FEAT_IDS, PAGE_IDS, type Records } from "./records";
import { SEED_LIMIT, WEATHER_IDS } from "./sim/storm";
import { LESSON_IDS, THUMB_IDS } from "./view/lesson";
import type { Finished, RunSave } from "./sim/game";

export const ACTIONS = {
  left: "Move left",
  right: "Move right",
  up: "Aim up",
  down: "Aim down",
  jump: "Jump, hold to glide",
  dash: "Lunge",
  guard: "Open umbrella",
} as const;
export type Action = keyof typeof ACTIONS;
export const ACTION_KEYS = Object.keys(ACTIONS) as Action[];
export type Keys = Record<Action, string[]>;

export const DEFAULT_KEYS: Keys = {
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
  jump: ["Space", "KeyZ"],
  dash: ["KeyJ", "KeyX"],
  guard: ["KeyK", "KeyC"],
};

const ARROWS = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown" } as const;
const DIRECTIONS = Object.keys(ARROWS) as (keyof typeof ARROWS)[];

/** Whether all four arrow keys move and aim. */
export const arrowsOn = (keys: Keys): boolean => DIRECTIONS.every((a) => keys[a].includes(ARROWS[a]));

/**
 * The same keys with the arrows moving and aiming as well, or not at all. Turned on, they take the second place
 * of each direction and leave any other action. An action left without a key gets its first default back.
 */
export const withArrows = (keys: Keys, on: boolean): Keys => {
  const next = structuredClone(keys);
  for (const a of on ? ACTION_KEYS : DIRECTIONS) {
    const rest = next[a].filter((k) => !k.startsWith("Arrow"));
    next[a] = rest.length ? rest : DEFAULT_KEYS[a].slice(0, 1);
  }
  if (on) for (const a of DIRECTIONS) next[a] = [...next[a].slice(0, 1), ARROWS[a]];
  return next;
};

export interface Settings {
  music: number;
  sound: number;
  shake: number;
  flash: number;
  vibration: number;
  speed: number;
  extraHearts: number;
  invincible: boolean;
  guardToggle: boolean;
  captions: boolean;
  /** Show the story pages between waves. */
  pages: boolean;
  /** Size of the touch buttons, 1 for the usual. */
  padSize: number;
  /** The stick on the right and the buttons on the left. */
  swapHands: boolean;
  keys: Keys;
  /** The Feel lab. Only the pause menu changes it. */
  feel: Switches;
}

const reduced = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export const defaultSettings = (): Settings => ({
  music: 0.7,
  sound: 0.8,
  // A system request for less motion sets the starting point; the sliders can still change it.
  shake: reduced() ? 0 : 0.8,
  flash: reduced() ? 0 : 0.7,
  vibration: 0.7,
  speed: 1,
  extraHearts: 0,
  invincible: false,
  guardToggle: false,
  captions: false,
  pages: true,
  padSize: 1,
  swapHands: false,
  keys: structuredClone(DEFAULT_KEYS),
  feel: allSwitches(true),
});

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);

/** Stored data can be old, edited or damaged, so every field is checked on its own. */
export const parseSettings = (raw: unknown): Settings => {
  const d = defaultSettings();
  if (!isObject(raw)) return d;
  const keys = isObject(raw.keys) ? raw.keys : {};
  // Not read from "switches", its old name: a key next to D used to turn everything off there by accident.
  const feel = isObject(raw.feel) ? raw.feel : {};
  for (const a of ACTION_KEYS) {
    const list = keys[a];
    if (Array.isArray(list) && list.length && list.every((k) => typeof k === "string")) d.keys[a] = list.slice(0, 2);
  }
  for (const k of PATTERN_KEYS) d.feel[k] = bool(feel[k], true);
  return {
    ...d,
    music: num(raw.music, 0, 1, d.music),
    sound: num(raw.sound, 0, 1, d.sound),
    shake: num(raw.shake, 0, 1, d.shake),
    flash: num(raw.flash, 0, 1, d.flash),
    vibration: num(raw.vibration, 0, 1, d.vibration),
    speed: num(raw.speed, 0.5, 1, d.speed),
    extraHearts: Math.round(num(raw.extraHearts, 0, 4, 0)),
    invincible: bool(raw.invincible, false),
    guardToggle: bool(raw.guardToggle, false),
    captions: bool(raw.captions, false),
    pages: bool(raw.pages, true),
    padSize: num(raw.padSize, 0.8, 1.3, 1),
    swapHands: bool(raw.swapHands, false),
  };
};

const count = (v: unknown): number => Math.round(num(v, 0, 1e9, 0));

const parseTally = (raw: Json): Finished => ({
  timeS: num(raw.timeS, 0, 1e6, 0),
  losses: count(raw.losses),
  hits: count(raw.hits),
  parries: count(raw.parries),
  bestChain: count(raw.bestChain),
  storm: raw.storm === "typhoon" || raw.storm === "today" ? raw.storm : "normal",
  day: num(raw.day, 0, 1e8, 0),
  assisted: bool(raw.assisted, false),
  splits: Array.isArray(raw.splits) ? raw.splits.slice(0, WAVES.length).map((v) => num(v, 0, 1e6, 0)) : [],
});

export const parseRun = (raw: unknown): RunSave | null => {
  if (!isObject(raw)) return null;
  const { wave, charms } = raw;
  if (typeof wave !== "number" || !Number.isInteger(wave) || wave < 0 || wave >= WAVES.length) return null;
  return {
    wave,
    charms: Array.isArray(charms) ? CHARM_IDS.filter((id) => charms.includes(id)) : [],
    seed: Math.floor(num(raw.seed, 0, SEED_LIMIT - 1, 0)),
    front: WEATHER_IDS.find((id) => id === raw.front) ?? null,
    bargains: Math.round(num(raw.bargains, 0, 2, 0)),
    hearts: Math.round(num(raw.hearts, 0, 20, 0)),
    droplets: Math.round(num(raw.droplets, 0, TUNING.dropletsPerHeart, 0)),
    ...parseTally(raw),
  };
};

export const parseRecords = (raw: unknown): Records => {
  const r = isObject(raw) ? raw : {};
  const best = (v: unknown): Finished | null => {
    const t = isObject(v) ? parseTally(v) : null;
    return t && t.timeS > 0 && t.splits.length === WAVES.length ? t : null;
  };
  const feats = Array.isArray(r.feats) ? r.feats : [];
  const lessons = Array.isArray(r.lessons) ? r.lessons : [];
  const thumbs = Array.isArray(r.thumbs) ? r.thumbs : [];
  const pages = Array.isArray(r.pages) ? r.pages : [];
  const days = (Array.isArray(r.days) ? r.days : [])
    .filter(isObject)
    .map((d) => ({ day: num(d.day, 0, 1e8, 0), timeS: num(d.timeS, 0, 1e6, 0) }))
    .filter((d) => d.day > 0 && d.timeS > 0)
    .sort((a, b) => a.day - b.day);
  return { normal: best(r.normal), typhoon: best(r.typhoon), today: best(r.today), feats: FEAT_IDS.filter((id) => feats.includes(id)), lessons: LESSON_IDS.filter((id) => lessons.includes(id)), thumbs: THUMB_IDS.filter((id) => thumbs.includes(id)), pages: PAGE_IDS.filter((n) => pages.includes(n)), days };
};

/** A challenge link: a day's storm and the time to beat, in tenths of a second. */
export const parseChallenge = (query: string, today: number): { day: number; target: number } | null => {
  const q = new URLSearchParams(query);
  const day = Number(q.get("day"));
  const beat = Number(q.get("beat"));
  const real = Number.isInteger(day) && day >= 20260101 && day <= today && day % 100 >= 1 && day % 100 <= 31 && Math.floor(day / 100) % 100 >= 1 && Math.floor(day / 100) % 100 <= 12;
  return real && Number.isInteger(beat) && beat >= 300 && beat <= 60000 ? { day, target: beat / 10 } : null;
};

type Stored = "settings" | "records" | "run";
const PLACE = "brolly.";
/** Storage can be blocked or full. The game still plays; it just forgets. */
export const load = (key: Stored): unknown => {
  try {
    return JSON.parse(localStorage.getItem(PLACE + key) ?? "null");
  } catch {
    return null;
  }
};
export const store = (key: Stored, value: unknown): void => {
  try {
    if (value === null) localStorage.removeItem(PLACE + key);
    else localStorage.setItem(PLACE + key, JSON.stringify(value));
  } catch {
    // Nothing useful to do: play on without saving.
  }
};
/** Calls back when another tab has stored something new. Never for this tab's own changes, or with storage blocked. */
export const onStored = (heard: (key: Stored) => void): void => {
  window.addEventListener("storage", (e) => {
    for (const key of ["settings", "records", "run"] as const) if (e.key === PLACE + key) heard(key);
  });
};
