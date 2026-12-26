import { TUNING as T } from "../tuning";
import { BOLT_HALF_W, type Game } from "../sim/game";
import { BIG, WORLD_H, type EnemyKind, type Ledge } from "../sim/levels";
import { enemyMiddle, SHAPES, type BigMove } from "../sim/enemies";
import { floorBetween, ledgeAt, surfaceAt, type Surface } from "../sim/player";
import type { Cause, GameEvent } from "../sim/types";
import { drawRested, FELLED_THROW_PX, RESTED_S, type Felled } from "./actors";
import type { Cue } from "./story";
import { box, DANGER, disc, INK, line, noise, PAPER, poly, RED, RED_HI, WATER, type Ctx, type Pt } from "./gfx";
import { MORE_SKY_PX } from "./scenery";

/** The picture jumps this far along a blow, in px at full shake, and is back in place this soon. */
const KICK_PX = { light: 2, heavy: 3 };
const KICK_S = 0.08;
/** How long a beaten body lasts after the hit stop, in seconds. The Thunderhead does not go: it falls and sits, in stage.ts. */
const FELLED_S = 0.22;
const BIG_FELLED_S: Partial<Record<EnemyKind, number>> = { kettle: 0.5, boss: 0 };
/** A lost umbrella beaten in the air drops this fast to whatever is below, in px a second, each second. */
const RESTED_FALL_PX_S2 = 900;
/** How long the cat winces after a hit, once the hit stop lets go. */
const WINCE_S = 0.35;
/** A blow stretches the cat only if it landed this close, in px. Returned hail lands far away. */
const CONTACT_PX = 60;
/** Water from the tiles, dust from old boards, and drops shaken out of wet cloth. */
const SPLASH_INKS: Record<Surface, string[]> = {
  tile: ["#e9f4ee", WATER, "#ffffff"],
  wood: ["#c9a878", "#8a6a45", "#e9f4ee"],
  cloth: ["#ffffff", WATER],
};

/** What drops from a brittle ledge as it gives way: splinters, or threads. */
const CRUMB_INKS = { wood: ["#c99a5b", "#8a6a45"], cloth: [PAPER, "#ffffff"] };

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  col: string;
  drag: number;
  fall: number;
}
interface Mark {
  kind: "ring" | "cut" | "burst" | "arc" | "gust";
  x: number;
  y: number;
  a: number;
  size: number;
  age: number;
  life: number;
  x2: number;
  y2: number;
}
interface Puddle {
  x: number;
  y: number;
  w: number;
}
/** A lost umbrella with the fight gone out of it: where it let go, and the tiles below. */
interface Rested {
  x: number;
  y: number;
  floor: number;
  age: number;
}
interface Label {
  text: string;
  x: number;
  y: number;
  age: number;
}

export const CAUSES: Record<Cause, string> = {
  drip: "Splashed by a leaping drip",
  hail: "Struck by hail",
  crab: "Rammed by a tin hat",
  kasa: "Landed on by a lost umbrella",
  swift: "Caught by a diving swallow",
  kettle: "Run down by the Kettle",
  steam: "Scalded by the Kettle",
  flood: "Stood on a live roof",
  lightning: "Struck by lightning",
  slam: "Flattened",
  wave: "Swept up by the shock wave",
  fall: "Slipped off the roof",
};

/** Advice shown after losing the same wave more than once. */
export const TIPS: Record<Cause | "crown", string> = {
  crown: "While it breathes in, its shell is open on top. Drop onto its head.",
  drip: "Drips leap at where you were. Step aside, then lunge back.",
  hail: "A lunge does not dodge hail. Open the umbrella as it reaches you.",
  crab: "Jump over the charge. It is dazed at the end of it.",
  kasa: "Turn back as it opens over you, or lunge up into it.",
  lightning: "Walk out of the yellow column. Lunging through still hurts.",
  swift: "A swallow's line locks before it dives. Step off it then.",
  kettle: "Jump the charge, or stand clear of the marked landing.",
  steam: "Landing on the lid sets it off. Hit it from behind, or glide over the jet.",
  slam: "It hangs still just before it drops. Run then.",
  wave: "Jump the shock waves. A lunge will not save you.",
  flood: "When the roof turns yellow, jump and hold to glide.",
  fall: "Glide by holding jump. It carries you over the gaps.",
};

const CAPTIONS: Partial<Record<GameEvent["t"], string>> = {
  bolt: "Thunder cracks",
  slam: "Heavy crash",
  roar: "The storm roars",
  hush: "The rain goes quiet",
  parry: "Umbrella snaps open, clear ring",
  clank: "Clang, no effect",
  shatter: "Wind shell bursts",
  buffet: "Blast of air",
  steam: "Steam jets up",
  creak: "Ledge creaks",
  snap: "Ledge gives way",
  flood: "The roof crackles",
  spring: "Cloth booms",
};
/** How long a caption stays, and how long it takes to read. */
const CAPTION_S = 1.6;
const CAPTION_READ_S = 1;
/** What the story sounds like. */
const CUE_CAPTIONS: Partial<Record<Cue["t"], string>> = {
  bed: "Hollow knock",
  knock: "Dull knock",
  ropeFalls: "The rope falls",
  drumsFall: "Seven drums fall",
  home: "One deep drum",
  leaves: "Thunder, going away",
};
const WARNINGS: Record<Exclude<EnemyKind, "kettle" | "boss">, string> = {
  drip: "Drip gurgles",
  puff: "Cloud breathes in",
  crab: "Tin scrapes on tile",
  kasa: "Wet paper creaks",
  zap: "Air crackles",
  swift: "Swallow shrieks",
  gust: "Wind draws in",
};
/** Big enemies sound different before each attack, so the captions tell them apart too. */
const BIG_WARNINGS: Record<BigMove, string> = {
  charge: "Iron feet scrape",
  lob: "Kettle bubbles",
  leap: "Kettle whistles",
  steam: "Lid rattles",
  slam: "Drums roll",
  hail: "The storm breathes in",
  ring: "The storm breathes in",
  bolts: "Air crackles",
  sweep: "Air crackles",
  flood: "The roof hums",
  call: "The storm calls drips",
};

const captionFor = (e: GameEvent): string | undefined => {
  if (e.t === "warn") return e.kind === "kettle" || e.kind === "boss" ? e.move && BIG_WARNINGS[e.move] : WARNINGS[e.kind];
  if (e.t === "wind") return `Wind rising to the ${e.dir > 0 ? "right" : "left"}`;
  if (e.t === "rod") return e.taken ? "Clear ring" : "The iron rod hums";
  return CAPTIONS[e.t];
};

/** Half the width of the storm where it sits, in px. */
const SEAT_HALF_PX = 58;
const KASA_HALF_TALL_PX = SHAPES.kasa.tall / 2;

/** Knocks that come in quick chains, as on a big enemy, build up to no more than this. Beyond it the picture flickers. */
const CHAIN_SHAKE = 0.5;

/** Everything that decorates an event and has no say in the rules. */
export class Effects {
  bits: Bit[] = [];
  marks: Mark[] = [];
  puddles: Puddle[] = [];
  labels: Label[] = [];
  /** Beaten enemies on their way out. */
  felled: Felled[] = [];
  private rested: Rested[] = [];
  /** The cloth that last threw the cat, and how long ago in seconds. */
  sprung: { ledge: Ledge; age: number } | null = null;
  /** The way the last hit threw the cat. */
  thrown: 1 | -1 = 1;
  /** Where the thing that did it was. */
  hitFromX = 0;
  private winceS = 0;
  /** Lunges so far, to tell one brush stroke from the next. */
  lunges = 0;
  /** gives way: a caption of the story may take its place at once. Nobody has to act on it. */
  caption: { text: string; age: number; givesWay: boolean } | null = null;
  trauma = 0;
  flash = 0;
  /** Squash of the cat, sprung back to 1. */
  sx = 1;
  sy = 1;
  private svx = 0;
  private kick = { x: 0, y: 0, age: KICK_S };
  private time = 0;

  constructor(
    private game: Game,
    private strength: { shake: number; flash: number },
  ) {}

  setStrength(s: { shake: number; flash: number }): void {
    this.strength = s;
  }

  reset(): void {
    this.bits = [];
    this.marks = [];
    this.puddles = [];
    this.labels = [];
    this.felled = [];
    this.rested = [];
    this.sprung = null;
    this.winceS = 0;
  }

  get wincing(): boolean {
    return this.winceS > 0;
  }

  /**
   * How far the picture is moved, in game pixels: a kick along the last blow, and noise
   * from trauma. Trauma is squared, so small knocks stay small.
   */
  get offset(): [number, number] {
    const k = this.trauma ** 2 * T.shakeMaxPx * this.strength.shake;
    const kick = Math.max(0, 1 - this.kick.age / KICK_S) * this.strength.shake;
    return [
      Math.sin(this.time * 61) * Math.cos(this.time * 23) * k + this.kick.x * kick,
      Math.sin(this.time * 53 + 2) * Math.cos(this.time * 31) * k + this.kick.y * kick,
    ];
  }

  private push(dx: number, dy: number, px: number): void {
    const n = Math.hypot(dx, dy) || 1;
    if (this.game.on.shake) this.kick = { x: (dx / n) * px, y: (dy / n) * px, age: 0 };
  }

  /** The cat is stretched along its own blow, and holds that shape through the hit stop. */
  private stretch(e: { x: number; y: number; dx: number }): void {
    const p = this.game.player;
    if (Math.hypot(e.x - p.x, e.y - p.y) < CONTACT_PX) this.squash(Math.abs(e.dx) > 0.5 ? 1.26 : 0.76);
  }

  /** most: as far as this kind of knock can take it, however many come at once. */
  private shake(k: number, most = 1): void {
    if (this.game.on.shake) this.trauma = Math.max(this.trauma, Math.min(most, this.trauma + k));
  }

  private squash(sx: number): void {
    if (!this.game.on.squash) return;
    this.sx = sx;
    this.sy = 2 - sx;
    this.svx = 0;
  }

  /** Bits thrown mostly along one direction: fast at first, then slowing hard. */
  private spray(x: number, y: number, a: number, spread: number, n: number, speed: number, cols: string[], life = 0.4, fall = 260): void {
    if (!this.game.on.particles) return;
    for (let i = 0; i < n; i++) {
      const k = a + (Math.random() - 0.5) * spread;
      const v = speed * (0.35 + Math.random() * 0.75);
      this.bits.push({
        x,
        y,
        vx: Math.cos(k) * v,
        vy: Math.sin(k) * v,
        age: 0,
        life: life * (0.6 + Math.random() * 0.6),
        size: 1 + Math.random() * 2.4,
        col: cols[i % cols.length]!,
        drag: 4,
        fall,
      });
    }
  }

  private mark(kind: Mark["kind"], x: number, y: number, a: number, size: number, life: number, x2 = 0, y2 = 0): void {
    if (this.game.on.particles) this.marks.push({ kind, x, y, a, size, age: 0, life, x2, y2 });
  }

  private puddle(x: number, w: number): void {
    const y = this.game.floorAt(x);
    if (!this.game.arena.roofs.some((b) => x > b.x + 4 && x < b.x + b.w - 4)) return;
    this.puddles.push({ x, y, w });
    if (this.puddles.length > 200) this.puddles.shift();
  }

  /** Feet leaving or meeting whatever is underfoot, `k` from 0 for a light touch to 1. Dust stays low on wood, drops hang over cloth. */
  private scuff(x: number, y: number, k: number): void {
    const on = surfaceAt(this.game.arena, x, y);
    const inks = SPLASH_INKS[on];
    if (on === "cloth") {
      for (const dx of [-14, 0, 14]) this.spray(x + dx, y - 2, -Math.PI / 2, 0.7, 1 + k * 2, 60 + k * 70, inks, 0.45, 300);
      return;
    }
    const wood = on === "wood";
    const lift = wood ? 0.2 : 0.5;
    for (const d of [-1, 1]) this.spray(x + d * 4, y - 1, d > 0 ? -lift : Math.PI + lift, wood ? 0.5 : 0.9, 2 + k * 5, 60 + k * 90, inks, 0.32, wood ? 60 : 260);
  }

  /** A ledge that has given way is no longer among the arena's, so look it up with the brittle ones. */
  private crumbs(x: number, y: number): string[] {
    const ledge = this.game.planks.find(({ ledge: l }) => l.y === y && x > l.x && x < l.x + l.w)?.ledge;
    return ledge?.spring ? CRUMB_INKS.cloth : CRUMB_INKS.wood;
  }

  private spring(x: number, y: number): void {
    const ledge = ledgeAt(this.game.arena, x, y);
    if (ledge?.spring) this.sprung = { ledge, age: 0 };
  }

  on(e: GameEvent): void {
    const up = -Math.PI / 2;
    const spray = SPLASH_INKS.tile;
    const said = captionFor(e);
    if (said) {
      const p = this.game.player;
      const side = "x" in e && Math.abs(e.x - p.x) > 40 ? (e.x > p.x ? ", right" : ", left") : "";
      this.caption = { text: said + side, age: 0, givesWay: e.t === "hush" };
    }
    switch (e.t) {
      case "jump":
        this.squash(0.78);
        if (e.air) {
          this.spray(e.x, e.y, up, 2.6, 5, 90, spray, 0.3);
          this.mark("ring", e.x, e.y, 0, 13, 0.25);
          break;
        }
        this.scuff(e.x, e.y, 0.2);
        this.spring(e.x, e.y);
        break;
      case "spring":
        this.squash(0.68);
        this.push(0, -1, KICK_PX.light);
        this.mark("ring", e.x, e.y, 0, 30, 0.28);
        this.scuff(e.x, e.y, 1);
        this.spring(e.x, e.y);
        break;
      case "land": {
        const k = Math.min(1, e.speed / T.fallCapPxS);
        this.squash(1 + 0.3 * k);
        this.scuff(e.x, e.y, k);
        break;
      }
      case "turn":
        this.scuff(e.x, e.y, 0);
        break;
      case "dash":
        this.lunges++;
        this.squash(Math.abs(e.dx) > 0.5 ? 1.26 : 0.76);
        this.spray(e.x, e.y + 6, Math.atan2(-e.dy, -e.dx), 1.1, 7, 150, spray, 0.32);
        if (e.swoop) this.mark("ring", e.x, e.y, 0, 26, 0.22);
        break;
      case "glide":
        this.squash(0.9);
        break;
      case "guard":
        this.squash(1.08);
        break;
      case "block":
        this.push(-Math.cos(e.a), -Math.sin(e.a), KICK_PX.heavy);
        this.mark("cut", e.x, e.y, e.a, 12, 0.14);
        this.spray(e.x, e.y, e.a, 1.8, 6, 130, [PAPER, "#ffffff"], 0.3);
        // Blocking is half the lesson. Until the first perfect one, say what was missing.
        if (this.game.player.guarding && this.game.parries === 0) this.label("Too early", e.x, e.y - 22);
        break;
      case "parry":
        this.shake(0.3);
        this.mark("ring", e.x, e.y, 0, 34, 0.32);
        this.mark("burst", e.x, e.y, e.a, 24, 0.2);
        this.spray(e.x, e.y, e.a, 1.4, 14, 260, [PAPER, RED_HI, "#ffffff"], 0.45, 120);
        this.label("Perfect", e.x, e.y - 22);
        break;
      case "clank":
        this.shake(0.2);
        if (e.shell) this.mark("ring", e.x, e.y, 0, 30, 0.2);
        // Says what does work, until the player has clearly understood.
        if (e.shell && this.game.parries < 6) this.label("Send its hail back", e.x, e.y - 30);
        this.mark("burst", e.x, e.y, e.dx > 0 ? Math.PI : 0, 13, 0.14);
        this.spray(e.x, e.y, e.dx > 0 ? Math.PI : 0, 1.6, 7, 170, ["#ffffff", "#c6d2d2"], 0.3);
        break;
      case "hit":
        this.shake(0.26, CHAIN_SHAKE);
        this.push(e.dx, e.dy, e.damage >= 2 ? KICK_PX.heavy : KICK_PX.light);
        this.stretch(e);
        this.mark("cut", e.x, e.y, Math.atan2(e.dy, e.dx), 26, 0.16);
        this.spray(e.x, e.y, Math.atan2(e.dy, e.dx), 1.2, 9, 230, spray, 0.4);
        // A swollen one lets go of half its rain, so a light hit is seen to land.
        if (e.enemy.swollen) {
          this.spray(e.x, e.y, up, 2.4, 22, 210, [WATER, "#3f7fa8", "#ffffff"], 0.7, 560);
          this.mark("ring", e.x, e.y, 0, 24, 0.24);
          this.puddle(e.x, 18);
        }
        break;
      case "kill": {
        const boss = BIG[e.kind] !== undefined;
        this.shake(boss ? 1 : 0.44);
        this.push(e.dx, e.dy, KICK_PX.heavy);
        this.stretch(e);
        this.felled.push({ enemy: e.enemy, dx: e.dx, dy: e.dy, age: 0, life: this.game.on.particles ? (BIG_FELLED_S[e.kind] ?? FELLED_S) : 0 });
        this.mark("ring", e.x, e.y, 0, boss ? 60 : 26, 0.3);
        this.spray(e.x, e.y, Math.atan2(e.dy, e.dx), 1.7, boss || e.enemy.swollen ? 34 : 20, 280, spray, 0.5);
        this.puddle(e.x + e.dx * 10, boss ? 40 : 9 + Math.random() * 9);
        break;
      }
      case "shatter":
        this.shake(0.6);
        this.mark("ring", e.x, e.y, 0, 60, 0.4);
        this.mark("burst", e.x, e.y, 0, 40, 0.25);
        this.spray(e.x, e.y, 0, 6.3, 34, 320, ["#ffffff", PAPER, WATER], 0.7, 160);
        this.label("Shell broken", e.x, e.y - 34);
        break;
      case "burst":
        this.shake(0.35, CHAIN_SHAKE);
        this.push(this.game.player.dashX, this.game.player.dashY, KICK_PX.heavy);
        this.mark("ring", e.x, e.y, 0, T.chargeBurstPx + 10, 0.3);
        this.mark("burst", e.x, e.y, 0, 34, 0.22);
        this.spray(e.x, e.y, 0, 6.3, 18, 280, [RED_HI, PAPER, "#ffffff"], 0.45, 160);
        break;
      case "buffet":
        this.shake(0.5);
        for (const r of [40, 80]) this.mark("ring", e.x, e.y, 0, r, 0.3);
        this.spray(e.x, e.y, 0, 6.3, 24, 380, ["#ffffff", PAPER], 0.4, 0);
        break;
      case "steam":
        this.shake(0.3);
        this.spray(e.x, e.y, -Math.PI / 2, 0.5, 26, 420, ["#ffffff", PAPER, DANGER], 0.6, -40);
        break;
      case "saved":
        this.shake(0.5);
        this.mark("ring", e.x, e.y, 0, 50, 0.5);
        this.label("Eighth life", e.x, e.y - 24);
        break;
      case "creak":
        this.spray(e.x, e.y + 3, Math.PI / 2, 2.6, 6, 60, this.crumbs(e.x, e.y), 0.4, 400);
        break;
      case "snap":
        this.shake(0.2);
        for (const dx of [-30, -10, 10, 30]) this.spray(e.x + dx, e.y + 3, Math.PI / 2, 3, 5, 120, this.crumbs(e.x, e.y), 0.7, 520);
        break;
      case "flood":
        this.shake(0.4);
        this.flash = Math.max(this.flash, 0.5);
        break;
      case "arc":
        this.mark("arc", e.x, e.y, 0, 0, 0.2, e.x2, e.y2);
        break;
      case "splash":
        this.shake(0.3);
        this.mark("ring", e.x, e.y, 0, e.r, 0.3);
        this.spray(e.x, e.y - 2, up, 2.8, 18, 240, spray, 0.5, 500);
        break;
      case "hurt":
      case "die":
        this.hitFromX = e.fromX;
        this.winceS = WINCE_S;
        // Too late for warnings, and the words about the loss go where they are.
        if (e.t === "die") this.caption = null;
        this.thrown = e.x === e.fromX ? (this.game.player.face > 0 ? -1 : 1) : e.x > e.fromX ? 1 : -1;
        this.shake(e.t === "die" ? 0.8 : 0.6);
        this.flash = 1;
        this.squash(1.3);
        this.mark("burst", e.x, e.y, 0, 26, 0.22);
        this.spray(e.x, e.y, up, 6.3, 16, 210, [WATER, "#ffffff", RED_HI], 0.5);
        break;
      case "updraft":
        for (let i = -3; i <= 3; i++) this.mark("gust", e.x + i * 7, e.y - Math.abs(i) * 8, 0, 60, 0.6 + Math.abs(i) * 0.05);
        if (e.free) this.label("First fall is free", e.x, e.y - 118);
        break;
      case "ride":
        for (let i = -2; i <= 2; i++) this.mark("gust", e.x + i * 7, e.y - Math.abs(i) * 6, 0, 50, 0.5);
        this.spray(e.x, e.y, Math.PI / 2, 1.2, 14, 160, ["#ffffff", PAPER], 0.5, 0);
        break;
      case "shoot":
        this.mark("burst", e.x, e.y, 0, 10, 0.08);
        break;
      case "hailBreak":
        this.spray(e.x, e.y, up, 2.6, 6, 110, [DANGER, "#fff6d8"], 0.3);
        break;
      case "bolt":
        this.shake(0.34, CHAIN_SHAKE);
        this.flash = Math.max(this.flash, 0.6);
        this.spray(e.x, e.y - 2, up, 2.4, 12, 220, [DANGER, "#ffffff"], 0.4);
        this.puddle(e.x, 14);
        break;
      case "slam":
        this.shake(0.8);
        this.spray(e.x - 20, e.y - 2, Math.PI + 0.7, 0.9, 16, 260, spray, 0.6, 420);
        this.spray(e.x + 20, e.y - 2, -0.7, 0.9, 16, 260, spray, 0.6, 420);
        this.puddle(e.x, 46);
        break;
      case "spawn":
        this.spray(e.x, e.y - 2, up, 2, 8, 140, spray, 0.4);
        break;
      case "pickup":
        this.mark("ring", e.x, e.y, 0, 8, 0.16);
        break;
      case "heal":
        this.mark("ring", e.x, e.y, 0, 30, 0.45);
        this.label("Dried off", e.x, e.y - 18);
        break;
      case "charm":
        this.shake(0.2);
        this.mark("ring", e.x, e.y, 0, 60, 0.5);
        this.spray(e.x, e.y, 0, 6.3, 30, 230, [RED, PAPER, RED_HI], 0.7);
        break;
      case "roar":
        this.shake(0.9, CHAIN_SHAKE);
        // Only one, and wide at once: rings that open one after another over a body this big make it flicker.
        this.mark("ring", e.x, e.y, 0, 180, 0.6);
        break;
      case "arena":
        this.reset();
        break;
      default:
        break;
    }
  }

  /** What the story does to the picture. It never lights a flash. */
  cue(e: Cue): void {
    const up = -Math.PI / 2;
    const text = CUE_CAPTIONS[e.t];
    const shown = this.caption;
    // In a fight a warning comes first, until there has been time to read it.
    if (text && (!shown || shown.givesWay || shown.age > CAPTION_READ_S || this.game.mode === "win")) this.caption = { text, age: 0, givesWay: true };
    // Paws on it have made a splash of their own.
    if (e.t === "bed" && !e.paws) this.spray(e.x, e.y, up, 1.8, 4, 80, SPLASH_INKS.tile, 0.35, 320);
    else if (e.t === "sits") {
      this.shake(0.5);
      for (const d of [-1, 1]) this.spray(e.x + d * SEAT_HALF_PX, e.y - 2, up + d * 0.9, 0.8, 14, 210, SPLASH_INKS.tile, 0.6, 420);
      this.puddle(e.x, SEAT_HALF_PX * 2);
    } else if (e.t === "gift" && !e.hauled) this.squash(1.26);
    else if (e.t === "home") this.shake(0.3);
    else if (e.t === "clank") this.on({ ...e, shell: false });
  }

  private label(text: string, x: number, y: number): void {
    this.labels = this.labels.filter((l) => l.text !== text);
    this.labels.push({ text, x, y, age: 0 });
  }

  /** Runs on real time, so sparks keep flying while the fighters are frozen. */
  step(dt: number): void {
    this.time += dt;
    this.trauma = this.game.on.shake ? Math.max(0, this.trauma - T.shakeDrainPerS * dt) : 0;
    this.flash = Math.max(0, this.flash - dt * 5);
    this.kick.age += dt;
    if (this.sprung) this.sprung.age += dt;
    const live = this.game.freezeS > 0 ? 0 : dt;
    this.winceS = Math.max(0, this.winceS - live);
    // A stiff spring brings the cat back to its own shape, once the hit stop lets go of it.
    for (let left = live; left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      this.svx += ((1 - this.sx) * 620 - this.svx * 30) * h;
      this.sx += this.svx * h;
    }
    this.sy = 2 - this.sx;
    if (live > 0) {
      for (const b of this.felled) {
        // The brush stroke comes as the body leaves, or it would hide the white shape held before it.
        if (b.age === 0) this.mark("cut", b.enemy.x, enemyMiddle(b.enemy), Math.atan2(b.dy, b.dx), b.enemy.kind === "boss" ? 90 : 38, 0.22);
        if ((b.age += live) >= b.life) this.scatter(b);
      }
      this.felled = this.felled.filter((b) => b.age < b.life);
      for (const u of this.rested) {
        u.age += live;
        u.y = Math.min(u.floor, u.y + RESTED_FALL_PX_S2 * u.age * live);
      }
      this.rested = this.rested.filter((u) => u.age < RESTED_S);
    }
    for (const b of this.bits) {
      b.age += dt;
      const k = Math.exp(-b.drag * dt);
      b.vx *= k;
      b.vy = b.vy * k + b.fall * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    this.bits = this.bits.filter((b) => b.age < b.life && b.y < WORLD_H);
    for (const m of this.marks) m.age += dt;
    this.marks = this.marks.filter((m) => m.age < m.life);
    for (const l of this.labels) l.age += dt;
    this.labels = this.labels.filter((l) => l.age < 0.8);
    if (this.caption && (this.caption.age += dt) > CAPTION_S) this.caption = null;
  }

  /** The last of a beaten enemy, as rain. */
  private scatter({ enemy, dx, dy }: Felled): void {
    const y = enemyMiddle(enemy);
    if (enemy.kind === "boss") {
      // It is only let go of, so a ring and a few drops, and then the quiet.
      this.mark("ring", enemy.x, y, 0, 90, 0.6);
      this.spray(enemy.x, y, 0, 6.3, 16, 200, SPLASH_INKS.tile, 0.7);
    } else if (enemy.kind === "kettle") {
      this.shake(0.4);
      this.mark("ring", enemy.x, y, 0, 60, 0.4);
      this.spray(enemy.x, y, -Math.PI / 2, 4, 40, 260, ["#5a6474", "#8f9cab", "#ffffff"], 0.8, 420);
    } else {
      const [x, end] = [enemy.x + dx * FELLED_THROW_PX, y + dy * FELLED_THROW_PX];
      this.spray(x, end, 0, 6.3, 5, 90, SPLASH_INKS.tile, 0.3);
      if (enemy.kind === "kasa") this.rest(x, end);
    }
  }

  /** Lay a beaten lost umbrella on whatever is below it. Nothing is left of one that went down an alley. */
  private rest(x: number, y: number): void {
    // From its middle, so one thrown a little way into the tiles still finds them.
    const floor = floorBetween(this.game.arena, x, 0, y - KASA_HALF_TALL_PX, WORLD_H, true);
    if (floor !== null) this.rested.push({ x, y: Math.min(y, floor), floor, age: 0 });
  }

  drawPuddles(c: Ctx, col: string): void {
    c.globalAlpha = 0.35;
    for (const p of this.puddles) {
      box(c, p.x - p.w / 2, p.y + 2, p.w, 1, col);
      box(c, p.x - p.w / 3, p.y + 4, p.w * 0.6, 1, col);
    }
    c.globalAlpha = 1;
    // Here, so that they lie behind the fighters.
    for (const u of this.rested) drawRested(c, u.x, u.y, u.age);
  }

  draw(c: Ctx): void {
    for (const m of this.marks) {
      const k = m.age / m.life;
      const out = 1 - (1 - k) ** 3;
      if (m.kind === "ring") {
        const r = m.size * out;
        const n = Math.max(10, Math.round(r * 1.6));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const s = Math.max(1, Math.round((1 - k) * 4));
          box(c, m.x + Math.cos(a) * r - s / 2, m.y + Math.sin(a) * r - s / 2, s, s, k < 0.4 ? "#ffffff" : PAPER);
        }
      } else if (m.kind === "cut") {
        // A brush stroke through the target, thick then thin.
        const ux = Math.cos(m.a);
        const uy = Math.sin(m.a);
        const len = m.size * (0.5 + out);
        const w = Math.max(0.6, 5 * (1 - k));
        const from = -len * (1 - k * 0.9);
        const pts: Pt[] = [
          [m.x + ux * from, m.y + uy * from],
          [m.x - uy * w, m.y + ux * w],
          [m.x + ux * len, m.y + uy * len],
          [m.x + uy * w, m.y - ux * w],
        ];
        poly(c, pts, "#ffffff");
      } else if (m.kind === "burst") {
        for (let i = 0; i < 8; i++) {
          const a = m.a + (i / 8) * Math.PI * 2;
          const r0 = m.size * (0.3 + out * 0.6);
          const r1 = r0 + m.size * 0.5 * (1 - k);
          line(c, m.x + Math.cos(a) * r0, m.y + Math.sin(a) * r0, m.x + Math.cos(a) * r1, m.y + Math.sin(a) * r1, "#ffffff", k < 0.5 ? 2 : 1);
        }
      } else if (m.kind === "arc") jag(c, m.x, m.y, m.x2, m.y2, 1 + Math.round((1 - k) * 2), "#ffffff", Math.floor(m.age * 40));
      else {
        const y = m.y - out * 130;
        box(c, m.x, y, 1, m.size * (1 - k), "#ffffff");
      }
    }
    for (const b of this.bits) {
      const s = Math.max(1, Math.round(b.size * (1 - b.age / b.life) + 0.5));
      box(c, b.x - s / 2, b.y - s / 2, s, s, b.col);
    }
  }
}

/** A jagged stroke between two points. The seed changes the zigzag. */
export const jag = (c: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, col: string, seed: number): void => {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 16));
  let px = x0;
  let py = y0;
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    const off = i === n ? 0 : (noise(seed * 13 + i) - 0.5) * 18;
    const nx = x0 + (x1 - x0) * k + (Math.abs(y1 - y0) > Math.abs(x1 - x0) ? off : 0);
    const ny = y0 + (y1 - y0) * k + (Math.abs(y1 - y0) > Math.abs(x1 - x0) ? 0 : off);
    line(c, px, py, nx, ny, col, w);
    px = nx;
    py = ny;
  }
};

export const drawBolt = (c: Ctx, x: number, y: number, warn: number, live: number, t: number): void => {
  if (live < 0) {
    // A column that closes in on the width the lightning will hurt.
    const half = BOLT_HALF_W + (1 - warn) * 9;
    for (let j = CAM_TOP + ((t * 90) % 10); j < y; j += 10) {
      box(c, x - half, j, 2, 5, DANGER);
      box(c, x + half - 1, j, 2, 5, DANGER);
    }
    c.globalAlpha = 0.12 + warn * 0.2;
    box(c, x - half, CAM_TOP, half * 2, y - CAM_TOP, DANGER);
    c.globalAlpha = 1;
    // Over a gap there is nothing in view for it to land on.
    if (y < WORLD_H) box(c, x - half, y - 2, half * 2, 2, DANGER);
    return;
  }
  const w = Math.max(1, Math.round((1 - live) * 10));
  const seed = Math.floor(t * 30);
  jag(c, x + 6, CAM_TOP, x, y, w + 4, INK, seed);
  jag(c, x + 6, CAM_TOP, x, y, w + 2, DANGER, seed);
  jag(c, x + 6, CAM_TOP, x, y, Math.max(1, w - 3), "#ffffff", seed);
  disc(c, x, y - 2, w + 3, "#ffffff");
};
/** Lightning comes from above the top of any picture. */
const CAM_TOP = WORLD_H - 270 - MORE_SKY_PX;
