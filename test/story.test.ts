import { describe, expect, test } from "bun:test";
import { newEnemy } from "../src/sim/enemies";
import type { Game } from "../src/sim/game";
import { ARENAS, ROOF_Y, WAVES, WORLD_H, WORLD_W } from "../src/sim/levels";
import { NO_INPUT, type Controls } from "../src/sim/types";
import { CAT_HALF_W } from "../src/sim/player";
import { CARD_FULL_S, HOOP_PLACE, place8, RING, SEEKER, Story, type Cue } from "../src/view/story";
import { ClearedWords } from "../src/view/banner";
import { bot } from "./bot";
import { DT, quiet, saved } from "./helpers";

const FRAME_S = 1 / 60;

/** A game with its story, run together as the page does. */
const together = (g: Game, story = new Story(g)) => {
  const heard: Cue[] = [];
  const frame = (c: Controls = NO_INPUT): void => {
    g.advance(FRAME_S, c);
    for (const e of g.events.splice(0)) story.on(e);
    story.step(FRAME_S);
    heard.push(...story.cues.splice(0));
  };
  return {
    g,
    story,
    heard,
    frame,
    until: (done: () => boolean, c?: Controls): void => {
      for (let i = 0; !done(); i++) {
        if (i > 60 * 60) throw new Error("It never happened.");
        frame(c);
      }
    },
  };
};

const LAST = WAVES.length - 1;
/** The Thunderhead beaten by one blow, with the cat standing at x. */
const beaten = (x: number, brief: boolean, viewW = 480) => {
  const g = quiet();
  g.viewW = viewW;
  g.startRun(saved(LAST));
  const p = g.player;
  p.x = p.px = p.safeX = x;
  p.y = p.py = p.safeY = g.floorAt(x);
  g.arrivals = [];
  const boss = { ...newEnemy(900, "boss", Math.min(600, x + 40), 240, 0.5), state: "stunned" as const, hp: 1, span: 9 };
  g.enemies = [boss];
  g.strike(boss, 1, 0);
  const t = together(g);
  t.story.brief = brief;
  t.frame();
  expect(g.mode).toBe("win");
  return t;
};

const PLACES = [30, 82, 160, 320, 480, 558, 610];
const VIEWS = [400, 480, 620];
/** Every place on the roofs a cat may have won from, in every width of view. */
const ANYWHERE = VIEWS.flatMap((w) => Array.from({ length: 59 }, (_, i) => [30 + i * 10, w] as const));

describe("after the last blow", () => {
  test("a later finish keeps the old time of the card, and needs no press", () => {
    const { g, story, until, heard } = beaten(320, true);
    until(() => {
      if (g.modeS > 0) expect(story.cardS).toBeCloseTo(Math.min(g.modeS, Math.max(2.999, g.modeS)), 2);
      expect(story.end?.key ?? null).toBeNull();
      return g.modeS >= 6;
    });
    expect(story.cardS).toBeCloseTo(g.modeS, 5);
    expect(heard.some((c) => c.t === "home")).toBe(true);
  });

  test("a press while the card is still filling up completes it, and the way back is offered at once", () => {
    for (const brief of [true, false]) {
      const { story, until, frame } = beaten(320, brief);
      until(() => story.cardS >= 4);
      expect(story.offersTitle).toBe(false);
      story.press();
      frame();
      expect(story.cardS).toBeWithin(CARD_FULL_S, CARD_FULL_S + 2 * FRAME_S);
      expect(story.offersTitle).toBe(true);
      const from = story.cardS;
      // Pressing on changes nothing more.
      for (let i = 0; i < 30; i++) {
        story.press();
        frame();
      }
      expect(story.cardS).toBeCloseTo(from + 30 * FRAME_S, 5);
    }
  });

  test("once the card is unrolled no single press is lost: it brings up the rest of the card, or a jump leads back to the title", () => {
    /** What one press at this moment of the card does, taken as the page takes it. */
    const pressedAt = (cardS: number): string => {
      const { story, until, frame } = beaten(320, true);
      until(() => story.cardS >= cardS);
      if (story.offersTitle) return "title";
      const was = story.cardS;
      story.press();
      frame();
      return story.cardS > was + 2 * FRAME_S && story.offersTitle ? "full card" : "nothing";
    };
    expect([3.6, 4.2, 4.6, 4.9, 5.2, 5.5].map(pressedAt)).toEqual(["full card", "full card", "full card", "title", "title", "title"]);
  });

  test("whoever keeps jumping through the ending still sees the whole card for a second", () => {
    for (const brief of [true, false])
      for (const everyS of [0.25, 0.4, 0.6]) {
        const { story, frame } = beaten(320, brief);
        let shown = 0;
        let full = 0;
        for (let s = 0; !story.left; s += FRAME_S) {
          expect(s).toBeLessThan(12);
          // Taken as the page takes it.
          if (s % everyS < FRAME_S) {
            story.leave();
            story.press();
          }
          frame();
          if (story.cardS > 3) shown += FRAME_S;
          if (story.offersTitle) full += FRAME_S;
        }
        expect(full).toBeWithin(0.95, 1.1);
        expect(shown).toBeWithin(1.45, 2.2);
      }
  });

  test("a jump on a card that has filled by itself leaves at once, and no press makes anyone wait longer than that", () => {
    const { story, until } = beaten(320, true);
    until(() => story.offersTitle);
    expect(story.left).toBe(false);
    story.leave();
    expect(story.left).toBe(true);
    const late = beaten(320, true);
    late.until(() => late.story.cardS >= 4.6);
    late.story.press();
    late.frame();
    late.story.leave();
    late.until(() => late.story.left);
    expect(late.g.modeS).toBeLessThan(CARD_FULL_S + 2 * FRAME_S);
  });

  test("going over the storm's head on a later finish the bed can be followed, and the card is still on time", () => {
    for (const [x, w] of ANYWHERE) {
      const { g, story, until, heard } = beaten(x, true, w);
      until(() => story.end!.drum !== null);
      const from = g.modeS;
      const { storm } = story.end!;
      if ((story.bed?.x ?? 284) < storm.x === x < storm.x) continue;
      let was = story.end!.drum!;
      until(() => {
        const { drum, wake } = story.end!;
        // It used to cross in five frames.
        expect(Math.hypot(drum!.x - was.x, drum!.y - was.y)).toBeLessThan(20);
        if (g.modeS - from > 0.1) expect(wake.length).toBeGreaterThan(2);
        was = drum!;
        return drum!.aside === 1;
      });
      expect(g.modeS - from).toBeGreaterThan(0.65);
      until(() => story.pictureUp);
      expect(g.modeS).toBeLessThan(2.85);
      expect(heard.slice(-3).map((c) => c.t)).toEqual(["home", "leaves", "sleep"]);
      until(() => story.cardS > 3);
      expect(g.modeS).toBeCloseTo(3, 1);
    }
  });

  test("a hammered lunge hurries the first finish along, but never gives the drum before the key could be read", () => {
    const { g, story, until, heard } = beaten(320, false);
    let keyFrom = Infinity;
    until(() => {
      story.press();
      if (story.end?.key) keyFrom = Math.min(keyFrom, g.modeS);
      // Given, there is nothing left to ask for.
      return keyFrom < Infinity && !story.end?.key;
    });
    expect(heard.some((c) => c.t === "gift")).toBe(false);
    expect(keyFrom).toBeLessThan(1.3);
    expect(g.modeS - keyFrom).toBeGreaterThanOrEqual(0.35 - FRAME_S);
    expect(g.modeS - keyFrom).toBeLessThan(0.45);
    until(() => {
      story.press();
      return story.cardS >= 3;
    });
    // However fast, the drum was home before the view was covered.
    expect(heard.findIndex((c) => c.t === "home")).toBeLessThan(heard.findIndex((c) => c.t === "sleep"));
    expect(g.modeS).toBeLessThan(3.5);
  });

  test("without a press the storm takes the drum itself, six seconds after it was offered", () => {
    const { g, story, until, heard } = beaten(320, false);
    until(() => heard.some((c) => c.t === "gift"));
    expect(g.modeS).toBeCloseTo(9.6, 1);
    expect(heard.find((c) => c.t === "gift")).toMatchObject({ hauled: true });
    expect(story.cardS).toBeLessThan(3);
    until(() => story.cardS >= 5);
    // The card unrolled two seconds ago.
    expect(g.modeS).toBeLessThan(17.5);
  });

  test.each([true, false])("everything is heard once, and in order. Finished before: %p", (brief) => {
    const { story, until, heard } = beaten(200, brief);
    until(() => story.cardS >= 5);
    const back = Array.from({ length: 7 }, (_, n) => `drumBack${n}`);
    expect(heard.map((c) => (c.t === "drumBack" ? c.t + c.n : c.t))).toEqual(["drumsFall", "sits", ...back, "bed", "gift", "home", "leaves", "sleep"]);
  });

  test.each(PLACES.flatMap((x) => VIEWS.map((w) => [x, w] as const)))("there is room for a cat at %i in a view %i wide", (x, w) => {
    const t = beaten(x, false, w);
    t.until(() => t.story.end?.key !== null && t.g.modeS > 1);
    const { g, story } = t;
    const { storm, drum } = story.end!;
    expect(storm.x).toBeWithin(203, 438);
    expect(Math.abs(storm.x - x)).toBeGreaterThanOrEqual(117);
    expect(storm.y).toBe(ROOF_Y);
    expect(storm.face).toBe(x < storm.x ? -1 : 1);
    // On a roof, and clear of the side of a higher one.
    expect(g.arena.roofs.some((b) => drum!.x > b.x && drum!.x < b.x + b.w && drum!.y === b.y - 12)).toBe(true);
    for (const off of [-11, 11]) expect(g.floorAt(drum!.x + off)).toBeGreaterThanOrEqual(g.floorAt(drum!.x));
    const cam = g.camX + story.pan;
    expect(cam).toBeWithin(0, 641 - w);
    for (const seen of [storm.x - 73, storm.x + 73, drum!.x, x - 8, x + 8]) expect(seen).toBeWithin(cam, cam + w);
  });

  test("a cat beaten off its feet still finds the drum beside it once it is down", () => {
    const t = beaten(300, false);
    Object.assign(t.g.player, { y: 180, vx: 60, vy: -250, grounded: false });
    // The page hears of the blow with the cat already in the air.
    t.story.on({ t: "win", x: 330, y: 240 });
    t.until(() => t.story.end?.key !== null && t.g.modeS > 1);
    expect(t.g.player.grounded).toBe(true);
    expect(Math.abs(t.story.end!.drum!.x - t.story.cat!.x)).toBeCloseTo(34, 5);
  });

  test("nothing jumps from one frame to the next", () => {
    for (const x of PLACES) {
      const { g, story, until } = beaten(x, false);
      let was = story.end!;
      until(() => {
        const now = story.end!;
        for (const v of [story.dawn, story.pan, story.wipe, story.cardS, story.cat?.angle ?? 0, now.storm.x, now.storm.up, ...now.storm.look, now.storm.lid]) expect(v).toBeFinite();
        if (now.homeS === null && g.modeS > 0.5) expect(story.rain).toBeCloseTo(0.4, 5);
        const step = Math.hypot(now.storm.x - was.storm.x, now.storm.up - was.storm.up);
        if (was.homeS === null) expect(step).toBeLessThan(12);
        if (now.drum && was.drum) expect(Math.hypot(now.drum.x - was.drum.x, now.drum.y - was.drum.y)).toBeLessThan(26);
        if (now.loose.length === was.loose.length) for (const [i, d] of now.loose.entries()) expect(Math.hypot(d.x - was.loose[i]!.x, d.y - was.loose[i]!.y)).toBeLessThan(34);
        was = now;
        return g.modeS > 10.5;
      });
    }
  });

  test("the bed turns over in plain sight, clear of the other drums, once the seven are back and nothing else moves", () => {
    for (const [x, w] of ANYWHERE) {
      const { g, story, until } = beaten(x, false, w);
      until(() => story.end!.drum !== null);
      const { storm, back, loose } = story.end!;
      expect([back, loose.length]).toEqual([7, 0]);
      const from = g.modeS;
      until(() => {
        const { x: at, y, left, aside } = story.end!.drum!;
        const beside = Math.abs(at - storm.x) - RING.rx - RING.drum;
        const above = storm.y - RING.up - RING.ry - RING.drum - y;
        // While it turns nothing hangs behind it. After that it may pass, but over the storm's head and not across its face.
        if (left > 0 && left < 1.5) expect(beside).toBeGreaterThan(15);
        else if (left === 0) expect(Math.max(beside, above)).toBeGreaterThan(-12);
        return aside === 1;
      });
      expect(g.modeS - from).toBeGreaterThan(0.7);
      expect(story.end!.storm).toMatchObject({ x: storm.x, up: 0 });
    }
  });

  test("the cat gives the drum from the top of a roof, wherever it stands", () => {
    for (const [x, w] of ANYWHERE) {
      const { g, story, until } = beaten(x, false, w);
      until(() => story.end!.key !== null);
      // Not before the key could be read.
      until(() => {
        story.press();
        return story.end!.key === null;
      });
      until(() => story.end!.homeS !== null);
      const cat = story.cat!;
      for (const side of [-CAT_HALF_W, 0, CAT_HALF_W]) expect([x, w, g.floorAt(cat.x + side)]).toEqual([x, w, cat.y]);
      expect(g.arena.roofs.some((b) => b.y === cat.y && cat.x > b.x && cat.x < b.x + b.w)).toBe(true);
    }
  });

  test("a drum nobody gives back is dragged over the tiles on a cord that always comes down to it, and lifted into the hoop", () => {
    for (const [x, w] of ANYWHERE) {
      const { g, story, until, frame } = beaten(x, false, w);
      until(() => story.end!.cord !== null);
      let was = story.end!.drum!;
      let highest = Infinity;
      while (story.end!.homeS === null) {
        const { drum, cord } = story.end!;
        highest = Math.min(highest, cord!.y);
        // Once it has hold of the drum the cord never bends below it, whichever roof that is on.
        if (Math.hypot(drum!.x - cord!.x, drum!.y - cord!.y) < 6.5) expect([x, w, cord!.viaY <= drum!.y + 0.5]).toEqual([x, w, true]);
        // Never into the tiles, nor through the side of a roof.
        for (const off of [-8, 0, 8]) expect(g.floorAt(drum!.x + off) - drum!.y).toBeGreaterThan(8);
        expect(Math.hypot(drum!.x - was.x, drum!.y - was.y)).toBeLessThan(26);
        was = drum!;
        frame();
      }
      // The hook was thrown over, not poked across.
      expect(highest).toBeLessThan(ROOF_Y - 85);
      const hung = place8(HOOP_PLACE, RING.rx, RING.ry);
      const { storm } = story.end!;
      expect(Math.hypot(was.x - (storm.x - hung[0] * storm.face), was.y - (storm.y - RING.up + hung[1]))).toBeLessThan(6);
    }
  });

  test("the drum and its key keep clear of the lightning rod, whose charge is out by the time the storm sits", () => {
    for (const [x, w] of ANYWHERE) {
      const { g, story, until } = beaten(x, false, w);
      g.rodS = 9;
      expect(story.rodS).toBeGreaterThan(0);
      until(() => story.end!.storm.settled > 0);
      expect(story.rodS).toBe(0);
      until(() => story.end!.key !== null);
      expect([x, w, Math.abs(story.end!.drum!.x - g.arena.rod!.x) >= 26]).toEqual([x, w, true]);
    }
  });

  test.each([[30, 584], [545, 480], [545, 620], [610, 620]])("a window made narrow with the cat at %i in a view %i wide shows the cat and the drum, and after the gift the ring", (x, w) => {
    const { g, story, until } = beaten(x, false, w);
    until(() => story.end!.key !== null);
    g.viewW = 400;
    const inView = (at: number): void => expect(at).toBeWithin(g.camX + story.pan, g.camX + story.pan + g.viewW);
    const { drum } = story.end!;
    for (const at of [story.cat!.x - 8, story.cat!.x + 8, drum!.x - 17, drum!.x + 17]) inView(at);
    let was = g.camX + story.pan;
    until(() => {
      story.press();
      const now = g.camX + story.pan;
      expect(Math.abs(now - was)).toBeLessThan(12);
      was = now;
      return story.end!.homeS !== null;
    });
    for (const off of [-73, 73]) inView(story.end!.storm.x + off);
  });

  test("the drum has some way to fly", () => {
    for (const [x, w] of ANYWHERE) {
      const { story, until } = beaten(x, false, w);
      until(() => story.end!.key !== null);
      const { storm, drum } = story.end!;
      expect([x, w, Math.abs(storm.x - drum!.x) - RING.rx > 40]).toEqual([x, w, true]);
    }
  });

  test("no two of the seven come to lie in one place, nor on the bed, nor under the storm", () => {
    for (const [x, w] of ANYWHERE) {
      const { g, story, until } = beaten(x, true, w);
      until(() => g.modeS >= 0.68);
      const { loose, storm } = story.end!;
      const lies = loose.map((d) => d.x).sort((a, b) => a - b);
      expect(lies).toHaveLength(7);
      for (const [i, at] of lies.entries()) {
        if (i > 0) expect(at - lies[i - 1]!).toBeGreaterThanOrEqual(14);
        expect(Math.abs(at - story.bed!.x)).toBeGreaterThanOrEqual(27);
        expect(Math.abs(at - storm.x)).toBeGreaterThanOrEqual(70);
        expect([-10, 10].map((r) => g.floorAt(at + r))).toEqual([g.floorAt(at), g.floorAt(at)]);
        expect(at).toBeWithin(0, WORLD_W);
      }
    }
  });

  test("the sky waits until the last drum has been heard", () => {
    const { story, until } = beaten(320, false);
    until(() => (story.end?.homeS ?? 0) > 0.5);
    expect(story.dawn).toBe(0);
    until(() => story.dawn === 1);
    expect(story.wipe).toBe(0);
  });

  test("the title starts from nothing", () => {
    const t = beaten(320, true);
    t.until(() => t.story.pictureUp);
    expect(t.story.holdsInput).toBe(true);
    t.g.toTitle();
    expect(t.story.pictureUp).toBe(false);
    t.frame();
    expect(t.story.holdsInput).toBe(false);
    expect([t.story.end, t.story.cat, t.story.dawn, t.story.wipe, t.story.pan, t.story.rain]).toEqual([null, null, 0, 0, 0, 1]);
    expect(t.story.bed).toMatchObject({ x: 196, up: 0 });
    expect(t.story.resting).not.toBeNull();
  });
});

describe("while the game is played", () => {
  test.each([0, 4])("the cat naps on arriving at wave %i, and is up at the first move", (wave) => {
    const g = quiet();
    g.startRun(saved(wave));
    const { story, frame, heard, until } = together(g);
    frame();
    expect(story.cat?.lying).toBe("asleep");
    expect(story.cat?.x).toBe(g.player.x);
    frame({ ...NO_INPUT, x: 1 });
    expect(story.cat?.lying ?? null).toBeNull();
    until(() => story.cat === null);
    expect(heard.map((c) => c.t)).toEqual(["bed"]);
    // Trying the wave again is not arriving.
    g.retry();
    frame();
    expect(story.cat).toBeNull();
  });

  test("the nap ends by itself, and there is none on the last roof", () => {
    const g = quiet();
    g.startRun(saved(0));
    const { story, frame, until } = together(g);
    frame();
    until(() => story.cat === null);
    expect(g.modeS).toBeLessThan(1.05);
    const last = quiet();
    last.startRun(saved(8));
    const t = together(last);
    t.frame();
    expect(t.story.cat).toBeNull();
  });

  test.each([
    [0, "hat"], [1, null], [2, "tub"], [3, "bucket"], [4, "moon"], [5, "moon"], [6, "kettle"], [7, null], [8, "umbrella"], [9, "wheel"], [10, null],
  ] as const)("after wave %i the hook finds %p", (index, what) => {
    const g = quiet();
    g.startRun(saved(index));
    const { story, frame, heard } = together(g);
    frame();
    Object.assign(g, { mode: "cleared", modeS: 0 });
    story.on({ t: "clear", index, timeS: 0 });
    const seen = new Set<string>();
    const idle = { ...newEnemy(900, "drip", 600, g.floorAt(600), 0.5), state: "stunned" as const, span: 99 };
    let held = 0;
    let shown = 0;
    let inHoop = Infinity;
    for (let s = 0; s < 4.5; s += FRAME_S) {
      frame({ ...NO_INPUT, x: 0 });
      // Once the first enemies have been announced nothing more happens. One that does nothing keeps the wave going.
      if (g.mode === "wave" && g.arrivals.length) Object.assign(g, { arrivals: [], hand: [], enemies: [idle] });
      const { line, seeker } = story;
      if (line?.find) {
        seen.add(line.find.what);
        shown += FRAME_S;
      }
      if (line?.onMoon) seen.add("moon");
      if (!seeker) continue;
      held += FRAME_S;
      if (line?.find) inHoop = Math.min(inHoop, Math.abs(line.find.x - seeker.x - seeker.hoop[0]));
      // Its iron hangs under the teeth and never crosses the face.
      if (line) expect(line.y - seeker.y).toBeGreaterThan(SEEKER.teeth + 19);
      // The line behind the clouds is on its way out, or gone.
      if (held > 0.25 && held < 1.4) expect(story.resting?.y ?? 28).toBeLessThan(29);
    }
    expect([...seen]).toEqual(what ? [what] : []);
    // The storm itself comes out of the clouds for it, tries it in the empty hoop, and is gone before anyone strikes.
    if (what) expect(held).toBeWithin(1.6, 2);
    else if (index !== 10) expect(held).toBe(0);
    if (what && what !== "moon") {
      expect(inHoop).toBeLessThan(1);
      // Long enough to be named: it stays in the sky after the storm has gone.
      if (g.mode === "wave") expect(shown).toBeWithin(1.7, 3.2);
      else expect(story.line!.find!.what).toBe(what);
    }
    // Before the last fight it stays, to let go of the rope.
    if (index === 10) return;
    expect(story.seeker).toBeNull();
    expect(heard.filter((c) => c.t === "knock").map((c) => c.t === "knock" && c.on)).toEqual(index === 4 ? ["moon", "moon"] : what === "kettle" || what === "umbrella" ? [what, what] : what ? [what] : []);
    if (g.mode === "choose") return;
    expect(story.line).toBeNull();
    expect(story.resting?.y).toBeCloseTo(98, 0);
  });

  test("the storm leans out between the hearts and the clock, however narrow the view", () => {
    for (const wave of [0, 4, 5, 8]) {
      const g = quiet();
      g.viewW = 400;
      g.startRun(saved(wave));
      const { story, frame } = together(g);
      story.clockX = 330;
      frame();
      Object.assign(g, { mode: "cleared", modeS: 0 });
      story.on({ t: "clear", index: wave, timeS: 0 });
      frame();
      // All of it, drums and all.
      expect(story.seeker!.x).toBeWithin(84 + SEEKER.halfPx, 330 - SEEKER.halfPx + 1);
    }
  });

  test("in a tall picture the storm leans out below the clock, so that does not push it aside", () => {
    const at = [false, true].map((leansBelow) => {
      const g = quiet();
      g.viewW = 300;
      g.startRun(saved(0));
      const { story, frame } = together(g);
      Object.assign(story, { clockX: 190, leansBelow });
      frame();
      Object.assign(g, { mode: "cleared", modeS: 0 });
      story.on({ t: "clear", index: 0, timeS: 0 });
      frame();
      return story.seeker!.x;
    });
    expect(at[0]).toBeLessThan(191 - SEEKER.halfPx);
    expect(at[1]).toBeGreaterThan(191 - SEEKER.halfPx);
  });

  test("the words over a cleared wave stand clear of the storm and its find, go along with it, and stay where they are when it leaves", () => {
    let left = 0;
    for (const viewW of VIEWS)
      for (const index of [0, 2, 3, 4, 6, 10])
        for (const x of [60, 130, 230, 420, 560])
          for (const runs of [-1, 0, 1]) {
            const g = quiet();
            g.viewW = viewW;
            g.startRun(saved(index));
            Object.assign(g.player, { x, px: x, safeX: x });
            const { story, frame, until } = together(g);
            story.clockX = viewW - 62;
            for (let i = 0; i < 30; i++) frame();
            // A real last blow: time slows down with it, though not for the storm.
            const last = { ...newEnemy(900, "drip", 320, ROOF_Y, 0.5), state: "stunned" as const, hp: 1, span: 9 };
            Object.assign(g, { group: 9, hand: [], arrivals: [], enemies: [last] });
            g.strike(last, 1, 0);
            until(() => g.mode === "cleared");
            const words = new ClearedWords();
            let was: { at: number; stormX: number | null } | null = null;
            // A cat that has run off the roof is carried back, and the view goes with it at once.
            for (let i = 0; g.mode === "cleared" && g.player.liftS <= 0; i++) {
              frame({ ...NO_INPUT, x: runs });
              if (g.mode !== "cleared") break;
              const { seeker, line } = story;
              const at = words.at(viewW, seeker, line?.find ?? null);
              expect(at).toBeWithin(39.9, viewW - 39);
              if (seeker) expect(Math.abs(at - seeker.x)).toBeGreaterThanOrEqual(SEEKER.halfPx + 40);
              if (line?.find) expect(Math.abs(at - line.find.x)).toBeGreaterThanOrEqual(27 + 40);
              if (was) expect(at - was.at).toBeCloseTo(seeker && was.stormX !== null ? seeker.x - was.stormX : 0, 5);
              if (was?.stormX != null && !seeker) left++;
              was = { at, stormX: seeker?.x ?? null };
            }
          }
    // It did leave before they did.
    expect(left).toBeGreaterThan(50);
  });

  test("the washing does not hide what the storm holds up, wherever the cat stands and runs to", () => {
    const { x, w } = ARENAS.laundry.ledges.find((l) => l.look === "line")!;
    for (const viewW of [480, 620])
      for (let at = 60; at < 590; at += 20)
        for (const run of [-1, 0, 1]) {
          const g = quiet();
          g.viewW = viewW;
          g.startRun(saved(2));
          g.arrivals = [];
          Object.assign(g.player, { x: at, px: at });
          const { story, frame } = together(g);
          story.clockX = viewW - 60;
          // The view comes to rest on the cat first.
          for (let s = 0; s < 1.5; s += FRAME_S) {
            Object.assign(g, { arrivals: [], hand: [], enemies: [{ ...newEnemy(900, "drip", 600, g.floorAt(600), 0.5), state: "stunned" as const, span: 99 }] });
            frame();
          }
          Object.assign(g, { mode: "cleared", modeS: 0, enemies: [] });
          story.on({ t: "clear", index: 2, timeS: 0 });
          let was: number | null = null;
          for (let s = 0; s < 1.1; s += FRAME_S) {
            frame({ ...NO_INPUT, x: run });
            const { seeker, line } = story;
            // It drifts with the view, and never darts across.
            if (was !== null) expect(Math.abs(seeker!.x - was)).toBeLessThan(6);
            was = seeker!.x;
            if (s < 0.6 || !line?.find) continue;
            const hidden = Math.min(x + w - g.camX, line.find.x + 24) - Math.max(x - g.camX, line.find.x - 24);
            if (run === 0) expect([viewW, at, hidden <= 4]).toEqual([viewW, at, true]);
            // A cat that runs can bring the washing over it. Until it has been tried on it is then drawn in front.
            else if (hidden > 4) expect(story.heldOver).not.toBeNull();
          }
        }
  });

  test("the rope falls in the hush before the last fight, and does not hang there again", () => {
    const g = quiet();
    g.startRun(saved(LAST));
    const { story, frame, heard, until } = together(g);
    frame();
    expect(story.line?.falling).toBe(false);
    until(() => story.line === null);
    expect(g.modeS).toBeLessThan(1.3);
    expect(heard.filter((c) => c.t === "ropeFalls")).toHaveLength(1);
    g.retry();
    frame();
    expect(story.line).toBeNull();
  });

  test("the storm comes for the umbrella of a beaten cat, but not in the last fight, where it already is", () => {
    const last = quiet();
    last.startRun(saved(LAST));
    const t = together(last);
    t.until(() => last.modeS > 2);
    last.mode = "dead";
    t.frame();
    expect([t.story.seeker, t.story.line, t.story.resting]).toEqual([null, null, null]);
    const g = quiet();
    g.startRun(saved(2));
    const { story, frame, until } = together(g);
    until(() => g.modeS > 2);
    expect(story.seeker).toBeNull();
    g.mode = "dead";
    g.modeS = 0;
    frame();
    // The hook it lets down is drawn with the umbrella, not with the search.
    expect(story.line).toBeNull();
    expect(Math.abs(story.seeker!.x - (g.player.x - g.camX))).toBeLessThan(1);
  });

  test("the Kettle comes on the hook, and only its first entrance has time for a knock", () => {
    const g = quiet();
    g.startRun(saved(7));
    const { story, frame, heard, until } = together(g);
    const lowest = (): number => {
      let y = 0;
      until(() => story.hanging.length > 0);
      while (story.hanging.length) {
        y = Math.max(y, story.hanging[0]!.y);
        frame();
      }
      expect(story.loose).toHaveLength(1);
      return y - (WORLD_H - 270);
    };
    expect(lowest()).toBeCloseTo(122, 1);
    expect(heard.filter((c) => c.t === "knock")).toHaveLength(1);
    expect(heard.some((c) => c.t === "ropeFalls")).toBe(false);
    g.retry();
    expect(lowest()).toBeCloseTo(122, 1);
    expect(heard.filter((c) => c.t === "knock")).toHaveLength(1);
  });

  test.each(VIEWS)("the Kettle comes in clear of the hearts, the charms and the clock in a view %i wide, and lands where the rules drop it", (viewW) => {
    /** Its picture from its middle and up from its feet, and the foot of the charms, in px. */
    const [HALF_PX, TALL_PX, CORNERS_FOOT_PX] = [40, 53, 49];
    for (const heartsEndX of [76, 140])
      for (const catX of [60, 200, 260, 370, 420, 560]) {
        const g = quiet();
        g.viewW = viewW;
        g.startRun(saved(7));
        g.player.x = g.player.px = catX;
        g.player.y = g.player.py = g.floorAt(catX);
        const story = new Story(g);
        Object.assign(story, { clockX: viewW - 90, heartsEndX });
        const { frame, until } = together(g, story);
        for (const again of [false, true]) {
          if (again) g.retry();
          until(() => story.hanging.length > 0);
          let was = story.hanging[0]!.x;
          while (g.enemies[0]?.state !== "roam") {
            const [h, e] = [story.hanging[0], g.enemies[0]];
            const y = h?.y ?? e!.y;
            const x = h?.x ?? story.kettleX(e!.x, y);
            expect(Math.abs(x - was)).toBeLessThan(14);
            was = x;
            const [left, foot] = [x - g.camX, y - (WORLD_H - 270)];
            if (foot > 0 && foot - TALL_PX < CORNERS_FOOT_PX) {
              expect(left - HALF_PX).toBeGreaterThanOrEqual(heartsEndX);
              expect(left + HALF_PX).toBeLessThanOrEqual(viewW - 90);
            }
            for (const l of story.loose) expect(l.x - g.camX).toBeGreaterThan(heartsEndX);
            frame();
          }
          const [landed] = g.enemies;
          expect(story.kettleX(landed!.x, landed!.y)).toBeCloseTo(landed!.x, 5);
        }
      }
  });

  test.each([[7, "kettle", 40], [9, "kasa", 24]] as const)("a lunge at what hangs before wave %i, the %s, rings once and swings it, and changes nothing in the game", (index, kind, besidePx) => {
    const g = quiet();
    g.startRun(saved(index));
    const { story, frame, heard, until } = together(g);
    until(() => story.hanging.length > 0);
    for (let i = 0; i < 12; i++) frame();
    const [hung] = story.hanging;
    expect(hung!.kind).toBe(kind);
    const lunge = { x: hung!.x + besidePx, y: hung!.y - 10, vx: 0, vy: 0, grounded: false, dashS: 0.12, dashX: -1, dashY: 0, face: -1 as const };
    Object.assign(g.player, { ...lunge, px: lunge.x, py: lunge.y });
    let far = 0;
    for (let i = 0; i < 8; i++) {
      frame();
      far = Math.min(far, story.hanging[0]?.swing ?? 0);
    }
    expect(heard.filter((c) => c.t === "clank")).toHaveLength(1);
    expect(far).toBeLessThan(-10);
    expect(g.arrivals).toHaveLength(1);
    expect(g.enemies).toHaveLength(0);
  });

  test("the crab in the kettle leaves by the edge away from the cat, under its lid", () => {
    const g = quiet();
    g.startRun(saved(7));
    const { story, frame, heard, until } = together(g);
    frame();
    const kettle = newEnemy(900, "kettle", 240, ROOF_Y, 0.5);
    story.on({ t: "kill", x: 240, y: 270, dx: 1, dy: 0, kind: "kettle", combo: 1, enemy: kettle });
    until(() => story.crab !== null);
    expect(story.crab).toMatchObject({ face: 1, y: ROOF_Y });
    until(() => story.crab!.lid === 0);
    until(() => story.crab === null || story.crab.y > ROOF_Y + 20);
    expect(story.crab!.x).toBeGreaterThan(276);
    until(() => story.crab === null);
    expect(heard.filter((c) => c.t === "crab")).toHaveLength(1);
  });

  test("under paws the bed sounds like what it is, once for every time the cat comes onto it, and the storm's drums answer", () => {
    const g = quiet();
    g.startRun(saved(8));
    g.hand = [];
    g.enemies = [{ ...newEnemy(900, "drip", 600, g.floorAt(600), 0.5), state: "stunned" as const, span: 99 }];
    const { story, frame, heard, until } = together(g);
    const { x } = story.bed!;
    const paws = (): unknown[] => heard.splice(0).map((c) => c.t === "bed" && c.paws);
    frame();
    expect(story.tremor).toBe(0);
    until(() => g.player.x < x - 25, { ...NO_INPUT, x: -1 });
    expect(paws()).toEqual(["step"]);
    let most = 0;
    for (let i = 0; i < 60; i++) {
      frame();
      most = Math.max(most, Math.abs(story.tremor));
    }
    expect(most).toBeWithin(0.5, 1.01);
    expect(story.tremor).toBe(0);
    Object.assign(g.player, { x, y: g.floorAt(x) - 40, grounded: false });
    until(() => g.player.grounded);
    for (let i = 0; i < 30; i++) frame();
    expect(paws()).toEqual(["drop"]);
    // Over it, but not on it.
    Object.assign(g.player, { x: x + 40, y: g.floorAt(x) - 30, grounded: false, vy: -100 });
    until(() => g.player.x < x - 25, { ...NO_INPUT, x: -1, jump: true });
    expect(g.player.grounded).toBe(false);
    expect(paws()).toEqual([]);
  });

  /** A wave just won, with the storm coming out to fish. */
  const won = (index: number, viewW = 480) => {
    const g = quiet();
    g.viewW = viewW;
    g.startRun(saved(index));
    const t = together(g);
    t.frame();
    Object.assign(g, { mode: "cleared", modeS: 0 });
    t.story.on({ t: "clear", index, timeS: 0 });
    return t;
  };

  test.each([400, 480, 620])("the empty hoop is held against the moon, first too small and then right round it, in a view %i wide", (viewW) => {
    /** Half the width of the moon as it is painted, and where its middle is. */
    const MOON = { r: 29, y: 118 };
    const tries = [4, 5].map((index) => {
      const { g, story, until, frame } = won(index, viewW);
      until(() => story.line?.onMoon === true && story.line.shake !== 0);
      let shut = false;
      let highest = Infinity;
      const { hoopR } = story.seeker!;
      while (story.line?.onMoon) {
        const { x, y, hoop, strains } = story.seeker!;
        const moonX = 372 - Math.round((g.camX * 0.05) % 60);
        expect(Math.hypot(x + hoop[0] - moonX, y + hoop[1] - MOON.y)).toBeLessThan(1);
        shut ||= strains;
        highest = Math.min(highest, y);
        frame();
      }
      until(() => story.seeker!.fumes !== null || story.line!.y < 100);
      return { hoopR, shut, highest, fumes: story.seeker!.fumes !== null };
    });
    const [first, second] = tries;
    expect(first!.hoopR).toBeLessThan(MOON.r);
    expect(second!.hoopR).toBeGreaterThan(MOON.r);
    expect([first!.shut, second!.shut]).toEqual([false, true]);
    expect([first!.fumes, second!.fumes]).toEqual([false, true]);
    expect(second!.highest).toBeLessThan(first!.highest - 5);
  });

  test.each([[6, "kettle"], [8, "kasa"]] as const)("what was found after wave %i wakes on the hook, and the same hook carries it to where it is let go", (index, kind) => {
    const { g, story, until, frame, heard } = won(index);
    until(() => g.mode === "wave");
    expect(story.line!.find!.awake).toBe(false);
    until(() => story.line!.find!.awake);
    // Early enough to be seen, and with a knock of its own.
    expect(g.arrivals).toHaveLength(0);
    expect(heard.filter((c) => c.t === "knock")).toHaveLength(2);
    let was = { x: g.camX + story.line!.find!.x, y: WORLD_H - 270 + story.line!.find!.y + 44 };
    let handed = 0;
    while (g.arrivals.length + g.enemies.length === 0 || story.hanging.length) {
      frame();
      const [h] = story.hanging;
      // Never two of them, and never none.
      expect(story.hanging.length + (story.line?.find ? 1 : 0)).toBeLessThan(2);
      if (!h) {
        if (story.line?.find) was = { x: g.camX + story.line.find.x, y: WORLD_H - 270 + story.line.find.y + 44 };
        continue;
      }
      expect(h).toMatchObject({ kind, awake: true });
      if (!handed++) expect(Math.hypot(h.x - was.x, h.y - was.y)).toBeLessThan(12);
    }
    expect(handed).toBeGreaterThan(30);
    // It is not tried on again.
    expect(heard.filter((c) => c.t === "knock")).toHaveLength(2);
  });

  test.each([[7, [true]], [9, [false, true]]] as const)("with nothing on the hook yet, wave %i lets down something that wakes on the way, and the Kettle does not pretend twice", (index, again) => {
    const g = quiet();
    g.startRun(saved(index));
    const { story, until, frame } = together(g);
    const seen = (): boolean[] => {
      const awake = new Set<boolean>();
      until(() => story.hanging.length > 0);
      while (story.hanging.length) {
        awake.add(story.hanging[0]!.awake);
        frame();
      }
      return [...awake];
    };
    expect(seen()).toEqual([false, true]);
    g.retry();
    expect(seen()).toEqual([...again]);
  });

  test.each([[3, false, 90], [3, true, 67], [9, false, 90]])("after wave %i the find is drawn up over the signs of the charms while the cat chooses (a bargain: %p), and let down again", (index, bargain, signsFrom) => {
    /** From where a find hangs to its foot, as painted. */
    const TALL_PX = { 3: 38, 9: 48 }[index]!;
    const { g, story, until, frame } = won(index);
    // It has come to rest just before the choice.
    until(() => g.modeS > 1.43);
    const hungAt = story.line!.find!.y;
    until(() => g.mode === "choose");
    if (bargain) g.choices[2]!.also = "kite";
    let was = story.line!.find!.y;
    const smoothly = (): void => {
      frame();
      const { y } = story.line!.find!;
      expect(Math.abs(y - was)).toBeLessThan(16);
      was = y;
    };
    // The first sign is up after a third of a second.
    while (g.modeS < 0.35) smoothly();
    expect(was + TALL_PX).toBeLessThan(signsFrom);
    for (let i = 0; i < 60; i++) smoothly();
    expect(was).toBeGreaterThan(8);
    Object.assign(g, { choices: [], mode: "cleared", modeS: 0.35 });
    g.charms.add("kite").add("crescendo").add("steadyPaws");
    for (let i = 0; i < 24; i++) smoothly();
    expect(was).toBeCloseTo(hungAt, 0);
  });

  test("the name of a wave makes room for what is let down first", () => {
    const g = quiet();
    const waves = WAVES.map((_, i) => {
      g.startRun(saved(i));
      return new Story(g).lowersFirst;
    });
    expect(waves.flatMap((low, i) => (low ? [i] : []))).toEqual([7, 9]);
  });

  test("a slam makes the bed hop once", () => {
    const g = quiet();
    g.startRun(saved(LAST));
    const { story, frame, heard } = together(g);
    frame();
    story.on({ t: "slam", x: 300, y: ROOF_Y });
    let top = 0;
    for (let i = 0; i < 30; i++) {
      frame();
      top = Math.max(top, story.bed!.up);
    }
    expect(top).toBeCloseTo(6, 0);
    expect(story.bed!.up).toBe(0);
    expect(heard.filter((c) => c.t === "bed")).toHaveLength(1);
  });

  test("a run with the story goes exactly like the same run without it", () => {
    const play = (told: boolean): string => {
      const g = quiet();
      g.assist.invincible = true;
      g.startRun(saved(6, { seed: 11 }));
      const story = new Story(g);
      const think = bot();
      for (let s = 0; s < 90 && g.mode !== "win"; s += DT) {
        g.step(think(g), DT);
        const events = g.events.splice(0);
        if (!told) continue;
        for (const e of events) story.on(e);
        story.step(DT);
        // Everything the painters read.
        void [story.line, story.resting, story.seeker, story.hanging, story.loose, story.bed, story.crab, story.cat, story.end, story.pan];
      }
      return JSON.stringify([g.player, g.enemies, g.shots, g.camX, g.runS, g.waveIndex, g.hits]);
    };
    expect(play(true)).toBe(play(false));
  });
});
