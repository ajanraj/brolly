import { describe, expect, test } from "bun:test";
import { countFor, type Counted } from "../src/counts";
import { Game } from "../src/sim/game";
import { bot } from "./bot";
import { DT, saved, seeded } from "./helpers";

/** What a bot's run would have sent, one name after another. */
const countsOf = (g: Game, until: (names: string[]) => boolean): string[] => {
  const play = bot();
  const names: string[] = [];
  for (let i = 0; i < 600 / DT && !until(names); i++) {
    g.step(play(g), DT);
    for (const e of g.events.splice(0)) {
      const c = countFor(e, g, "keys");
      if (c) names.push(c[0]);
    }
  }
  return names;
};

describe("the counts", () => {
  test("do not take a saved run played on for a wave begun", () => {
    const g = new Game({ random: seeded(3), assist: { extraHearts: 0, invincible: true } });
    g.startRun(saved(1));
    expect(countsOf(g, (n) => n.includes("storm 03 begun"))).toEqual(["storm 02 resumed", "storm 02 cleared", "storm 03 begun"]);
  });
  test("follow a run from wave to wave", () => {
    const g = new Game({ random: seeded(3), assist: { extraHearts: 0, invincible: true } });
    g.startRun(null);
    expect(countsOf(g, (n) => n.includes("storm 03 begun"))).toEqual(["storm 01 begun", "storm 01 cleared", "storm 02 begun", "storm 02 cleared", "storm 03 begun"]);
  });
  test("tell a new try from a wave begun, and what it was lost to", () => {
    const g = new Game({ random: seeded(3) });
    g.startRun(saved(4, { storm: "typhoon" }));
    g.events = [];
    const told: unknown[] = [];
    // Standing still loses every try.
    for (let i = 0; i < 240 / DT && told.length < 2; i++) {
      g.step({ x: 0, y: 0, jump: false, jumpPressed: false, dashPressed: false, guard: false }, DT);
      for (const e of g.events.splice(0)) {
        const c = countFor(e, g, "touch");
        if (c) told.push(c);
      }
    }
    expect(told).toEqual([1, 2].map((attempt) => ["typhoon 05 lost", { device: "touch", assisted: false, attempt, cause: expect.any(String) }]));
  });
  test("end with how the run went", () => {
    const over: Counted = { storm: "today", waveIndex: 11, lossesHere: 0, assisted: false, finished: { timeS: 301.6, losses: 2, hits: 9, parries: 1, bestChain: 4, storm: "today", day: 20261224, assisted: false, splits: [] } };
    expect(countFor({ t: "win", x: 0, y: 0 }, over, "pad")).toEqual(["daily finished", { device: "pad", assisted: false, seconds: 302, losses: 2, hits: 9 }]);
  });
});
