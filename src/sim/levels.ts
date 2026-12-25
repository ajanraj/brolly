/** Rooftops, waves and charms. All plain data. */

export const WORLD_W = 640;
export const WORLD_H = 350;
export const ROOF_Y = 290;

export interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A platform you can jump up through and drop down from. */
export interface Ledge {
  x: number;
  y: number;
  w: number;
  look: "line" | "awning" | "plank";
  /** Gives way under the cat after a moment, then comes back. */
  frail?: boolean;
  /** Only there in a typhoon. */
  typhoon?: boolean;
  /** Cloth. Throws jumps higher, and the first plunge back up. */
  spring?: boolean;
}

export type ActId = "laundry" | "towers" | "mast";

export interface Arena {
  id: ActId;
  roofs: Block[];
  ledges: Ledge[];
  /** Air rising between two roofs, up to `top`. It lifts an open umbrella. */
  draft?: { x: number; w: number; top: number };
  /** Lightning close by charges it, and a lunge through it takes the charge and stuns the light enemies. Not solid. */
  rod?: { x: number; top: number };
  /** The two places high clouds gather. From the roof only a swoop gets that far. Its cloth or its draught carries the cat up there. Beside an alley they are far enough in for a cat that falls short to come down on a roof. */
  high?: { xs: readonly [number, number]; y: number };
}

const roof = (x: number, w: number, y = ROOF_Y): Block => ({ x, y, w, h: WORLD_H - y + 60 });

export const ARENAS: Record<ActId, Arena> = {
  // One wide roof, low ledges: room to learn. The washing springs.
  laundry: {
    id: "laundry",
    roofs: [roof(44, 552)],
    ledges: [
      { x: 112, y: 240, w: 96, look: "awning", spring: true },
      { x: 432, y: 240, w: 96, look: "awning", spring: true },
      { x: 262, y: 192, w: 116, look: "line", spring: true },
    ],
    high: { xs: [272, 368], y: 122 },
  },
  // Two roofs, and an alley between them that breathes.
  towers: {
    id: "towers",
    roofs: [roof(30, 246), roof(350, 260)],
    ledges: [
      { x: 88, y: 238, w: 84, look: "plank" },
      { x: 462, y: 238, w: 84, look: "plank" },
      // Somewhere to land over the alley, when the wind and the rain are at their worst.
      { x: 270, y: 238, w: 86, look: "plank", typhoon: true },
    ],
    draft: { x: 276, w: 74, top: 128 },
    high: { xs: [200, 426], y: 122 },
  },
  // Three roofs, open sky and a lightning rod: the storm has space to come down.
  mast: {
    id: "mast",
    roofs: [roof(24, 116, ROOF_Y - 26), roof(140, 360), roof(500, 116, ROOF_Y - 26)],
    ledges: [
      { x: 180, y: 238, w: 74, look: "plank" },
      { x: 386, y: 238, w: 74, look: "plank" },
    ],
    rod: { x: 320, top: 206 },
  },
};

export type EnemyKind = "drip" | "puff" | "crab" | "zap" | "swift" | "gust" | "kasa" | "kettle" | "boss";
/** Enemies with their own health bar. */
export const BIG: Partial<Record<EnemyKind, string>> = { kettle: "The Kettle", boss: "The Thunderhead" };

export interface Wave {
  act: ActId;
  name: string;
  /** One line under the name, only when the wave brings something new. */
  hint?: string;
  /** Each group arrives when the one before it is nearly gone. */
  groups: EnemyKind[][];
  /** Another hand for the same group, dealt half the time. None where the taught one matters. */
  second?: (EnemyKind[] | null)[];
  /**
   * Leans on the roof's feature after its first group: plain clouds gather high over the cloth
   * or the draught, and lightning charges the rod just as a shelled cloud arrives.
   * High clouds bring one walker at most: whoever goes up for them has the roof to watch as well.
   */
  leans?: boolean;
  /** Offer a choice of three charms afterwards. */
  charm?: boolean;
}

// Each new enemy arrives alone, then with company, then mixed with older ones.
// A calm wave follows every hard one.
export const WAVES: Wave[] = [
  {
    act: "laundry",
    name: "First drops",
    hint: "Yellow means it is about to hurt. Lunge through them.",
    groups: [["drip"], ["drip", "drip"], ["drip", "drip", "drip"]],
  },
  {
    act: "laundry",
    name: "Hail",
    hint: "Hail hits you even in a lunge. Open the umbrella just before it lands.",
    groups: [["puff"], ["puff", "drip"], ["puff", "puff", "drip"], ["gust"]],
    second: [null, null, ["puff", "drip", "drip", "drip"], null],
    charm: true,
  },
  {
    act: "laundry",
    name: "Low flyers",
    hint: "Swallows dive along the yellow line. Step off it, or block.",
    groups: [["swift"], ["swift", "drip", "drip"], ["swift", "swift", "puff"]],
    second: [null, ["swift", "puff"], ["swift", "puff", "drip", "drip"]],
  },
  {
    act: "laundry",
    name: "Wash day",
    hint: "Swollen ones shrug off a light hit. Lunge out of a glide to burst them.",
    groups: [["drip", "drip", "puff"], ["swift", "puff"], ["puff", "puff", "swift"], ["puff", "puff", "drip"]],
    second: [["swift", "drip", "drip"], ["puff", "puff"], ["puff", "swift"], ["puff", "puff", "swift"]],
    leans: true,
    charm: true,
  },
  {
    act: "towers",
    name: "Tin hats",
    hint: "Tin blocks a lunge from the front. Get behind it, or drop on top.",
    groups: [["crab"], ["crab", "puff"], ["puff", "puff", "drip"], ["crab", "swift", "puff"]],
    second: [null, ["puff", "drip"], ["crab", "puff"], ["crab", "puff", "puff"]],
    leans: true,
  },
  {
    act: "towers",
    name: "Live wires",
    hint: "Leave the yellow column. Not even a lunge gets through lightning.",
    groups: [["zap"], ["zap", "swift", "drip"], ["zap", "zap", "crab"], ["zap", "puff", "puff", "drip"]],
    second: [null, ["zap", "puff", "drip"], ["zap", "crab", "swift"], ["zap", "swift", "swift", "drip"]],
    charm: true,
  },
  {
    act: "towers",
    name: "Wind shells",
    hint: "A perfect block also loads your next lunge. That breaks shells too.",
    groups: [["gust"], ["gust", "drip", "drip"], ["gust", "crab", "swift"], ["gust", "gust", "drip"]],
    second: [null, ["gust", "crab"], ["gust", "zap", "puff"], ["gust", "swift", "swift", "drip"]],
  },
  {
    act: "towers",
    name: "The Kettle",
    hint: "Iron all over, except behind. Let it charge, then hit it while it is winded.",
    groups: [["kettle"]],
    charm: true,
  },
  {
    act: "mast",
    name: "Crosswind",
    hint: "Glide while the wind blows and it lifts you. An open umbrella holds firm.",
    groups: [["drip", "drip", "swift"], ["puff", "gust", "swift", "drip"], ["crab", "zap", "swift", "drip"], ["swift", "swift", "gust", "crab"], ["zap", "puff", "crab", "drip"]],
    second: [["drip", "drip", "puff"], ["zap", "gust", "drip", "drip"], ["crab", "crab", "puff", "drip"], ["puff", "puff", "gust", "zap"], ["zap", "swift", "crab", "drip"]],
    leans: true,
  },
  {
    act: "mast",
    name: "Lost umbrellas",
    hint: "A lost umbrella guards its own top. Lunge from the side, or up from below.",
    groups: [["kasa"], ["kasa", "drip", "swift"], ["gust", "zap", "kasa"], ["kasa", "kasa", "crab"]],
    second: [null, ["kasa", "drip", "puff"], ["gust", "crab", "kasa"], ["kasa", "kasa", "zap"]],
    charm: true,
  },
  {
    act: "mast",
    name: "All at once",
    groups: [["puff", "puff", "crab", "drip"], ["zap", "gust", "kasa", "drip"], ["crab", "crab", "zap", "swift"], ["gust", "gust", "puff", "kasa"], ["swift", "swift", "zap", "kasa", "drip"]],
    second: [["swift", "swift", "crab", "drip"], ["crab", "gust", "kasa", "drip"], ["crab", "zap", "zap", "puff"], ["gust", "gust", "swift", "kasa"], ["puff", "puff", "crab", "kasa", "drip"]],
  },
  {
    act: "mast",
    name: "The Thunderhead",
    hint: "When the roof turns yellow, be in the air.",
    groups: [["boss"]],
  },
];

/** `brief` is for a bargain, whose sign has two of them to explain. */
export const CHARMS = {
  secondWind: { name: "Second wind", text: "Lunge twice before landing.", brief: "Two lunges in the air" },
  puddleJump: { name: "Puddle jump", text: "Jump once more in mid-air.", brief: "Jump again in mid-air" },
  conductor: { name: "Conductor", text: "Each hit arcs to the nearest enemy.", brief: "Hits arc to the nearest" },
  splashdown: { name: "Splashdown", text: "A downward lunge bursts where it lands.", brief: "Plunges end in a burst" },
  returnToSender: { name: "Wide canopy", text: "Any block sends hail back.", brief: "Any block returns hail" },
  longPoint: { name: "Long point", text: "Lunges go a third further.", brief: "Lunges go further" },
  stillAir: { name: "Still air", text: "A perfect block stops every enemy briefly.", brief: "Perfect blocks stop foes" },
  thickFur: { name: "Thick fur", text: "One more heart, and dry off fully.", brief: "One more heart" },
  loadedSpring: { name: "Loaded spring", text: "A perfect block charges two lunges, not one.", brief: "Blocks load two lunges" },
  pinwheel: { name: "Pinwheel", text: "Your open umbrella spins, and hurts what it touches.", brief: "Open umbrella hurts" },
  windBlade: { name: "Wind blade", text: "Each lunge throws a blade of wind ahead of it.", brief: "Lunges throw wind" },
  spareLife: { name: "Eighth life", text: "Once a wave, survive a hit that would soak you.", brief: "Survive one last hit" },
  kite: { name: "Kite", text: "Opening a glide lifts you, once before landing.", brief: "Glides lift you" },
  crescendo: { name: "Crescendo", text: "From the eighth hit of a chain, hits do double.", brief: "Long chains hit double" },
  rainBarrel: { name: "Rain barrel", text: "Water mends a heart a third sooner.", brief: "Hearts mend sooner" },
  steadyPaws: { name: "Steady paws", text: "Perfect blocks are easier to time.", brief: "Easier perfect blocks" },
} as const;

export type CharmId = keyof typeof CHARMS;
export const CHARM_IDS = Object.keys(CHARMS) as CharmId[];
