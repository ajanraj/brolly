/** What makes one storm different from another. All plain data. */

import type { ActId } from "./levels";

export type StormId = "normal" | "typhoon" | "today";

export const WEATHERS = {
  wind: "High wind",
  brittle: "Brittle ledges",
  shells: "Shelled clouds",
  crowd: "Crowded roofs",
  quick: "Quick tempers",
} as const;
export type WeatherId = keyof typeof WEATHERS;
export const WEATHER_IDS = Object.keys(WEATHERS) as WeatherId[];

/** Weather a bargain may bring to the roof it leads to. */
export const BARGAIN_WEATHER: Partial<Record<ActId, readonly WeatherId[]>> = {
  towers: ["wind", "shells", "crowd", "quick"],
  mast: ["brittle", "shells", "crowd", "quick"],
};

/** Run seeds are whole numbers below this. */
export const SEED_LIMIT = 2 ** 31;

/** Repeatable random numbers, so a storm can be dealt again exactly as it was. */
export const seededRandom = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
};

/** The same list in a new order. */
export const shuffled = <T>(list: readonly T[], random: () => number): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

/** Days are counted in UTC as yyyymmdd, so the storm changes for everyone at once. */
export const dayOf = (date: Date): number =>
  date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate();

export const weatherFor = (storm: StormId, day: number): WeatherId[] => {
  if (storm === "normal") return [];
  if (storm === "typhoon") return [...WEATHER_IDS];
  const random = seededRandom(day);
  const pool = [...WEATHER_IDS];
  return [0, 1].flatMap(() => pool.splice(Math.floor(random() * pool.length), 1));
};
