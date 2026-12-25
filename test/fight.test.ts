import { describe, expect, test } from "bun:test";
import { chargeLeft, newEnemy, SHAPES, slamFloor, startDive, stepDive, type Enemy } from "../src/sim/enemies";
import { Game, type Choice, type RunSave } from "../src/sim/game";
import { ARENAS, CHARM_IDS, ROOF_Y, WAVES, WORLD_H, type CharmId, type EnemyKind } from "../src/sim/levels";
import { SEED_LIMIT, WEATHER_IDS } from "../src/sim/storm";
import { NO_INPUT, type Controls, type GameEvent } from "../src/sim/types";
import { addDay, clock, featsFor, shareText, streakOf } from "../src/records";
import { parseChallenge, parseRun, parseSettings } from "../src/settings";
import { allSwitches, TUNING as T } from "../src/tuning";
import { YELLOW_REACH } from "../src/view/lesson";
import { bot } from "./bot";
import { count, DT, quiet, run, saved, seeded } from "./helpers";

const kinds = (g: Game): EnemyKind[][] => g.hand.map((group) => group.map((d) => d.kind));

/** A fight with nobody in it. */
const ring = (): Game => {
  const g = quiet();
  g.startRun(null);
  g.enemies = [newEnemy(99, "puff", 560, 120, 0.5)];
  g.enemies[0]!.state = "stunned";
  g.enemies[0]!.span = 99;
  g.events = [];
  return g;
};

describe("umbrella", () => {
  /** Hail arrives `ms` after the umbrella opens. */
  const hail = (ms: number): Game => {
    const g = ring();
    const p = g.player;
    p.face = 1;
    g.shoot(p.x + 17 + (T.hailSpeedPxS * ms) / 1000, p.y - 9, Math.PI, T.hailSpeedPxS, 99);
    run(g, ms / 1000 + 0.05, { guard: true });
    return g;
  };
  test("a late opening sends hail back", () => {
    const g = hail(T.perfectGuardMs - 30);
    expect(count(g, "parry")).toBe(1);
    expect(g.shots[0]?.mine).toBe(true);
  });
  test("an early opening only blocks", () => {
    const g = hail(T.perfectGuardMs + 40);
    expect(count(g, "parry")).toBe(0);
    expect(count(g, "block")).toBe(1);
    expect(g.player.hearts).toBe(T.startHearts);
  });
  test("a short tap is enough for a perfect block while it stays up", () => {
    const tap = (ms: number): Game => {
      const g = ring();
      g.player.face = 1;
      g.shoot(g.player.x + 17 + (T.hailSpeedPxS * ms) / 1000, g.player.y - 9, Math.PI, T.hailSpeedPxS, 99);
      run(g, 0.08, { guard: true });
      run(g, 0.4);
      return g;
    };
    const [inside, outside] = [tap(120), tap(160)];
    expect([count(inside, "parry"), count(inside, "hurt")]).toEqual([1, 0]);
    expect([count(outside, "parry"), count(outside, "hurt")]).toEqual([0, 1]);
  });
  test("opened during a lunge, it still meets hail ahead", () => {
    const g = ring();
    g.player.face = 1;
    g.shoot(g.player.x + 60, g.player.y - 9, Math.PI, T.hailSpeedPxS, 99);
    run(g, 0.04, { x: 1, dashPressed: true });
    run(g, 0.3, { x: 1, guard: true });
    expect([count(g, "parry"), count(g, "hurt")]).toEqual([1, 0]);
  });
  test("does not cover the back", () => {
    const g = ring();
    g.shoot(g.player.x - 30, g.player.y - 9, 0, T.hailSpeedPxS, 99);
    run(g, 0.4, { guard: true });
    expect(count(g, "hurt")).toBe(1);
  });
});

describe("on touch hail waits for the umbrella", () => {
  /** Level hail from ahead. The umbrella opens `lateMs` after it has reached the cat, or never, and with `thenKeys` it is a key that opens it. */
  const late = (touch: boolean, lateMs: number, o: { face?: 1 | -1; thenKeys?: boolean } = {}): Game => {
    const g = ring();
    const p = g.player;
    p.face = o.face ?? 1;
    const reaches = T.hurtboxHalfWidthPx + 4;
    g.shoot(p.x + reaches + T.hailSpeedPxS * 0.1, p.y - 9, Math.PI, T.hailSpeedPxS, 99);
    run(g, 0.1 + lateMs / 1000, { touch });
    run(g, 0.3, { touch: touch && !o.thenKeys, guard: lateMs < Infinity });
    return g;
  };
  const tally = (g: Game): number[] => [count(g, "parry"), count(g, "hurt"), g.hits];

  test("opened within the wait it is a perfect block, and with keys it is too late", () => {
    expect(tally(late(true, T.lateBlockMs - 15))).toEqual([1, 0, 0]);
    expect(tally(late(true, T.lateBlockMs + 15))).toEqual([0, 1, 1]);
    expect(tally(late(false, 15))).toEqual([0, 1, 1]);
  });
  test("the hail is sent back from the umbrella and not from inside the cat", () => {
    const g = late(true, T.lateBlockMs - 15);
    const at = g.events.find((e) => e.t === "parry") as Extract<GameEvent, { t: "parry" }>;
    expect(Math.hypot(at.x - g.player.x, at.y - (g.player.y - 9))).toBeCloseTo(T.guardReachPx);
  });
  test("an umbrella that opens the other way does not stop it", () => {
    expect(tally(late(true, T.lateBlockMs - 15, { face: -1 }))).toEqual([0, 1, 1]);
  });
  test("without a press it hurts once, that much later, wherever the cat has run", () => {
    const hurtAfter = (touch: boolean): number => {
      const g = ring();
      g.shoot(g.player.x + 40, g.player.y - 9, Math.PI, T.hailSpeedPxS, 99);
      let steps = 0;
      while (!count(g, "hurt") && steps < 99) {
        run(g, DT, { touch, x: 1 });
        steps++;
      }
      // The next hail may hurt as early as it would with keys.
      expect(Math.abs(g.player.mercyS + (touch ? T.lateBlockMs / 1000 : 0) - T.mercyS)).toBeLessThanOrEqual(DT);
      run(g, 0.5, { touch, x: 1 });
      expect([g.hits, g.shots.length]).toEqual([1, 0]);
      return steps * DT;
    };
    expect(Math.abs(hurtAfter(true) - hurtAfter(false) - T.lateBlockMs / 1000)).toBeLessThanOrEqual(DT);
  });
  test("an umbrella opened with a key does not stop hail that is waiting for a thumb", () => {
    expect(tally(late(true, 15))).toEqual([1, 0, 0]);
    expect(tally(late(true, 15, { thenKeys: true }))).toEqual([0, 1, 1]);
  });
  test("a cat hurt by something else meanwhile is not hurt again", () => {
    const g = ring();
    const p = g.player;
    g.shoot(p.x + 12, p.y - 9, Math.PI, T.hailSpeedPxS, 99);
    g.bolts = [{ x: p.x, y: p.y, warnS: 0.06, ageS: 0 }];
    // Past the mercy the lightning leaves, or that would hide the hail.
    run(g, T.mercyS + 0.4, { touch: true });
    expect(g.events.flatMap((e) => (e.t === "hurt" ? [e.cause] : []))).toEqual(["lightning"]);
  });
});

describe("crab", () => {
  const lunge = (face: 1 | -1): Game => {
    const g = ring();
    const crab = newEnemy(5, "crab", g.player.x + 50, ROOF_Y, 0.5);
    Object.assign(crab, { state: "roam", grounded: true, face, coolS: 9 });
    g.enemies.push(crab);
    run(g, 0.2, { x: 1, dashPressed: true });
    return g;
  };
  test("turns away a lunge at its tin", () => expect([count(lunge(-1), "clank"), count(lunge(-1), "hit")]).toEqual([1, 0]));
  test("is open from behind", () => expect([count(lunge(1), "clank"), count(lunge(1), "hit")]).toEqual([0, 1]));
});

test("a hit is followed by mercy, not a second hit", () => {
  const g = ring();
  for (const n of [18, 24, 30]) g.shoot(g.player.x - n, g.player.y - 9, 0, T.hailSpeedPxS, 99);
  run(g, 0.6);
  expect(g.player.hearts).toBe(T.startHearts - 1);
});

test("retry returns control within a second and keeps charms", () => {
  const g = quiet();
  g.startRun(saved(4, { charms: ["puddleJump", "conductor"], timeS: 10 }));
  g.player.hearts = 1;
  g.player.y = 500;
  g.fallen = true;
  g.step(NO_INPUT, DT);
  expect(g.mode).toBe("dead");
  run(g, 1);
  expect([g.mode, g.waveIndex, g.losses, g.charms.has("puddleJump")]).toEqual(["wave", 4, 1, true]);
});

test("restarting a wave keeps the clock and counts as a loss", () => {
  const g = quiet();
  g.startRun(saved(2, { timeS: 40 }));
  run(g, 0.5);
  g.retry();
  expect([g.waveIndex, g.losses]).toEqual([2, 1]);
  expect(g.runS).toBeGreaterThan(40.4);
});

test("leaving at a charm choice returns to the choice", () => {
  const g = quiet();
  g.startRun(saved(6, { charms: ["conductor", "splashdown"] }));
  expect([g.mode, g.waveIndex, g.choices.length, g.arena.id]).toEqual(["choose", 5, 3, "towers"]);
  Object.assign(g.player, { x: g.choices[0]!.x - 20, y: g.choices[0]!.y + 9 });
  run(g, 0.3);
  Object.assign(g.player, { x: g.choices[0]!.x - 20, y: g.choices[0]!.y + 9 });
  run(g, 0.2, { x: 1, dashPressed: true });
  expect(g.save).toMatchObject({ wave: 6, charms: { length: 3 } });
  run(g, 2);
  expect([g.mode, g.waveIndex]).toEqual(["wave", 6]);
});

test("a lunge does not reset the wait for a perfect block", () => {
  const g = ring();
  run(g, 0.3, { guard: true });
  run(g, 0.2, { guard: true, dashPressed: true });
  expect(g.player.guarding).toBe(true);
  expect(g.player.guardAge).toBeGreaterThan(T.perfectGuardMs / 1000);
});

const face = (kind: EnemyKind, dx: number, over: Partial<Enemy> = {}): [Game, Enemy] => {
  const g = ring();
  const e = newEnemy(5, kind, g.player.x + dx, ROOF_Y, 0.5);
  Object.assign(e, { state: "roam", grounded: true, coolS: 9, ...over });
  g.enemies.push(e);
  return [g, e];
};

describe("wind shell", () => {
  test("turns away a plain lunge from every side", () => {
    for (const dx of [40, -40]) {
      const [g, e] = face("gust", dx, { y: ROOF_Y - 12 });
      run(g, 0.2, { x: Math.sign(dx), dashPressed: true });
      expect([count(g, "clank"), e.hp, e.shell]).toEqual([1, 2, true]);
    }
  });
  test("breaks to a lunge loaded by a perfect block", () => {
    const [g, e] = face("gust", 40, { y: ROOF_Y - 12 });
    Object.assign(g.player, { charge: 1, chargeS: 5 });
    run(g, 0.2, { x: 1, dashPressed: true });
    expect([count(g, "shatter"), e.shell, g.player.charge]).toEqual([1, false, 0]);
  });
  test("drops by itself after three shots, so patience also works", () => {
    const [g, e] = face("gust", 120, { y: ROOF_Y - 90, coolS: 0 });
    g.assist.invincible = true;
    let open = false;
    for (let i = 0; i < 16 / DT && !open; i++) {
      g.step(NO_INPUT, DT);
      open = !e.shell;
    }
    expect(open).toBe(true);
  });
});

test("the wave about wind shells has them stop for air after every shot", () => {
  const shots = (wave: number): number => {
    const g = quiet();
    g.startRun(saved(wave));
    return g.shotsPerBreath;
  };
  expect([shots(1), shots(6), shots(8)]).toEqual([2, 1, 3]);
});

test("a hit never cuts short the opening an enemy already had", () => {
  const [g, e] = face("gust", 40, { shell: false, state: "stunned", span: 2.2 });
  g.strike(e, 1, 0);
  expect([e.hp, e.span]).toEqual([1, 2.2]);
  // Out of its last moments a hit still earns the usual flinch.
  const [h, late] = face("gust", 40, { shell: false, state: "stunned", span: 2.2, age: 2.1 });
  h.strike(late, 1, 0);
  expect(late.span).toBe(0.7);
});

describe("the open crown", () => {
  const drop = (move: "hail" | "bolts"): Enemy => {
    const [g, e] = face("boss", 0, { y: ROOF_Y - 60, shell: true, phase: 1, hp: 40, state: "windup", move, span: 9 });
    Object.assign(e, { x: 235, px: 235 });
    Object.assign(g.player, { x: 235, y: e.y - 40, grounded: false });
    run(g, 0.2, { y: 1, dashPressed: true });
    return e;
  };
  test("lets a lunge from above through while it breathes in", () => expect(drop("hail").shell).toBe(false));
  test("is shut at any other time", () => expect(drop("bolts").shell).toBe(true));
});

test("a lunge into something big bounces off instead of carrying through", () => {
  const [g, e] = face("kettle", 60, { state: "stunned", span: 9 });
  const from = g.player.x;
  run(g, 0.12, { x: 1, dashPressed: true });
  run(g, 0.3);
  expect(count(g, "hit")).toBe(1);
  expect(g.player.x).toBeLessThan(e.x);
  expect(g.player.x).toBeGreaterThan(from - 30);
});

test("practice hail does no harm", () => {
  const g = quiet();
  g.on.firstMiss = false;
  run(g, 14);
  expect(count(g, "shoot")).toBeGreaterThan(0);
  expect([g.player.hearts, g.mode]).toEqual([T.startHearts, "title"]);
});

describe("live roof", () => {
  const flood = (air: boolean, dash: boolean): number => {
    const g = ring();
    g.warnFlood();
    run(g, T.floodWarnS - 0.05);
    if (air) Object.assign(g.player, { y: 192, x: 320, grounded: true });
    run(g, 0.3, { dashPressed: dash });
    return count(g, "hurt");
  };
  test("hurts anyone standing on it", () => expect(flood(false, false)).toBe(1));
  test("is not escaped by lunging along it", () => expect(flood(false, true)).toBe(1));
  test("spares anyone on a ledge", () => expect(flood(true, false)).toBe(0));
});

describe("the Kettle", () => {
  test("turns away lunges from in front and above, but not from behind", () => {
    const clanks = (dx: number, above: boolean): number[] => {
      const [g, e] = face("kettle", dx, { face: -1 });
      if (above) Object.assign(g.player, { x: e.x, y: e.y - 60, grounded: false });
      run(g, 0.25, { x: above ? 0 : Math.sign(dx), y: above ? 1 : 0, dashPressed: true });
      return [count(g, "clank"), count(g, "hit")];
    };
    expect(clanks(60, false)).toEqual([1, 0]);
    expect(clanks(60, true)).toEqual([1, 0]);
    expect(clanks(-60, false)).toEqual([0, 1]);
  });
  test("leaves nowhere to stand still under its leap, even at a roof's edge", () => {
    const leapAt = (x: number, c: Partial<Controls> = {}): number => {
      const [g, e] = face("kettle", 0, { state: "windup", move: "leap", span: 0.1 });
      Object.assign(g.player, { x, y: ROOF_Y });
      for (let i = 0; i < 3 / DT && !count(g, "slam"); i++) g.step(NO_INPUT, DT);
      expect(e.state).toBe("stunned");
      run(g, 0.5, c);
      return count(g, "hurt");
    };
    const { x: left, w } = quiet().arena.roofs[0]!;
    // The leap carries the Kettle up to 34 px from the edge, so this covers the cat beside it and under it.
    for (let inset = -3; inset <= 40; inset++) expect([inset, leapAt(left + inset), leapAt(left + w - inset)]).toEqual([inset, 1, 1]);
  });
});

test("the Thunderhead's slam leaves no gap between its body and the shock wave", () => {
  const slamBeside = (dx: number): number => {
    const [g, e] = face("boss", 0, { grounded: false, state: "strike", move: "slam", y: 134 });
    g.player.x = e.x + dx;
    run(g, 1);
    expect(count(g, "slam")).toBe(1);
    return count(g, "hurt");
  };
  for (let dx = 0; dx <= 60; dx += 2) expect([dx, slamBeside(dx), slamBeside(-dx)]).toEqual([dx, 1, 1]);
});

test("a lightning cloud comes within reach before it strikes", () => {
  const [g, e] = face("zap", 60, { grounded: false, coolS: 0, age: 9 });
  e.y = 100;
  for (let i = 0; i < 5 / DT && e.state === "roam"; i++) g.step(NO_INPUT, DT);
  expect(e.state).toBe("windup");
  expect(e.y).toBeGreaterThan(160);
});

test("a big enemy never throws the cat off the roof", () => {
  for (const x of [360, 390, 430, 480, 527, 560])
    for (const side of [-12, 12]) {
      const [g, e] = face("kettle", 60, { state: "stunned", span: 9, hp: 30, taken: 8 });
      e.x = x;
      Object.assign(g.player, { x: x + side, y: e.y - 44, vx: 0, vy: 0, grounded: false });
      g.strike(e, -Math.sign(side), 0);
      expect(count(g, "buffet")).toBe(1);
      run(g, 1.2);
      expect(count(g, "hurt")).toBe(0);
      expect(g.player.y).toBeGreaterThan(200);
      expect(g.player.y).toBeLessThan(300);
    }
});

test("the first fall in a wave is free, the next one is not", () => {
  const g = ring();
  const hearts = g.player.hearts;
  for (const lost of [0, 1]) {
    Object.assign(g.player, { y: 420, mercyS: 0, grounded: false });
    run(g, 3);
    expect(g.player.hearts).toBe(hearts - lost);
  }
});

test("holding on towards the gap after a fall does not drop the cat straight back in", () => {
  const g = quiet();
  g.startRun(saved(4, { charms: ["puddleJump", "conductor"] }));
  Object.assign(g.player, { x: 367, y: ROOF_Y, grounded: true });
  run(g, 0.05);
  let landed = false;
  for (let i = 0; i < 4 / DT && !(landed && g.player.liftS <= 0); i++) {
    g.step({ ...NO_INPUT, x: -1 }, DT);
    if (g.player.liftS > 0) landed = true;
  }
  for (let i = 0; i < 1 / DT && !g.player.grounded; i++) g.step({ ...NO_INPUT, x: -1 }, DT);
  expect(g.player.grounded).toBe(true);
});

test("a lost umbrella turns away a lunge from above, but not from the side or below", () => {
  const lunge = (at: { x: number; y: number }, dir: { x: number; y: number }): number[] => {
    const [g, e] = face("kasa", 60, { state: "strike", grounded: false });
    e.y = ROOF_Y - 50;
    Object.assign(g.player, { x: e.x + at.x, y: e.y + at.y, grounded: false });
    run(g, 0.2, { ...dir, dashPressed: true });
    return [count(g, "clank"), count(g, "hit")];
  };
  expect(lunge({ x: 0, y: -45 }, { x: 0, y: 1 })).toEqual([1, 0]);
  expect(lunge({ x: -40, y: 0 }, { x: 1, y: 0 })).toEqual([0, 1]);
  expect(lunge({ x: 0, y: 40 }, { x: 0, y: -1 })).toEqual([0, 1]);
});

test("a lunge out of a glide goes further", () => {
  const reach = (gliding: boolean): number => {
    const g = ring();
    Object.assign(g.player, { y: 170, vy: 40, grounded: false, gliding, glideS: gliding ? 0.2 : 0 });
    const from = g.player.x;
    run(g, 0.3, { x: 1, dashPressed: true });
    return g.player.x - from;
  };
  expect(reach(true)).toBeGreaterThan(reach(false) + 15);
});

test("the Kite charm lifts a glide once before landing", () => {
  const g = ring();
  g.charms.add("kite");
  Object.assign(g.player, { y: 200, vy: 70, grounded: false, kites: 1 });
  run(g, 0.05, { jump: true });
  expect(g.player.vy).toBeLessThan(-100);
  expect(g.player.kites).toBe(0);
});

test("a crosswind lifts a glider, and lets go when it drops", () => {
  const g = ring();
  Object.assign(g.player, { y: 200, vy: 70, grounded: false });
  g.wind = { dir: 1, ageS: T.windWarnS + 0.01 };
  run(g, 0.8, { jump: true });
  expect(g.player.vy).toBeLessThan(0);
  g.wind = null;
  run(g, 0.5, { jump: true });
  expect(g.player.vy).toBeGreaterThan(0);
  // The umbrella stays open throughout.
  expect(count(g, "glide")).toBe(1);
});

test("a glider rides the Kettle's steam, and anyone else is scalded", () => {
  for (const jump of [true, false]) {
    const [g, e] = face("kettle", 60, { state: "strike", move: "steam" });
    Object.assign(g.player, { x: e.x, y: e.y - 80, vy: 70, grounded: false });
    run(g, 0.2, { jump });
    expect([count(g, "ride"), count(g, "hurt")]).toEqual(jump ? [1, 0] : [0, 1]);
  }
});

test("bouncing on the Kettle's lid does not escape its steam", () => {
  const [g, e] = face("kettle", 60, { state: "strike", move: "steam" });
  Object.assign(g.player, { x: e.x, y: e.y - 60, vy: -290, grounded: false });
  run(g, 0.1);
  expect(count(g, "hurt")).toBe(1);
});

describe("losing to a boss", () => {
  const lose = (storm: "normal" | "typhoon", wave = 11): Enemy => {
    const g = quiet();
    g.startRun(saved(wave, { storm }));
    for (let i = 0; i < 6 / DT && g.big?.state !== "roam"; i++) g.step(NO_INPUT, DT);
    Object.assign(g.big!, { phase: 1, hp: 30 });
    g.player.hearts = 1;
    g.player.y = 500;
    g.fallen = true;
    run(g, 6);
    return g.big!;
  };
  test("comes back at the phase it had reached", () => expect(lose("normal").phase).toBe(1));
  test("goes back one phase in a typhoon", () => expect(lose("typhoon").phase).toBe(0));
  test("keeps the Kettle's phase in a typhoon", () => expect(lose("typhoon", 7).phase).toBe(1));
});

test("a daily storm is the same for everyone, and changes with the day", () => {
  const deal = (day: number, seed: number): string => {
    const g = new Game({ random: seeded(seed), day, assist: { extraHearts: 0, invincible: true } });
    g.startRun({ storm: "today" });
    const seen: string[] = [...g.weather];
    const play = bot();
    for (let i = 0; i < 25 / DT; i++) {
      g.step(play(g), DT);
      for (const e of g.events) if (e.t === "spawn") seen.push(e.kind);
      g.events.length = 0;
    }
    return seen.join(" ");
  };
  expect(deal(20261225, 1)).toBe(deal(20261225, 2));
  expect(deal(20261225, 1)).not.toBe(deal(20261226, 1));
});

test("flyers never leave the sky the cat can reach", () => {
  for (const kind of ["puff", "gust", "zap", "swift"] as const) {
    const [g, e] = face(kind, 0, { x: 60, y: 175, coolS: 0 });
    g.assist.invincible = true;
    for (let i = 0; i < 20 / DT; i++) {
      // Shoved towards the edge again and again.
      if (i % 60 === 0) e.vx = -260;
      g.step(NO_INPUT, DT);
      if (e.state !== "arriving") expect(e.x).toBeGreaterThanOrEqual(34);
    }
  }
});

test("lightning reaches a lunging cat", () => {
  const g = ring();
  g.warnBolt(g.player.x + 20, 0.05);
  run(g, 0.2, { x: 1, dashPressed: true });
  expect(count(g, "hurt")).toBe(1);
});

describe("lightning hurts as far down as it lands", () => {
  /** A cat in the air at x, y on this wave's roof, with a bolt coming down at boltX. */
  const struck = (wave: number, boltX: number, x: number, y: number): number => {
    const g = quiet();
    g.startRun(saved(wave));
    Object.assign(g.player, { x, y, grounded: false });
    g.warnBolt(boltX, DT);
    run(g, DT);
    return count(g, "hurt");
  };
  test("all the way down over the alley", () => expect(struck(5, 313, 313, 318)).toBe(1));
  test("not below the roof it struck, for a cat that has slipped off beside it", () => {
    expect([struck(5, 34, 24, 325), struck(8, 28, 18, 325), struck(8, 135, 147, 290)]).toEqual([0, 0, 0]);
  });
  test("a cat level with the roof it struck is still hit", () => expect([struck(5, 34, 24, ROOF_Y), struck(8, 146, 146, ROOF_Y)]).toEqual([1, 1]));
});

test("the alley has a plank over it in a typhoon only", () => {
  const over = (storm: "normal" | "typhoon" | "today"): number => {
    const g = quiet();
    g.startRun(saved(6, { storm, day: storm === "today" ? 20261225 : 0 }));
    return g.arena.ledges.filter((l) => l.x > 262 && l.x < 350).length;
  };
  expect([over("normal"), over("today"), over("typhoon")]).toEqual([0, 0, 1]);
});

test("a frail plank gives way, then returns", () => {
  const g = quiet();
  g.startRun(saved(5, { storm: "typhoon" }));
  g.enemies = [newEnemy(9, "puff", 600, 100, 0.5)];
  Object.assign(g.player, { x: 130, y: 238, grounded: true });
  run(g, T.plankHoldsS + 0.1);
  expect(g.player.grounded).toBe(false);
  g.player.x = 200;
  run(g, T.plankGoneS + 0.1);
  expect(g.arena.ledges.some((l) => l.frail)).toBe(true);
});

test("walkers go up onto a ledge once the cat has stayed overhead, and not before", () => {
  for (const kind of ["drip", "crab"] as const) {
    const [g, e] = face(kind, 0, { x: 160 });
    const hover = (seconds: number): void => {
      for (let i = 0; i < seconds / DT; i++) {
        Object.assign(g.player, { x: 160, y: 170, vy: 0, grounded: false });
        g.step(NO_INPUT, DT);
      }
    };
    hover(T.climbAfterS - 0.1);
    expect(e.y).toBe(ROOF_Y);
    // Drips wait at a distance, so this one has to walk back under the awning first.
    hover(2);
    expect([e.y, e.grounded]).toEqual([240, true]);
  }
});

test("a cat that comes down in time keeps walkers on the roof", () => {
  const [g, e] = face("drip", 0, { x: 160 });
  for (let i = 0; i < (T.climbAfterS + 2) / DT; i++) {
    const down = Math.abs(i * DT - T.climbAfterS / 2) < DT;
    Object.assign(g.player, { x: 160, y: down ? ROOF_Y : 170, vy: 0, grounded: false });
    g.step(NO_INPUT, DT);
  }
  expect(e.y).toBe(ROOF_Y);
});

test("a drip above the cat comes down from the clothesline", () => {
  const [g, e] = face("drip", 0, { x: 371, y: 192, coolS: 0 });
  g.player.x = 447;
  g.assist.invincible = true;
  run(g, 5);
  expect(e.y).toBeGreaterThan(200);
});

test("a drip hops the alley to reach the cat", () => {
  for (const [from, to] of [[200, 500], [450, 120]] as const) {
    const g = quiet();
    g.startRun(saved(5));
    g.player.x = to;
    const drip = newEnemy(5, "drip", from, ROOF_Y, 0.5);
    Object.assign(drip, { state: "roam", grounded: true });
    g.enemies = [drip];
    for (let i = 0; i < 12 && Math.sign(drip.x - 313) === Math.sign(from - 313); i++) run(g, 1);
    expect(Math.sign(drip.x - 313)).toBe(Math.sign(to - 313));
  }
});

test("a shared result counts one hit and one perfect block as one", () => {
  const line = (hits: number, parries: number): string | undefined => shareText({ ...saved(0), hits, parries, bestChain: 5 }, "https://x.test").split("\n")[2];
  expect(line(1, 1)).toBe("1 hit, 1 perfect block, longest chain 5");
  expect(line(0, 2)).toBe("0 hits, 2 perfect blocks, longest chain 5");
});

describe("challenge links", () => {
  test("round-trip through the shared text", () => {
    // The link asks for the time as it is written, whichever way that was rounded.
    for (const [timeS, target] of [[251.23, 251.2], [251.28, 251.3], [59.96, 60]] as const) {
      const text = shareText({ ...saved(0), storm: "today", day: 20261224, timeS }, "https://x.test");
      expect(text).toContain(` in ${clock(target)}`);
      expect(parseChallenge(text.slice(text.indexOf("?")), 20261225)).toEqual({ day: 20261224, target });
    }
  });
  test("ignore nonsense and days that have not come yet", () => {
    for (const q of ["", "?day=20261224", "?day=20261340&beat=3000", "?day=20270101&beat=3000", "?day=20261224&beat=1", "?day=x&beat=y"])
      expect(parseChallenge(q, 20261225)).toBeNull();
  });
});

test("a daily streak grows by a day at a time and breaks on a gap", () => {
  const days = addDay(addDay([], 20261230, 300), 20261231, 280);
  expect(streakOf(days)).toBe(2);
  expect(streakOf(addDay(days, 20270101, 250))).toBe(3);
  expect(streakOf(addDay(days, 20270102, 250))).toBe(1);
  expect(addDay(days, 20261229, 200)).toEqual(days);
  expect(addDay(addDay(days, 20261230, 290), 20261230, 310)[0]).toEqual({ day: 20261230, timeS: 290 });
});

test("a run with damage off is marked, and earns only the finish", () => {
  const g = ring();
  expect(g.assisted).toBe(false);
  g.assist = { extraHearts: 0, invincible: true };
  run(g, 0.1);
  expect(g.assisted).toBe(true);
  const f = { ...saved(0), assisted: true };
  expect(featsFor({ finished: f, bestChain: 99, parries: 99, kettleHits: 0, assisted: true })).toEqual(["finish"]);
});

describe("charms that change the umbrella", () => {
  test("Pinwheel hurts what the open umbrella touches", () => {
    const [g, e] = face("puff", 24, { y: ROOF_Y - 9, state: "stunned", span: 9 });
    g.charms.add("pinwheel");
    run(g, 0.1, { guard: true });
    expect(e.hp).toBe(0);
  });
  test("Pinwheel does not grind through armour from the front, wherever the umbrella points", () => {
    for (const kind of ["crab", "kettle"] as const)
      for (const up of [false, true]) {
        const lost = (dx: number): number => {
          const [g, e] = face(kind, dx, { face: -1, coolS: 9 });
          g.charms.add("pinwheel");
          g.player.face = dx > 0 ? 1 : -1;
          run(g, 0.1, { guard: true, y: up ? -1 : 0 });
          return e.maxHp - e.hp;
        };
        expect([lost(20), lost(-20)]).toEqual([0, 1]);
      }
  });
  test("Wind blade reaches past the lunge", () => {
    const reach = (blade: boolean): number => {
      const [g, e] = face("puff", 165, { y: ROOF_Y - 9, state: "stunned", span: 9 });
      if (blade) g.charms.add("windBlade");
      run(g, 0.4, { x: 1, dashPressed: true });
      return e.hp;
    };
    expect([reach(false), reach(true)]).toEqual([1, 0]);
  });
});

test("a fall that just misses the far roof scrambles up", () => {
  const g = quiet();
  g.startRun(saved(5));
  g.enemies = [newEnemy(9, "puff", 600, 100, 0.5)];
  Object.assign(g.player, { x: 338, y: ROOF_Y + 5, vy: 60, vx: 138, grounded: false });
  run(g, 0.2, { x: 1 });
  expect(g.player.y).toBe(ROOF_Y);
});

describe("stored data", () => {
  test("damaged settings fall back field by field", () => {
    const s = parseSettings({ music: "loud", sound: 9, keys: { jump: [3] }, feel: { coyote: false } });
    expect([s.music, s.sound, s.keys.jump[0], s.feel.coyote, s.feel.hang]).toEqual([0.7, 1, "Space", false, true]);
  });
  test("every feel switch starts on, even where the old F key had stored them all off", () => {
    for (const raw of [null, {}, { switches: allSwitches(false) }]) expect(parseSettings(raw).feel).toEqual(allSwitches(true));
    expect(parseSettings({ feel: allSwitches(false) }).feel).toEqual(allSwitches(false));
  });
  test("an impossible run is ignored", () => {
    expect(parseRun({ wave: 99 })).toBeNull();
    expect(parseRun({ wave: 2, charms: ["nope", "conductor"] })?.charms).toEqual(["conductor"]);
  });
  test("a run saved before storms were dealt still loads", () => {
    const { seed, front, bargains, ...old } = saved(5);
    expect(parseRun(old)).toEqual({ ...old, charms: expect.arrayContaining(old.charms), seed: 0, front: null, bargains: 0, hearts: 0, droplets: 0 });
  });
  test("a run's seed and bargains survive being stored, and nonsense does not", () => {
    const run = saved(5, { seed: SEED_LIMIT - 1, front: WEATHER_IDS[0]!, bargains: 1 });
    expect(parseRun(JSON.parse(JSON.stringify(run)))).toMatchObject({ seed: SEED_LIMIT - 1, front: WEATHER_IDS[0]!, bargains: 1 });
    expect(parseRun({ wave: 5, seed: "x", front: "fog", bargains: 9 })).toMatchObject({ seed: 0, front: null, bargains: 2 });
  });
});

describe("a full run", () => {
  for (const [seed, feel] of [[1, true], [2, true], [3, true], [4, false]] as const)
    test(`the bot clears every wave (seed ${seed}, feel ${feel ? "on" : "off"})`, () => {
      const g = new Game({ random: seeded(seed), switches: allSwitches(feel), assist: { extraHearts: 0, invincible: true } });
      g.startRun(null);
      const play = bot();
      const limit = 900 / DT;
      let steps = 0;
      while (g.mode !== "win" && steps++ < limit) {
        g.step(play(g), DT);
        g.events.length = 0;
        expect(Number.isFinite(g.player.x + g.player.y + g.camX)).toBe(true);
      }
      expect(`${g.mode} at wave ${g.waveIndex + 1}`).toBe(`win at wave ${WAVES.length}`);
      expect(g.charms.size).toBe(WAVES.filter((w) => w.charm).length);
      expect(CHARM_IDS.length).toBeGreaterThan(g.charms.size);
    });
});

describe("what is marked in yellow is where it hurts", () => {
  /** One enemy near the end of its wind-up, on the roofs of this wave. */
  const about = (wave: number, kind: EnemyKind, x: number, y: number, o: Partial<Enemy>): [Game, Enemy] => {
    const g = quiet();
    g.assist.invincible = true;
    g.startRun(saved(wave));
    const e = Object.assign(newEnemy(99, kind, x, y, 0.5), { state: "windup", age: 0.5, span: 0.51 }, o);
    Object.assign(g, { mode: "wave", enemies: [e], arrivals: [] });
    return [g, e];
  };
  const until = (g: Game, e: Enemy): void => {
    for (let i = 0; i < 600 && e.state !== "stunned"; i++) run(g, DT);
    expect(e.state).toBe("stunned");
  };

  test.each([
    ["into the roof and along it", 330, ROOF_Y - 8],
    ["past a cat on the washing line", 320, 184],
  ])("a dive goes where its line does, %s", (_, aimX, aimY) => {
    const [g, e] = about(2, "swift", 200, 150, { aimX, aimY });
    run(g, DT);
    const line = { x: e.x, y: e.y, vx: 0, vy: 0, age: 0, aimX, aimY };
    startDive(line);
    do line.age += DT;
    while (!stepDive(g, line, DT));
    until(g, e);
    expect([e.x, e.y]).toEqual([line.x, line.y]);
    // Well beyond the cat it was aimed at.
    expect(e.x - aimX).toBeGreaterThan(50);
  });

  test.each([[90, 1], [150, 1], [580, -1]] as const)("the Kettle's charge from %i stops where its strip ends", (x, face) => {
    const [g, e] = about(6, "kettle", x, ROOF_Y, { move: "charge", face, grounded: true });
    g.player.x = x + face * 60;
    const end = x + face * chargeLeft(g.arena, e);
    until(g, e);
    expect(Math.abs(e.x - end)).toBeLessThan(4);
  });

  test.each([[152, ROOF_Y - 26], [175, ROOF_Y], [488, ROOF_Y - 26]])("a slam at %i lands on the roof it is marked on", (x, floor) => {
    const [g, e] = about(11, "boss", x, 134, { move: "slam" });
    expect(slamFloor(g.arena, e, WORLD_H)).toBe(floor);
    until(g, e);
    expect(g.events.find((q) => q.t === "slam")).toMatchObject({ x, y: floor });
  });
});

describe("a lunge spent in the air", () => {
  /** Lunges sideways at a cloud this far off, from the air or from the roof. */
  const lunge = (airborne: boolean, gapPx: number): Game => {
    const g = quiet();
    g.assist.invincible = true;
    if (airborne) Object.assign(g.player, { y: ROOF_Y - 60, grounded: false });
    const e = newEnemy(9, "puff", g.player.x + gapPx, g.player.y - 9, 0.5);
    Object.assign(e, { state: "stunned", span: 9 });
    g.enemies = [e];
    run(g, 0.1, { x: 1, dashPressed: true });
    expect(count(g, "kill")).toBe(1);
    return g;
  };
  // At close range it is spent and given back between two drawn frames, so the count of lunges never seems to change.
  test.each([16, 24, 34, 46])("is counted as earned back by a hit from %i px away", (gapPx) => expect(lunge(true, gapPx).player.earned).toBe(1));
  test("is not earned by a hit from the roof, which spends nothing, nor by landing", () => {
    expect(lunge(false, 24).player.earned).toBe(0);
    const g = quiet();
    Object.assign(g.player, { y: ROOF_Y - 60, grounded: false });
    run(g, 1.5, { x: 1, dashPressed: true });
    expect([g.player.grounded, g.player.dashes, g.player.earned]).toEqual([true, 1, 0]);
  });
});

describe("a swoop", () => {
  const strikeAfter = (glideS: number, over: Partial<Enemy> = {}, kind: EnemyKind = "puff"): [Game, Enemy] => {
    const [g, e] = face(kind, 40, { y: 200, hp: 5, maxHp: 5, state: "windup", span: 9, ...over });
    Object.assign(g.player, { y: 209, vy: 46, grounded: false, gliding: true, glideS });
    run(g, 0.05, { x: 1, dashPressed: true });
    return [g, e];
  };
  test("needs the umbrella to have been open a moment", () => {
    expect(strikeAfter(0.05)[1].hp).toBe(4);
    expect(strikeAfter(0.2)[1].hp).toBe(3);
  });
  test("pops the cat up instead of carrying it through", () => {
    const [g, e] = strikeAfter(0.2);
    expect([g.player.dashS, g.player.dashes]).toEqual([0, 1]);
    run(g, T.hitStopHeavyMs / 1000 + 0.05);
    expect(g.player.vy).toBeLessThan(0);
    expect(g.player.x).toBeLessThan(e.x);
  });
  test("is still turned away by a wind shell", () => {
    const [g, e] = strikeAfter(0.2, { shell: true }, "gust");
    expect([count(g, "clank"), e.hp]).toEqual([1, 5]);
  });
  test("does not stack with a loaded lunge", () => {
    const [g, e] = face("puff", 40, { y: 200, hp: 5, maxHp: 5, state: "windup", span: 9 });
    Object.assign(g.player, { y: 209, vy: 46, grounded: false, gliding: true, glideS: 1, charge: 1, chargeS: 5 });
    run(g, 0.05, { x: 1, dashPressed: true });
    expect(e.hp).toBe(3);
  });
});

describe("a swollen enemy", () => {
  const swollen = (kind: EnemyKind, over: Partial<Enemy>): [Game, Enemy] => face(kind, 40, { swollen: true, hp: T.swollenHp, maxHp: T.swollenHp, ...over });
  test("keeps its wind-up through a light hit", () => {
    const [g, e] = swollen("drip", { state: "windup", span: 9 });
    run(g, 0.15, { x: 1, dashPressed: true });
    expect([count(g, "hit"), e.hp, e.state]).toEqual([1, 1, "windup"]);
  });
  test("flinches for a moment when it is caught waiting", () => {
    const [g, e] = swollen("drip", {});
    g.strike(e, 1, 0);
    expect([e.state, e.span, e.coolS]).toEqual(["stunned", T.swollenStunS, 0]);
  });
  test("is ended by one heavy hit", () => {
    const [g, e] = swollen("drip", { state: "windup", span: 9 });
    g.strike(e, 1, 0, { damage: 2 });
    expect(count(g, "kill")).toBe(1);
  });
  test("is ended by one perfect block, not two", () => {
    const [g, e] = swollen("swift", { y: ROOF_Y - 9, state: "strike", vx: -T.swiftSpeedPxS });
    g.player.face = 1;
    run(g, 0.2, { guard: true });
    expect([count(g, "parry"), e.hp]).toEqual([1, 0]);
  });
  test("comes once in a group that has a light enemy, from the fourth wave, never in the first group or a big fight", () => {
    for (let wave = 0; wave < WAVES.length; wave++) {
      const g = quiet();
      g.startRun(saved(wave, { seed: wave }));
      g.hand.forEach((group, i) => {
        const light = group.filter((d) => SHAPES[d.kind].hp === 1);
        expect(group.filter((d) => d.swollen)).toEqual(wave >= T.swollenFromWave && i > 0 ? light.slice(0, 1) : []);
      });
    }
  });
});

describe("a wave that leans on its roof", () => {
  const leaning = WAVES.flatMap((w, i) => (w.leans ? [i] : []));
  const at = (wave: number, storm: RunSave["storm"] = "normal", seed = 3): Game => {
    const g = quiet();
    g.startRun(saved(wave, { storm, seed, day: 20261225 }));
    return g;
  };
  test("comes once on each roof", () => expect(leaning.map((i) => WAVES[i]!.act)).toEqual(["laundry", "towers", "mast"]));
  test("hangs its clouds high after the first group, whatever is dealt, plain in shelled weather, with one walker at most", () => {
    for (let wave = 0; wave < WAVES.length; wave++)
      for (const storm of ["normal", "typhoon"] as const)
        for (let seed = 0; seed < 6; seed++) {
          const g = at(wave, storm, seed);
          const lean = WAVES[wave]!.leans && WAVES[wave]!.act !== "mast";
          g.hand.forEach((group, i) => {
            for (const d of group) expect(d.high).toBe(Boolean(lean) && i > 0 && d.kind === "puff");
            if (!lean || i === 0) return;
            expect(group.some((d) => d.high)).toBe(true);
            // Crowded weather adds one of its own.
            expect(group.filter((d) => !SHAPES[d.kind].flies).length).toBeLessThanOrEqual(storm === "typhoon" ? 2 : 1);
          });
        }
  });

  /** One high cloud over this wave's roof, holding still. */
  const under = (wave: number): [Game, Enemy] => {
    const g = at(wave);
    const { high } = g.arena;
    g.hand = [];
    const e = Object.assign(newEnemy(5, "puff", high!.xs[0], high!.y, 0.5), { state: "stunned", span: 99, highS: 99 });
    g.enemies = [e];
    g.events = [];
    return [g, e];
  };
  test.each([3, 4])("puts them out of reach of a jump and a plain lunge from the roof (wave index %i)", (wave) => {
    for (let ms = 100; ms < T.swoopHoldS * 1000; ms += 25) {
      const [g, e] = under(wave);
      Object.assign(g.player, { x: e.x, y: ROOF_Y, grounded: true });
      g.arena.ledges = [];
      const n = Math.round(ms / 1000 / DT);
      for (let i = 0; i < n + 60; i++) g.step({ ...NO_INPUT, y: -1, jump: i < n, jumpPressed: i === 0, dashPressed: i === n }, DT);
      expect([count(g, "dash"), count(g, "hit") + count(g, "kill")]).toEqual([1, 0]);
    }
  });
  test("and within reach of a jump off the awning", () => {
    const [g, e] = under(3);
    Object.assign(g.player, { x: 200, y: 240, grounded: true });
    for (let i = 0; i < 90 && !count(g, "kill"); i++) {
      const p = g.player;
      g.step({ ...NO_INPUT, x: 1, y: i > 50 ? -1 : 0, jump: true, jumpPressed: i === 0, dashPressed: i > 50 && p.dashes > 0 && i % 10 === 0 }, DT);
    }
    expect([count(g, "kill"), e.hp <= 0]).toEqual([1, true]);
  });
  test("and of a swoop out of the draught", () => {
    const [g] = under(4);
    Object.assign(g.player, { x: 292, y: 300, vy: 0, grounded: false });
    run(g, 1.4, { jump: true });
    run(g, 0.2, { jump: true, x: -1, dashPressed: true });
    expect([g.player.swoop, count(g, "kill")]).toEqual([true, 1]);
  });
  test("lets every crosswind that is announced blow, however high the clouds hang or gather", () => {
    const [g, e] = under(4);
    g.weather = ["wind"];
    e.highS = 99;
    for (let i = 0; i < 20 / DT && !g.wind; i++) g.step(NO_INPUT, DT);
    expect(count(g, "wind")).toBe(1);
    g.arrivals = [{ kind: "puff", seed: 0.5, swollen: false, high: true, x: 200, y: 122, inS: T.windWarnS / 2 }];
    let most = 0;
    for (let i = 0; i < 20 / DT && g.wind; i++) {
      g.step(NO_INPUT, DT);
      most = Math.max(most, Math.abs(g.windPush));
    }
    expect(most).toBe(T.windPxS);
  });
  test("gathers them beside the alley, so that a cat that misses one from below comes down on a roof", () => {
    const { roofs, high } = ARENAS.towers;
    const LUNGE_PX = T.dashS * T.dashSpeedPxS;
    for (const x of high!.xs) for (const off of [-LUNGE_PX, LUNGE_PX]) expect(roofs.some((b) => x + off > b.x && x + off < b.x + b.w)).toBe(true);
  });
  test("lets them come down to the usual height after a while", () => {
    const [g, e] = under(3);
    Object.assign(e, { state: "roam", highS: T.highHangS, coolS: 99 });
    run(g, T.highHangS - 0.1);
    expect(e.y).toBeLessThan(135);
    run(g, 3);
    expect(e.y).toBeGreaterThan(160);
  });
  test.each([400, 480, 620])("never shows the yellow of a cloud that came high behind the hearts or the clock, in a view %i px wide", (viewW) => {
    /** The room the hearts, the charms and the clock take up, down from the top of the view and in from either side. */
    const hud = { bottomY: WORLD_H - 270 + 50, widePx: 74 };
    let late = 0;
    for (const wave of [3, 4])
      for (const storm of ["normal", "typhoon"] as const)
        for (let seed = 1; seed <= 6; seed++) {
          const g = quiet();
          g.viewW = viewW;
          g.assist.invincible = true;
          g.startRun(saved(wave, { seed, storm }));
          const play = bot();
          const cameHigh = new Set<number>();
          for (let i = 0; i < 40 / DT && g.mode === "wave"; i++) {
            g.step(play(g), DT);
            g.events = [];
            for (const e of g.enemies) {
              if (e.highS > 0) cameHigh.add(e.id);
              if (!cameHigh.has(e.id) || e.state !== "windup") continue;
              if (e.highS <= 0) late++;
              const { plain, swollen } = YELLOW_REACH.puff!;
              const [side, up] = (e.swollen && swollen) || plain;
              if (e.y - up >= hud.bottomY) continue;
              expect(e.x - side - g.camX).toBeGreaterThan(hud.widePx);
              expect(g.camX + viewW - e.x - side).toBeGreaterThan(hud.widePx);
            }
          }
        }
    // Also once their time up high is over, while they are still on their way down.
    expect(late).toBeGreaterThan(0);
  });
  test("a cloud below the clock stays below it when another pushes from underneath", () => {
    const [g, e] = under(4);
    const other = Object.assign(newEnemy(6, "puff", 384, T.hudReachesYPx + 12, 0.5), { state: "stunned", span: 99 });
    Object.assign(e, { x: 382, y: T.hudReachesYPx + 4, state: "windup", highS: 0 });
    Object.assign(g, { viewW: 400, camX: 20, camPx: 20, enemies: [e, other] });
    Object.assign(g.player, { x: 200, y: ROOF_Y, grounded: true });
    for (let i = 0; i < 0.6 / DT; i++) {
      const was = e.x;
      g.camX = 20;
      g.step(NO_INPUT, DT);
      expect(e.y).toBeGreaterThanOrEqual(T.hudReachesYPx);
      expect(Math.abs(e.x - was)).toBeLessThan(2);
    }
    expect(e.y).toBe(T.hudReachesYPx);
  });
  test("one behind the clock waits in its place until the view has moved on", () => {
    const [g, e] = under(4);
    Object.assign(e, { x: 382, homeX: 382, state: "roam", coolS: 0, seenS: 1 });
    Object.assign(g, { viewW: 400, camX: 20, camPx: 20 });
    // At the first roof's middle, which keeps the view where it is.
    Object.assign(g.player, { x: 200, y: ROOF_Y, grounded: true });
    for (let i = 0; i < 1.5 / DT; i++) {
      g.camX = 20;
      g.step(NO_INPUT, DT);
      expect([e.state, Math.abs(e.x - 382) < 5]).toEqual(["roam", true]);
    }
    g.camX = 150;
    g.step(NO_INPUT, DT);
    expect(e.state).toBe("windup");
  });
  test("charges the rod once a shelled cloud has come down on the last roof, and before it can fire", () => {
    const g = at(8);
    g.assist.invincible = true;
    g.hand = g.hand.slice(1, 2);
    expect(kinds(g).flat()).toContain("gust");
    // Well away, so no cloud's lightning charges it instead.
    g.player.x = 180;
    let glow = -1;
    let arrived = -1;
    for (let i = 0; i < 5 / DT && (glow < 0 || arrived < 0); i++) {
      g.step(NO_INPUT, DT);
      if (glow < 0 && g.rodS > 0) glow = i * DT;
      if (arrived < 0 && g.enemies.some((e) => e.kind === "gust" && e.state !== "arriving")) arrived = i * DT;
    }
    expect(arrived).toBeGreaterThan(0);
    expect(Math.abs(glow - arrived)).toBeLessThan(0.2);
    expect(g.shots.length).toBe(0);
  });
});

describe("lightning leaves a way out", () => {
  /** A lightning cloud about to strike at a cat standing here on the second roof, and where the column lands. */
  const strikeAt = (over: Partial<Game["player"]>): number[] => {
    const g = quiet();
    g.startRun(saved(5));
    g.hand = [];
    Object.assign(g.player, { y: ROOF_Y, vx: 0, grounded: true, ...over });
    g.enemies = [Object.assign(newEnemy(5, "zap", 200, 190, 0.5), { state: "roam", coolS: 0, seenS: 1 })];
    g.step(NO_INPUT, DT);
    return g.bolts.map((b) => b.x);
  };
  test("close to a gap it lands towards the gap, and further in right on the cat", () => {
    expect(strikeAt({ x: 150 })[0]).toBeCloseTo(150, 0);
    expect(strikeAt({ x: 240 })[0]).toBeCloseTo(240 + T.zapLeansPx, 0);
    expect(strikeAt({ x: 390 })[0]).toBeCloseTo(390 - T.zapLeansPx, 0);
  });
  test("a cat over the alley is not aimed at", () => expect(strikeAt({ x: 313, y: 200, grounded: false })).toEqual([]));
  test.each([27, 36, 60, 150, 240, 268, 278, 347, 356, 390, 600])("but a cat that only stands there is hit, at %i", (x) => {
    const g = quiet();
    g.startRun(saved(5));
    g.assist.invincible = true;
    g.hand = [];
    Object.assign(g.player, { x, y: ROOF_Y, grounded: true });
    g.enemies = [Object.assign(newEnemy(5, "zap", 200, 190, 0.5), { state: "roam", coolS: 0, seenS: 1 })];
    run(g, T.zapWindUpS + 0.1);
    expect(g.events.flatMap((e) => (e.t === "hurt" ? [e.cause] : []))).toEqual(["lightning"]);
  });
  test("two clouds that come together both get to strike", () => {
    const g = quiet();
    g.startRun(saved(5));
    g.hand = [];
    g.enemies = [180, 240].map((x, i) => Object.assign(newEnemy(5 + i, "zap", x, 190, 0.3 + i * 0.4), { state: "roam", coolS: 0, seenS: 1 }));
    g.step(NO_INPUT, DT);
    expect(g.enemies.map((e) => e.state)).toEqual(["windup", "windup"]);
  });
  test("the storm's own strike on the rod waits for other lightning", () => {
    const g = quiet();
    g.startRun(saved(9));
    g.stillAirS = 99;
    g.warnBolt(100, 1);
    run(g, T.rodFirstS + 1);
    expect(g.bolts.map((b) => b.x)).toEqual([100]);
    g.bolts = [];
    run(g, 2 * DT);
    expect(g.bolts.map((b) => b.x)).toEqual([320]);
  });
  test("crowded weather adds nobody to a group that brings it", () => {
    for (let seed = 0; seed < 6; seed++) {
      const g = quiet();
      g.startRun(saved(5, { storm: "typhoon", seed }));
      g.hand.forEach((group, i) => expect([WAVES[5]!.groups[i]!.length, WAVES[5]!.second![i]?.length]).toContain(group.length));
    }
  });

  /** The Thunderhead about to make this move, with the cat to its right. */
  const storm = (move: Enemy["move"]): [Game, Enemy] => {
    const g = quiet();
    g.startRun(saved(11, { storm: "typhoon" }));
    g.hand = [];
    const e = Object.assign(newEnemy(5, "boss", 280, 160, 0.5), { state: "roam", coolS: 0, script: [move] });
    g.enemies = [e];
    Object.assign(g.player, { x: 330, vx: 0 });
    return [g, e];
  };
  test("the extra bolt that comes with the Thunderhead's hail lands beyond the cat, never on it", () => {
    const [g] = storm("hail");
    g.step(NO_INPUT, DT);
    expect(g.bolts.map((b) => b.x)).toEqual([330 + T.bossExtraBoltPx]);
  });
  test("the Thunderhead makes no new move while its lightning is still coming down", () => {
    const [g, e] = storm("bolts");
    g.warnBolt(100, 0.5);
    run(g, 0.45);
    expect(e.state).toBe("roam");
    run(g, 0.1);
    expect([e.state, e.move]).toEqual(["windup", "bolts"]);
  });
});

describe("the lightning rod", () => {
  const mast = (): Game => {
    const g = quiet();
    g.startRun(saved(8));
    g.assist.invincible = true;
    g.hand = [];
    g.enemies = [newEnemy(9, "puff", 600, 100, 0.5)];
    Object.assign(g.enemies[0]!, { state: "stunned", span: 99 });
    g.events = [];
    return g;
  };
  const ROD_X = 320;
  test("is charged by lightning close by, and a lunge takes the charge", () => {
    const g = mast();
    g.player.x = ROD_X - 60;
    g.warnBolt(ROD_X + T.rodReachPx - 2, 0.05);
    run(g, 0.1);
    expect(g.rodS).toBeGreaterThan(T.rodHoldS - 0.1);
    // Walking through is not enough.
    run(g, 0.5, { x: 1 });
    expect(g.player.charge).toBe(0);
    run(g, 0.2, { x: -1, dashPressed: true });
    expect([g.player.charge, g.rodS]).toEqual([1, 0]);
    expect(g.events.filter((e) => e.t === "rod").map((e) => e.taken)).toEqual([false, true]);
  });
  /** The cat lunges through the glowing rod, with these enemies about. */
  const clap = (g: Game, enemies: Enemy[]): void => {
    g.enemies = enemies;
    g.rodS = 4;
    Object.assign(g.player, { x: ROD_X - 30, y: ROOF_Y, grounded: true });
    run(g, 0.1, { x: 1, dashPressed: true });
    expect(g.events.some((e) => e.t === "rod" && e.taken)).toBe(true);
  };
  const about = (kind: EnemyKind, x: number, over: Partial<Enemy> = {}): Enemy =>
    Object.assign(newEnemy(20 + x, kind, x, SHAPES[kind].flies ? 178 : ROOF_Y, 0.5), { state: "windup", span: 9, grounded: true }, over);
  test("breaks every wind shell and stops every light enemy as its charge is taken", () => {
    const g = mast();
    const all = [about("gust", 180), about("gust", 460), about("drip", 220, { swollen: true, hp: 2 }), about("crab", 440)];
    clap(g, all);
    expect(all.map((e) => [e.shell, e.state, e.span, e.hp === (e.swollen ? 2 : SHAPES[e.kind].hp)])).toEqual(all.map(() => [false, "stunned", T.rodStunS, true]));
    expect([count(g, "shatter"), count(g, "arc")]).toEqual([2, 4]);
  });
  test("leaves alone who is still on the way in, and an opening that is longer already", () => {
    const g = mast();
    const [late, open] = [about("gust", 180, { state: "arriving", y: 100 }), about("crab", 440, { state: "stunned", span: 5 })];
    clap(g, [late, open]);
    expect([late.shell, late.state]).toEqual([true, "arriving"]);
    expect(open.span).toBeGreaterThan(4.8);
  });
  test("does not break the Thunderhead's shell by itself", () => {
    const g = mast();
    const boss = about("boss", 460, { shell: true });
    clap(g, [boss]);
    expect([boss.shell, boss.state, g.player.charge]).toEqual([true, "windup", 1]);
  });
  test("is not charged by lightning further off", () => {
    const g = mast();
    g.warnBolt(ROD_X + T.rodReachPx + 2, 0.05);
    run(g, 0.1);
    expect(g.rodS).toBe(0);
  });
  test("is struck by the storm itself, but not in a big fight", () => {
    const g = mast();
    run(g, T.rodFirstS + T.rodWarnS - 0.1);
    expect(count(g, "rod")).toBe(0);
    run(g, 0.2);
    expect(count(g, "rod")).toBe(1);
    const boss = quiet();
    boss.startRun(saved(11));
    boss.stillAirS = 99;
    run(boss, T.rodFirstS + T.rodWarnS + 0.5);
    expect(boss.bolts.length + count(boss, "rod")).toBe(0);
  });
});

describe("the Kettle's steam", () => {
  test("opens its second phase, and says so", () => {
    const [g, e] = face("kettle", 120, { coolS: 0, phase: 1, hp: 17 });
    run(g, 0.05);
    expect([e.state, e.move]).toEqual(["windup", "steam"]);
    expect(g.events.find((o) => o.t === "warn")?.move).toBe("steam");
  });
  test("leaves it winded", () => {
    const [g, e] = face("kettle", 120, { state: "strike", move: "steam" });
    run(g, T.steamS + 0.05);
    expect([e.state, e.span]).toEqual(["stunned", T.kettleSteamWindedS]);
  });
  /** Land on the lid as often as it takes to force a vent. */
  const landOnLid = (g: Game, e: Enemy): void => {
    for (let i = 0; i < T.kettleLidHits; i++) {
      expect(e.state).toBe("roam");
      Object.assign(g.player, { x: e.x, y: e.y - 70, vx: 0, vy: 0, grounded: false, dashCoolS: 0 });
      run(g, 0.2, { y: 1, dashPressed: true });
    }
  };
  const pound = (): [Game, Enemy] => {
    const [g, e] = face("kettle", 120, { coolS: 9 });
    g.assist.invincible = true;
    // Nothing to land on over the lid.
    g.arena.ledges = [];
    landOnLid(g, e);
    expect([e.state, e.move, count(g, "hit")]).toEqual(["windup", "steam", 0]);
    return [g, e];
  };
  test("does not leave it winded when landings on the lid forced it out", () => {
    const [g, e] = pound();
    const seen = new Set<string>();
    for (let i = 0; i < (T.steamWindUpS + T.steamS + 0.2) / DT; i++) {
      g.step(NO_INPUT, DT);
      seen.add(e.state);
    }
    expect([...seen]).toEqual(["windup", "strike", "roam"]);
  });
  test("reaches everywhere the lid can be struck from, and no further", () => {
    const edge = SHAPES.kettle.halfW + T.dashReachPx;
    for (const [dx, clanks, hurts] of [[edge - 1, 1, 1], [edge + 1, 0, 0]] as const) {
      const [struck, lid] = face("kettle", 120, { state: "windup", span: 9 });
      // Straight down, or the magnet would pull a lunge from outside in.
      struck.on.magnet = false;
      Object.assign(struck.player, { x: lid.x - dx, y: lid.y - 60, vx: 0, vy: 0, grounded: false });
      run(struck, 0.1, { y: 1, dashPressed: true });
      const [scalded, e] = face("kettle", 120, { state: "strike", move: "steam", vented: true });
      Object.assign(scalded.player, { x: e.x - dx, y: e.y - 60, vx: 0, vy: 0, grounded: false });
      run(scalded, 0.05);
      expect([count(struck, "clank"), count(scalded, "hurt")]).toEqual([clanks, hurts]);
    }
  });
  test("cannot be forced out again before it has made a move of its own", () => {
    const [g, e] = pound();
    run(g, T.steamWindUpS + T.steamS + 0.1);
    e.coolS = 9;
    landOnLid(g, e);
    expect(e.state).toBe("roam");
    e.coolS = 0;
    run(g, 2 * DT);
    expect([e.state, e.vented]).toEqual(["windup", false]);
  });
  test("leaves it winded again the next time it chooses to vent", () => {
    const [g, e] = pound();
    // A heavy blow ends the forced vent early and starts the second phase, which opens with steam.
    g.strike(e, 1, 0, { damage: e.hp - e.maxHp / 2 });
    e.span = 0;
    e.coolS = 0;
    for (let i = 0; i < 3 / DT && e.state !== "strike"; i++) g.step(NO_INPUT, DT);
    run(g, T.steamS + 0.05);
    expect([e.move, e.state]).toEqual(["steam", "stunned"]);
  });
});

test("a lost umbrella leads a cat that keeps walking, and an open umbrella answers it", () => {
  const hurt = (c: Partial<Controls>): number => {
    const [g, e] = face("kasa", -100, { coolS: 0, seenS: 1 });
    for (let i = 0; i < 4 / DT && e.state !== "stunned"; i++) g.step({ ...NO_INPUT, ...(e.state === "strike" && e.vy > 0 ? c : {}) }, DT);
    return count(g, "hurt");
  };
  expect([hurt({ x: 1 }), hurt({ guard: true, y: -1 })]).toEqual([1, 0]);
});

test("the first hail is aimed true where the umbrella is being taught, and wide elsewhere", () => {
  const off = (wave: number | null): number => {
    const g = quiet();
    if (wave !== null) g.startRun(saved(wave));
    const cloud = newEnemy(5, "puff", g.player.x + 90, 180, 0.5);
    Object.assign(cloud, { state: "windup", span: 0 });
    g.enemies = [cloud];
    run(g, DT);
    const s = g.shots[0]!;
    return Math.abs(Math.atan2(s.vy, s.vx) - Math.atan2(g.player.y - 9 - cloud.y, g.player.x - cloud.x));
  };
  expect([off(null) < 0.02, off(1) < 0.02, off(2) > 0.2]).toEqual([true, true, true]);
});

const places = (g: Game): number[] => g.hand.flat().map((d) => d.place);

describe("a dealt storm", () => {
  /** Play until lanterns appear, losing the wave this many times first. */
  const offerAfter = (g: Game, losses: number): Choice["id"][] => {
    g.assist.invincible = true;
    for (let i = 0; i < losses; i++) {
      run(g, 2);
      g.retry();
    }
    const play = bot();
    for (let i = 0; i < 120 / DT && g.mode !== "choose"; i++) g.step(play(g), DT);
    return g.choices.map((c) => c.id);
  };
  const at = (wave: number, seed: number): Game => {
    const g = quiet();
    g.startRun(saved(wave, { seed }));
    return g;
  };
  test("brings the same kinds and charms back on a retry and on Continue, in new places after a retry", () => {
    const first = at(5, 40);
    const dealt = [kinds(first), places(first)];
    first.retry();
    expect(kinds(first)).toEqual(dealt[0] as EnemyKind[][]);
    expect(places(first)).not.toEqual(dealt[1] as number[]);

    const again = quiet();
    again.startRun(parseRun(JSON.parse(JSON.stringify(first.save))));
    expect(kinds(again)).toEqual(dealt[0] as EnemyKind[][]);

    const offer = offerAfter(at(5, 40), 0);
    expect(offer).toHaveLength(3);
    expect(offerAfter(at(5, 40), 2)).toEqual(offer);
    expect(offerAfter(again, 0)).toEqual(offer);
    // Left at the choice itself.
    again.startRun(again.save);
    expect(again.mode).toBe("choose");
    expect(again.choices.map((c) => c.id)).toEqual(offer);
  });
  test("differs between runs, except in the group that teaches", () => {
    const hands = Array.from({ length: 8 }, (_, seed) => kinds(at(5, seed)));
    expect(new Set(hands.map((h) => h[0]!.join())).size).toBe(1);
    for (const group of [1, 2, 3]) expect(new Set(hands.map((h) => h[group]!.join())).size).toBe(2);
  });
  test("has a second hand of the right shape for every wave", () => {
    for (const w of WAVES) if (w.second) expect(w.second.length).toBe(w.groups.length);
  });
});

test("a daily storm is the same to the end for players who move and pause differently", () => {
  const play = (seed: number, pauseEveryS: number, pauseS: number): { waves: string[]; offers: string[] } => {
    const g = new Game({ random: seeded(seed), day: 20261225, assist: { extraHearts: 0, invincible: true } });
    g.startRun({ storm: "today" });
    const go = bot();
    const waves = WAVES.map(() => "");
    const offers: string[] = [];
    let was = g.mode;
    for (let i = 0; i < 900 / DT && g.mode !== "win"; i++) {
      const c = go(g);
      const idle = g.mode === "wave" && (i * DT) % pauseEveryS < pauseS;
      g.step(idle ? NO_INPUT : c, DT);
      for (const e of g.events) if (e.t === "spawn" && !g.bigWave) waves[g.waveIndex] += ` ${e.kind}`;
      if (g.mode === "choose" && was !== "choose") offers.push(g.choices.map((o) => o.id).join());
      was = g.mode;
      g.events.length = 0;
    }
    expect(g.mode).toBe("win");
    return { waves, offers };
  };
  const steady = play(1, 9, 0);
  expect(play(2, 1.7, 0.35)).toEqual(steady);
  expect(steady.offers).toHaveLength(WAVES.filter((w) => w.charm).length);
});

test("a daily storm teaches in order", () => {
  for (let day = 20261201; day <= 20261230; day++) {
    const g = new Game({ random: seeded(1), day });
    for (let wave = 0; wave < 7; wave++) {
      g.startRun({ ...saved(wave), storm: "today", day });
      const met = new Set(WAVES.slice(0, wave + 1).flatMap((w) => w.groups.flat()));
      for (const k of kinds(g).flat()) expect(met.has(k)).toBe(true);
      expect(g.hand[0]![0]!.kind).toBe(WAVES[wave]!.groups[0]![0]!);
    }
  }
});

describe("a bargain", () => {
  /** Lanterns after wave 4, just before the second roof. */
  const beforeRoofTwo = (o: Partial<RunSave> = {}, typhoonOpen = true): Game => {
    const g = quiet({ typhoonOpen });
    g.assist.invincible = true;
    g.startRun(saved(4, { charms: ["conductor"], ...o }));
    expect(g.mode).toBe("choose");
    return g;
  };
  const choose = (g: Game, i: number): void => {
    run(g, 0.3);
    const c = g.choices[i]!;
    Object.assign(g.player, { x: c.x - 20, y: c.y + 9, dashCoolS: 0 });
    run(g, 0.2, { x: 1, dashPressed: true });
    expect(g.choices).toHaveLength(0);
    run(g, 2);
    expect(g.mode).toBe("wave");
  };
  test("gives two charms, and its weather on the next roof only", () => {
    const g = beforeRoofTwo();
    const { id, also, front, title } = g.choices[2]!;
    expect(title).toBe("Bargain");
    choose(g, 2);
    expect([...g.charms]).toEqual(["conductor", id, also!] as CharmId[]);
    expect([g.weather, g.save?.front, g.save?.bargains]).toEqual([[front!], front!, 1]);

    // The charm after wave 6 is still owed, and leaves the weather alone.
    g.startRun({ ...g.save!, wave: 6 });
    expect([g.mode, g.choices.length, g.choices[2]?.also]).toEqual(["choose", 3, undefined]);
    choose(g, 0);
    expect(g.weather).toEqual([front!]);

    // The last roof is clear again unless another bargain is struck.
    g.startRun({ ...g.save!, wave: 8 });
    expect(g.mode).toBe("choose");
    choose(g, 0);
    expect([g.arena.id, g.weather, g.front]).toEqual(["mast", [], null]);
  });
  test("gives the extra heart when Thick fur is the second charm", () => {
    const g = beforeRoofTwo();
    const hearts = g.player.maxHearts;
    g.choices[2]!.also = "thickFur";
    choose(g, 2);
    expect([g.player.maxHearts, g.player.hearts]).toEqual([hearts + 1, hearts + 1]);
  });
  test("is only offered in a normal storm, once a run has been finished", () => {
    expect(beforeRoofTwo().choices[2]?.also).toBeDefined();
    for (const g of [beforeRoofTwo({}, false), beforeRoofTwo({ storm: "typhoon" }), beforeRoofTwo({ storm: "today", day: 20261225 })])
      expect(g.choices.map((c) => c.also)).toEqual([undefined, undefined, undefined]);
  });
});

test("a big fight tried again skips the hush and starts sooner", () => {
  const g = quiet();
  g.startRun(saved(11));
  expect(count(g, "hush")).toBe(1);
  const wait = (): number => {
    let i = 0;
    while (g.big?.state !== "roam" && i++ < 9 / DT) g.step(NO_INPUT, DT);
    return i * DT;
  };
  const first = wait();
  g.events = [];
  g.retry();
  expect(count(g, "hush")).toBe(0);
  expect(wait()).toBeLessThan(first - 2);
});

test("a heavy hit that does not kill freezes for longer", () => {
  const frozen = (damage: number): number => {
    const [g, e] = face("kasa", 40, { hp: 5 });
    g.strike(e, 1, 0, { damage });
    return g.freezeS * 1000;
  };
  expect([frozen(1), frozen(2)]).toEqual([T.hitStopLightMs, T.hitStopHeavyMs]);
});

test("an enemy beaten by returned hail does not start or finish its attack", () => {
  for (const [kind, over] of [
    ["zap", { coolS: 1.5 * DT, seenS: 1 }],
    ["puff", { state: "windup", span: 1, age: 1 - 1.5 * DT }],
  ] as const) {
    const [g, e] = face(kind, 80, { y: 200, ...over });
    g.shots.push({ x: e.x, y: e.y, px: e.x, py: e.y, vx: 300, vy: 0, owner: e.id, mine: true, lifeS: 1, fall: 0 });
    run(g, 0.3);
    expect([count(g, "kill"), count(g, "warn"), count(g, "shoot"), g.bolts.length]).toEqual([1, 0, 0, 0]);
  }
});

test("spare hearts from repeated losses do not follow the cat back to the title", () => {
  const g = quiet();
  g.startRun(saved(5));
  for (let i = 0; i < T.mercyHeartEvery; i++) g.retry();
  expect(g.player.maxHearts).toBe(T.startHearts + 1);
  g.toTitle();
  expect([g.player.maxHearts, g.windUpFactor]).toEqual([T.startHearts, 1]);
});

describe("advice after losing a wave twice", () => {
  /** Beaten by hail, still in the pause before the next try. */
  const loseToHail = (g: Game): void => {
    Object.assign(g.player, { hearts: 1, mercyS: 0 });
    g.shoot(g.player.x + 12, g.player.y - 9, Math.PI, T.hailSpeedPxS, 99);
    // Long enough to outlast the freeze left by an earlier loss.
    run(g, 0.4);
    expect([g.mode, g.cause]).toEqual(["dead", "hail"]);
  };
  const lostTwice = (): Game => {
    const g = quiet();
    g.startRun(saved(4));
    loseToHail(g);
    g.retry();
    expect(g.tip).toBe(null);
    loseToHail(g);
    g.retry();
    return g;
  };
  const restartTwice = (g: Game): void => {
    for (let i = 0; i < T.tipAfterLosses; i++) g.retry();
  };
  test("names what beat the cat", () => expect(lostTwice().tip).toBe("hail"));
  test("takes turns with the open crown in the last fight, and only there", () => {
    const said = (wave: number): Game["tip"][] => {
      const g = quiet();
      g.startRun(saved(wave));
      return Array.from({ length: 4 }, () => {
        loseToHail(g);
        g.retry();
        return g.tip;
      });
    };
    expect(said(11)).toEqual([null, "crown", "hail", "crown"]);
    expect(said(4)).toEqual([null, "hail", "hail", "hail"]);
  });
  test("is not carried into another run", () => {
    const g = lostTwice();
    g.toTitle();
    g.startRun(saved(8));
    restartTwice(g);
    expect(g.tip).toBe(null);
  });
  test("is not carried over by leaving during the pause after a loss", () => {
    const g = quiet();
    g.startRun(saved(4));
    loseToHail(g);
    g.toTitle();
    g.startRun(saved(8));
    restartTwice(g);
    expect(g.tip).toBe(null);
  });
  test("is not carried into the next wave", () => {
    const g = lostTwice();
    g.assist.invincible = true;
    const play = bot();
    for (let i = 0; i < 120 / DT && g.waveIndex === 4; i++) g.step(play(g), DT);
    expect([g.mode, g.waveIndex]).toEqual(["wave", 5]);
    restartTwice(g);
    expect(g.tip).toBe(null);
  });
});

describe("walking out of a run", () => {
  const playing = (): Game => {
    const g = quiet();
    g.startRun(saved(4, { timeS: 100, hits: 2, losses: 1 }));
    run(g, 2);
    Object.assign(g, { hits: 5 });
    g.player.hearts = 1;
    return g;
  };

  test("in the middle of a wave keeps its time and hits, and counts a loss", () => {
    const g = playing();
    g.walkOut();
    expect(g.save).toMatchObject({ wave: 4, hits: 5, losses: 2, hearts: 0 });
    expect(g.save!.timeS).toBeGreaterThan(101);
    g.startRun(g.save);
    expect([g.losses, g.hits, g.player.hearts]).toEqual([2, 5, g.player.maxHearts]);
  });

  test("in the pause after dying counts one loss, not two", () => {
    const g = playing();
    g.player.y = 500;
    g.fallen = true;
    g.step(NO_INPUT, DT);
    expect(g.mode).toBe("dead");
    g.walkOut();
    expect(g.save!.losses).toBe(2);
  });

  test("and coming back to the same page does not count it", () => {
    const g = playing();
    g.walkOut();
    g.walkOut();
    expect([g.losses, g.save!.losses]).toEqual([1, 2]);
  });

  test("after clearing a wave costs nothing, and does not heal", () => {
    const g = playing();
    g.player.hearts = 2;
    g.player.droplets = 9;
    Object.assign(g, { group: 99, arrivals: [], enemies: [] });
    g.step(NO_INPUT, DT);
    expect(g.mode).toBe("cleared");
    g.walkOut();
    expect(g.save).toMatchObject({ wave: 5, losses: 1, hearts: 2, droplets: 9 });
    g.startRun(parseRun(JSON.parse(JSON.stringify(g.save))));
    expect([g.waveIndex, g.player.hearts, g.player.droplets]).toEqual([5, 2, 9]);
    expect(g.save).toMatchObject({ hearts: 2, droplets: 9 });
  });

  test("while choosing a charm comes back to the choice with the same hearts", () => {
    const g = quiet();
    g.startRun(saved(6, { charms: ["conductor", "splashdown"], hearts: 2 }));
    expect([g.mode, g.player.hearts]).toEqual(["choose", 2]);
  });
});

describe("a phone held sideways", () => {
  test.each([544, 640])("looks past either end of the world, and deals the same wave, in a view %i px wide", (viewW) => {
    for (const x of [60, 590]) {
      const [phone, desk] = [40, 0].map((pastPx) => {
        const g = quiet();
        Object.assign(g, { viewW, pastPx });
        g.startRun(saved(0));
        let dealt: [string, number][] = [];
        for (let i = 0; i < 40; i++) {
          Object.assign(g.player, { x, vx: 0 });
          run(g, 0.1);
          if (!dealt.length) dealt = g.arrivals.map((e) => [e.kind, Math.round(e.x)]);
        }
        return { camX: g.camX, dealt };
      });
      expect(phone!.camX).toBeCloseTo(x < 320 ? -40 : 640 + 40 - viewW, 0);
      expect(desk!.camX).toBeCloseTo(x < 320 ? 0 : 640 - viewW, 0);
      expect(phone!.dealt.length).toBeGreaterThan(0);
      expect(phone!.dealt).toEqual(desk!.dealt);
    }
  });
});

describe("a phone held upright", () => {
  // The screen then shows 300 px of the roofs, and the widest one shows all 640.
  test.each([[300, 400], [640, 620]])("a view %i px wide is dealt each wave just as one %i px wide", (viewW, like) => {
    for (const wave of WAVES.keys()) {
      const dealt = [viewW, like].map((w) => {
        const g = quiet();
        g.viewW = w;
        g.startRun(saved(wave));
        for (let i = 0; i < 80 && !g.arrivals.length; i++) run(g, 0.1);
        return g.arrivals.map((e) => [e.kind, Math.round(e.x)]);
      });
      expect(dealt[0]!.length).toBeGreaterThan(0);
      expect(dealt[0]).toEqual(dealt[1]);
    }
  });

  test("nothing attacks before it has been in view", () => {
    const g = quiet();
    g.viewW = 300;
    g.startRun(saved(0));
    g.arrivals = [];
    const e = { ...newEnemy(900, "puff", g.camX + 340, 190, 0.5), state: "roam" as const, coolS: 0 };
    g.enemies = [e];
    for (let i = 0; i < 60; i++) {
      e.x = g.camX + 340;
      g.step(NO_INPUT, DT);
      expect(e.state).toBe("roam");
    }
  });
});
