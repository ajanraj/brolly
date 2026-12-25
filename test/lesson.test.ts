import { describe, expect, test } from "bun:test";
import { mergeRecords } from "../src/records";
import { parseRecords } from "../src/settings";
import { divePath, enemyMiddle, newEnemy, type Enemy } from "../src/sim/enemies";
import { WORLD_H } from "../src/sim/levels";
import { BOLT_HALF_W, Game, type Shot } from "../src/sim/game";
import { swoopReady } from "../src/sim/player";
import { NO_INPUT } from "../src/sim/types";
import { allSwitches, TUNING as T } from "../src/tuning";
import { blockCue, CAPTION_UP_PX, Coach, LESSON_IDS, lessonDue, lessonsDone, LessonKey, THUMB_IDS, YELLOW_REACH, type LessonId, type ThumbAsk } from "../src/view/lesson";
import { bot } from "./bot";
import { count, DT, quiet, run, saved, seeded } from "./helpers";

/** Do exactly what the block prompt says until this much hail has met the cat, and count the perfect blocks. */
const obey = (g: Game, hail: number): number => {
  let perfect = 0;
  for (let met = 0, i = 0; met < hail && i < 60 / DT; i++) {
    const cue = blockCue(g.player, g.shots);
    const turn = cue?.ask === "left" ? -1 : cue?.ask === "right" ? 1 : 0;
    g.events = [];
    g.step({ ...NO_INPUT, x: turn, y: cue?.now && cue.ask === "openUp" ? -1 : 0, guard: cue?.now ?? false }, DT);
    perfect += count(g, "parry");
    met += count(g, "parry") + count(g, "block") + count(g, "hurt") + count(g, "hailBreak");
  }
  return perfect;
};

describe("the block prompt, followed exactly, gives a perfect block", () => {
  test.each([60, 90, 120, 150, 170, 190, 210, 230])("on the practice roof, standing at %i", (x) => {
    const g = quiet();
    g.player.x = x;
    expect(obey(g, 10)).toBe(10);
  });
  test.each([-90, -60, -40, -20, -10, 0, 10, 20, 40, 60, 90])("in wave 2, starting %i px beside the first cloud", (off) => {
    const g = quiet();
    g.startRun(saved(1));
    while (!g.enemies.length) g.step(NO_INPUT, DT);
    g.player.x = g.enemies[0]!.x + off;
    expect(obey(g, 1)).toBe(1);
  });
});

describe("the block prompt", () => {
  const cat = { x: 200, y: 300, face: 1 } as const;
  const hail = (x: number, y: number, vx: number, vy: number): Shot => ({ x, y, px: x, py: y, vx, vy, owner: 1, mine: false, lifeS: 6, fall: 0 });
  test("asks for up only where an umbrella held to the side would not cover the cat", () => {
    const from = (deg: number): Shot => {
      const [x, y] = [Math.cos((deg * Math.PI) / 180), -Math.sin((deg * Math.PI) / 180)];
      return hail(200 + x * 60, 291 + y * 60, -x * 135, -y * 135);
    };
    expect([20, 65, 75, 90, 105, 115, 160].map((deg) => blockCue(cat, [from(deg)])?.ask)).toEqual(["open", "open", "openUp", "openUp", "openUp", "left", "left"]);
  });
  test("counts down to the moment it asks for", () => {
    const g = quiet();
    g.shots = [hail(g.player.x + 100, g.player.y - 9, -135, 0)];
    const { dueS } = blockCue(g.player, g.shots)!;
    run(g, dueS - 0.02);
    expect(blockCue(g.player, g.shots)!.now).toBe(false);
    run(g, 0.04);
    expect(blockCue(g.player, g.shots)!.now).toBe(true);
  });
  test("says nothing about hail that will miss, has passed or was sent back", () => {
    const [passes, gone] = [hail(260, 260, -135, 0), hail(260, 291, 135, 0)];
    expect(blockCue(cat, [passes, gone, { ...hail(260, 291, -135, 0), mine: true }])).toBeNull();
  });
});

describe("a roof lesson", () => {
  const at = (wave: number, cat: Partial<Game["player"]>, rodS = 0): Game => {
    const g = quiet();
    g.startRun(saved(wave));
    Object.assign(g.player, cat);
    g.rodS = rodS;
    g.events = [];
    return g;
  };
  const onCloth = { x: 320, y: 192, grounded: true };
  const byAlley = { x: 262, y: 290, grounded: true };
  test("comes up at its feature, one at a time, and never again once learned", () => {
    const due: [Game, LessonId][] = [[at(2, onCloth), "cloth"], [at(4, byAlley), "draft"], [at(8, {}, 4), "rod"]];
    for (const [g, id] of due) expect([lessonDue(g, []), lessonDue(g, [id])]).toEqual([id, null]);
    expect([lessonDue(at(2, { x: 320 }), []), lessonDue(at(4, { x: 150 }), []), lessonDue(at(8, {}, 0), [])]).toEqual([null, null, null]);
  });
  test("leaves the big fights alone", () => expect(lessonDue(at(7, byAlley), [])).toBeNull());
  test("of the cloth is learned by jumping off it, and by nothing else on it", () => {
    const g = at(2, onCloth);
    run(g, 0.2, { x: 1 });
    expect(lessonsDone(g, g.events)).toEqual([]);
    run(g, 0.05, { jump: true, jumpPressed: true });
    expect(lessonsDone(g, g.events)).toEqual(["cloth"]);
    const roof = at(2, { x: 320 });
    run(roof, 0.05, { jump: true, jumpPressed: true });
    expect(lessonsDone(roof, roof.events)).toEqual([]);
  });
  test("of the alley is learned by a ride on its draught, not by falling in", () => {
    const over = { x: 313, y: 300, vy: 0, grounded: false };
    const [ride, fall] = [at(4, over), at(4, over)];
    run(ride, 0.7, { jump: true });
    run(fall, 0.3);
    expect([lessonsDone(ride, []), lessonsDone(fall, [])]).toEqual([["draft"], []]);
  });
  test("of the rod is learned by taking its charge", () => {
    const g = at(8, { x: 290 }, 4);
    run(g, 0.2, { x: 1, dashPressed: true });
    expect(lessonsDone(g, g.events)).toEqual(["rod"]);
  });
  test("is remembered, and by both tabs", () => {
    const stored = parseRecords({ lessons: ["rod", "nonsense", "cloth"] });
    expect(stored.lessons).toEqual(["cloth", "rod"]);
    expect(mergeRecords(stored, parseRecords({ lessons: ["draft"] })).lessons).toEqual(["cloth", "draft", "rod"]);
    expect(parseRecords({ feats: [] }).lessons).toEqual([]);
  });

  const HALF_W = 40;
  /** Where a key over the cat is after this long with nothing moving, in the world. */
  const hangs = (g: Game, seconds: number, key = new LessonKey()): { x: number; y: number } | null => {
    let spot = null;
    for (let s = 0; s < seconds; s += DT) spot = key.place(g, "cloth", HALF_W, 0, DT);
    return spot;
  };
  test.each([400, 480])("never covers anything yellow, nor leaves a view %i px wide, over whole waves", (viewW) => {
    let shown = 0;
    for (const wave of [2, 3, 4, 5, 6, 8, 9, 10]) {
      const g = at(wave, {});
      g.viewW = viewW;
      g.assist.invincible = true;
      const play = bot();
      const key = new LessonKey();
      for (let i = 0; i < 40 / DT && g.mode === "wave"; i++) {
        g.step(play(g), DT);
        g.events = [];
        const id = lessonDue(g, []);
        const spot = id && key.place(g, id, HALF_W, 0, DT);
        if (!spot) continue;
        shown++;
        expect(spot.x - HALF_W >= g.camX && spot.x + HALF_W <= g.camX + viewW).toBe(true);
        // What the key and its words cover on the screen.
        const under = (x: number, y: number, rx: number, up: number, down = up): boolean => Math.abs(x - spot.x) < HALF_W + rx && y + down > spot.y - 23 && y - up < spot.y + 9;
        for (const s of g.shots) if (!s.mine) expect(under(s.x, s.y, 6, 6)).toBe(false);
        // Lightning, before it strikes and for as long as it stands there.
        for (const b of g.bolts) expect(Math.abs(b.x - spot.x) < BOLT_HALF_W + HALF_W && b.y > spot.y - 23).toBe(false);
        for (const e of g.enemies) {
          if (e.hp <= 0 || (e.state !== "windup" && e.state !== "strike")) continue;
          const { plain, swollen } = YELLOW_REACH[e.kind]!;
          expect(under(e.x, enemyMiddle(e), ...((e.swollen && swollen) || plain))).toBe(false);
          if (e.kind === "swift" && e.state === "windup") for (const [x, y] of divePath(g, e)) expect(under(x, y, 1, 1)).toBe(false);
        }
      }
    }
    expect(shown * DT).toBeGreaterThan(5);
  });
  test("makes way for the tail of a swollen lightning cloud, which an ordinary one leaves free", () => {
    const shows = (swollen: boolean): boolean => {
      const g = at(2, onCloth);
      const { x, y } = hangs(g, 0.5)!;
      // The key and its words, the gap they are given, and half way down the longer tail.
      g.enemies = [Object.assign(newEnemy(5, "zap", x, y - 25 - 5 - 25, 0.5), { state: "windup", span: 9, swollen })];
      return hangs(g, 1) !== null;
    };
    expect([shows(false), shows(true)]).toEqual([true, false]);
  });
  test("makes way for a cloud over the cat at once, and comes back once it has been gone a moment", () => {
    const g = at(2, onCloth);
    const key = new LessonKey();
    const above = hangs(g, 0.5, key);
    expect(above).toEqual({ x: 320, y: 192 - 56 });
    const cloud = Object.assign(newEnemy(5, "gust", 330, above!.y, 0.5), { state: "windup", span: 9 });
    g.enemies = [cloud];
    expect(hangs(g, DT, key)).toBeNull();
    g.enemies = [];
    expect(hangs(g, 0.2, key)).toBeNull();
    // The wait starts again when something else passes over.
    g.enemies = [cloud];
    hangs(g, DT, key);
    g.enemies = [];
    expect(hangs(g, 0.2, key)).toBeNull();
    expect(hangs(g, 0.2, key)).toEqual(above);
  });
  test("stays below the wave's name", () => {
    const key = new LessonKey();
    const g = at(2, onCloth);
    for (let s = 0; s < 1; s += DT) expect(key.place(g, "cloth", HALF_W, 140, DT)).toBeNull();
  });
  test.each([400, 480, 620])("of the rod has a place of its own, up for as long as the rod glows whatever is going on, in a view %i px wide", (viewW) => {
    let glowed = 0;
    for (const wave of [8, 9, 10]) {
      const g = at(wave, {});
      g.viewW = viewW;
      g.assist.invincible = true;
      const play = bot();
      const key = new LessonKey();
      for (let i = 0; i < 60 / DT && g.mode === "wave"; i++) {
        g.step(play(g), DT);
        g.events = [];
        if (g.rodS <= 0 || g.mode !== "wave") continue;
        glowed++;
        expect(lessonDue(g, [])).toBe("rod");
        const { x, y } = key.place(g, "rod", HALF_W, 0, DT)!;
        // Under the rod, words and all below the tiles, and in view.
        expect(x).toBe(g.arena.rod!.x);
        expect(y - 23).toBeGreaterThan(g.floorAt(x));
        expect(x - HALF_W >= g.camX && x + HALF_W <= g.camX + viewW).toBe(true);
        // Above the plate of a caption, also while it is pressed.
        expect(y + 9).toBeLessThan(WORLD_H - CAPTION_UP_PX);
      }
    }
    expect(glowed * DT).toBeGreaterThan(T.rodHoldS);
  });
  test("of the rod moves over for the touch buttons, and only as far as it has to", () => {
    const g = at(8, {}, 4);
    const { x } = g.arena.rod!;
    const placed = [Infinity, x + 60, x + 30].map((to) => new LessonKey().place(g, "rod", HALF_W, 0, DT, { from: -Infinity, to })!.x);
    expect(placed).toEqual([x, x, x + 30 - HALF_W - 5]);
  });
  test("of the rod waits while the rod is out of a narrow view, and then keeps inside it", () => {
    const g = at(8, {}, 4);
    g.viewW = 300;
    const { x } = g.arena.rod!;
    g.camX = x + 10;
    expect(lessonDue(g, [])).not.toBe("rod");
    g.camX = x - 10;
    expect(lessonDue(g, [])).toBe("rod");
    expect(new LessonKey().place(g, "rod", HALF_W, 0, DT)!.x - HALF_W).toBeGreaterThan(g.camX);
  });
  test("of the swoop comes up beside a swollen enemy, and is learned by hitting something from the top of a held jump, not by a plain lunge", () => {
    const beside = (o: Partial<Enemy>): Game => {
      const g = at(3, { x: 200 });
      g.enemies = [{ ...newEnemy(5, "drip", 290, 290, 0.5), state: "stunned", span: 99, ...o }];
      return g;
    };
    expect(lessonDue(beside({}), [])).toBeNull();
    expect(lessonDue(beside({ swollen: true, x: 500 }), [])).toBeNull();
    const g = beside({ swollen: true });
    expect([lessonDue(g, []), lessonDue(g, ["swoop"])]).toEqual(["swoop", null]);
    /** A lunge to the right after holding jump this long, with the enemy this far off. */
    const lungeAfter = (heldS: number, farPx: number): LessonId[] => {
      const j = beside({ swollen: true, kind: "puff", x: 200 + farPx, y: 230 });
      run(j, heldS, { jump: true, jumpPressed: true });
      const [e] = j.enemies;
      e!.y = j.player.y - 9;
      run(j, 0.2, { x: 1, jump: true, dashPressed: true });
      expect([count(j, "dash"), count(j, "hit") + count(j, "kill")]).toEqual([1, farPx < 99 ? 1 : 0]);
      return lessonsDone(j, j.events);
    };
    expect([lungeAfter(0.2, 40), lungeAfter(T.swoopHoldS + 0.05, 40), lungeAfter(T.swoopHoldS + 0.05, 200)]).toEqual([[], ["swoop"], []]);
  });
  test("of the swoop is not used up on a lantern of the title, however it is taken", () => {
    const g = quiet();
    g.toTitle();
    const [start] = g.choices;
    // From a glide, down into it, as the keys on the title have it.
    Object.assign(g.player, { x: start!.x, y: start!.y - 40, vy: 0, grounded: false });
    g.events = [];
    run(g, 0.3, { jump: true, y: 1 });
    run(g, 0.2, { jump: true, y: 1, dashPressed: true });
    expect(g.events.some((e) => e.t === "dash" && e.swoop)).toBe(true);
    expect([g.mode, lessonsDone(g, g.events)]).toEqual(["wave", []]);
  });
});

describe("the drawn thumbs, followed exactly", () => {
  /** A finger that does what the thumbs ask, holds Jump for as long as it is asked to, and slides on to Lunge once the umbrella is open. */
  const follow = (g: Game, coach: Coach, seconds: number, until: () => boolean): void => {
    let pressed = false;
    for (let i = 0; i < seconds / DT && !until(); i++) {
      const { ask } = coach;
      const [x, y] = ask?.left ?? [0, 0];
      const right = ask?.right;
      const fresh = Boolean(right) && !pressed;
      // Back on the roof a held Jump has to be pressed again, and a tap ends by itself.
      pressed = Boolean(right) && (i % 30 !== 0 || (right?.how !== "tap" && !g.player.grounded));
      const on = (at: string): boolean => right?.at === at;
      const slides = right?.how === "slide" && swoopReady(g.player);
      g.events = [];
      g.step({ x, y, jump: on("jump"), guard: false, jumpPressed: fresh && on("jump"), dashPressed: slides || (fresh && on("dash")) }, DT);
      coach.step(g, g.events, LESSON_IDS, DT);
    }
  };
  const title = (): Game => new Game({ random: seeded(1), switches: allSwitches(true), day: 20261225 });
  test("lead straight into the first storm, past nothing else", () => {
    const g = title();
    const coach = new Coach();
    const shown = new Set<string>();
    follow(g, coach, 3, () => {
      if (coach.ask) shown.add(coach.ask.right?.at ?? "drag");
      return g.mode === "wave";
    });
    expect([g.mode, g.storm, [...shown]]).toEqual(["wave", "normal", ["drag", "dash"]]);
  });
  const LUNGE = { at: "dash", how: "tap" };
  test.each([
    [-120, 1, { left: [1, 0] }],
    [-70, 1, { right: LUNGE }],
    [-34, -1, { left: [1, 0], right: LUNGE }],
    [-10, -1, { right: LUNGE }],
    [34, 1, { left: [-1, 0], right: LUNGE }],
    [34, -1, { right: LUNGE }],
    [120, 1, { left: [-1, 0] }],
  ] as const)("at %i px from the lantern, facing %i, show what gets there, and it does", (off, face, ask) => {
    const g = title();
    const [first] = g.choices;
    Object.assign(g.player, { x: first!.x + off, px: first!.x + off, face });
    const coach = new Coach(["walk"]);
    // The practice cloud has nothing to say here.
    const { x, y } = g.player;
    g.shots = [{ x: x - 80, y: y - 9, px: x - 80, py: y - 9, vx: 135, vy: 0, owner: 1, mine: false, lifeS: 6, fall: 0 }];
    run(g, 0.3);
    coach.step(g, [], LESSON_IDS, DT);
    expect(coach.ask).toEqual(ask as unknown as ThumbAsk);
    follow(g, coach, 3, () => g.mode === "wave");
    expect(g.mode).toBe("wave");
  });
  test("still show the way into the storm after a lunge in the wrong place", () => {
    const g = title();
    const coach = new Coach(["walk"]);
    g.player.face = -1;
    g.events = [];
    run(g, 0.1, { dashPressed: true });
    expect(count(g, "dash")).toBe(1);
    expect(coach.step(g, g.events, LESSON_IDS, DT)).toEqual([]);
    expect(coach.ask).toEqual({ left: [1, 0] });
  });
  test("leave alone whoever knows the way, but not when nothing happens for a while", () => {
    const g = title();
    const coach = new Coach(THUMB_IDS);
    const wait = (s: number): void => {
      for (let i = 0; i < s / DT; i++) {
        g.step(NO_INPUT, DT);
        coach.step(g, [], LESSON_IDS, DT);
      }
    };
    wait(3);
    expect(coach.ask).toBeNull();
    wait(2);
    expect(coach.ask).toEqual({ left: [1, 0] });
    // The first step does not take it away.
    follow(g, coach, 3, () => g.mode === "wave");
    expect(g.mode).toBe("wave");
  });
  /** A fight with one enemy that stays where it is. */
  const against = (o: Partial<Enemy>): Game => {
    const g = quiet();
    g.startRun(saved(0));
    g.player.x = 200;
    g.enemies = [{ ...newEnemy(5, "drip", 240, 290, 0.5), state: "stunned", span: 99, ...o }];
    return g;
  };
  /** The coach after this long with nothing done. */
  const after = (g: Game, coach: Coach, s: number, roof: readonly LessonId[] = LESSON_IDS): ThumbAsk | null => {
    for (let i = 0; i < s / DT; i++) coach.step(g, [], roof, DT);
    return coach.ask;
  };
  test("show the lunge at the first enemy in reach, and only to those who hesitate", () => {
    const g = against({});
    const coach = new Coach(["walk", "lunge"]);
    expect([after(g, coach, 0.3), after(g, coach, 0.3)]).toEqual([null, { right: { at: "dash", how: "tap" } }]);
    follow(g, coach, 2, () => coach.learned.includes("strike"));
    expect([coach.learned.includes("strike"), after(g, coach, 1)]).toEqual([true, null]);
  });
  test("show a held jump under a cloud, and up there the slide", () => {
    const g = against({ kind: "puff", y: 210 });
    const coach = new Coach(["walk", "lunge", "strike"]);
    expect(after(g, coach, 0.5)).toEqual({ right: { at: "jump", how: "hold" } });
    follow(g, coach, 6, () => coach.learned.includes("slide"));
    expect(coach.learned).toEqual(expect.arrayContaining(["glide", "slide"]));
  });
  test("give up on the slide after two flights without it", () => {
    const g = against({ swollen: true });
    const coach = new Coach(THUMB_IDS.filter((id) => id !== "slide"));
    const flights = [1, 2, 3].map(() => {
      const shown = after(g, coach, 2.5, [])?.right?.how;
      Object.assign(g.player, { grounded: false });
      after(g, coach, 0.2, []);
      Object.assign(g.player, { grounded: true });
      after(g, coach, DT, []);
      return shown;
    });
    expect(flights).toEqual(["slide", "slide", undefined]);
  });
  test("leave the big fights alone but for the umbrella, and the slide still comes after them", () => {
    const coach = new Coach(THUMB_IDS.filter((id) => id !== "slide" && id !== "block"));
    /** Gliding under a cloud, with a swollen enemy close by. */
    const under = (wave: number): Game => {
      const g = against({ kind: "puff", y: 210, swollen: true });
      g.waveIndex = wave;
      coach.step(g, [], LESSON_IDS, DT);
      Object.assign(g.player, { grounded: false, gliding: true });
      return g;
    };
    for (const wave of [7, 11]) {
      const g = under(wave);
      expect([g.bigWave, after(g, coach, 5, [])]).toEqual([true, null]);
      const { x, y } = g.player;
      g.shots = [{ x: x + 80, y: y - 9, px: x + 80, py: y - 9, vx: -135, vy: 0, owner: 1, mine: false, lifeS: 6, fall: 0 }];
      expect(after(g, coach, DT, [])?.right?.at).toBe("guard");
    }
    for (const roof of [[], LESSON_IDS]) expect(after(under(8), coach, 1, roof)).toEqual({ right: { at: "jump", how: "slide" } });
  });
  test("teach the umbrella with the first hail that comes close, turning to it in the same go", () => {
    const g = against({ x: 500 });
    const { x, y } = g.player;
    const coach = new Coach(["walk", "lunge", "strike"]);
    const hail = (from: number): Shot => ({ x: x + from, y: y - 9, px: x + from, py: y - 9, vx: -Math.sign(from) * 135, vy: 0, owner: 1, mine: false, lifeS: 6, fall: 0 });
    const asks = [80, -80].map((from) => {
      g.shots = [hail(from)];
      return after(g, coach, DT);
    });
    const open = { at: "guard", how: "tap" };
    expect(asks).toEqual([{ left: undefined, right: open }, { left: [-1, 0], right: open }] as ThumbAsk[]);
  });
  test.each([[230, 300], [352, 192], [170, 240]])("teach aiming at the first charm, from %i, %i", (x, y) => {
    const g = quiet();
    g.startRun(saved(1));
    g.assist.invincible = true;
    const play = bot();
    for (let i = 0; i < 90 / DT && g.mode !== "choose"; i++) g.step(play(g), DT);
    expect(g.mode).toBe("choose");
    Object.assign(g.player, { x, y, px: x, py: y, vx: 0, vy: 0, grounded: true });
    const coach = new Coach(THUMB_IDS.filter((id) => id !== "aim"));
    run(g, 1);
    coach.step(g, [], LESSON_IDS, DT);
    follow(g, coach, 10, () => coach.learned.includes("aim"));
    expect([g.charms.size, coach.ask]).toEqual([1, null]);
  });
  test("say nothing once everything has been learned", () => {
    const g = quiet();
    const coach = new Coach(THUMB_IDS);
    coach.step(g, [], LESSON_IDS, DT);
    expect(coach.ask).toBeNull();
  });
});
