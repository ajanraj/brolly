import { expect, test } from "bun:test";
import { Game } from "../src/sim/game";
import { swoopReady } from "../src/sim/player";
import { NO_INPUT } from "../src/sim/types";
import { HOME, SEVEN, Sound } from "../src/view/audio";
import type { Cue } from "../src/view/story";
import { DT, quiet, run, saved, seeded } from "./helpers";

let now = 0;

/** A volume or pitch that follows its queued changes as Web Audio does. */
class Param {
  value = 0;
  private queue: { to: number; at: number; fadeS: number }[] = [];
  /** Every level it was ever sent to. */
  sent: number[] = [];
  setTargetAtTime(to: number, at: number, fadeS: number): void {
    this.sent.push(to);
    this.queue.push({ to, at, fadeS });
    this.queue.sort((a, b) => a.at - b.at);
  }
  cancelScheduledValues(at: number): void {
    this.queue = this.queue.filter((q) => q.at < at);
  }
  /** Where a pitch was sent, and when it gets there. */
  slides: { to: number; at: number }[] = [];
  setValueAtTime(): void {}
  linearRampToValueAtTime(): void {}
  exponentialRampToValueAtTime(to: number, at: number): void {
    this.slides.push({ to, at });
  }
  levelAt(time: number): number {
    return this.queue
      .filter((q) => q.at <= time)
      .reduce((level, q, i, due) => q.to + (level - q.to) * Math.exp(-((due[i + 1]?.at ?? time) - q.at) / q.fadeS), this.value);
  }
}

class Part {
  gain = new Param();
  frequency = new Param();
  Q = new Param();
  pan = new Param();
  threshold = new Param();
  ratio = new Param();
  knee = new Param();
  attack = new Param();
  release = new Param();
  curve: Float32Array | null = null;
  to: Part[] = [];
  connect(to: Part): Part {
    this.to.push(to);
    return to;
  }
  start(): void {}
  stop(): void {}
}

const gains: Param[] = [];
const pitches: Param[] = [];
/** Everything that makes a sound of its own, and every limiter. */
const sources: Part[] = [];
const limiters: Part[] = [];
let shaper = new Part();
let notes = 0;
class FakeAudio {
  state = "running";
  sampleRate = 100;
  destination = new Part();
  get currentTime(): number {
    return now;
  }
  createGain(): Part {
    const part = new Part();
    gains.push(part.gain);
    return part;
  }
  createDynamicsCompressor(): Part {
    const part = new Part();
    limiters.push(part);
    return part;
  }
  createConvolver = (): Part => new Part();
  createWaveShaper = (): Part => (shaper = new Part());
  createBiquadFilter = (): Part => new Part();
  createOscillator(): Part {
    notes++;
    const part = new Part();
    pitches.push(part.frequency);
    sources.push(part);
    return part;
  }
  createBufferSource(): Part {
    const part = new Part();
    sources.push(part);
    return part;
  }
  createStereoPanner = (): Part => new Part();
  createBuffer = () => ({ getChannelData: () => new Float32Array(200) });
}

test("the hush before a big fight holds, wherever in the bar it falls", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  let loudBefore = 0;
  for (let i = 0; i < 120; i++) {
    now = 0;
    gains.length = 0;
    const g = new Game({ random: seeded(1) });
    g.startRun({ wave: 6 });
    const sound = new Sound(g);
    sound.start();
    // Only the ones that never go away: the notes come later.
    const steady = [...gains];
    const play = (seconds: number): void => {
      for (const end = now + seconds; now < end; now += 1 / 60) sound.update();
    };
    const loud = (): Param[] => steady.filter((p) => p.levelAt(now) > 0.1 && p.levelAt(now) < 0.17);
    play(3 + i / 60);
    const rain = loud();
    loudBefore += rain.length;
    sound.on({ t: "hush" });
    play(1);
    for (const p of rain) expect(p.levelAt(now)).toBeLessThan(0.04);
  }
  expect(loudBefore).toBeGreaterThanOrEqual(120);
});

test("the umbrella pulls tight at the very step a held jump makes the lunge a swoop, and once", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  now = 0;
  const g = quiet();
  run(g, 0.3);
  const sound = new Sound(g);
  sound.start();
  // Without the music, all that is left to hear is the umbrella.
  sound.on({ t: "hush" });
  sound.update();
  notes = 0;
  const heard: number[] = [];
  let ready = -1;
  for (let i = 0; i < 0.9 / DT; i++) {
    g.step({ ...NO_INPUT, jump: true, jumpPressed: i === 0 }, DT);
    now += DT;
    if (ready < 0 && swoopReady(g.player)) ready = i;
    const before = notes;
    sound.update();
    if (notes > before) heard.push(i);
  }
  expect(ready).toBeGreaterThan(0);
  expect(heard).toEqual([ready]);
});

const CUES: Cue[] = [
  { t: "bed", x: 320, y: 290 },
  { t: "bed", x: 320, y: 282, paws: "step" },
  { t: "bed", x: 320, y: 282, paws: "drop" },
  ...(["hat", "tub", "bucket", "kettle", "umbrella", "wheel", "moon"] as const).map((on): Cue => ({ t: "knock", on, x: 400, y: 190 })),
  { t: "ropeFalls" },
  { t: "crab", x: 200, y: 290 },
  { t: "drumsFall", x: 400, y: 290 },
  { t: "sits", x: 400, y: 290 },
  ...SEVEN.map((_, n): Cue => ({ t: "drumBack", n, x: 400, y: 250 })),
  { t: "clank", x: 300, y: 130, dx: 1 },
  { t: "gift", x: 300, y: 278, hauled: false },
  { t: "gift", x: 300, y: 278, hauled: true },
  { t: "home", x: 340, y: 230 },
  { t: "leaves", x: 400, y: 290 },
  { t: "sleep" },
];

test("the phrase stops a half step above home, and everything in the story can be heard", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  expect(SEVEN).toHaveLength(7);
  expect(SEVEN.at(-1)).toBe(6);
  expect(HOME).toBe(5);
  expect(SEVEN.slice(1)).not.toContain(HOME);
  now = 0;
  const g = quiet();
  g.startRun(saved(11));
  const sound = new Sound(g);
  sound.start();
  for (const cue of CUES) {
    now += 0.1;
    notes = 0;
    sound.cue(cue);
    // The umbrella opening over the last picture is only a rush of air.
    if (cue.t !== "sleep") expect(notes).toBeGreaterThan(0);
  }
});

test("after the last blow there is no music until the last drum is home", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  now = 0;
  const g = quiet();
  g.startRun(saved(11));
  const sound = new Sound(g);
  sound.start();
  g.mode = "win";
  sound.on({ t: "win", x: 320, y: 240 });
  const listen = (seconds: number): number => {
    notes = 0;
    for (const end = now + seconds; now < end; now += 1 / 60) sound.update();
    return notes;
  };
  expect(listen(8)).toBe(0);
  sound.cue({ t: "home", x: 340, y: 230 });
  // It rings out alone first.
  expect(listen(0.9)).toBe(0);
  expect(listen(4)).toBeGreaterThan(3);
});

test("a roof is greeted once, however often its wave is tried", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  now = 1;
  const g = quiet();
  const sound = new Sound(g);
  sound.start();
  const arrive = (): number => {
    now += 1;
    notes = 0;
    sound.on({ t: "arena" });
    return notes;
  };
  g.startRun(saved(4));
  expect(arrive()).toBeGreaterThanOrEqual(7);
  g.retry();
  expect(arrive()).toBe(0);
  g.startRun(saved(8));
  expect(arrive()).toBeGreaterThanOrEqual(7);
});

test("blows that pile up are rounded off below full scale, and everything quieter is left as it is", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  new Sound(quiet()).start();
  const curve = [...shaper.curve!];
  const middle = (curve.length - 1) / 2;
  const slope = curve[middle + 1]!;
  for (const [i, v] of curve.entries()) {
    expect(Math.abs(v)).toBeLessThan(1);
    if (i > 0) expect(v).toBeGreaterThanOrEqual(curve[i - 1]!);
    // Up to 0.7 of full scale it is a straight line.
    if (Math.abs(v) < 0.7) expect(v).toBeCloseTo((i - middle) * slope, 4);
  }
  expect(curve.at(-1)).toBeGreaterThan(0.95);
});

test("the bed and the last drum are one drum, on its own note before the ear can follow it down", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  const g = quiet();
  g.startRun(saved(11));
  const sound = new Sound(g);
  sound.start();
  for (const t of ["bed", "home"] as const) {
    now += 1;
    pitches.length = 0;
    sound.cue({ t, x: 320, y: 290 });
    const skin = pitches.flatMap((p) => p.slides).filter((s) => s.to === 73.4);
    expect(skin).toHaveLength(1);
    expect(skin[0]!.at - now).toBeLessThan(0.08);
  }
});

test("a small enemy's warning makes less room than a big one's, and never cuts its room short", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  now = 1;
  gains.length = 0;
  const sound = new Sound(quiet());
  sound.start();
  const steady = [...gains];
  const before = steady.map((p) => p.levelAt(now));
  sound.on({ t: "warn", x: 320, y: 200, kind: "drip" });
  now += 0.1;
  const duck = steady.find((p, i) => before[i] === 1 && p.levelAt(now) < 0.95)!;
  expect(duck.levelAt(now)).toBeCloseTo(0.7, 2);
  expect(duck.levelAt(now + 2)).toBeCloseTo(1, 2);
  now += 3;
  sound.on({ t: "warn", x: 320, y: 200, kind: "boss", move: "hail" });
  now += 0.1;
  sound.on({ t: "warn", x: 320, y: 200, kind: "drip" });
  // The big one's 0.75 seconds are not over yet, though the small one's 0.35 are.
  expect(duck.levelAt(now + 0.6)).toBeCloseTo(0.5, 2);
  expect(duck.levelAt(now + 2.5)).toBeCloseTo(1, 2);
});

test("the music makes less room for quieter effects, and none for effects turned off", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  /** The lowest the music's own level is sent when the flood is called with the effects at this volume. */
  const lowest = (volume: number): number => {
    now = 1;
    gains.length = 0;
    const sound = new Sound(quiet());
    sound.setVolume(0.7, volume);
    sound.start();
    // The one steady level that is open from the start, once the sliders are left out.
    const duck = gains.find((p) => p.value === 1 && p.sent.length === 0)!;
    sound.on({ t: "warn", x: 320, y: 200, kind: "boss", move: "flood" });
    expect(duck.sent.length).toBeGreaterThan(0);
    return Math.min(...duck.sent);
  };
  expect(lowest(0)).toBe(1);
  expect(lowest(0.4)).toBeCloseTo(0.675, 3);
  // From the usual setting up, the dip is as deep as it gets.
  expect(lowest(0.8)).toBeCloseTo(0.35, 3);
  expect(lowest(1)).toBeCloseTo(0.35, 3);
});

test("with both sliders at 0 nothing gets out, however it is routed", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  now = 1;
  sources.length = 0;
  const g = quiet();
  g.startRun(saved(11));
  const sound = new Sound(g);
  sound.setVolume(0, 0);
  sound.start();
  for (; now < 4; now += 1 / 60) sound.update();
  for (const cue of CUES) sound.cue(cue);
  sound.on({ t: "warn", x: 320, y: 200, kind: "boss", move: "flood" });
  sound.open();
  expect(sources.length).toBeGreaterThan(50);
  /** Whether there is a way to the speakers past every closed volume. A part that leads nowhere is the speakers. */
  const heard = (p: Part): boolean => p.to.length === 0 || p.to.some((next) => !closed.has(next) && heard(next));
  // Notes start closed too, so only the two volumes that a slider sets are counted.
  const closed = new Set<Part>();
  const mark = (p: Part): void => {
    for (const next of p.to) {
      if (next.gain.sent.length && next.gain.sent.every((v) => v === 0)) closed.add(next);
      else mark(next);
    }
  };
  for (const s of sources) mark(s);
  expect(closed.size).toBe(2);
  expect(sources.filter(heard)).toHaveLength(0);
});

test("the mix goes through one limiter, because each one holds the sound back a few milliseconds", () => {
  Object.assign(globalThis, { AudioContext: FakeAudio });
  limiters.length = 0;
  new Sound(quiet()).start();
  expect(limiters).toHaveLength(1);
  // It starts where the rounding does, so whatever stays below is only made louder.
  expect(10 ** (limiters[0]!.threshold.value / 20)).toBeCloseTo(0.75, 2);
  expect(limiters[0]!.knee.value).toBe(0);
});
