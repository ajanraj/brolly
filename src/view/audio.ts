import { defaultSettings } from "../settings";
import type { BigMove } from "../sim/enemies";
import type { Game } from "../sim/game";
import { BIG, type ActId, type EnemyKind } from "../sim/levels";
import { surfaceAt, swoopReady } from "../sim/player";
import type { GameEvent } from "../sim/types";
import { TUNING as T } from "../tuning";
import { HAUL_S, HEAVES, type Cue, type Find } from "./story";

/**
 * All sound is made on the spot with Web Audio, so there are no files to load.
 * Everything is tuned to one scale: the "in" scale on D, common in koto music.
 */
const ROOT = 146.83;
const SCALE = [0, 1, 5, 7, 8];
/** Decibels as a share of full level. */
const shareOf = (db: number): number => 10 ** (db / 20);
const note = (step: number, octave = 0): number => {
  const n = SCALE.length;
  const deg = ((step % n) + n) % n;
  return ROOT * 2 ** (octave + Math.floor(step / n) + SCALE[deg]! / 12);
};

/**
 * The seven drums as a phrase, in steps of the scale. It leans on the half step above the home
 * note and stops there. The home note itself is held back until the eighth drum is home.
 */
export const SEVEN = [5, 7, 8, 10, 8, 7, 6];
export const HOME = 5;
/** The lost drum, whether a cat lands on it or it rings out in its place, in Hz. */
const LOST_DRUM_HZ = 73.4;
/** Damped by the tiles and a cat, and free, in seconds. */
const DAMPED_S = 0.22;
const RINGS_S = 1.1;
/** The wood sings on this long once the drum is home. */
const HOME_SINGS_S = 1.8;
/** How loud the bed is with a cat's whole weight coming down on it, or its own, and under a single step. */
const BED_VOL = { whole: 0.6, step: 0.38 };
/** A struck skin starts sharp, and is down on its own note this soon, in seconds. */
const SKIN_SETTLES_S = 0.05;

/** The sliders as they start. The levels here are all set for these. */
const USUAL = defaultSettings();

/** How quickly the music changes, as time constants in seconds: at a bar line, and cut off at once. */
const FADE_S = 0.3;
const CUT_S = 0.1;
/** The rain stops this quickly once the last drum is home. */
const RAIN_STOPS_S = 0.15;
/** After the ending the first roof's tune comes back at this share of its speed, each string ringing this long. */
const MORNING = { pace: 0.5, ringS: 1.3, drumEvery: 64 };
/** A big enemy's song is at full level this long after it arrives, and its first drum falls then. */
const ENTRANCE_S = 0.03;
/** Copies of one sound closer together than this are heard as one, only louder. */
const SAME_SOUND_S = 0.03;
/**
 * How far the music steps back, as a share of its level: under the flood's long swell, which sits where the bass
 * does, under a big blow or a big enemy's warning, and under a small enemy's warning, which comes so often that a
 * deeper dip would make the music bob.
 */
const DIP = { flood: 0.35, deep: 0.5, slight: 0.7 };
/** The music steps back this long under a warning from a big enemy and from a small one, in seconds. */
const WARNING_ROOM_S = { big: 0.75, small: 0.35 };
/** The whole mix is raised this much, so that at the usual settings a fight is as loud as other games and videos. */
const LIFT_DB = 7.5;
/**
 * Several blows in one instant add up to more than a speaker can play. The limiter turns the mix down for them
 * and lets go before the ear can hear the music sink. It leaves all the rest alone.
 */
const LIMIT = { fromDb: -2.5, ratio: 20, attackS: 0.002, releaseS: 0.12 };
/**
 * The first instant of a blow slips past the limiter. Its peaks above `from` are rounded off, and nothing comes
 * out over `top`, where it would be cut off flat and crackle. The curve covers peaks up to `most`.
 */
const PEAKS = { from: 0.75, top: 0.96, most: 1.6 };
/** Length of the noise that all rain and air is cut from, in seconds. Shorter, and the ear hears it come round. */
const NOISE_S = 5;
/** The rain leaves the lower middle to clouds breathing in, and has little of the top that tires the ear. In Hz. */
const RAIN = { middleHz: 3400, topHz: 6000 };
/** Loud drums deeper than this get a knock higher up, or a laptop or a phone would play next to nothing. */
const DEEP_DRUM = { belowHz: 70, fromVol: 0.5 };

/** What is heard on a story page: the paper, the brush, and what the pictures show. */
export type PageCue = "paper" | "brush" | "drop" | "hat" | "splash" | "bucket" | "moon" | "roar" | "kettle" | "wheel" | "thunder" | "strike" | "tune";
/** Under a story page the music is this share of its level. */
const READING = 0.3;

type Layer = "pluck" | "bass" | "drums" | "lead";

interface Rig {
  ac: AudioContext;
  sfx: GainNode;
  music: GainNode;
  duck: GainNode;
  rain: GainNode;
  noise: AudioBuffer;
  layers: Record<Layer, GainNode>;
}

const _ = -1;
/** The instrument that carries the plucked line. */
type Voice = "koto" | "flute" | "bright" | "iron" | "reed";
interface Song {
  bpm: number;
  voice: Voice;
  /** Wave shapes of the tune and the bass. */
  tune: OscillatorType;
  low: OscillatorType;
  /** Two bars each, as steps of the scale. */
  pluck: number[];
  lead: number[];
  /** One bar. */
  bass: number[];
  /** Beats of the big drum, and of the rim. */
  drum: number[];
  rim: number[];
  /** How far each of the four two-bar phrases moves up or down the scale. */
  shift: [number, number, number, number];
}

/** One piece per rooftop, all in the same scale so every sound effect fits. */
const SONGS: Record<"laundry" | "towers" | "mast" | "kettle" | "boss", Song> = {
  // Light, bouncing, unhurried.
  laundry: {
    bpm: 108,
    voice: "koto",
    tune: "square",
    low: "triangle",
    pluck: [0, _, 4, _, 3, _, _, 2, 5, _, 4, _, _, 3, 1, _, 0, _, 2, _, 3, _, _, 5, 7, _, 5, _, _, 4, 3, _],
    lead: [10, _, _, _, 9, _, 8, _, 7, _, _, _, _, _, 5, _, 6, _, _, _, 8, _, 7, _, 5, _, _, _, _, _, _, _],
    bass: [0, _, _, 0, _, _, 0, _, 3, _, _, 3, _, _, 2, _],
    drum: [0, 6, 10],
    rim: [4, 12],
    shift: [0, 0, -2, -1],
  },
  // Lower and stalking, with gaps.
  towers: {
    bpm: 98,
    voice: "flute",
    tune: "sine",
    low: "triangle",
    pluck: [0, _, _, 5, _, _, 4, _, _, _, 3, _, _, _, _, _, 0, _, _, 6, _, _, 5, _, _, _, 1, _, 3, _, _, _],
    lead: [5, _, _, _, _, _, _, _, 6, _, _, _, 5, _, _, _, 3, _, _, _, _, _, _, _, 1, _, _, _, _, _, _, _],
    bass: [0, _, 0, _, _, _, 0, _, _, _, 1, _, 0, _, _, _],
    drum: [0, 3, 10],
    rim: [8],
    shift: [0, 2, 0, -1],
  },
  // Running before the wind.
  mast: {
    bpm: 124,
    voice: "bright",
    tune: "triangle",
    low: "sawtooth",
    pluck: [0, 2, 3, _, 5, _, 3, 2, 0, 2, 3, _, 7, _, 5, _, 0, 2, 3, _, 5, _, 8, 7, 5, _, 3, _, 2, _, 1, _],
    lead: [10, _, _, 8, _, _, 7, _, 8, _, _, _, _, _, _, _, 7, _, _, 6, _, _, 5, _, 3, _, _, _, 5, _, _, _],
    bass: [0, _, 0, 0, _, 0, _, 0, 3, _, 3, 3, _, 2, _, 1],
    drum: [0, 4, 8, 11],
    rim: [4, 12],
    shift: [0, 0, 3, 1],
  },
  // A heavy, limping march, with a lid that rattles on the off beats.
  kettle: {
    bpm: 116,
    voice: "iron",
    tune: "square",
    low: "square",
    pluck: [0, _, 0, _, 6, _, 5, _, 0, _, 0, _, 3, _, _, _, 0, _, 0, _, 6, _, 8, _, 7, _, 6, _, 5, _, 3, _],
    lead: [5, _, _, 6, _, _, 5, _, 3, _, _, _, _, _, _, _, 5, _, _, 6, _, _, 8, _, 10, _, _, _, 8, _, _, _],
    bass: [0, _, _, _, 0, _, 1, _, 0, _, _, _, 3, _, 1, _],
    drum: [0, 4, 7, 8, 12],
    rim: [2, 6, 10, 14, 15],
    shift: [0, 0, 2, -1],
  },
  // War drums under a climbing line.
  boss: {
    bpm: 136,
    voice: "reed",
    tune: "sawtooth",
    low: "sawtooth",
    pluck: [0, 0, 5, 0, 0, 6, 0, 0, 5, 0, 0, 3, 0, 0, 1, _, 0, 0, 5, 0, 0, 7, 0, 0, 8, 0, 0, 6, 5, _, 3, 1],
    lead: [10, _, _, _, _, _, 11, _, 10, _, 8, _, _, _, _, _, 7, _, _, _, _, _, 8, _, 6, _, 5, _, _, _, _, _],
    bass: [0, _, 0, _, 0, _, 0, 1, 0, _, 0, _, 3, _, 1, _],
    drum: [0, 3, 6, 8, 11, 14],
    rim: [4, 12, 13],
    shift: [0, 1, 0, 3],
  },
};

/** Evens out how loud each wave shape sounds. */
const LOUD: Record<OscillatorType, number> = { sine: 1.1, triangle: 1, square: 0.46, sawtooth: 0.62, custom: 1 };

export class Sound {
  private rig: Rig | null = null;
  private nextS = 0;
  private beat = 0;
  private lastTake: Record<string, number> = {};
  private volume = { music: USUAL.music, sound: USUAL.sound };
  private lastS: Record<string, number> = {};
  /** The storm holds its breath: no music from the start of a big fight until the enemy arrives, nor from its last blow until its drum is home. */
  private hushed = false;
  /** The roof whose voice has played the phrase, so that a second try at a wave does not play it again. */
  private greeted: ActId | null = null;
  /** The beat from which the far-off drum is heard under the morning's tune, once the cat is asleep. */
  private asleepFrom: number | null = null;
  /** The music stays lowered until then. */
  private dippedToS = 0;
  /** And this low, as a share of its level. */
  private dippedTo = 1;
  private wasReady = false;
  private song: Song = SONGS.laundry;
  /** The level the music comes back to after a dip. */
  private rest = 1;

  /** Called when the phone takes the sound away, for a call or Siri. */
  onCut: () => void = () => {};

  constructor(private game: Game) {}

  /**
   * Browsers only allow sound after a press, so this is called from every one. With a finger they mean its
   * lifting, so a finger calls this twice: going down builds the sound, and coming up lets it be heard.
   */
  start(): void {
    if (this.rig) {
      // Not only "suspended": Safari has "interrupted" as well, and does not always come out of it by itself.
      if (this.rig.ac.state !== "running") this.resume(this.rig.ac);
      return;
    }
    if (typeof AudioContext === "undefined") return;
    const ac = new AudioContext({ latencyHint: "interactive" });
    ac.onstatechange = () => {
      if (ac.state === "interrupted") this.onCut();
    };
    const gain = (v: number, to: AudioNode): GainNode => {
      const g = ac.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = LIMIT.fromDb;
    limiter.knee.value = 0;
    limiter.ratio.value = LIMIT.ratio;
    limiter.attack.value = LIMIT.attackS;
    limiter.release.value = LIMIT.releaseS;
    // The browser raises whatever goes through by 0.6 of what it takes off a full-scale peak. That is undone here.
    const raisedDb = 0.6 * -LIMIT.fromDb * (1 - 1 / LIMIT.ratio);
    const round = ac.createWaveShaper();
    round.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const v = (i / 1024 - 1) * PEAKS.most;
      const over = Math.abs(v) - PEAKS.from;
      const room = PEAKS.top - PEAKS.from;
      return over <= 0 ? v : Math.sign(v) * (PEAKS.from + room * Math.tanh(over / room));
    });
    round.connect(ac.destination);
    limiter.connect(gain(shareOf(-raisedDb) / PEAKS.most, round));
    const out = gain(shareOf(LIFT_DB), limiter);
    // A short wash off wet rooftops, shared by the music and the effects.
    const room = ac.createConvolver();
    const wash = ac.createBuffer(2, Math.floor(ac.sampleRate * 1.1), ac.sampleRate);
    for (const side of [0, 1]) {
      const d = wash.getChannelData(side);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2;
    }
    room.buffer = wash;
    const wet = gain(0.2, out);
    room.connect(wet);
    const music = gain(0, out);
    music.connect(room);
    const duck = gain(this.rest, music);
    const noise = ac.createBuffer(1, ac.sampleRate * NOISE_S, ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const rain = gain(0, music);
    const src = ac.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const tone = ac.createBiquadFilter();
    tone.type = "bandpass";
    tone.frequency.value = RAIN.middleHz;
    tone.Q.value = 0.8;
    const top = ac.createBiquadFilter();
    top.type = "lowpass";
    top.frequency.value = RAIN.topHz;
    src.connect(tone).connect(top).connect(rain);
    src.start();

    this.rig = {
      ac,
      sfx: gain(0, out),
      music,
      duck,
      rain,
      noise,
      layers: { pluck: gain(0, duck), bass: gain(0, duck), drums: gain(0, duck), lead: gain(0, duck) },
    };
    this.rig.sfx.connect(room);
    this.nextS = ac.currentTime + 0.1;
    this.setVolume(this.volume.music, this.volume.sound);
  }

  setVolume(music: number, sound: number): void {
    this.volume = { music, sound };
    if (!this.rig) return;
    const t = this.rig.ac.currentTime;
    this.rig.music.gain.setTargetAtTime(music ** 1.5 * 0.55, t, 0.05);
    this.rig.sfx.gain.setTargetAtTime(sound ** 1.5 * 0.7, t, 0.02);
  }

  pause(paused: boolean): void {
    if (!this.rig) return;
    if (paused) void this.rig.ac.suspend();
    else this.resume(this.rig.ac);
  }

  private resume(ac: AudioContext): void {
    ac.resume().catch(() => {
      // Not allowed yet, or still taken by a call. The next press asks again.
    });
  }

  /** The umbrella opening over the first picture. */
  open(): void {
    const r = this.rig;
    if (!r) return;
    const t = r.ac.currentTime;
    this.hiss(t, 0.42, 500, 0.6, r.sfx, 2600);
    this.hiss(t + 0.44, 0.08, 2200, 0.8, r.sfx);
    this.taiko(t + 0.44, 66, 0.62, r.sfx);
    for (const [i, s] of SEVEN.entries()) this.string(note(s), t + 0.5 + i * 0.06, 0.7, 0.24, r.sfx);
  }

  // ---------------------------------------------------------------- Music

  /** Called every frame. Queues notes slightly ahead of time. */
  update(): void {
    const r = this.rig;
    if (!r || r.ac.state !== "running") return;
    const now = r.ac.currentTime;
    this.tickSwoop(now);
    if (this.hushed) return;
    if (this.nextS < now) this.nextS = now + 0.05;
    while (this.nextS < now + 0.14) {
      if (this.beat % 16 === 0) this.mix(this.nextS);
      this.play(this.beat, this.nextS);
      this.beat = (this.beat + 1) % 128;
      // Each phase of a big fight pushes the tempo on.
      this.nextS += 60 / ((this.song.bpm + this.phase * 9) * (this.game.mode === "win" ? MORNING.pace : 1)) / 4;
    }
  }

  /** Layers follow how dangerous things are. They change on the bar line, or at once when the fight turns. */
  private mix(at: number, fadeS = FADE_S): void {
    const r = this.rig!;
    const g = this.game;
    const all = !g.on.musicLayers;
    const quiet = this.hushed;
    const won = g.mode === "win";
    const boss = g.bigWave && g.mode === "wave";
    const fight = g.mode === "wave" || g.mode === "dead";
    const song = won ? SONGS.laundry : !boss ? SONGS[g.arena.id] : g.wave.groups[0]?.includes("kettle") ? SONGS.kettle : SONGS.boss;
    if (song !== this.song) {
      this.song = song;
      this.beat = 0;
    }
    const busy = g.enemies.length > 2 || boss;
    const level: Record<Layer, number> = {
      pluck: quiet ? 0 : 0.6,
      bass: quiet || won ? 0 : all || fight ? 0.7 : 0,
      drums: quiet ? 0 : won || all || (fight && (busy || g.waveIndex > 0)) ? 0.6 : 0,
      lead: quiet || won ? 0 : all || boss ? 0.55 + this.phase * 0.04 : 0,
    };
    const glide = (gain: AudioParam, to: number, seconds: number): void => {
      // A change already queued for the next bar line would undo one made at once.
      gain.cancelScheduledValues(at);
      gain.setTargetAtTime(to, at, seconds);
    };
    for (const k of Object.keys(level) as Layer[]) glide(r.layers[k].gain, level[k], fadeS);
    glide(r.rain.gain, won ? (quiet ? 0.05 : 0) : quiet ? 0.024 : 0.11, fadeS);
  }

  private play(beat: number, at: number): void {
    const l = this.rig!.layers;
    const bar = Math.floor(beat / 32) % 4;
    const s = this.song;
    const shift = s.shift[bar]!;
    const p = s.pluck[beat % 32]!;
    if (this.game.mode === "win") {
      // Morning: one koto taking its time, and thunder too far off to matter.
      if (p >= 0) this.string(note(p + shift, 1), at, MORNING.ringS, 0.42, l.pluck);
      if (this.asleepFrom !== null && (beat - this.asleepFrom) % MORNING.drumEvery === 0) this.lostDrum(at, RINGS_S, 0.3, l.drums);
      return;
    }
    if (p >= 0) this.pick(s.voice, note(p + shift, 1), at, l.pluck);
    const b = s.bass[beat % 16]!;
    if (b >= 0) this.tone(note(b + shift, -1), note(b + shift, -1), at, 0.2, s.low, LOUD[s.low] * 0.55, l.bass);
    const d = beat % 16;
    if (s.drum.includes(d)) this.taiko(at, d === 0 ? 74 : 92, d === 0 ? 0.8 : 0.5, l.drums);
    if (s.rim.includes(d)) this.hiss(at, 0.07, 1900, 0.3, l.drums);
    if (d % 2 === 0) this.hiss(at, 0.02, 7000, 0.1, l.drums);
    // Each phase of a big fight adds players, not just speed: rolling drums, then a second
    // line above the tune.
    const { phase } = this;
    if (phase > 0 && (d % 4 === 2 || d === 15)) this.taiko(at, 118, 0.34, l.drums);
    if (phase > 0 && d % 4 === 3) this.hiss(at, 0.03, 4200, 0.16, l.drums);
    const m = s.lead[beat % 32]!;
    if (phase > 1 && m >= 0) {
      this.string(note(m + shift + 2, 1), at, 0.3, 0.3, l.lead);
      this.tone(note(m + shift, -1), note(m + shift, -1), at, 0.4, "sawtooth", 0.2, l.lead, 0.02);
    }
    if (m >= 0) this.tone(note(m + shift), note(m + shift), at, 0.34, s.tune, LOUD[s.tune] * 0.42, l.lead, 0.03);
  }

  /**
   * Lower the music for a moment so a sound has room. A short or slight dip never ends a longer or deeper one early.
   * With the effects turned down the dip is as much smaller, so the music never sinks for a sound nobody can hear.
   */
  private dip(seconds: number, to = DIP.deep): void {
    const r = this.rig!;
    const t = r.ac.currentTime;
    const level = 1 - (1 - to) * Math.min(1, this.volume.sound / USUAL.sound);
    this.dippedTo = t < this.dippedToS ? Math.min(this.dippedTo, level) : level;
    this.dippedToS = Math.max(this.dippedToS, t + seconds);
    r.duck.gain.cancelScheduledValues(t);
    r.duck.gain.setTargetAtTime(this.dippedTo, t, 0.01);
    r.duck.gain.setTargetAtTime(this.rest, this.dippedToS, 0.22);
  }

  // ---------------------------------------------------------------- Voices

  /** How far a big fight has got, from 0. */
  private get phase(): number {
    return this.game.big?.phase ?? 0;
  }

  /** The pitch goes from f0 to f1 over the whole note, or gets there in `slideS` and stays. */
  private tone(f0: number, f1: number, at: number, len: number, type: OscillatorType, vol: number, to: AudioNode, attack = 0.003, slideS = len): void {
    const ac = this.rig!.ac;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + slideS);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    o.connect(g).connect(to);
    o.start(at);
    o.stop(at + len + 0.02);
  }

  /** A plucked string: a bright start that turns dull as it fades. */
  private string(f: number, at: number, len: number, vol: number, to: AudioNode): void {
    const ac = this.rig!.ac;
    const o = ac.createOscillator();
    const cut = ac.createBiquadFilter();
    const g = ac.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(f * 1.012, at);
    o.frequency.exponentialRampToValueAtTime(f, at + 0.04);
    cut.type = "lowpass";
    cut.Q.value = 3;
    cut.frequency.setValueAtTime(f * 7, at);
    cut.frequency.exponentialRampToValueAtTime(f * 1.2, at + len * 0.8);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    o.connect(cut).connect(g).connect(to);
    o.start(at);
    o.stop(at + len + 0.02);
  }

  private pick(voice: Voice, f: number, at: number, to: AudioNode): void {
    if (voice === "koto") this.string(f, at, 0.34, 0.5, to);
    else if (voice === "flute") {
      // Breath first, then the note, a little flat and rising into pitch.
      this.hiss(at, 0.12, f * 2, 0.12, to);
      this.tone(f * 0.985, f, at, 0.46, "sine", 0.4, to, 0.05);
      this.tone(f * 2, f * 2, at, 0.3, "sine", 0.08, to, 0.06);
    } else if (voice === "bright") {
      this.string(f, at, 0.2, 0.52, to);
      this.string(f * 2, at + 0.012, 0.12, 0.2, to);
    } else if (voice === "iron") {
      this.metal(f, at, 0.3, 0.36, to);
    } else {
      this.tone(f / 2, f / 2, at, 0.16, "sawtooth", 0.2, to);
      this.string(f, at, 0.18, 0.4, to);
    }
  }

  /** Struck metal: overtones that do not line up. */
  private metal(f: number, at: number, len: number, vol: number, to: AudioNode): void {
    this.tone(f, f, at, len, "sine", vol, to);
    this.tone(f * 2.76, f * 2.74, at, len * 0.6, "sine", vol * 0.44, to);
    this.tone(f * 5.4, f * 5.3, at, len * 0.23, "sine", vol * 0.28, to);
  }

  /** Coloured noise. It starts at full strength, or swells up to it over `attack` seconds. */
  private hiss(at: number, len: number, freq: number, vol: number, to: AudioNode, end = freq, attack = 0): void {
    const r = this.rig!;
    const s = r.ac.createBufferSource();
    const f = r.ac.createBiquadFilter();
    const g = r.ac.createGain();
    s.buffer = r.noise;
    f.type = "bandpass";
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(freq, at);
    if (end !== freq) f.frequency.exponentialRampToValueAtTime(end, at + len);
    g.gain.setValueAtTime(attack ? 0 : vol, at);
    if (attack) g.gain.linearRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    s.connect(f).connect(g).connect(to);
    s.start(at, Math.random() * (NOISE_S - len - 0.05), len + 0.05);
  }

  private taiko(at: number, f: number, vol: number, to: AudioNode, len = 0.26): void {
    this.tone(f * 1.9, f, at, len, "sine", vol, to, 0.001);
    this.hiss(at, 0.03, 900, vol * 0.4, to);
    if (f < DEEP_DRUM.belowHz && vol >= DEEP_DRUM.fromVol) this.tone(f * 6, f * 4, at, Math.min(0.14, len), "triangle", vol * 0.5, to, 0.001);
  }

  /** The drum everyone has been looking for: skin, and the hollow of its wood. */
  private lostDrum(at: number, len: number, vol: number, to: AudioNode): void {
    const f = LOST_DRUM_HZ;
    this.tone(f * 1.9, f, at, len, "sine", vol, to, 0.001, SKIN_SETTLES_S);
    this.hiss(at, 0.03, 900, vol * 0.4, to);
    this.tone(f * 2.3, f * 2.2, at, len * 0.6, "sine", vol * 0.5, to, 0.001);
    this.tone(f * 4, f * 3.8, at, Math.min(0.1, len * 0.5), "triangle", vol * 0.5, to, 0.001);
  }

  /** Steps of the scale one after another, quietly, in the voice of the roof the cat is on. */
  private phrase(steps: readonly number[], at: number, everyS: number, vol: number, to: AudioNode): void {
    const far = this.rig!.ac.createGain();
    far.gain.value = vol;
    far.connect(to);
    for (const [i, s] of steps.entries()) this.pick(SONGS[this.game.arena.id].voice, note(s), at + i * everyS, far);
  }

  // ---------------------------------------------------------------- Effects

  /** A small pitch change that never repeats the last one. */
  private vary(key: string): number {
    let take = Math.floor(Math.random() * 5);
    if (take === this.lastTake[key]) take = (take + 1) % 5;
    this.lastTake[key] = take;
    return 2 ** (((take - 2) * 0.55) / 12);
  }

  /** Whether this sound was already played a moment ago. Nine hailstones thrown at once need one voice. */
  private justPlayed(key: string, t: number): boolean {
    if (t - (this.lastS[key] ?? -1) < SAME_SOUND_S) return true;
    this.lastS[key] = t;
    return false;
  }

  /** Paper pulled tight, at the same moment as the umbrella shows it: a lunge from now on is a swoop. */
  private tickSwoop(t: number): void {
    const ready = swoopReady(this.game.player);
    if (ready && !this.wasReady) {
      this.hiss(t, 0.035, 3400, 0.3, this.rig!.sfx);
      this.tone(980, 1240, t, 0.05, "triangle", 0.12, this.rig!.sfx);
    }
    this.wasReady = ready;
  }

  /** Whether the blow just reported came from a swoop. The lunge has ended by then, but only just. */
  private get swooped(): boolean {
    const p = this.game.player;
    return p.swoop && p.struck.size > 0 && p.dashCoolS > 0;
  }

  /** Cloth pulled down and let go. */
  private boom(t: number, vol: number, out: AudioNode): void {
    this.tone(88, 176, t, 0.34, "triangle", vol, out, 0.03);
    this.hiss(t, 0.2, 320, vol * 1.6, out, 800, 0.04);
  }

  private chime(t: number, out: AudioNode): void {
    for (const [i, s] of [10, 13, 15].entries()) this.tone(note(s), note(s), t + i * 0.035, 0.5, "triangle", 0.34, out);
    this.hiss(t, 0.1, 5200, 0.45, out);
  }

  /** Each small attacker has its own voice, so it can be told apart by ear, and stands clear of the music where it sounds. */
  private warn(kind: EnemyKind, t: number, out: AudioNode): void {
    this.dip(WARNING_ROOM_S.small, DIP.slight);
    switch (kind) {
      case "drip":
        this.tone(330, 660, t, 0.22, "triangle", 0.5, out);
        break;
      case "puff":
        this.hiss(t, 0.5, 600, 1.15, out, 2000, 0.3);
        break;
      case "gust":
        this.hiss(t, 0.6, 2200, 0.85, out, 600, 0.12);
        break;
      case "swift":
        this.tone(1500, 2300, t, 0.09, "triangle", 0.36, out);
        this.tone(2300, 1700, t + 0.11, 0.14, "triangle", 0.36, out);
        break;
      case "crab":
        for (let i = 0; i < 3; i++) this.tone(620 + i * 90, 600, t + i * 0.09, 0.05, "square", 0.5, out);
        break;
      case "kasa":
        for (let i = 0; i < 3; i++) this.tone(260 + i * 70, 200 + i * 70, t + i * 0.12, 0.1, "sawtooth", 0.64, out, 0.02);
        break;
      case "zap":
        this.crackle(t, 1, out);
        break;
      default:
        // The big two say which attack is coming, through threat().
        break;
    }
  }

  /**
   * What a big enemy is about to do. Each attack has its own pitch, rhythm and length, so the
   * two fights can be told apart by ear. The sound names the attack as the wind-up begins. It
   * does not time the end of it: the Kettle's stop about half way through.
   */
  private threat(move: BigMove, t: number, out: AudioNode): void {
    if (move === "flood") this.dip(T.floodWarnS, DIP.flood);
    else this.dip(WARNING_ROOM_S.big);
    switch (move) {
      case "charge":
        // Iron feet scrape the tiles, three times.
        for (let i = 0; i < 3; i++) {
          this.hiss(t + i * 0.25, 0.2, 640, 1.5, out, 300, 0.05);
          this.tone(118, 84, t + i * 0.25, 0.19, "sawtooth", 0.24, out, 0.04);
        }
        break;
      case "lob":
        // Water about to boil over: three bubbles, each higher.
        for (let i = 0; i < 3; i++) this.tone(360 * 1.3 ** i, 980 * 1.3 ** i, t + i * 0.2, 0.13, "sine", 0.34, out, 0.05);
        break;
      case "leap":
        this.tone(900, 1900, t, 0.6, "sine", 0.34, out, 0.1);
        break;
      case "steam":
        // The lid rattles, faster than anything else in the fight.
        for (let i = 0; i < 9; i++) this.metal(i % 2 ? 1480 : 1130, t + i * 0.06, 0.07, 0.2, out);
        break;
      case "slam":
        for (let i = 0; i < 7; i++) this.taiko(t + i * 0.1, 70 + i * 7, 0.3 + i * 0.06, out);
        break;
      case "hail":
        this.hiss(t, 0.6, 700, 0.8, out, 2300, 0.45);
        break;
      case "ring":
        // The same breath, taken twice: hail all round, two rings of it.
        for (const at of [t, t + 0.3]) this.hiss(at, 0.28, 700, 0.8, out, 2300, 0.2);
        break;
      case "bolts":
        this.crackle(t, 1, out);
        break;
      case "sweep":
        // Climbs as it crackles, because this lightning walks.
        this.crackle(t, 1.22, out);
        break;
      case "flood":
        this.tone(90, 180, t, T.floodWarnS, "sawtooth", 0.44, out, 0.9);
        break;
      case "call":
        // Two drips answer. Nothing is about to hurt.
        for (const at of [t, t + 0.22]) this.tone(330, 660, at, 0.2, "triangle", 0.3, out);
        break;
    }
  }

  /** Lightning gathering. `climb` is how far each spark's pitch is above the one before it. */
  private crackle(t: number, climb: number, out: AudioNode): void {
    const first = climb > 1 ? 1700 : 4200;
    for (let i = 0; i < 7; i++) this.hiss(t + i * 0.11, 0.045, first * climb ** i, 0.7, out);
  }

  /** Heard from where it happens: left, right or in the middle. */
  private from(x: number | null): StereoPannerNode {
    const r = this.rig!;
    const out = r.ac.createStereoPanner();
    out.pan.value = x === null ? 0 : Math.max(-0.65, Math.min(0.65, ((x - this.game.camX) / this.game.viewW - 0.5) * 1.5));
    out.connect(r.sfx);
    return out;
  }

  on(e: GameEvent): void {
    const entrance = this.hushed && e.t === "spawn";
    if (e.t === "hush" || e.t === "win") {
      this.hushed = true;
      this.asleepFrom = null;
    }
    else if (entrance || e.t === "arena") {
      if (this.hushed) this.beat = 0;
      this.hushed = false;
    }
    const r = this.rig;
    if (!r || r.ac.state !== "running") return;
    const t = r.ac.currentTime;
    // These turns in a fight do not wait for the bar line.
    if (e.t === "hush" || e.t === "win" || (e.t === "clear" && this.game.bigWave)) this.mix(t, CUT_S);
    if (entrance) {
      this.nextS = t + ENTRANCE_S;
      this.mix(t, ENTRANCE_S / 6);
    }
    if (this.justPlayed("kind" in e ? `${e.t} ${e.kind}` : e.t, t)) return;
    const out = this.from("x" in e ? e.x : null);
    // Pitch sinks with slow motion.
    const v = this.vary(e.t) * (this.game.slowS > 0 ? 0.8 : 1);
    switch (e.t) {
      case "jump":
        this.tone(250 * v, 560 * v, t, 0.12, "triangle", 0.4, out);
        this.hiss(t, 0.06, 1500 * v, 0.12, out);
        if (!e.air && surfaceAt(this.game.arena, e.x, e.y) === "cloth") this.boom(t, 0.26, out);
        break;
      case "land": {
        const hard = e.speed / T.fallCapPxS;
        const on = surfaceAt(this.game.arena, e.x, e.y);
        if (on === "cloth") {
          // Soft and dull: no click at the start, nothing high.
          this.tone(116 * v, 62 * v, t, 0.24, "sine", 0.18 + hard * 0.24, out, 0.03);
          this.hiss(t, 0.18, 420 * v, 0.2 + hard * 0.4, out, 200, 0.02);
        } else if (on === "wood") {
          // A hollow knock.
          this.tone(330 * v, 290 * v, t, 0.09, "triangle", 0.16 + hard * 0.28, out, 0.001);
          this.tone(790 * v, 760 * v, t, 0.04, "sine", 0.08 + hard * 0.14, out, 0.001);
          this.hiss(t, 0.04, 1100 * v, 0.2, out);
        } else {
          // Fired clay: a bright clack over the thud.
          this.taiko(t, 85 * v, 0.1 + hard * 0.24, out);
          this.tone(1320 * v, 1180 * v, t, 0.05, "triangle", 0.08 + hard * 0.14, out, 0.001);
          this.hiss(t, 0.07, 3000 * v, 0.16 + hard * 0.34, out);
        }
        break;
      }
      case "spring":
        this.boom(t, 0.72, out);
        break;
      case "dash":
        this.hiss(t, 0.16, 1300 * v, 1.35, out, 5200 * v);
        this.tone(420 * v, 190 * v, t, 0.1, "sawtooth", 0.24, out);
        break;
      case "refuse":
        this.tone(150, 118, t, 0.06, "square", 0.22, out);
        break;
      case "glide":
      case "guard":
        // Oiled paper snapping taut.
        this.hiss(t, 0.05, 2200 * v, 0.45, out);
        this.tone(170 * v, 240 * v, t, 0.07, "triangle", 0.35, out);
        break;
      case "block":
        this.tone(210 * v, 130 * v, t, 0.1, "square", 0.2, out);
        this.hiss(t, 0.06, 1300, 0.4, out);
        break;
      case "parry":
        this.dip(0.25);
        this.chime(t, out);
        break;
      case "rod":
        if (e.taken) this.chime(t, out);
        else {
          // The iron rings on after the thunder.
          this.metal(note(3), t + 0.04, 1.8, 0.34, out);
          this.hiss(t + 0.04, 0.9, 170, 0.7, out, 70);
        }
        break;
      case "clank":
        if (e.shell) this.hiss(t, 0.16, 1800, 0.5, out, 700);
        else for (const f of [820, 1210, 1730]) this.tone(f * v, f * v * 0.98, t, 0.16, "square", 0.09, out);
        break;
      case "hit":
        this.hiss(t, 0.09, 1600 * v, 1.05, out, 500);
        this.tone(300 * v, 90 * v, t, 0.13, "square", 0.36, out);
        if (this.swooped) this.taiko(t, 50, 0.5, out, 0.42);
        break;
      case "kill": {
        this.dip(0.14);
        this.hiss(t, 0.18, 2100 * v, 0.85, out, 300);
        if (this.swooped) this.taiko(t, 46, 0.9, out, 0.5);
        else this.taiko(t, 68, 0.75, out);
        const step = this.game.on.risingPitch ? Math.min(e.combo - 1, 7) : 0;
        this.tone(note(5 + step), note(5 + step), t, 0.2, "square", 0.17, out);
        if (BIG[e.kind]) {
          this.dip(2);
          for (let i = 0; i < 5; i++) this.taiko(t + i * 0.13, 64 - i * 4, 0.9, out);
        }
        break;
      }
      case "shatter":
        this.dip(0.6);
        this.hiss(t, 0.5, 3800, 0.9, out, 300);
        for (const [i, s] of [15, 13, 12, 10].entries()) this.tone(note(s), note(s), t + i * 0.05, 0.4, "triangle", 0.32, out);
        break;
      case "burst":
        this.dip(0.3);
        this.taiko(t, 60, 0.95, out);
        this.tone(note(10), note(5), t, 0.25, "sawtooth", 0.2, out);
        break;
      case "buffet":
        this.hiss(t, 0.3, 400, 0.9, out, 1800);
        break;
      case "steam":
        this.hiss(t, 0.45, 3800, 0.7, out, 2000);
        this.tone(1200, 2100, t, 0.4, "sine", 0.16, out, 0.02);
        break;
      case "saved":
        this.dip(0.6);
        for (const [i, s] of [5, 10, 15].entries()) this.string(note(s), t + i * 0.09, 0.7, 0.36, out);
        break;
      case "wind":
        this.tone(180, 420, t, 1.1, "sine", 0.34, out, 0.4);
        this.hiss(t, 1.2, 300, 0.4, out, 1100);
        this.hiss(t + T.windWarnS, 2.2, 1100, 0.5, out, 500);
        break;
      case "creak":
        this.dip(WARNING_ROOM_S.small, DIP.slight);
        for (let i = 0; i < 4; i++) this.tone(210 + i * 18, 160, t + i * 0.07, 0.05, "sawtooth", 0.56, out);
        break;
      case "snap":
        this.hiss(t, 0.09, 1500, 0.8, out);
        this.tone(170, 60, t, 0.16, "square", 0.2, out);
        break;
      case "flood":
        this.dip(0.6);
        for (let i = 0; i < 16; i++) this.hiss(t + i * 0.07, 0.05, 2400 + Math.random() * 2600, 0.45, out);
        this.tone(90, 82, t, 1.1, "sawtooth", 0.14, out);
        break;
      case "arc":
        this.hiss(t, 0.12, 5200, 0.4, out);
        this.tone(1400 * v, 260, t, 0.12, "sawtooth", 0.13, out);
        break;
      case "splash":
        this.hiss(t, 0.3, 1100, 0.7, out, 300);
        break;
      case "hurt":
        this.dip(0.4);
        this.tone(520, 170, t, 0.24, "sawtooth", 0.28, out);
        this.hiss(t, 0.2, 800, 0.7, out);
        break;
      case "die":
        this.dip(0.7);
        this.tone(440, 70, t, 0.6, "sawtooth", 0.3, out);
        this.taiko(t, 58, 0.9, out);
        // The end of the phrase, slower. It still wants its last note.
        this.phrase(SEVEN.slice(-3), t + 0.3, 0.15, 0.3, out);
        break;
      case "arena":
        if (this.game.mode === "title") this.greeted = null;
        else if (this.greeted !== this.game.arena.id && !this.game.bigWave) {
          this.greeted = this.game.arena.id;
          this.phrase(SEVEN, t + 0.1, 0.09, 0.62, out);
        }
        break;
      case "ride":
      case "updraft":
        this.hiss(t, 0.55, 500, 0.6, out, 3000);
        break;
      case "warn":
        if (e.move) this.threat(e.move, t, out);
        else this.warn(e.kind, t, out);
        break;
      case "shoot":
        this.tone(700 * v, 260 * v, t, 0.11, "square", 0.16, out);
        break;
      case "hailBreak":
        this.hiss(t, 0.05, 3000 * v, 0.5, out);
        break;
      case "bolt":
        this.dip(0.3);
        this.hiss(t, 0.06, 4800, 0.9, out);
        this.hiss(t + 0.03, 0.5, 900, 0.8, out, 120);
        break;
      case "slam":
        this.dip(0.6);
        this.taiko(t, 48, 1.1, out);
        this.hiss(t, 0.45, 600, 0.9, out, 110);
        break;
      case "spawn":
        // A big one is announced by its song.
        if (!BIG[e.kind]) this.tone(190 * v, 380 * v, t, 0.1, "triangle", 0.28, out);
        break;
      case "pickup": {
        const s = 10 + (this.game.on.risingPitch ? Math.min(e.streak, 7) : 0);
        this.tone(note(s), note(s), t, 0.13, "triangle", 0.24, out);
        break;
      }
      case "heal":
        for (const [i, s] of [5, 8, 10].entries()) this.tone(note(s), note(s), t + i * 0.07, 0.3, "triangle", 0.3, out);
        break;
      case "charm":
        this.dip(0.6);
        for (const [i, s] of [5, 7, 8, 10, 13].entries()) this.string(note(s), t + i * 0.06, 0.5, 0.32, out);
        break;
      case "clear":
        for (const [i, s] of [8, 10, 12].entries()) this.string(note(s), t + 0.1 + i * 0.09, 0.45, 0.44, out);
        break;
      case "roar":
        this.dip(1);
        this.tone(130, 46, t, 0.9, "sawtooth", 0.5, out, 0.05);
        this.hiss(t, 0.9, 500, 0.7, out, 130);
        // A run of plucks up the scale, one step higher and one note longer with each phase.
        for (let i = 0; i < 3 + this.phase; i++) this.string(note(5 + this.phase + i * 2), t + 0.35 + i * 0.09, 0.8, 0.4, out);
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------- The story

  /** What the hook has knocked on. Whatever it is, it is a step above home, so it is never the one. */
  private wrong(on: Find | "moon", t: number, out: AudioNode): void {
    const [low, high] = [note(1), note(6)];
    switch (on) {
      case "hat":
        this.hiss(t, 0.035, 3800, 0.4, out);
        this.tone(high, high, t, 0.05, "triangle", 0.2, out, 0.001);
        break;
      case "tub":
      case "wheel":
        this.tone(low, low, t, 0.16, "triangle", 0.42, out, 0.001);
        this.tone(high, high, t, 0.07, "sine", 0.22, out, 0.001);
        this.hiss(t, 0.04, 1100, 0.24, out);
        break;
      case "bucket":
        this.metal(high, t, 0.34, 0.2, out);
        break;
      case "kettle":
        this.metal(low, t, 0.55, 0.36, out);
        this.hiss(t, 0.03, 900, 0.3, out);
        break;
      case "moon":
        // Flat and dead. Nobody is in.
        this.metal(low, t, 0.2, 0.34, out);
        this.tone(low * 0.98, low * 0.94, t, 0.14, "square", 0.08, out);
        break;
      case "umbrella":
        this.hiss(t, 0.07, 1700, 0.4, out);
        this.tone(low, low, t, 0.08, "triangle", 0.24, out, 0.001);
        break;
    }
  }

  /** A story page lies over the game, or has gone. */
  read(reading: boolean): void {
    this.rest = reading ? READING : 1;
    const r = this.rig;
    if (!r) return;
    const t = r.ac.currentTime;
    this.dippedToS = t;
    r.duck.gain.cancelScheduledValues(t);
    r.duck.gain.setTargetAtTime(this.rest, t, 0.15);
  }

  /** Heard from a story page, this long from now. */
  page(cue: PageCue, afterS: number): void {
    const r = this.rig;
    if (!r || r.ac.state !== "running") return;
    const t = r.ac.currentTime + afterS;
    if (this.justPlayed(`page ${cue}`, t)) return;
    const out = r.sfx;
    switch (cue) {
      case "paper":
        // A sheet laid on a table.
        this.hiss(t, 0.11, 2600 * this.vary("paper"), 0.3, out, 900, 0.02);
        this.tone(130, 90, t + 0.05, 0.07, "sine", 0.2, out, 0.004);
        break;
      case "brush":
        // Two strokes of wet hair.
        this.hiss(t, 0.13, 900, 0.34, out, 3200, 0.06);
        this.hiss(t + 0.12, 0.17, 1200, 0.26, out, 3800, 0.09);
        break;
      case "drop":
        this.tone(620, 1500, t, 0.08, "sine", 0.4, out, 0.002);
        this.tone(1240, 1900, t + 0.09, 0.05, "sine", 0.12, out, 0.002);
        break;
      case "hat":
      case "bucket":
      case "moon":
      case "wheel":
        this.wrong(cue, t, out);
        break;
      case "splash":
        this.hiss(t, 0.75, 1500, 0.8, out, 260, 0.03);
        this.taiko(t, 70, 0.4, out);
        for (let i = 0; i < 4; i++) this.tone(700 + i * 130, 1300 + i * 160, t + 0.35 + i * 0.13, 0.06, "sine", 0.14, out, 0.002);
        break;
      case "roar":
        this.tone(130, 46, t, 0.9, "sawtooth", 0.4, out, 0.05);
        this.hiss(t, 1.1, 500, 0.6, out, 130);
        for (let i = 0; i < 5; i++) this.taiko(t + 0.1 + i * 0.09, 84 - i * 5, 0.4, out);
        break;
      case "kettle":
        this.taiko(t, 52, 0.8, out, 0.4);
        this.metal(note(1), t, 1.6, 0.4, out);
        this.metal(note(1) / 2, t, 1.2, 0.24, out);
        break;
      case "thunder":
        // Too far off to matter yet.
        this.hiss(t, 2, 240, 0.5, out, 70, 0.3);
        for (let i = 0; i < 3; i++) this.taiko(t + 0.3 + i * 0.27, 58 - i * 4, 0.3 * 0.6 ** i, out, 0.4);
        break;
      case "strike":
        this.hiss(t, 0.06, 4800, 0.7, out);
        this.hiss(t + 0.03, 0.8, 900, 0.6, out, 100);
        break;
      case "tune":
        // All of it but the last note, which is not there.
        this.phrase(SEVEN, t, 0.21, 0.8, out);
        break;
    }
  }

  cue(e: Cue): void {
    if (e.t === "clank") {
      this.on({ ...e, shell: false });
      return;
    }
    if (e.t === "home") this.hushed = false;
    // The far-off drum keeps to the bar lines.
    if (e.t === "sleep") this.asleepFrom = Math.ceil(this.beat / 16) * 16;
    const r = this.rig;
    if (!r || r.ac.state !== "running") return;
    const t = r.ac.currentTime;
    if (this.justPlayed(`story ${e.t} ${"n" in e ? e.n : ""}`, t)) return;
    const out = this.from("x" in e ? e.x : null);
    switch (e.t) {
      case "bed":
        this.lostDrum(t, DAMPED_S, e.paws === "step" ? BED_VOL.step : BED_VOL.whole, out);
        break;
      case "knock":
        this.wrong(e.on, t, out);
        break;
      case "ropeFalls":
        // All of it runs out past the ear, and lands somewhere far below.
        this.hiss(t, 0.75, 2400, 0.4, out, 260, 0.06);
        this.taiko(t + 0.8, 62, 0.22, out);
        break;
      case "crab": {
        // Two bars of the Kettle's march, on something the size of a crab.
        for (const [i, s] of SONGS.kettle.pluck.entries()) if (s >= 0) this.tone(note(s, 2), note(s, 2), t + i * 0.04, 0.05, "square", 0.06, out);
        for (let i = 2; i < 32; i += 4) this.hiss(t + i * 0.04, 0.02, 5200, 0.1, out);
        this.metal(note(8, 1), t + 0.25, 0.3, 0.16, out);
        break;
      }
      case "drumsFall":
        // Down one after another, each with a smaller bounce.
        for (let i = 0; i < SEVEN.length; i++) {
          const at = t + i * 0.055;
          this.taiko(at, 128 - (i % 3) * 17, 0.42, out, 0.16);
          this.taiko(at + 0.15, 150 - (i % 3) * 17, 0.14, out, 0.1);
        }
        break;
      case "sits":
        this.taiko(t, 52, 1, out, 0.4);
        this.hiss(t, 0.4, 420, 0.7, out, 110);
        break;
      case "drumBack": {
        const f = note(SEVEN[e.n]!);
        this.string(f, t, 0.6, 0.34, out);
        this.taiko(t, f / 2, 0.3, out, 0.14);
        break;
      }
      case "gift":
        if (e.hauled) {
          // The cord runs out, the iron taps on the drum, and then the cord creaks at every heave.
          this.hiss(t, HAUL_S.catches, 1500, 0.22, out, 500, 0.1);
          this.taiko(t + HAUL_S.catches, 150, 0.2, out, 0.1);
          for (let i = 0; i < HEAVES; i++) for (let j = 0; j < 3; j++) this.tone(190 + i * 22 + j * 14, 150 + i * 22, t + HAUL_S.hook + (i * HAUL_S.up) / HEAVES + j * 0.05, 0.05, "sawtooth", 0.09, out);
        } else {
          // A tap on the skin, and the flight. Nothing is hit any more.
          this.taiko(t, 150, 0.2, out, 0.1);
          this.hiss(t, 0.6, 600, 0.26, out, 1900, 0.35);
        }
        break;
      case "home": {
        // The only time the phrase is finished, and the deepest drum there is.
        // From the middle, so that both speakers carry it.
        const middle = this.from(null);
        this.lostDrum(t, RINGS_S, 0.75, middle);
        this.tone(LOST_DRUM_HZ / 2, LOST_DRUM_HZ / 2, t, RINGS_S, "sine", 0.35, middle, 0.004);
        // Free of the tiles its wood sings too, an octave and two above the skin. Depth alone would not make it the loudest moment.
        this.tone(LOST_DRUM_HZ * 2, LOST_DRUM_HZ * 2, t, HOME_SINGS_S, "sine", 0.5, middle, 0.002);
        this.tone(LOST_DRUM_HZ * 4, LOST_DRUM_HZ * 4, t, HOME_SINGS_S, "triangle", 0.45, middle, 0.002);
        this.string(note(HOME), t, 1.9, 0.42, middle);
        // It rings out alone. Then the morning begins.
        this.beat = 0;
        this.nextS = t + RINGS_S;
        this.mix(t, RAIN_STOPS_S);
        break;
      }
      case "leaves":
        this.hiss(t, 2.2, 240, 0.7, out, 70, 0.3);
        for (let i = 0; i < 4; i++) this.taiko(t + 0.5 + i * (0.24 + i * 0.05), 60 - i * 4, 0.42 * 0.62 ** i, out, 0.4);
        break;
      case "sleep":
        // The umbrella opens, slowly this time.
        this.hiss(t, 0.7, 420, 0.24, out, 1500, 0.3);
        break;
    }
  }
}
