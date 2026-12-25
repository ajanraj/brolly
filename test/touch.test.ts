import { describe, expect, test } from "bun:test";
import { THUMB, Thumbs, type Asked, type Press } from "../src/touch";
import { newEnemy } from "../src/sim/enemies";
import { DT, quiet, run } from "./helpers";

/** Two thumbs on an 852 by 353 px phone: Jump, with Lunge to its left and Open above it. */
const pad = () => {
  const asked: Asked = { x: 0, y: 0, jump: false, guard: false };
  const log: Press[] = [];
  const t = new Thumbs(asked, (a) => log.push(a));
  t.middle = 426;
  t.spots = [{ a: "jump", x: 794, y: 303, r: 32 }, { a: "dash", x: 700, y: 307, r: 32 }, { a: "guard", x: 782, y: 211, r: 32 }];
  return { t, asked, log };
};
const flying = { ready: true, grounded: false };

describe("the right thumb", () => {
  test("a press between or beside the buttons goes to the nearest one, and a palm far off to none", () => {
    const { t, log } = pad();
    t.down(1, 794 + 40, 303 + 30);
    t.down(2, 700 - 45, 307 - 20);
    t.down(3, 782, 211 - THUMB.reachPx - 1);
    expect(log).toEqual(["jump", "dash"]);
  });
  test("the hand that holds the phone presses nothing at the side of the glass, on either side", () => {
    for (const swapped of [false, true]) {
      const { t, log } = pad();
      t.swapped = swapped;
      const from = (side: number): number => (swapped ? side : 852 - side);
      t.spots = t.spots.map((s) => ({ ...s, x: from(852 - s.x) }));
      t.down(1, from(4), 124);
      expect(log).toEqual([]);
      t.down(2, from(THUMB.edgePx + 1), 150);
      expect(log).toEqual(["guard"]);
    }
  });
  test("a button drawn right at the side can still be pressed there, a little beside it too", () => {
    const { t, log } = pad();
    t.spots = [{ a: "jump", x: 801, y: 300, r: 37 }];
    t.down(1, 846, 300);
    expect(log).toEqual(["jump"]);
  });
  test("a slide from Jump to Lunge lunges with Jump still held, wherever on Jump the thumb had landed", () => {
    for (const off of [-30, 0, 30]) {
      const { t, asked, log } = pad();
      t.down(1, 794 + off, 303);
      t.move(1, 794 + off - 30, 303);
      expect(log).toEqual(["jump"]);
      t.move(1, 794 + off - 60, 305);
      expect([log, asked.jump]).toEqual([["jump", "dash"], true]);
      t.up(1, 0);
      expect(asked.jump).toBe(false);
    }
  });
  test("the umbrella stays open for a thumb that lifts from Jump to reach Lunge, and only then", () => {
    for (const ready of [true, false]) {
      const { t, asked } = pad();
      t.down(1, 794, 303);
      t.step(0, { ready, grounded: false });
      t.up(1, 0);
      t.step(THUMB.swoopGraceMs - 1, { ready, grounded: false });
      expect(asked.jump).toBe(ready);
      t.step(THUMB.swoopGraceMs, { ready, grounded: false });
      expect(asked.jump).toBe(false);
    }
  });
  test("sliding back to Jump jumps again only once the cat has landed", () => {
    for (const grounded of [false, true]) {
      const { t, log } = pad();
      t.down(1, 794, 303);
      t.move(1, 700, 303);
      t.step(0, { ready: false, grounded });
      t.move(1, 794, 303);
      expect(log).toEqual(grounded ? ["jump", "dash", "jump"] : ["jump", "dash"]);
    }
  });
  test("a slide from Open to Lunge passes Jump by", () => {
    const { t, asked, log } = pad();
    t.down(1, 782, 211);
    expect(asked.guard).toBe(true);
    // A thumb goes in a bow, here well towards Jump.
    for (let k = 0; k <= 1; k += 0.1) t.move(1, 782 - 82 * k + 30 * Math.sin(k * Math.PI), 211 + 96 * k + 18 * Math.sin(k * Math.PI));
    expect([log, asked.guard]).toEqual([["guard", "dash"], false]);
  });
  test("a slide from Lunge or Open right on to Jump jumps", () => {
    for (const from of ["dash", "guard"] as const) {
      const { t, asked, log } = pad();
      const s = t.spots.find((o) => o.a === from)!;
      t.down(1, s.x, s.y);
      for (let k = 0; k <= 1; k += 0.1) t.move(1, s.x + (794 - s.x) * k, s.y + (303 - s.y) * k);
      expect([log, asked.jump]).toEqual([[from, "jump"], true]);
    }
  });
});

describe("hands and button sizes", () => {
  test("swapped, the stick is on the right and the buttons are on the left", () => {
    const { t, asked, log } = pad();
    t.swapped = true;
    t.spots = t.spots.map((s) => ({ ...s, x: 852 - s.x }));
    t.down(1, 700, 250);
    t.move(1, 740, 250);
    t.down(2, 58, 303);
    expect([asked.x, log]).toEqual([1, ["jump"]]);
  });
  test("a large button that reaches past the middle is a button there as well", () => {
    const { t, log } = pad();
    t.spots = [{ a: "dash", x: 440, y: 300, r: 48 }];
    t.down(1, 410, 300);
    t.down(2, 380, 300);
    expect([log, t.stick?.id]).toEqual([["dash"], 2]);
  });
});

describe("the left thumb", () => {
  test("turning back takes the same short way after any drag", () => {
    for (const far of [20, 60, 200]) {
      const { t, asked } = pad();
      t.down(1, 100, 250);
      for (let x = 0; x <= far; x += 5) t.move(1, 100 + x, 250);
      expect([asked.x, asked.y]).toEqual([1, 0]);
      const back = THUMB.towPx + THUMB.deadPx + 1;
      t.move(1, 100 + far - back, 250);
      expect([asked.x, asked.y]).toEqual([-1, 0]);
    }
  });
  test("a drag 20 degrees off still goes all eight ways", () => {
    for (let i = 0; i < 8; i++)
      for (const off of [-20, 0, 20]) {
        const { t, asked } = pad();
        const a = (i * 45 * Math.PI) / 180;
        // The diagonals are a little narrower.
        const drawn = a + ((i % 2 ? off * 0.95 : off) * Math.PI) / 180;
        t.down(1, 100, 250);
        t.move(1, 100 + 40 * Math.cos(drawn), 250 + 40 * Math.sin(drawn));
        expect([asked.x + 0, asked.y + 0]).toEqual([Math.round(Math.cos(a)) + 0, Math.round(Math.sin(a)) + 0]);
      }
  });
  test("a tremor on the edge between two ways does not flicker", () => {
    const { t, asked } = pad();
    const ways: number[] = [];
    t.down(1, 100, 250);
    for (let i = 0; i < 10; i++) {
      const a = ((THUMB.straightDeg + (i % 2 ? 1.5 : -1.5)) * Math.PI) / 180;
      t.move(1, 100 + 25 * Math.cos(a), 250 + 25 * Math.sin(a));
      ways.push(asked.y);
    }
    expect(ways).toEqual(Array(10).fill(0));
  });
  test("a palm neither takes the stick from the thumb nor keeps it from one", () => {
    const { t, asked } = pad();
    t.down(1, 40, 340);
    t.down(2, 100, 250);
    t.move(2, 130, 250);
    t.down(3, 40, 340);
    t.up(3, 0);
    t.up(1, 0);
    expect(asked.x).toBe(1);
  });
  test("a palm that rolls gives the stick up to the thumb that drags, and does not steer once that has lifted", () => {
    const { t, asked } = pad();
    t.down(1, 8, 333);
    t.move(1, 10, 321);
    expect([asked.x, asked.y]).toEqual([0, -1]);
    t.down(2, 150, 250);
    for (let x = 150; x <= 180; x += 5) t.move(2, x, 250);
    expect([asked.x, asked.y]).toEqual([1, 0]);
    t.move(1, 12, 312);
    expect([asked.x, asked.y]).toEqual([1, 0]);
    t.up(2, 0);
    expect([asked.x, asked.y]).toEqual([0, 0]);
  });
  test("a thumb put down before the other was lifted has the stick from then on", () => {
    const { t, asked } = pad();
    t.down(1, 150, 250);
    t.move(1, 180, 250);
    t.down(2, 200, 250);
    t.up(1, 0);
    expect(asked.x).toBe(0);
    t.move(2, 185, 250);
    expect(asked.x).toBe(-1);
  });
});

test("after everything is dropped, the thumb on the stick steers again from where it is, and one on a button has to press again", () => {
  const { t, asked, log } = pad();
  t.down(1, 100, 250);
  t.move(1, 140, 250);
  t.down(2, 794, 303);
  t.drop();
  t.move(1, 143, 250);
  t.move(2, 700, 303);
  t.step(0, flying);
  expect([asked, log]).toEqual([{ x: 0, y: 0, jump: false, guard: false, thumb: undefined }, ["jump"]]);
  t.move(1, 130, 250);
  expect(asked.x).toBe(-1);
  t.up(1, 0);
  expect(t.busy).toBe(false);
});
test("a finger that was lifted out of sight lets go when the next one is alone", () => {
  const { t, asked } = pad();
  t.down(1, 100, 250);
  t.move(1, 140, 250);
  t.alone(0);
  expect(asked.x).toBe(0);
});

test("a lunge bends towards the enemy the thumb points at, though it rounds to another of the eight ways", () => {
  const strikes = (thumb?: number): boolean => {
    const g = quiet();
    g.startRun(null);
    Object.assign(g.player, { y: 170, py: 170, grounded: false, vy: -100 });
    // 40 degrees up. The thumb is drawn at 20, which rounds to flat: 40 off, and more than a lunge bends by.
    const e = Object.assign(newEnemy(5, "puff", g.player.x + 60, g.player.y - 50, 0.5), { state: "stunned", span: 99 });
    g.enemies = [e];
    g.events = [];
    g.step({ x: 1, y: 0, jump: false, guard: false, jumpPressed: false, dashPressed: true, thumb }, DT);
    run(g, 0.2);
    return g.events.some((o) => o.t === "kill" || o.t === "hit");
  };
  expect([strikes(), strikes(-20 * (Math.PI / 180))]).toEqual([false, true]);
});
