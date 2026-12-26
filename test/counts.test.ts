import { describe, expect, test } from "bun:test";
import { countFor, Visit, type Counted } from "../src/counts";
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
  test("tell each discovery once a visit, and every charm", () => {
    const visit = new Visit();
    const g: Counted = { storm: "normal", waveIndex: 2, lossesHere: 1, assisted: false, finished: null };
    const names = (e: Parameters<Visit["on"]>[0]): string[] => visit.on(e, g, "keys").map(([name]) => name);
    const at = { x: 0, y: 0 };
    expect([names({ t: "parry", ...at, a: 0 }), names({ t: "parry", ...at, a: 0 })]).toEqual([["first perfect block"], []]);
    expect([names({ t: "dash", ...at, dx: 1, dy: 0, swoop: false }), names({ t: "dash", ...at, dx: 1, dy: 0, swoop: true })]).toEqual([[], ["first double lunge"]]);
    expect([names({ t: "rod", ...at, taken: false }), names({ t: "rod", ...at, taken: true })]).toEqual([[], ["first lightning caught"]]);
    expect([names({ t: "charm", ...at, id: "windBlade" }), names({ t: "charm", ...at, id: "windBlade" })]).toEqual([["charm windBlade"], ["charm windBlade"]]);
  });
  test("follow a bot to the end of the Kettle, with its chains", () => {
    const g = new Game({ random: seeded(3), assist: { extraHearts: 0, invincible: true } });
    g.startRun(saved(7));
    const visit = new Visit();
    const play = bot();
    const names: string[] = [];
    for (let i = 0; i < 240 / DT && !names.includes("kettle beaten"); i++) {
      g.step(play(g), DT);
      for (const e of g.events.splice(0)) names.push(...visit.on(e, g, "keys").map(([name]) => name));
    }
    expect(names.at(-1)).toBe("kettle beaten");
    expect(new Set(names).size).toBe(names.length);
  });
});
