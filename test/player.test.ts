import { describe, expect, test } from "bun:test";
import { JUMP_SPEED, TUNING as T } from "../src/tuning";
import { ROOF_Y } from "../src/sim/levels";
import { Game } from "../src/sim/game";
import { NO_INPUT, type Controls } from "../src/sim/types";
import { heading } from "../src/sim/player";
import { count, DT, quiet, run, saved } from "./helpers";

const LEDGE = { x: 112, y: 240, w: 96 };

/** Walk off the right end of the left awning and stop just after leaving it. */
const offLedge = (g: Game): void => {
  Object.assign(g.player, { x: LEDGE.x + LEDGE.w - 4, y: LEDGE.y, grounded: true });
  for (let i = 0; i < 200 && g.player.grounded; i++) g.step({ ...NO_INPUT, x: 1 }, DT);
  expect(g.player.grounded).toBe(false);
};

describe("jump", () => {
  test("reaches the tuned height", () => {
    const g = quiet();
    let top = ROOF_Y;
    g.step({ ...NO_INPUT, jump: true, jumpPressed: true }, DT);
    for (let i = 0; i < 60; i++) {
      g.step({ ...NO_INPUT, jump: true }, DT);
      top = Math.min(top, g.player.y);
    }
    expect(ROOF_Y - top).toBeGreaterThan(T.jumpHeightPx - 3);
    expect(ROOF_Y - top).toBeLessThan(T.jumpHeightPx + 5);
  });

  test("a tap hops well below a held jump", () => {
    const g = quiet();
    let top = ROOF_Y;
    g.step({ ...NO_INPUT, jump: true, jumpPressed: true }, DT);
    for (let i = 0; i < 60; i++) {
      g.step(NO_INPUT, DT);
      top = Math.min(top, g.player.y);
    }
    expect(ROOF_Y - top).toBeGreaterThan(12);
    expect(ROOF_Y - top).toBeLessThan(T.jumpHeightPx * 0.6);
  });
});

describe("coyote time", () => {
  const late = (ms: number, on = true): number => {
    const g = quiet();
    g.on.coyote = on;
    offLedge(g);
    run(g, ms / 1000);
    g.events = [];
    run(g, DT, { jump: true, jumpPressed: true });
    return count(g, "jump");
  };
  test("allows a jump just inside the window", () => expect(late(T.coyoteTimeMs - 20)).toBe(1));
  test("refuses one just outside it", () => expect(late(T.coyoteTimeMs + 20)).toBe(0));
  test("does nothing when switched off", () => expect(late(20, false)).toBe(0));
  test("never gives a second jump after jumping", () => {
    const g = quiet();
    run(g, 0.04, { jump: true, jumpPressed: true });
    run(g, 0.03, { jump: true, jumpPressed: true });
    expect(count(g, "jump")).toBe(1);
  });
});

describe("jump buffer", () => {
  /** Press while falling, `ms` before touching down. */
  const early = (ms: number, hold: boolean): Game => {
    const g = quiet();
    const speed = T.fallCapPxS;
    Object.assign(g.player, { y: ROOF_Y - (speed * ms) / 1000, vy: speed, grounded: false, coyoteS: 0 });
    run(g, DT, { jumpPressed: true });
    g.player.vy = speed;
    run(g, 0.3, { jump: hold });
    return g;
  };
  test("remembers a press just inside the window", () => expect(count(early(T.jumpBufferMs - 20, false), "jump")).toBe(1));
  test("forgets one just outside it", () => expect(count(early(T.jumpBufferMs + 25, false), "jump")).toBe(0));
  test("gives a short hop when the button is already released", () => {
    const g = early(60, false);
    expect(count(g, "jump")).toBe(1);
    expect(g.player.y).toBeGreaterThan(ROOF_Y - T.jumpHeightPx * 0.6);
  });
  test("a press made during hit stop still counts", () => {
    const g = quiet();
    g.freezeS = 0.05;
    run(g, 0.1, { jump: true, jumpPressed: true });
    expect(count(g, "jump")).toBe(1);
  });
  test("is cleared by losing a wave", () => {
    const g = quiet({ save: saved(1) });
    g.startRun(g.save);
    g.player.hearts = 1;
    g.player.y = 500;
    g.fallen = true;
    run(g, 0.3, { jump: true, jumpPressed: true });
    expect(g.mode).toBe("dead");
    run(g, T.deathPauseS, { jump: true, jumpPressed: true });
    expect(g.mode).toBe("wave");
    g.events = [];
    run(g, 0.2);
    expect(count(g, "jump")).toBe(0);
  });
});

describe("lunge", () => {
  test("can be used once in the air, then again after landing", () => {
    const g = quiet();
    run(g, 0.2, { jump: true, jumpPressed: true });
    run(g, 0.16, { dashPressed: true });
    expect(count(g, "dash")).toBe(1);
    g.player.y = ROOF_Y - 70;
    run(g, 0.16, { dashPressed: true });
    expect(count(g, "dash")).toBe(1);
    expect(count(g, "refuse")).toBe(1);
    run(g, 1);
    run(g, 0.1, { dashPressed: true });
    expect(count(g, "dash")).toBe(2);
  });
});

test("a diagonal lunge into a wall slides up it", () => {
  const g = quiet();
  g.startRun(saved(8));
  g.player.x = 150;
  let top = ROOF_Y;
  g.step({ ...NO_INPUT, x: -1, y: -1, dashPressed: true }, DT);
  for (let i = 0; i < 30; i++) {
    g.step(NO_INPUT, DT);
    top = Math.min(top, g.player.y);
  }
  expect(ROOF_Y - top).toBeGreaterThan(45);
});

test("falling off the roof again costs a heart and brings the cat back", () => {
  const g = quiet();
  g.startRun(null);
  const before = g.player.hearts;
  g.player.x = 20;
  g.player.y = 330;
  g.fallen = true;
  run(g, 3);
  expect(g.player.hearts).toBe(before - 1);
  expect(g.player.grounded).toBe(true);
});

describe("a press while the wind carries the cat back", () => {
  /** Taps one key this long before the wind lets go, and counts what comes of it. */
  const tapped = (key: "guard" | "jump" | "dash", beforeMs: number): number => {
    const g = quiet();
    // The Puddle jump charm, so that a jump has something to do in the air.
    g.charms.add("puddleJump");
    Object.assign(g.player, { y: 400, grounded: false });
    g.step(NO_INPUT, DT);
    run(g, g.player.liftS - beforeMs / 1000);
    run(g, DT, { guard: key === "guard", jumpPressed: key === "jump", dashPressed: key === "dash" });
    run(g, 0.3);
    return count(g, key);
  };
  for (const [key, ms] of [["guard", T.actionBufferMs], ["jump", T.jumpBufferMs], ["dash", T.actionBufferMs]] as const) {
    test(`${key} still counts just inside its window`, () => expect(tapped(key, ms - 25)).toBe(1));
    test(`${key} is forgotten just outside it`, () => expect(tapped(key, ms + 25)).toBe(0));
  }
});

test("the same jump lands in the same place at 30, 60 and 144 fps", () => {
  const land = (fps: number): number => {
    const g = quiet();
    for (let i = 0; i < fps; i++) g.advance(1 / fps, { ...NO_INPUT, x: 1, jump: i < fps * 0.2, jumpPressed: i === 0 });
    return g.player.x;
  };
  expect(Math.abs(land(30) - land(60))).toBeLessThan(2);
  expect(Math.abs(land(144) - land(60))).toBeLessThan(2);
});

/** A lunge to the right along bare tiles, with the rest decided step by step from the time in ms. */
const lunge = (steps: number, extra: (ms: number) => Partial<Controls>, each: (g: Game, ms: number) => void = () => {}): Game => {
  const g = quiet();
  g.arena.ledges = [];
  g.player.x = 200;
  for (let i = 0; i < steps; i++) {
    const ms = i * DT * 1000;
    g.step({ ...NO_INPUT, x: 1, dashPressed: i === 0, ...extra(ms) }, DT);
    each(g, ms);
  }
  return g;
};

describe("the umbrella during a lunge", () => {
  /** When the umbrella opens, in ms from the start of the lunge. */
  const opensAt = (pressMs: number): number => {
    let at = -1;
    lunge(24, (ms) => ({ guard: ms >= pressMs - 1 }), (g, ms) => {
      if (at < 0 && g.player.guarding) at = ms;
    });
    return at;
  };
  test("a press before the limit opens it at the limit", () => expect(opensAt(40)).toBeCloseTo(T.dashGuardCancelS * 1000, 3));
  test("a press after the limit opens it at once", () => expect(Math.abs(opensAt(60) - 60)).toBeLessThan(DT * 1000));
  test("one held from before does not cut the lunge short", () => {
    const g = quiet();
    run(g, 0.3, { guard: true });
    run(g, T.dashS - 0.02, { x: 1, guard: true, dashPressed: true });
    expect(g.player.dashS).toBeGreaterThan(0);
  });
  test("a tap made during hit stop still opens it", () => {
    const g = quiet();
    g.freezeS = 0.1;
    run(g, 0.05, { guard: true });
    run(g, 0.1);
    expect(count(g, "guard")).toBe(1);
  });
  test("a tap does not hold it open past the perfect window", () => {
    const g = quiet();
    run(g, 0.05, { guard: true });
    run(g, T.perfectGuardMs / 1000 - 0.05 - 2 * DT);
    expect(g.player.guarding).toBe(true);
    run(g, 4 * DT);
    expect(g.player.guarding).toBe(false);
  });
});

describe("late aim", () => {
  const upAt = (pressMs: number, on = true): Game => lunge(14, (ms) => ({ y: ms >= pressMs - 1 ? -1 : 0 }), (g) => (g.on.actionBuffer = on));
  test("a direction pressed just inside the window turns the lunge, without a second one", () => {
    const g = upAt(42);
    expect(g.player.dashY).toBeLessThan(-0.5);
    expect(count(g, "dash")).toBe(1);
  });
  test("one just outside it does not", () => expect(upAt(58).player.dashY).toBe(0));
  test("does nothing when switched off", () => expect(upAt(17, false).player.dashY).toBe(0));
  test("letting go or reversing changes nothing", () => {
    for (const x of [0, -1]) expect(lunge(10, (ms) => (ms > 10 ? { x } : {})).player.dashX).toBe(1);
  });
});

test("a lunge that has just run off an edge can still be cut short by a jump", () => {
  const g = quiet();
  g.arena.ledges = [];
  g.player.x = 590;
  for (let i = 0; i < 12; i++) g.step({ ...NO_INPUT, x: 1, dashPressed: i === 0, jump: i >= 10, jumpPressed: i === 10 }, DT);
  expect(g.player.x).toBeGreaterThan(601);
  expect(count(g, "jump")).toBe(1);
});

describe("the top of a jump", () => {
  const airtime = (holdS: number): number => {
    const g = quiet();
    let i = 0;
    do g.step({ ...NO_INPUT, jump: i * DT < holdS, jumpPressed: i === 0 }, DT);
    while (!g.player.grounded && i++ < 400);
    return i * DT;
  };
  test("is as long whenever the key is let go there", () => expect(Math.abs(airtime(0.36) - airtime(0.5))).toBeLessThan(0.02));
  test("does not carry on after a lunge with the key let go", () => {
    const fallAfter = (hung: boolean): number => {
      const g = quiet();
      Object.assign(g.player, { x: 200, y: 150, grounded: false, hung });
      run(g, 0.2, { x: 1, dashPressed: true });
      return g.player.vy;
    };
    expect(fallAfter(true)).toBe(fallAfter(false));
  });
  test("is still cut short by letting go before it", () => expect(airtime(0.2)).toBeLessThan(airtime(0.36) - 0.15));
});

describe("glide", () => {
  test("a held press made just before landing jumps instead of opening it", () => {
    const fall = (pressAt: number): { land: number; jumped: boolean } => {
      const g = quiet();
      g.arena.ledges = [];
      Object.assign(g.player, { y: 200, vy: 0, grounded: false, coyoteS: 0 });
      let land = -1;
      for (let i = 0; i < 120; i++) {
        g.step({ ...NO_INPUT, jump: i >= pressAt, jumpPressed: i === pressAt }, DT);
        if (land < 0 && g.player.grounded) land = i;
      }
      return { land, jumped: count(g, "jump") > 0 };
    };
    const { land } = fall(999);
    expect(fall(land - Math.round(0.1 / DT)).jumped).toBe(true);
    expect(fall(land - Math.round(0.16 / DT)).jumped).toBe(false);
  });
  test("brakes a fast fall within a quarter of a second", () => {
    const g = quiet();
    g.arena.roofs = [];
    g.arena.ledges = [];
    Object.assign(g.player, { y: 110, vy: 333, grounded: false });
    run(g, 0.25, { jump: true });
    expect(g.player.vy).toBeCloseTo(T.glideFallPxS, 5);
  });
  test("the time it has been open does not outlast a lunge", () => {
    const g = quiet();
    Object.assign(g.player, { y: 150, vy: 40, grounded: false, gliding: true, glideS: 1 });
    run(g, 0.05, { x: 1, jump: true, dashPressed: true });
    expect([g.player.swoop, g.player.glideS]).toEqual([true, 0]);
  });
});

describe("a jump held to its top", () => {
  /** Hold jump this long, then lunge, still holding it or a moment after letting go. */
  const lungeAt = (ms: number, letGo = false): Game => {
    const g = quiet();
    const n = Math.round(ms / 1000 / DT);
    for (let i = 0; i <= n; i++) g.step({ ...NO_INPUT, x: i === n ? 1 : 0, jump: !(letGo && i >= n - 2), jumpPressed: i === 0, dashPressed: i === n }, DT);
    expect(count(g, "dash")).toBe(1);
    return g;
  };
  test("makes the lunge a swoop from just past the top on, before the umbrella has opened", () => {
    const early = lungeAt(T.swoopHoldS * 1000 - 40);
    const ready = lungeAt(450);
    expect([early.player.swoop, ready.player.swoop, count(ready, "glide")]).toEqual([false, true, 0]);
    // With no gap as the glide takes over.
    for (let ms = 450; ms < 900; ms += 1000 * DT) expect(lungeAt(ms).player.swoop).toBe(true);
  });
  test("does not once the key is let go, nor with the umbrella up as a shield", () => {
    expect(lungeAt(480, true).player.swoop).toBe(false);
    const g = quiet();
    run(g, 0.4, { jump: true, jumpPressed: true });
    run(g, 0.08, { jump: true, guard: true });
    run(g, DT, { jump: true, x: 1, dashPressed: true });
    expect([count(g, "dash"), g.player.swoop]).toEqual([1, false]);
  });
  test("still does not open the umbrella on an ordinary jump", () => {
    for (let hold = 0.05; hold <= 0.5; hold += 0.05) {
      const g = quiet();
      run(g, hold, { jump: true, jumpPressed: true });
      run(g, 1);
      expect(count(g, "glide")).toBe(0);
    }
  });
});

describe("ledges", () => {
  test("the way shown for a lunge is the way it goes, also down through one", () => {
    for (const y of [LEDGE.y, ROOF_Y])
      for (const c of [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: -1, y: -1 }, { x: 0, y: 0 }]) {
        const g = quiet();
        Object.assign(g.player, { x: LEDGE.x + LEDGE.w / 2, y, py: y });
        const shown = heading(g.player, { ...NO_INPUT, ...c }, g);
        g.step({ ...NO_INPUT, ...c, dashPressed: true }, DT);
        expect([Math.sign(g.player.dashX), Math.sign(g.player.dashY)]).toEqual(shown);
        if (y === LEDGE.y && !c.x && c.y) expect(shown).toEqual([0, 1]);
      }
  });
  /** A full jump under a plank whose top is `short` px above the highest point of the jump. */
  const jumpUnder = (short: number): number => {
    const g = quiet();
    g.arena.ledges = [{ x: 262, y: ROOF_Y - T.jumpHeightPx - short, w: 116, look: "plank" }];
    g.player.x = 320;
    run(g, 0.5, { jump: true, jumpPressed: true });
    return g.player.y;
  };
  test("a jump that tops out just under one steps up", () => expect(jumpUnder(T.ledgePopPx - 3)).toBe(ROOF_Y - T.jumpHeightPx - T.ledgePopPx + 3));
  test("one that falls further short does not", () => expect(jumpUnder(T.ledgePopPx + 3)).toBeGreaterThan(ROOF_Y - T.jumpHeightPx - T.ledgePopPx));
  test("a lunge down from one goes through and keeps the air lunge", () => {
    const g = quiet();
    Object.assign(g.player, { x: 160, y: LEDGE.y, grounded: true });
    run(g, 0.05, { y: 1, dashPressed: true });
    expect(g.player.y).toBeGreaterThan(LEDGE.y + 10);
    expect([g.player.dashes, count(g, "spring")]).toEqual([1, 0]);
  });
});

describe("cloth", () => {
  const plunge = (g: Game): void => {
    Object.assign(g.player, { y: LEDGE.y - 40, vy: 0, grounded: false, dashCoolS: 0 });
    run(g, 0.12, { y: 1, dashPressed: true });
  };
  test("throws the first plunge back up, rests the second, and is ready again after landing", () => {
    const g = quiet();
    g.player.x = 160;
    plunge(g);
    expect(count(g, "spring")).toBe(1);
    expect(g.player.vy).toBeLessThan(-JUMP_SPEED);
    plunge(g);
    expect([count(g, "spring"), g.player.y, g.player.grounded]).toEqual([1, LEDGE.y, true]);
    plunge(g);
    expect(count(g, "spring")).toBe(2);
  });
  test("throws a jump higher than a roof does", () => {
    const g = quiet();
    Object.assign(g.player, { x: 160, y: LEDGE.y, grounded: true });
    let top = LEDGE.y;
    for (let i = 0; i < 60; i++) {
      g.step({ ...NO_INPUT, jump: true, jumpPressed: i === 0 }, DT);
      top = Math.min(top, g.player.y);
    }
    expect(LEDGE.y - top).toBeGreaterThan(T.jumpHeightPx * 1.4);
  });
});

describe("the alley's draught", () => {
  const fallIn = (): Game => {
    const g = quiet();
    g.startRun(saved(4));
    Object.assign(g.player, { x: 313, y: 325, vy: 0, grounded: false });
    g.events = [];
    return g;
  };
  test("lifts an open umbrella, then lets go until the cat lands", () => {
    const g = fallIn();
    run(g, T.draftRideS - 0.1, { jump: true });
    expect(g.player.vy).toBe(-T.draftLiftPxS);
    // One steady ride, not an umbrella that keeps opening and closing.
    expect(count(g, "glide")).toBe(1);
    run(g, 0.5, { jump: true });
    expect(g.player.vy).toBeGreaterThan(0);
    Object.assign(g.player, { x: 200, y: ROOF_Y, grounded: true });
    run(g, 2 * DT);
    expect(g.player.draftS).toBe(T.draftRideS);
  });
  test("holding on at the top is one ride of the same length, and every lunge from it is a swoop", () => {
    const g = fallIn();
    Object.assign(g.player, { y: 150, vy: 0 });
    run(g, T.draftRideS - 0.05, { jump: true });
    expect(g.player.draftS).toBeGreaterThan(0);
    run(g, 0.1, { jump: true });
    expect(g.player.draftS).toBe(0);
    run(g, 4 - T.draftRideS, { jump: true });
    expect(count(g, "glide")).toBe(1);
    for (let s = 0.3; s < 2; s += 0.1) {
      const h = fallIn();
      Object.assign(h.player, { y: 150, vy: 0 });
      run(h, s, { jump: true });
      run(h, DT, { jump: true, x: 1, dashPressed: true });
      expect(h.player.swoop).toBe(true);
    }
  });
  test("does nothing for a closed umbrella", () => {
    const g = fallIn();
    run(g, 0.1);
    expect(g.player.vy).toBeGreaterThan(0);
  });
  test("a lunge out of it is a swoop", () => {
    const g = fallIn();
    run(g, 0.6, { jump: true });
    run(g, DT, { jump: true, x: 1, dashPressed: true });
    expect(g.player.swoop).toBe(true);
  });
});

describe("camera", () => {
  test("turning on the spot does not swing the view, walking on does", () => {
    const g = quiet();
    g.startRun(null);
    g.enemies = [];
    run(g, 0.3, { x: 1 });
    run(g, 2);
    const before = g.camX;
    // Back and forth inside the dead zone.
    for (let i = 0; i < 4; i++) run(g, 0.1, { x: i % 2 ? 1 : -1 });
    const swung = Math.abs(g.camX - before);
    run(g, 0.8, { x: -1 });
    expect(swung).toBeLessThan(5);
    expect(before - g.camX).toBeGreaterThan(40);
  });
  test("still looks ahead to both sides with smoothing off", () => {
    const g = quiet();
    g.on.smoothCam = false;
    g.startRun(null);
    const lead = (): number => g.camX + g.viewW / 2 - g.player.x;
    run(g, 0.4, { x: -1 });
    const left = lead();
    run(g, 0.8, { x: 1 });
    expect(left).toBeLessThan(0);
    expect(lead()).toBeGreaterThan(0);
  });
});
