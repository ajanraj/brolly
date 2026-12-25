import { Game, type GameOptions, type RunSave } from "../src/sim/game";
import { CHARM_IDS, WAVES } from "../src/sim/levels";
import { NO_INPUT, type Controls, type GameEvent } from "../src/sim/types";
import { allSwitches, TUNING } from "../src/tuning";

export const DT = TUNING.stepS;

export const seeded = (seed: number) => (): number => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

/** A saved run at a wave, holding the charms owed by then. */
export const saved = (wave: number, o: Partial<RunSave> = {}): RunSave => ({
  wave,
  charms: CHARM_IDS.slice(0, WAVES.slice(0, wave).filter((w) => w.charm).length),
  timeS: 0,
  losses: 0,
  hits: 0,
  parries: 0,
  bestChain: 0,
  storm: "normal",
  day: 0,
  assisted: false,
  splits: [],
  seed: 7,
  front: null,
  bargains: 0,
  hearts: 0,
  droplets: 0,
  ...o,
});

/** A quiet game on the title roof, with no lanterns in the way. */
export const quiet = (o: GameOptions = {}): Game => {
  const g = new Game({ random: seeded(1), switches: allSwitches(true), ...o });
  g.choices = [];
  g.events = [];
  return g;
};

export const run = (g: Game, seconds: number, c: Partial<Controls> = {}): void => {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    const first = i === 0;
    g.step({ ...NO_INPUT, ...c, jumpPressed: first && !!c.jumpPressed, dashPressed: first && !!c.dashPressed }, DT);
  }
};

export const count = (g: Game, t: GameEvent["t"]): number => g.events.filter((e) => e.t === t).length;
