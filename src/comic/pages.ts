import type { PageCue } from "../view/audio";
import type { GridId, Shape } from "./layout";

/**
 * The story pages: one before each wave, with its words, its grid and what moves on it. All of it is data. A page is shown
 * once every painting it names lies next to this file as <pic>.webp, 480 x 320, with the story in the middle 300 x 230, or in
 * the middle 400 x 290 of a close-up.
 */

/** A place, the same or not on every shape of screen. For boxes and balloons it is a share of the room they have in their frame, from the left and from the top. A caption below 0 or above 1 lies across its edge. */
export type Spot = readonly [number, number] | ({ else: readonly [number, number] } & Partial<Record<Shape, readonly [number, number]>>);

export interface Said {
  text: string;
  /** The narrator speaks in boxes and the storm in balloons. The cat never speaks. */
  who: "box" | "storm";
  at: Spot;
  /** The storm's mouth, in the painting. */
  from?: readonly [number, number];
}

/** A sound painted with the brush. It may cross its frame. */
export interface Brushed {
  text: string;
  /** Its middle, in the painting, and how tall its capitals are there. */
  at: Spot;
  tall: number;
  /** How far it leans, in radians. */
  tilt?: number;
  ink?: "red" | "paper";
  /** It comes this long after its panel, in seconds. */
  afterS?: number;
}

/** The one small movement of a panel. Places are in the painting. */
export type Move =
  /** The picture creeps this many of its pixels, one at a time. */
  | { t: "push"; by: readonly [number, number] }
  /** Rain near and far. slant is px sideways for each px down. */
  | { t: "rain"; slant: number }
  /** A drop falls to a place and bursts there. `from` is the height it comes from, if not from out of the frame. */
  | { t: "drop"; at: readonly [number, number]; from?: number }
  /** A blow. */
  | { t: "shake"; px: number; afterS?: number }
  /** Puffs rising from places. */
  | { t: "steam"; from: readonly (readonly [number, number])[]; size: number }
  | { t: "flash" }
  /** Two lids open over a place, dark ones unless they have an ink: half its width and height, and its lean. They stay within the outline of the eye, if it is given. */
  | { t: "lids"; at: readonly [number, number]; half: readonly [number, number]; tilt?: number; ink?: string; within?: readonly (readonly [number, number])[] };

export interface Panel {
  /** The name of its painting. */
  pic: string;
  says?: readonly Said[];
  brushed?: Brushed;
  move?: Move;
  /** The middle of the story in the painting, if that is not the middle of it, and the part of it that has to show. */
  look?: readonly [number, number];
  story?: { w: number; h: number };
  /** Go as near as that part of the painting allows, where the story is small in it. */
  near?: boolean;
  /** What a panel without words shows, for those who cannot see it. */
  alt?: string;
  /** What is heard, and how long after it lands, in seconds. */
  heard?: readonly (readonly [PageCue, number])[];
}
export interface Page {
  grid: GridId;
  panels: readonly Panel[];
}

const box = (text: string, at: Spot): Said => ({ text, who: "box", at });
const storm = (text: string, at: Spot, from: readonly [number, number]): Said => ({ text, who: "storm", at, from });

/** Ten paintings are close-ups. They fill their canvas, and hang only in frames between 1.05 and 1.7 times as wide as tall. */
export const CLOSE = { w: 400, h: 290 };

/** The eye in 8-b, without the red line of its lid. */
const KETTLE_EYE = [[118, 150], [150, 153], [180, 158], [240, 172], [300, 197], [285, 212], [262, 225], [235, 235], [205, 240], [185, 238], [165, 229], [145, 212], [130, 192], [121, 172]] as const;

/** The page before each wave, 1 to 12. */
export const PAGES: readonly Page[] = [
  // 1, First drops
  {
    grid: "pair",
    panels: [
      { pic: "1-a", says: [box("The storm has eight drums.", { else: [0, 1], wide: [0, 1.07] })], move: { t: "push", by: [0, -2] }, look: [240, 170], story: CLOSE, heard: [["thunder", 0]] },
      { pic: "1-b", says: [box("Tonight, one is missing.", [0, 1])], move: { t: "push", by: [2, 0] }, look: [204, 162], story: { w: 236, h: 160 }, near: true },
      { pic: "1-c", says: [box("The cat was asleep.", [0, 0])], brushed: { text: "plip", at: [345, 62], tall: 42, tilt: -0.14, ink: "paper", afterS: 0.5 }, move: { t: "drop", at: [213, 136] }, look: [240, 160], heard: [["drop", 0.5]] },
    ],
  },
  // 2, Hail
  {
    grid: "cut",
    panels: [
      { pic: "2-a", says: [storm("Round!", [0.97, 0.5], [306, 132])], move: { t: "rain", slant: -0.35 }, look: [235, 160], story: CLOSE },
      { pic: "2-b", says: [storm("Not mine.", [0.4, 0.98], [183, 236])], move: { t: "push", by: [0, 2] }, look: [234, 164], story: CLOSE, heard: [["hat", 0.25]] },
    ],
  },
  // 3, Low flyers
  {
    grid: "aside",
    panels: [
      { pic: "3-a", says: [box("The cat wants one thing.", [0, 1])], move: { t: "push", by: [2, 0] } },
      { pic: "3-b", says: [box("Quiet.", [0, 1])], move: { t: "flash" }, heard: [["strike", 0]] },
    ],
  },
  // 4, Wash day
  {
    grid: "rise",
    panels: [
      { pic: "4-a", says: [storm("Mine?", [0.97, 0.03], [235, 130])], move: { t: "rain", slant: -0.35 }, look: [232, 157], story: CLOSE },
      { pic: "4-b", says: [box("No.", [0, 1])], brushed: { text: "splash", at: { else: [366, 58], desk: [350, 30] }, tall: 40, tilt: -0.2, ink: "paper" }, move: { t: "shake", px: 3 }, heard: [["splash", 0]] },
    ],
  },
  // 5, Tin hats
  {
    grid: "step",
    panels: [
      { pic: "5-a", says: [storm("Too small.", [0.3, 0.98], [163, 238])], move: { t: "rain", slant: -0.42 }, look: [214, 158], story: CLOSE, heard: [["bucket", 0.25]] },
      { pic: "5-b", says: [box("The cat moves next door.", [0, 0])], move: { t: "rain", slant: -0.42 }, look: [240, 158], story: CLOSE },
    ],
  },
  // 6, Live wires
  {
    grid: "lean",
    panels: [
      { pic: "6-a", says: [box("That one is round.", [0, 1])], move: { t: "push", by: [2, 0] }, look: [256, 152], story: CLOSE },
      { pic: "6-b", says: [box("That one is taken.", [0, 1])], brushed: { text: "tok", at: [262, 64], tall: 42, tilt: -0.12, ink: "red" }, move: { t: "shake", px: 1 }, look: [218, 150], heard: [["moon", 0]] },
    ],
  },
  // 7, Wind shells
  {
    grid: "aside",
    panels: [
      { pic: "7-a", alt: "The storm: Mine!", brushed: { text: "MINE!", at: [240, 288], tall: 46, tilt: -0.07, ink: "red" }, move: { t: "shake", px: 4 }, look: [240, 158], story: CLOSE, heard: [["roar", 0]] },
      { pic: "7-b", alt: "The moon has not moved. The cat covers its ears.", move: { t: "push", by: [0, -2] }, look: [262, 156], story: { w: 210, h: 196 }, near: true },
    ],
  },
  // 8, The Kettle
  {
    grid: "crash",
    panels: [
      { pic: "8-a", says: [box("An old kettle.", { else: [0, 1], tall: [0, 0] })], move: { t: "steam", from: [[308, 196]], size: 8 }, look: [236, 158], story: { w: 250, h: 190 }, near: true },
      { pic: "8-b", says: [box("Not an empty one.", { else: [0, 1], slate: [1, 1], tall: [1, 0] })], move: { t: "lids", at: [209, 195], half: [104, 52], tilt: 0.12, within: KETTLE_EYE } },
      { pic: "8-c", alt: "A furious crab in a kettle lands beside the cat.", brushed: { text: "GONG!", at: [138, 62], tall: 36, tilt: -0.1, ink: "red" }, move: { t: "shake", px: 4 }, look: [240, 162], story: { w: 356, h: 244 }, near: true, heard: [["kettle", 0]] },
    ],
  },
  // 9, Crosswind
  {
    grid: "inset",
    panels: [
      { pic: "9-a", says: [box("It has looked everywhere.", [0, 0])], move: { t: "rain", slant: -0.7 }, look: [240, 172], heard: [["thunder", 0]] },
      { pic: "9-b", alt: "The cat looks up. For once it is not cross.", move: { t: "push", by: [0, -2] }, look: [234, 196], story: { w: 210, h: 164 }, near: true },
    ],
  },
  // 10, Lost umbrellas
  {
    grid: "step",
    panels: [
      { pic: "10-a", says: [box("Nobody came back for this one.", [0, 1])], move: { t: "rain", slant: -0.3 }, look: [262, 134] },
      { pic: "10-b", says: [box("It is still waiting.", [0, 1])], move: { t: "lids", at: [246, 203], half: [17, 10], ink: "#875575" }, look: [246, 188], story: { w: 240, h: 200 }, near: true },
    ],
  },
  // 11, All at once
  {
    grid: "rise",
    panels: [
      { pic: "11-a", says: [box("The last round thing in town.", { else: [0, 0], wide: [0, -0.08], desk: [0, -0.07] })], move: { t: "rain", slant: -0.35 }, look: [238, 158], story: CLOSE, heard: [["wheel", 0.3]] },
      { pic: "11-b", says: [box("Almost.", { else: [0, 0], slate: [0, 1], tall: [0, 1] })], move: { t: "push", by: [0, 2] }, look: [240, 178] },
    ],
  },
  // 12, The Thunderhead
  {
    grid: "stare",
    panels: [
      { pic: "12-a", alt: "The hook hangs empty.", move: { t: "drop", at: [226, 300], from: 240 }, look: [230, 178], story: { w: 170, h: 180 }, near: true, heard: [["tune", 0.2]] },
      { pic: "12-b", says: [box("Then it looks down.", [0, 0])], move: { t: "push", by: [0, 2] }, look: [242, 160], heard: [["thunder", 0]] },
      { pic: "12-c", says: [box("The cat does not share.", [0, 0])], move: { t: "push", by: [2, 0] }, look: [234, 162], story: { w: 240, h: 212 }, near: true },
    ],
  },
];

// ------------------------------------------------------------------ Timing

/** The page comes up this long before its first panel. */
const PAPER_S = 0.3;
/** A panel stays alone for this long, */
const PANEL_S = 1.25;
/** and for as long as its words take to read. */
const WORD_S = 0.3;
/** When all are up, the page stays this much longer. */
const REST_S = 1.6;

const wordsIn = (p: Panel): number => (p.says ?? []).reduce((n, s) => n + s.text.split(" ").length, 0) + (p.brushed ? 1 : 0);
/** When each panel goes up, in seconds. The last number is when the page has been read. With `still` they are all up from the start. */
export const startsS = (page: Page, still: boolean): number[] => {
  let t = still ? 0 : PAPER_S;
  const starts = [t];
  for (const p of page.panels) starts.push((t += PANEL_S + WORD_S * wordsIn(p)));
  starts[page.panels.length]! += REST_S;
  return still ? starts.map((s, i) => (i < page.panels.length ? 0 : s)) : starts;
};

// ------------------------------------------------------------------ Movement

/** Drawings of a comic move in steps, this many a second. */
export const STEPS = 12;
/** Long after everything has come to rest. */
export const AT_REST_S = 60;

/** How far the whole panel is thrown about, in px of the painting. */
export const jolt = (m: Move | undefined, t: number): [number, number] => {
  if (m?.t !== "shake") return [0, 0];
  const s = Math.floor((t - (m.afterS ?? 0)) * STEPS);
  if (s < 0 || s > 5) return [0, 0];
  const px = Math.round(m.px * (1 - s / 6));
  return [s % 2 ? -px : px, s % 3 ? px : -px];
};

/** How far the picture has crept, in px of the painting. */
export const crept = (m: Move | undefined, t: number): [number, number] => {
  if (m?.t !== "push") return [0, 0];
  const far = Math.max(Math.abs(m.by[0]), Math.abs(m.by[1]));
  const k = Math.min(far, Math.floor(Math.max(0, t - 0.25) / 0.7)) / (far || 1);
  return [Math.round(m.by[0] * k), Math.round(m.by[1] * k)];
};
