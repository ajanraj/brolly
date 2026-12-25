import { describe, expect, test } from "bun:test";
import { Input } from "../src/input";
import { addRun, clock, mergeRecords, type Records } from "../src/records";
import { arrowsOn, DEFAULT_KEYS, parseRecords, parseSettings, withArrows, type Keys } from "../src/settings";
import type { Finished } from "../src/sim/game";
import { WAVES } from "../src/sim/levels";

const done = (o: Partial<Finished> = {}): Finished => ({
  timeS: 300,
  losses: 0,
  hits: 3,
  parries: 4,
  bestChain: 5,
  storm: "normal",
  day: 0,
  assisted: false,
  splits: WAVES.map((_, i) => i),
  ...o,
});
const daily = (day: number, timeS: number): Finished => done({ storm: "today", day, timeS });
const records = (o: Partial<Records> = {}): Records => ({ normal: null, typhoon: null, today: null, feats: [], lessons: [], thumbs: [], pages: [], days: [], ...o });

describe("a tap between two frames", () => {
  const input = new Input(() => DEFAULT_KEYS);
  test("still opens the umbrella, and only until the rules have seen it", () => {
    input.keyDown("KeyK");
    input.keyUp("KeyK");
    // A frame too short for a step leaves the press waiting.
    expect([input.read().guard, input.read().guard]).toEqual([true, true]);
    input.used();
    expect(input.read().guard).toBe(false);
  });
  test("is forgotten when a menu opens", () => {
    input.keyDown("KeyK");
    input.release();
    expect(input.read().guard).toBe(false);
  });
  test("closes an umbrella that stays open until pressed again", () => {
    const input = new Input(() => DEFAULT_KEYS);
    input.guardToggle = true;
    const tap = (): boolean => {
      input.keyDown("KeyK");
      input.keyUp("KeyK");
      return input.read().guard;
    };
    expect([tap(), tap()]).toEqual([true, false]);
  });
});

test("only a player on glass gets the late block", () => {
  const input = new Input(() => DEFAULT_KEYS);
  const seen = [input.read().touch];
  input.touched();
  seen.push(input.read().touch);
  input.keyDown("Mouse2");
  seen.push(input.read().touch);
  expect(seen).toEqual([false, true, false]);
});

describe("the arrow keys", () => {
  const steer = (keys: Keys, code: string): [number, number] => {
    const input = new Input(() => keys);
    input.keyDown(code);
    const { x, y } = input.read();
    return [x, y];
  };
  const all = (keys: Keys): number[][] => ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].map((code) => steer(keys, code));
  const off = withArrows(DEFAULT_KEYS, false);
  test("move and aim to begin with, and not once turned off", () => {
    expect(arrowsOn(parseSettings(null).keys)).toBe(true);
    expect(all(DEFAULT_KEYS)).toEqual([[-1, 0], [1, 0], [0, -1], [0, 1]]);
    expect(all(off)).toEqual([[0, 0], [0, 0], [0, 0], [0, 0]]);
    expect(steer(off, "KeyA")).toEqual([-1, 0]);
  });
  test("stay off after a reload, and come back as they were", () => {
    const stored = parseSettings(JSON.parse(JSON.stringify({ keys: off }))).keys;
    expect(arrowsOn(stored)).toBe(false);
    expect(withArrows(stored, true)).toEqual(DEFAULT_KEYS);
  });
  test("never leave an action without a key, or do two things at once", () => {
    const odd: Keys = { ...DEFAULT_KEYS, left: ["ArrowLeft"], jump: ["ArrowUp"], dash: ["KeyJ", "ArrowDown"] };
    expect(withArrows(odd, false)).toMatchObject({ left: ["KeyA"], jump: ["ArrowUp"], dash: ["KeyJ", "ArrowDown"] });
    expect(withArrows(odd, true)).toMatchObject({ left: ["KeyA", "ArrowLeft"], jump: ["Space"], dash: ["KeyJ"] });
  });
});

describe("the mouse", () => {
  const fresh = (): Input => new Input(() => DEFAULT_KEYS);
  test("lunges with the left button, once a click", () => {
    const input = fresh();
    input.keyDown("Mouse0");
    expect([input.read().dashPressed, input.read().guard]).toEqual([true, false]);
    input.used();
    expect(input.read().dashPressed).toBe(false);
    input.keyUp("Mouse0");
    input.keyDown("Mouse0");
    expect(input.read().dashPressed).toBe(true);
  });
  test("holds the umbrella open with the right button, and can lunge meanwhile", () => {
    const input = fresh();
    input.keyDown("Mouse2");
    input.used();
    expect(input.read().guard).toBe(true);
    input.keyDown("Mouse0");
    expect([input.read().dashPressed, input.read().guard]).toEqual([true, true]);
    input.keyUp("Mouse2");
    input.used();
    expect(input.read().guard).toBe(false);
  });
  test("steers with the keys, and does nothing with other buttons", () => {
    const input = fresh();
    input.keyDown("KeyD");
    input.keyDown("KeyW");
    input.keyDown("Mouse0");
    expect(input.read()).toMatchObject({ x: 1, y: -1, dashPressed: true });
    input.used();
    expect(input.keyDown("Mouse1")).toBe(false);
    expect(input.read()).toMatchObject({ dashPressed: false, guard: false });
  });
  test("is named in the prompts until a key does its work, and not for walking", () => {
    const input = fresh();
    let told = 0;
    input.onDevice = () => told++;
    const after = (code: string): boolean => {
      input.keyDown(code);
      return input.mouse;
    };
    expect([after("KeyA"), after("Mouse0"), after("KeyD"), after("Mouse2"), after("KeyJ")]).toEqual([false, true, true, true, false]);
    expect(told).toBe(2);
  });
});

describe("a gamepad button that closed the menu", () => {
  test("does nothing in the game until it is let go", () => {
    const input = new Input(() => DEFAULT_KEYS);
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    Object.assign(navigator, { getGamepads: () => [{ connected: true, axes: [0, 0], buttons }] });
    const B = 1;
    const poll = (down: boolean, inMenu: boolean): boolean => {
      buttons[B]!.pressed = down;
      input.pollPad(inMenu, 0);
      const { guard } = input.read();
      input.used();
      return guard;
    };
    poll(false, true);
    expect([poll(true, true), poll(true, false), poll(true, false), poll(false, false), poll(true, false)]).toEqual([false, false, false, false, true]);
    Object.assign(navigator, { getGamepads: () => [] });
  });
});

describe("any button of a gamepad", () => {
  test("is a press, but for Start, and only once", () => {
    const input = new Input(() => DEFAULT_KEYS);
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    Object.assign(navigator, { getGamepads: () => [{ connected: true, axes: [0, 0], buttons }] });
    const tapped = (inMenu = false): boolean => {
      input.pollPad(inMenu, 0);
      const was = input.tapped;
      input.used();
      return was;
    };
    tapped();
    const pressed = buttons.flatMap((b, i) => {
      b.pressed = true;
      const [first, held] = [tapped(), tapped()];
      b.pressed = false;
      tapped();
      expect(held).toBe(false);
      return first ? [i] : [];
    });
    expect(pressed).toEqual(buttons.flatMap((_, i) => (i === 9 ? [] : [i])));
    // Held since the menu, it is not a new one.
    buttons[3]!.pressed = true;
    expect([tapped(true), tapped()]).toEqual([false, false]);
    Object.assign(navigator, { getGamepads: () => [] });
  });
});

describe("a thumb on the page", () => {
  const touched = (): Input => {
    const input = new Input(() => DEFAULT_KEYS, "touch");
    input.thumbs.middle = 400;
    input.thumbs.spots = [{ a: "guard", x: 700, y: 200, r: 32 }];
    return input;
  };
  test("lets go of everything when a menu opens", () => {
    const input = touched();
    input.thumbs.down(1, 100, 200);
    input.thumbs.move(1, 140, 200);
    input.thumbs.down(2, 700, 200);
    expect(input.read()).toMatchObject({ x: 1, guard: true });
    input.release();
    expect(input.read()).toMatchObject({ x: 0, guard: false });
  });
  test("points nowhere while a key steers", () => {
    const input = touched();
    input.thumbs.down(1, 100, 200);
    input.thumbs.move(1, 140, 210);
    expect(input.read().thumb).toBeCloseTo(Math.atan2(10, 40));
    input.keyDown("KeyA");
    expect(input.read()).toMatchObject({ x: -1, thumb: undefined });
  });
  test("feels a heavy blow to its end, whatever light one comes after it", () => {
    const felt: number[] = [];
    Object.assign(navigator, { vibrate: (ms: number) => felt.push(ms) });
    const input = touched();
    input.rumble(1, 200);
    input.rumble(0.5, 40);
    input.rumble(1, 300);
    expect(felt).toEqual([200, 300]);
  });
  test("feels a perfect block as two beats, and nothing cuts the second one off", () => {
    const felt: (number | number[])[] = [];
    Object.assign(navigator, { vibrate: (ms: number | number[]) => felt.push(ms) });
    const input = touched();
    input.rumble(0.5, 60, true);
    input.rumble(1, 50);
    expect(felt).toEqual([[30, 45, 30]]);
  });
});

test("the size of the touch buttons stays within what fits on a phone", () => {
  expect([0.1, 1.1, 9, "large"].map((padSize) => parseSettings({ padSize }).padSize)).toEqual([0.8, 1.1, 1.3, 1]);
});

describe("records changed in two tabs", () => {
  test("keep the gestures learned in both, and nothing unknown", () => {
    const mine = parseRecords({ thumbs: ["slide", "nonsense", "walk"] });
    expect(mine.thumbs).toEqual(["walk", "slide"]);
    expect(mergeRecords(mine, parseRecords({ thumbs: ["glide"] })).thumbs).toEqual(["walk", "glide", "slide"]);
  });
  test("keep the best of each", () => {
    const a = records({ normal: done({ timeS: 280 }), feats: ["chain", "finish"], days: [{ day: 20261223, timeS: 310 }, { day: 20261224, timeS: 300 }] });
    const b = records({ normal: done({ timeS: 290 }), typhoon: done({ storm: "typhoon" }), feats: ["finish", "typhoon"], days: [{ day: 20261224, timeS: 270 }, { day: 20261225, timeS: 330 }] });
    const both = mergeRecords(a, b);
    expect(both).toEqual({
      normal: a.normal,
      typhoon: b.typhoon,
      today: null,
      feats: ["finish", "chain", "typhoon"],
      lessons: [],
      thumbs: [],
      pages: [],
      days: [{ day: 20261223, timeS: 310 }, { day: 20261224, timeS: 270 }, { day: 20261225, timeS: 330 }],
    });
    expect(mergeRecords(b, a)).toEqual(both);
  });
  test("lose nothing when storage gives nothing back", () => {
    const mine = records({ normal: done(), today: daily(20261224, 300), feats: ["finish"], days: [{ day: 20261224, timeS: 300 }] });
    expect(mergeRecords(mine, parseRecords(null))).toEqual(mine);
  });
});

test("a time just short of a minute is written as the next minute", () => {
  expect([59.94, 59.96, 119.97, 247.2, 0].map(clock)).toEqual(["0:59.9", "1:00.0", "2:00.0", "4:07.2", "0:00.0"]);
});

describe("a finished run", () => {
  test("of an older day does not replace the best of a later one", () => {
    const today = addRun(records(), daily(20261224, 300));
    expect(addRun(today, daily(20261220, 200))).toEqual(today);
  });
  test("of a later day takes over, even when slower", () => {
    const next = addRun(addRun(records(), daily(20261224, 300)), daily(20261225, 400));
    expect(next.today?.timeS).toBe(400);
    expect(next.days.map((d) => d.day)).toEqual([20261224, 20261225]);
  });
  test("counts only when it is faster, and only with damage on", () => {
    const first = addRun(records(), done({ timeS: 300 }));
    expect(addRun(first, done({ timeS: 310 }))).toEqual(first);
    expect(addRun(first, done({ timeS: 200, assisted: true }))).toEqual(first);
    expect(addRun(first, done({ timeS: 290 })).normal?.timeS).toBe(290);
  });
});
