import type { BigMove, Enemy } from "./enemies";
import type { CharmId, EnemyKind } from "./levels";

/** What the player is asking for during one step. Read from keys, a pad or touch. */
export interface Controls {
  x: number;
  y: number;
  jump: boolean;
  guard: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
  /**
   * Where a thumb on glass really points, in radians. It only picks which enemy a lunge bends towards: a thumb is
   * some 15 degrees off, and rounding to eight ways first can add 22 more. Left out for keys and a gamepad.
   */
  thumb?: number;
  /** Played with thumbs on glass, which have to travel to a button. Hail then waits a moment for the umbrella. Left out for keys and a gamepad. */
  touch?: boolean;
}

export const NO_INPUT: Controls = {
  x: 0,
  y: 0,
  jump: false,
  guard: false,
  jumpPressed: false,
  dashPressed: false,
};

export type Cause = "drip" | "hail" | "crab" | "lightning" | "swift" | "kasa" | "kettle" | "steam" | "slam" | "wave" | "flood" | "fall";

/**
 * The simulation never draws or plays anything. It reports what happened,
 * and the view turns each event into light, sound, motion and vibration.
 */
export type GameEvent =
  | { t: "jump"; x: number; y: number; air: boolean }
  | { t: "land"; x: number; y: number; speed: number }
  | { t: "turn"; x: number; y: number }
  | { t: "dash"; x: number; y: number; dx: number; dy: number; swoop: boolean }
  | { t: "refuse"; x: number; y: number }
  | { t: "glide"; x: number; y: number }
  | { t: "guard"; x: number; y: number }
  | { t: "block"; x: number; y: number; a: number }
  | { t: "parry"; x: number; y: number; a: number }
  | { t: "clank"; x: number; y: number; dx: number; shell: boolean }
  | { t: "shatter"; x: number; y: number }
  | { t: "burst"; x: number; y: number }
  | { t: "buffet"; x: number; y: number }
  | { t: "steam"; x: number; y: number }
  | { t: "saved"; x: number; y: number }
  | { t: "wind"; dir: 1 | -1 }
  | { t: "creak"; x: number; y: number }
  | { t: "snap"; x: number; y: number }
  | { t: "flood" }
  | { t: "hit"; x: number; y: number; dx: number; dy: number; kind: EnemyKind; damage: number; enemy: Enemy }
  /** `enemy` is as it was when struck. The rules never step it again, so the view may keep it. */
  | { t: "kill"; x: number; y: number; dx: number; dy: number; kind: EnemyKind; combo: number; enemy: Enemy }
  /** A downward lunge thrown back up by cloth. */
  | { t: "spring"; x: number; y: number }
  /** Lightning has charged the rod, or the cat has taken the charge. */
  | { t: "rod"; x: number; y: number; taken: boolean }
  | { t: "arc"; x: number; y: number; x2: number; y2: number }
  | { t: "splash"; x: number; y: number; r: number }
  /** `fromX` is where the thing that did it was. */
  | { t: "hurt"; x: number; y: number; cause: Cause; fromX: number }
  | { t: "die"; x: number; y: number; cause: Cause; fromX: number }
  | { t: "updraft"; x: number; y: number; free: boolean }
  | { t: "ride"; x: number; y: number }
  /** Big enemies also say which attack is coming. */
  | { t: "warn"; x: number; y: number; kind: EnemyKind; move?: BigMove }
  | { t: "shoot"; x: number; y: number }
  | { t: "hailBreak"; x: number; y: number }
  | { t: "bolt"; x: number; y: number }
  | { t: "slam"; x: number; y: number }
  | { t: "spawn"; x: number; y: number; kind: EnemyKind }
  | { t: "pickup"; x: number; y: number; streak: number }
  | { t: "heal"; x: number; y: number }
  | { t: "charm"; x: number; y: number; id: CharmId }
  /** resumed: a saved run is played on from here. */
  | { t: "wave"; index: number; resumed?: boolean }
  | { t: "clear"; index: number; timeS: number }
  | { t: "arena" }
  | { t: "hush" }
  | { t: "roar"; x: number; y: number }
  | { t: "win"; x: number; y: number };

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const approach = (v: number, goal: number, by: number): number =>
  v < goal ? Math.min(v + by, goal) : Math.max(v - by, goal);
export const RAD = Math.PI / 180;
/** Smallest difference between two angles, 0 to PI. */
export const angleGap = (a: number, b: number): number => {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
};
