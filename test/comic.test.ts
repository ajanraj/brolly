import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { ART, GRIDS, layOut, RATIO, shapeOf, typeFor, type Box, type GridId, type Layout, type Safe, type Shape } from "../src/comic/layout";
import { LETTERS } from "../src/comic/letters";
import { AT_REST_S, CLOSE, crept, jolt, PAGES, startsS, type Page } from "../src/comic/pages";
import { GUARD_MOST_S, GUARD_S, PANEL_S, PAUSE_S, Reader, SKIP_S, THUMB_GUARD_S, type ReaderHooks } from "../src/comic/reader";
import { mergeRecords, PAGE_IDS } from "../src/records";
import { parseRecords, parseSettings } from "../src/settings";
import { WAVES } from "../src/sim/levels";

const panels = PAGES.flatMap((p) => p.panels);

describe("the script", () => {
  test("has a page before every wave, and a frame for every panel on every shape of screen", () => {
    expect(PAGES.length).toBe(WAVES.length);
    for (const p of PAGES) for (const shape of Object.keys(RATIO) as Shape[]) expect([p.grid as string, shape as string, Number(GRIDS[p.grid][shape].length)]).toEqual([p.grid, shape, p.panels.length]);
  });
  test("is short: nine words to a panel at most, and never a page without words or a picture without a painting", () => {
    for (const p of panels) {
      const words = (p.says ?? []).flatMap((s) => s.text.split(" "));
      expect(words.length).toBeLessThanOrEqual(9);
      // Whoever cannot see a silent panel is told what it shows.
      expect(words.length > 0 || Boolean(p.alt)).toBe(true);
      expect(existsSync(new URL(`../src/comic/${p.pic}.webp`, import.meta.url))).toBe(true);
    }
    for (const page of PAGES) expect(page.panels.some((p) => p.says?.length || p.brushed)).toBe(true);
    expect(new Set(panels.map((p) => p.pic)).size).toBe(panels.length);
  });
  test("never says what the bed is", () => {
    for (const p of panels) for (const s of p.says ?? []) expect(s.text).not.toMatch(/\bbed\b|blanket|under the cat/i);
  });
  test("has a brush stroke for every letter it paints", () => {
    for (const p of panels) for (const ch of p.brushed?.text ?? "") expect(LETTERS[ch]).toBeDefined();
  });
  test("never uses one grid twice in a row", () => {
    PAGES.forEach((p, i) => expect(p.grid).not.toBe(PAGES[i + 1]?.grid as GridId));
  });
});

// ------------------------------------------------------------------ Layouts

const NONE: Safe = { top: 0, left: 0, right: 0, bottom: 0 };
const NOTCH: Safe = { top: 0, left: 59, right: 59, bottom: 21 };
const SCREENS: [w: number, h: number, dpr: number, safe?: Safe][] = [
  [852, 353, 3], [852, 353, 3, NOTCH], [667, 331, 2], [667, 375, 2], [640, 320, 2], [844, 390, 3, NOTCH], [915, 372, 2.625], [932, 430, 3, NOTCH],
  [393, 660, 3], [375, 553, 2], [360, 640, 3], [320, 568, 2], [412, 892, 2.625], [393, 852, 3, { top: 59, left: 0, right: 0, bottom: 34 }],
  [820, 1106, 2], [768, 954, 2], [1180, 750, 2], [1024, 768, 1], [900, 900, 1],
  [1280, 800, 1], [1366, 768, 1], [1440, 789, 2], [1920, 950, 1], [2560, 1300, 1], [3440, 1300, 1], [700, 500, 1],
];
/** A little wider than the typeface is. */
const measure = (text: string, size: number): number => text.length * size * 0.52;
const over = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const all = (check: (l: Layout, name: string, w: number, h: number, dpr: number, safe: Safe) => void): void => {
  for (const touch of [true, false])
    for (const [w, h, dpr, safe = NONE] of SCREENS) PAGES.forEach((p, i) => check(layOut(p, w, h, safe, dpr, measure, touch), `page ${i + 1} at ${w}x${h}`, w, h, dpr, safe));
};

describe("a page on any screen", () => {
  test("keeps its panels and its words inside, clear of the notch", () => {
    all((l, name, w, h, _, safe) => {
      const inside = (b: Box, slack = 0): boolean => b.x >= safe.left - slack && b.y >= safe.top - slack && b.x + b.w <= w - safe.right + slack && b.y + b.h <= h - safe.bottom + slack;
      for (const p of l.panels) {
        expect([name, p.panel.pic, inside(p.box, 0.01)]).toEqual([name, p.panel.pic, true]);
        for (const b of p.words) expect([name, b.lines, inside(b, 0.01)]).toEqual([name, b.lines, true]);
      }
      expect(inside(l.corner, 0.01)).toBe(true);
    });
  });
  test("never lays words over other words, or over the seal and the pause button", () => {
    all((l, name) => {
      const words = l.panels.flatMap((p) => p.words);
      words.forEach((a, i) => {
        expect([name, a.lines, over(a, l.corner)]).toEqual([name, a.lines, false]);
        for (const b of words.slice(i + 1)) expect([name, a.lines, b.lines, over(a, b)]).toEqual([name, a.lines, b.lines, false]);
      });
    });
  });
  test("sets nothing smaller than 14, and lets a finger hit the corner", () => {
    all((l, _, w, h) => {
      expect(typeFor(w, h)).toBeGreaterThanOrEqual(14);
      for (const p of l.panels) for (const b of p.words) expect(b.size).toBeGreaterThanOrEqual(14);
      expect(Math.min(l.corner.w, l.corner.h)).toBeGreaterThanOrEqual(44);
    });
  });
  test("never cuts a painting narrower or flatter than it was painted for, or shows more than there is", () => {
    all((l, name) => {
      for (const { box, crop, panel } of l.panels) {
        const k = box.w / box.h;
        const [least, most] = panel.story === CLOSE || panel.pic === "8-c" ? [1.04, 1.71] : [0.83, 1.93];
        expect([name, panel.pic, k, k > least! && k < most!]).toEqual([name, panel.pic, k, true]);
        expect(crop.x >= 0 && crop.y >= 0 && crop.x + crop.w <= ART.w && crop.y + crop.h <= ART.h).toBe(true);
        // Room for the picture to creep.
        const by = panel.move?.t === "push" ? panel.move.by : [0, 0];
        expect(crop.x + by[0]! >= 0 && crop.y + by[1]! >= 0 && crop.x + crop.w + by[0]! <= ART.w && crop.y + crop.h + by[1]! <= ART.h).toBe(true);
      }
    });
  });
  test("keeps the pixels of a painting even: whole ones, halves or quarters", () => {
    all((l, name) => {
      for (const { crop, panel } of l.panels) expect([name, panel.pic, (crop.scale * 4) % 1]).toEqual([name, panel.pic, 0]);
    });
  });
  test("knows the four shapes", () => {
    expect([shapeOf(852, 353), shapeOf(1280, 800), shapeOf(820, 1106), shapeOf(393, 660)]).toEqual(["wide", "desk", "slate", "tall"]);
  });
});

describe("time on a page", () => {
  const page = PAGES[0]!;
  test("is longer for more words, and panels come one after another", () => {
    const s = startsS(page, false);
    expect(s.length).toBe(page.panels.length + 1);
    s.forEach((v, i) => i && expect(v).toBeGreaterThan(s[i - 1]!));
    const silent: Page = { ...page, panels: page.panels.map(({ pic }) => ({ pic })) };
    expect(startsS(silent, false).at(-1)!).toBeLessThan(s.at(-1)!);
    // Nobody is kept from the fight for long.
    for (const p of PAGES) expect(startsS(p, false).at(-1)!).toBeLessThan(12);
  });
  test("with less motion everything is there at once, at rest, for as long as it takes to read", () => {
    const s = startsS(page, true);
    expect(s.slice(0, -1).every((v) => v === 0)).toBe(true);
    expect(s.at(-1)!).toBeGreaterThan(5);
    for (const p of panels) {
      expect(jolt(p.move, AT_REST_S)).toEqual([0, 0]);
      expect(crept(p.move, AT_REST_S)).toEqual(p.move?.t === "push" ? [...p.move.by] : [0, 0]);
    }
  });
});

// ------------------------------------------------------------------ Turning the pages

const STARTS = [0.3, 2, 4, 7];
/** A reader with a book that is made of nothing but a list of what was asked of it. */
const desk = (o: Partial<ReaderHooks> & { met?: () => number[]; late?: boolean } = {}) => {
  const log: string[] = [];
  const met: number[] = [];
  const got = new Set<number>();
  let rings: number[] = [];
  const seals: string[] = [];
  const book = {
    flashK: 1,
    has: () => true,
    ready: (n: number) => got.has(n),
    fetch: (n: number) => (o.late ? new Promise<boolean>(() => {}) : (got.add(n), Promise.resolve(true))),
    drop: (n: number) => void got.delete(n),
    open: (n: number, still: boolean) => (log.push(`open ${n}`), still ? [0, 0, 0, 7] : STARTS),
    blank: () => {},
    close: () => void log.push("close"),
    land: (i: number) => (log.push(`land ${i}`), [["paper", 0]] as const),
    draw: (_: number, ring: number, seal: string) => (rings.push(ring), void seals.push(seal)),
    resize: () => {},
    onSeal: (x: number) => x > 800,
  };
  const reader = new Reader({
    load: () => Promise.resolve(book),
    on: () => true,
    met: () => met,
    learn: (n) => met.push(n),
    touch: () => true,
    still: () => false,
    flash: () => 1,
    heard: () => {},
    covers: () => {},
    closed: () => log.push("closed"),
    ...o,
  });
  const run = (s: number, pad = false): void => {
    for (let i = 0; i < Math.round(s * 60) && reader.isOpen; i++) reader.step(1 / 60, pad);
  };
  return { reader, log, met, run, seal: () => seals.at(-1), rings: () => rings.splice(0), prepare: async (...ns: number[]) => { for (const n of ns) reader.prepare(n); await new Promise((r) => setTimeout(r)); } };
};
const tap = (r: Reader): void => {
  r.down("Space");
  r.lift("Space");
};

describe("when a page is shown", () => {
  test("once before its wave, not on another try, and not in a later run", async () => {
    const { reader, met, run, prepare } = desk();
    await prepare(1, 2);
    expect(reader.wave(0)).toBe(true);
    expect(reader.holdsWave).toBe(true);
    run(20);
    expect([reader.isOpen, met]).toEqual([false, [1]]);
    expect(reader.wave(0)).toBe(false);
    expect(reader.wave(1)).toBe(true);
    run(20);
    reader.leaveRun();
    await prepare(1, 2);
    expect([reader.wave(0), reader.wave(1)]).toEqual([false, false]);
  });
  test("not on a retry either when its pictures only came during the first try", async () => {
    const { reader, prepare } = desk();
    expect(reader.wave(0)).toBe(false);
    await prepare(1);
    expect(reader.wave(0)).toBe(false);
  });
  test("late, ahead of the next one, when its pictures only came during its wave", async () => {
    const { reader, log, met, run, prepare } = desk();
    reader.wave(0);
    await prepare(2);
    expect(reader.wave(1)).toBe(true);
    run(20);
    expect([log.filter((l) => l.startsWith("open")), met, reader.isOpen]).toEqual([["open 1", "open 2"], [1, 2], false]);
  });
  test("but never out of order: two waves late, it is left to the menu", async () => {
    const { reader, log, run, prepare } = desk();
    reader.wave(0);
    reader.wave(1);
    await prepare(1, 2, 3);
    reader.wave(2);
    run(30);
    expect(log.filter((l) => l.startsWith("open"))).toEqual(["open 2", "open 3"]);
  });
  test("never without its pictures, and then it is not counted as met", () => {
    const { reader, met } = desk({ late: true });
    reader.prepare(1);
    expect([reader.wave(0), reader.isOpen, met]).toEqual([false, false, []]);
  });
  test("not to somebody dropped into the middle of a story they never began, whatever the storm", async () => {
    const { reader, prepare } = desk();
    await prepare(5);
    expect(reader.wave(4)).toBe(false);
    const { reader: other, prepare: get } = desk();
    await get(5);
    other.wave(0);
    expect(other.wave(4)).toBe(true);
  });
  test("not with the switch turned off", async () => {
    let on = true;
    const { reader, prepare } = desk({ on: () => on });
    await prepare(1);
    on = false;
    expect(reader.wave(0)).toBe(false);
  });
  test("no longer, once the switch is turned off while it is up", async () => {
    let on = true;
    const { reader, run, met, prepare } = desk({ on: () => on });
    await prepare(1);
    reader.wave(0);
    run(0.2);
    on = false;
    run(0.02);
    expect([reader.isOpen, met]).toEqual([false, [1]]);
  });
  test("again after it was left half way, because it has not been met", async () => {
    const { reader, met, run, prepare } = desk();
    await prepare(1);
    reader.wave(0);
    run(1);
    reader.leaveRun();
    expect([reader.isOpen, met]).toEqual([false, []]);
    await prepare(1);
    expect(reader.wave(0)).toBe(true);
  });
});

describe("presses on a page", () => {
  const up = async (touch = true) => {
    const d = desk({ touch: () => touch });
    await d.prepare(1);
    d.reader.wave(0);
    return d;
  };
  test("each brings the next panel, and the one after the last ends the page", async () => {
    const { reader, log, run } = await up();
    run(THUMB_GUARD_S + 0.02);
    for (let i = 0; i < 2; i++) {
      tap(reader);
      // Meant to bring the panel that is there already.
      tap(reader);
      run(PANEL_S + 0.02);
    }
    expect(log.filter((l) => l.startsWith("land"))).toEqual(["land 0", "land 1", "land 2"]);
    expect(reader.isOpen).toBe(true);
    tap(reader);
    expect(reader.isOpen).toBe(false);
  });
  test("from keys, mouse or gamepad count sooner, and every one of them brings a panel", async () => {
    const { reader, log, run } = await up(false);
    run(GUARD_S - 0.05);
    // Meant for the fight. It does not put off the next one.
    tap(reader);
    run(0.07);
    tap(reader);
    tap(reader);
    expect(log.filter((l) => l.startsWith("land"))).toEqual(["land 0", "land 1", "land 2"]);
  });
  test("held down on a panel that has just come by itself turn nothing, but skip the page", async () => {
    const { reader, log, run } = await up();
    run(STARTS[1]! + 0.05);
    reader.down("Space");
    expect(log.at(-1)).toBe("land 1");
    run(SKIP_S + 0.02);
    expect(reader.isOpen).toBe(false);
  });
  test("of thumbs that are still fighting do nothing until they pause, but the seal goes down under every one", async () => {
    const { reader, log, run, seal } = await up();
    for (let s = 0; s < 1.5; s += 0.2) {
      tap(reader);
      run(0.05);
      expect(seal()).toBe("down");
      run(0.15);
    }
    expect([seal(), log]).toEqual(["pale", ["open 1", "land 0"]]);
    run(PAUSE_S);
    expect(seal()).toBe("up");
    tap(reader);
    expect(log.at(-1)).toBe("land 1");
  });
  test("get through in the end, however fast they come", async () => {
    const { reader, log, run } = await up();
    for (let s = 0; s < GUARD_MOST_S + 0.2; s += 0.1) {
      tap(reader);
      run(0.1);
    }
    expect(log).toContain("land 1");
  });
  test("on the stick's side count as taps only, so a thumb that comes back to the stick turns nothing", async () => {
    const { reader, log, run } = await up();
    const landed = (): number => log.filter((l) => l.startsWith("land")).length;
    run(THUMB_GUARD_S + 0.02);
    // It lands and steers.
    reader.down("Finger1", { x: 100, y: 200 });
    reader.move("Finger1", 130, 200);
    reader.lift("Finger1");
    // It lands and rests.
    reader.down("Finger1", { x: 100, y: 200 });
    run(SKIP_S + 0.1);
    reader.lift("Finger1");
    expect([landed(), reader.isOpen]).toEqual([1, true]);
    reader.down("Finger1", { x: 100, y: 200 });
    reader.move("Finger1", 104, 200);
    reader.lift("Finger1");
    expect(landed()).toBe(2);
  });
  test("on the seal are whole ones on either side", async () => {
    const { reader, run } = await up();
    run(THUMB_GUARD_S + 0.02);
    reader.down("Finger1", { x: 820, y: 300 });
    run(SKIP_S + 0.1);
    expect(reader.isOpen).toBe(false);
  });
  test("that rest on the stick's side do not keep a page that is over", async () => {
    const { reader, run } = await up();
    run(1);
    reader.down("Finger1", { x: 100, y: 200 });
    run(STARTS.at(-1)!);
    expect(reader.isOpen).toBe(false);
  });
  test("do nothing in the first moment, when they were still meant for the fight", async () => {
    const { reader, log, run } = await up();
    run(0.1);
    tap(reader);
    expect(log).toEqual(["open 1"]);
    // Held on from the fight, a key does not skip the page.
    reader.down("KeyJ");
    run(SKIP_S * 2);
    expect(reader.isOpen).toBe(true);
  });
  test("held for half a second skip the page, with a ring that fills", async () => {
    const { reader, run, rings, met } = await up();
    run(THUMB_GUARD_S + 0.02);
    rings();
    reader.down("Finger1");
    run(SKIP_S - 0.05);
    const seen = rings();
    expect([seen[0]! < 0.01, seen.at(-1)! > 0.8, reader.isOpen]).toEqual([true, true, true]);
    run(0.1);
    expect([reader.isOpen, met]).toEqual([false, [1]]);
  });
  test("let go in time show no ring any more", async () => {
    const { reader, run, rings } = await up();
    run(THUMB_GUARD_S + 0.02);
    reader.down("Mouse0");
    run(0.3);
    reader.lift("Mouse0");
    rings();
    run(0.1);
    expect(rings().every((r) => r === 0)).toBe(true);
  });
  test("work from a gamepad, once for each press", async () => {
    const { log, run } = await up();
    run(THUMB_GUARD_S + 0.02);
    run(0.2, true);
    run(0.1);
    expect(log.filter((l) => l.startsWith("land")).length).toBe(2);
  });
  test("are not needed", async () => {
    const { reader, run } = await up();
    run(STARTS.at(-1)! - 0.1);
    expect(reader.isOpen).toBe(true);
    run(0.2);
    expect(reader.isOpen).toBe(false);
  });
});

describe("reading the story again", () => {
  const later = (): Promise<void> => new Promise((r) => setTimeout(r));
  test("shows the pages met one after another, then goes back to the menu, and teaches nothing", async () => {
    const { reader, log, met, run } = desk();
    met.push(1, 2);
    reader.again([1, 2]);
    await later();
    run(STARTS.at(-1)! + 0.1);
    await later();
    run(STARTS.at(-1)! + 0.1);
    await later();
    expect(log.filter((l) => /open|closed/.test(l))).toEqual(["open 1", "open 2", "closed"]);
    expect([reader.isOpen, met]).toEqual([false, [1, 2]]);
  });
  test("gives a waiting page back where it was", async () => {
    const { reader, log, run, met, prepare } = desk();
    met.push(1);
    await prepare(2);
    reader.wave(1);
    run(2.5);
    reader.again([1]);
    expect(reader.holdsWave).toBe(true);
    await later();
    reader.stopAgain();
    expect([reader.isOpen, reader.holdsWave, reader.rereads, log.at(-1)]).toEqual([true, true, false, "land 1"]);
  });
  test("does not wait for ever for a page that does not come", () => {
    const { reader, run } = desk({ late: true });
    reader.again([1, 2]);
    run(30);
    expect(reader.isOpen).toBe(false);
  });
});

describe("what is stored", () => {
  test("the pages met, whatever was made of them in the meantime", () => {
    expect(PAGE_IDS.length).toBe(12);
    expect(parseRecords({ pages: [3, "2", 1, 99, -1, null, 1.5, 3] }).pages).toEqual([1, 3]);
    for (const pages of [undefined, null, 4, "1", { 0: 1 }]) expect(parseRecords({ pages }).pages).toEqual([]);
  });
  test("two tabs keep what either has met", () => {
    expect(mergeRecords(parseRecords({ pages: [1, 2] }), parseRecords({ pages: [2, 3] })).pages).toEqual([1, 2, 3]);
  });
  test("the switch, on unless it was turned off", () => {
    expect([parseSettings(null).pages, parseSettings({ pages: false }).pages, parseSettings({ pages: "no" }).pages]).toEqual([true, false, true]);
  });
});
