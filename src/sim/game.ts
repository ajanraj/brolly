import { allSwitches, TUNING as T, type Switches } from "../tuning";
import {
  armoured,
  crownOpen,
  CONE,
  daze,
  enemyMiddle,
  FLYER_ARRIVES_Y,
  newEnemy,
  shakeOff,
  SHAPES,
  stepEnemy,
  stun,
  touchDamage,
  ventSteam,
  type Enemy,
} from "./enemies";
import {
  ARENAS,
  BIG,
  CHARM_IDS,
  CHARMS,
  ROOF_Y,
  WAVES,
  WORLD_H,
  WORLD_W,
  type ActId,
  type Arena,
  type CharmId,
  type EnemyKind,
  type Ledge,
  type Wave,
} from "./levels";
import { BARGAIN_WEATHER, SEED_LIMIT, seededRandom, shuffled, WEATHERS, weatherFor, type StormId, type WeatherId } from "./storm";
import { closeGlide, endDash, ledgeAt, LIFT_S, lowerGuard, newPlayer, refillAir, rememberPresses, stepPlayer, type Player } from "./player";
import { angleGap, clamp, NO_INPUT, RAD, type Cause, type Controls, type GameEvent } from "./types";

export interface Shot {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  owner: number;
  mine: boolean;
  lifeS: number;
  /** Lobbed hail falls; the rest flies straight. */
  fall: number;
  /** A blade of wind thrown by a lunge, not returned hail. It cannot break shells. */
  blade?: boolean;
  /** It has reached a cat played by touch and waits for the umbrella: where it lies, from the cat's feet, and for how long so far. */
  waits?: { x: number; y: number; s: number };
}
export interface Bolt {
  x: number;
  /** Where the bolt lands: on a roof, or out of sight below a gap. */
  y: number;
  warnS: number;
  ageS: number;
}
export interface Ripple {
  x: number;
  y: number;
  dir: 1 | -1;
  lifeS: number;
}
/** Lightning running along the roofs. Ledges and the air are safe. */
export interface Flood {
  ageS: number;
  warnS: number;
  liveS: number;
}
export interface Wind {
  dir: 1 | -1;
  ageS: number;
}
export interface Droplet {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  ageS: number;
}
/** One enemy as chance decided it, before its wave began. */
export interface Dealt {
  kind: EnemyKind;
  /** Where in its share of the view it arrives, 0 to 1. */
  place: number;
  seed: number;
  swollen: boolean;
  /** Gathers high over the roof's feature. */
  high: boolean;
}
export interface Arrival extends Omit<Dealt, "place"> {
  x: number;
  y: number;
  inS: number;
}
/** Something hanging in the air that is chosen by lunging through it. */
export interface Choice {
  id: "start" | "continue" | "typhoon" | "today" | CharmId;
  x: number;
  y: number;
  title: string;
  text: string;
  /** A bargain gives this second charm, */
  also?: CharmId;
  /** and brings this weather to the whole next roof. */
  front?: WeatherId;
}

export type Mode = "title" | "wave" | "cleared" | "choose" | "dead" | "win";

export interface Assist {
  extraHearts: number;
  invincible: boolean;
}

export interface RunSave {
  wave: number;
  charms: CharmId[];
  timeS: number;
  losses: number;
  hits: number;
  parries: number;
  bestChain: number;
  storm: StormId;
  /** The date of a daily storm, as yyyymmdd. 0 for the others. */
  day: number;
  /** Played with damage switched off at some point, so it sets no records. */
  assisted: boolean;
  /** Run time at the end of each cleared wave. */
  splits: number[];
  /** Decides what this run deals. A daily storm goes by its day instead. */
  seed: number;
  /** Weather a bargain brought to the current roof. */
  front: WeatherId | null;
  /** Bargains taken. Each gave one charm more than was due. */
  bargains: number;
  /** Hearts and water left after the last cleared wave. 0 hearts means start with all of them. */
  hearts: number;
  droplets: number;
}

/** Everything the ending and the records need to know about a finished run. */
export type Finished = Omit<RunSave, "wave" | "charms" | "seed" | "front" | "bargains" | "hearts" | "droplets">;

export interface GameOptions {
  switches?: Switches;
  assist?: Assist;
  save?: RunSave | null;
  /** Offer the harder mode on the title roof. */
  typhoonOpen?: boolean;
  /** Today as yyyymmdd, for the daily storm. */
  day?: number;
  random?: () => number;
}

export const BOLT_HALF_W = 11;
export const BOLT_LIVE_S = 0.22;
export const RIPPLE_TALL = 14;
const CLEAR_S = 1.5;
/** A wave is dealt over no less and no more roof than this, whatever the shape of the screen. */
const FIELD_PX = { least: 400, most: 620 };

const copyArena = (id: ActId, o: { brittle?: boolean; typhoon?: boolean } = {}): Arena => ({
  ...ARENAS[id],
  ledges: ARENAS[id].ledges.filter((l) => !l.typhoon || o.typhoon).map((l) => ({ ...l, frail: o.brittle ?? false })),
});

export class Game {
  on: Switches;
  assist: Assist;
  mode: Mode = "title";
  modeS = 0;
  /** Simulated seconds since the page opened. Drives idle motion. */
  timeS = 0;
  /** Seconds spent fighting in this run. */
  runS = 0;
  losses = 0;
  hits = 0;
  parries = 0;
  bestChain = 0;
  splits: number[] = [];
  storm: StormId = "normal";
  day = 0;
  assisted = false;
  /** All the weather in force: the storm's own, and any a bargain brought. */
  weather: readonly WeatherId[] = [];
  seed = 0;
  front: WeatherId | null = null;
  bargains = 0;
  typhoonOpen: boolean;
  today: number;
  /** A friend's time to beat in today's storm, in seconds. */
  target: number | null = null;
  waveIndex = 0;
  /** A copy, because ledges can break. */
  arena: Arena = copyArena("laundry");
  /** Frail ledges: seconds stood on, then seconds gone. */
  planks: { ledge: Ledge; heldS: number; goneS: number }[] = [];
  flood: Flood | null = null;
  wind: Wind | null = null;
  private windInS = 0;
  /** Seconds of charge left on the lightning rod, 0 when dull. */
  rodS = 0;
  private rodInS = 0;
  private practiceS = 0;
  private spareUsed = false;
  /** The cat has fallen off a roof in this wave. */
  fallen = false;
  /** Wait before the Pinwheel can hit again. */
  private spinS = 0;
  /** Phase a big enemy had reached when the cat last lost to it. */
  private reached = 0;
  player: Player;
  enemies: Enemy[] = [];
  arrivals: Arrival[] = [];
  shots: Shot[] = [];
  bolts: Bolt[] = [];
  ripples: Ripple[] = [];
  droplets: Droplet[] = [];
  choices: Choice[] = [];
  charms = new Set<CharmId>();
  events: GameEvent[] = [];
  freezeS = 0;
  slowS = 0;
  slowScale = 1;
  stillAirS = 0;
  combo = 0;
  comboS = 0;
  pickupStreak = 0;
  pickupS = 0;
  firstShotFired = false;
  cause: Cause | null = null;
  private lastCause: Cause | null = null;
  save: RunSave | null;
  /** Set once a run is finished, so the view can record it. */
  finished: Finished | null = null;
  camX = 80;
  camPx = 80;
  /** How much of the roofs the screen shows. */
  viewW = 480;
  /** How far the camera may look past either end of the world. On a phone that brings a cat at the end of the roofs out from behind the thumbs. */
  pastPx = 0;
  /** Where the camera would be if the screen showed `fieldW` of the roofs and nothing past their ends: the same place as camX on most screens. */
  private fieldX = 80;
  private camAnchor = 320;
  /** The side the view looks ahead to, and how far it has got, as a share of its width. */
  private camSide: 1 | -1 = 1;
  private camLead = 0;
  /** This wave's enemies, group by group, as dealt before it started. */
  hand: Dealt[][] = [];
  /** Charms in the order this wave would offer them. */
  private deck: CharmId[] = [];
  /** Picks the weather of a bargain, 0 to 1. */
  private bargainRoll = 0;
  /** Decides what a big enemy does next. Rolled again for each attempt. */
  dice: () => number = seededRandom(0);
  private group = 0;
  private groupS = 0;
  lossesHere = 0;
  private nextId = 1;
  /** Steps taken so far. Lets the caller know when presses have been used. */
  steps = 0;
  private leftoverS = 0;
  /** Only picks the seed of a new run. Everything after follows from that seed. */
  private chance: () => number;

  constructor(o: GameOptions = {}) {
    this.on = o.switches ?? allSwitches(true);
    this.assist = o.assist ?? { extraHearts: 0, invincible: false };
    this.save = o.save ?? null;
    this.typhoonOpen = o.typhoonOpen ?? false;
    this.today = o.day ?? 0;
    this.chance = o.random ?? Math.random;
    this.player = newPlayer(200, ROOF_Y, this.heartsAtStart());
    this.toTitle();
  }

  get wave(): Wave {
    return WAVES[this.waveIndex] ?? WAVES[0]!;
  }

  /** Wind-ups stretch a little after repeated losses on one wave. */
  get windUpFactor(): number {
    const mercy = this.on.adaptive ? Math.min(T.mercyWindUpMax, this.lossesHere * T.mercyWindUpPerLoss) : 0;
    return (1 + mercy) * (this.has("quick") ? T.quickWindUp : 1);
  }

  /** Hail a shelled cloud throws before it has to stop for air. Less for anyone stuck on the wave, and least on the one that teaches the shell. */
  get shotsPerBreath(): number {
    return Math.max(1, (this.waveIndex === 6 ? 1 : this.waveIndex < 3 ? 2 : 3) - (this.on.adaptive ? Math.floor(this.lossesHere / 2) : 0));
  }

  /** Spare hearts for anyone stuck on a wave. They go once it is cleared. */
  private get mercyHearts(): number {
    return this.on.adaptive ? Math.min(2, Math.floor(this.lossesHere / T.mercyHeartEvery)) : 0;
  }

  /** Share of the usual rest that enemies take between attacks. */
  get restFactor(): number {
    const late = 1 - (1 - T.lateRestShare) * (this.waveIndex / (WAVES.length - 1));
    return late * (this.has("quick") ? T.quickRest : 1);
  }

  /** Some lightning has been called and has not struck yet. */
  get lightningDue(): boolean {
    return this.bolts.some((b) => b.ageS < b.warnS);
  }

  has(w: WeatherId): boolean {
    return this.weather.includes(w);
  }

  private setStorm(storm: StormId, day: number): void {
    this.storm = storm;
    this.day = storm === "today" ? day : 0;
    this.gatherWeather();
  }

  private gatherWeather(): void {
    this.weather = [...weatherFor(this.storm, this.day), ...(this.front ? [this.front] : [])];
  }

  /**
   * What to explain on the banner: help with whatever keeps ending this wave. In the last
   * fight that takes turns with the crown, the way through its shell.
   */
  get tip(): Cause | "crown" | null {
    const since = this.lossesHere - T.tipAfterLosses;
    if (since < 0 || !this.lastCause) return null;
    return this.lastFight && since % 2 === 0 ? "crown" : this.lastCause;
  }

  /** The enemy with its own health bar, if there is one. */
  get big(): Enemy | undefined {
    return this.enemies.find((e) => BIG[e.kind]);
  }

  /** Whether this wave is a fight against one big enemy. */
  get bigWave(): boolean {
    return this.wave.groups[0]?.some((k) => BIG[k]) ?? false;
  }

  /** The fight against the Thunderhead. */
  get lastFight(): boolean {
    return this.waveIndex === WAVES.length - 1;
  }

  /** A big fight tried again. It skips the long quiet before it. */
  get again(): boolean {
    return this.bigWave && this.lossesHere > 0;
  }

  /** Current sideways push, easing in and out. */
  get windPush(): number {
    const w = this.wind;
    if (!w || w.ageS < T.windWarnS) return 0;
    const k = (w.ageS - T.windWarnS) / T.windBlowS;
    return w.dir * T.windPxS * Math.min(1, k * 6, (1 - k) * 6);
  }

  emit(e: GameEvent): void {
    this.events.push(e);
  }

  private heartsAtStart(): number {
    return (this.storm === "typhoon" ? T.typhoonHearts : T.startHearts) + this.assist.extraHearts + (this.charms.has("thickFur") ? 1 : 0) + this.mercyHearts;
  }

  // ---------------------------------------------------------------- Flow

  private clearField(): void {
    this.enemies = [];
    this.arrivals = [];
    this.shots = [];
    this.bolts = [];
    this.ripples = [];
    this.droplets = [];
    this.choices = [];
    this.flood = null;
    this.wind = null;
    this.windInS = 3;
    this.rodS = 0;
    this.rodInS = T.rodFirstS;
    this.spareUsed = false;
    this.fallen = false;
    this.stillAirS = 0;
    this.slowS = 0;
    this.combo = 0;
    this.comboS = 0;
  }

  /** A new wave or run starts with no help for, or advice about, what came before it. */
  private forgetLosses(): void {
    this.lossesHere = 0;
    this.cause = null;
    this.lastCause = null;
  }

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.modeS = 0;
  }

  /** The title is a safe roof where every move works. Lunge through a lantern to begin. */
  toTitle(): void {
    this.clearField();
    this.charms.clear();
    this.front = null;
    this.forgetLosses();
    this.setStorm("normal", 0);
    this.arena = copyArena("laundry");
    this.planks = [];
    this.waveIndex = 0;
    this.player = newPlayer(230, ROOF_Y, this.heartsAtStart());
    this.setMode("title");
    this.offerStart();
    this.practiceS = 0;
    this.snapCamera();
    this.emit({ t: "arena" });
  }

  /** A small cloud on the practice roof. Its hail does no harm, so the umbrella can be learned in peace. */
  private stepPractice(dt: number): void {
    if (this.mode !== "title" || this.enemies.length) return;
    this.practiceS -= dt;
    if (this.practiceS > 0) return;
    this.practiceS = 2.5;
    const e = newEnemy(this.nextId++, "puff", 150, 60, 0.2);
    e.coolS = 1;
    this.enemies.push(e);
  }

  /** Play a friend's day, with their time to beat. */
  challenge(day: number, target: number): void {
    this.today = day;
    this.target = target;
    this.toTitle();
  }

  private offerStart(): void {
    const s = this.save;
    const list: Omit<Choice, "x" | "y">[] = [];
    if (s && s.wave > 0) {
      const which = { normal: "Wave", typhoon: "Typhoon, wave", today: "Daily storm, wave" }[s.storm];
      // The no-break space keeps the number on the same line as its word.
      list.push({ id: "continue", title: "Continue", text: `${which}\u00a0${s.wave + 1}, ${WAVES[s.wave]?.name ?? ""}` });
    }
    list.push({ id: "start", title: "New storm", text: "" });
    if (this.today) {
      const weather = weatherFor("today", this.today).map((w) => WEATHERS[w].toLowerCase());
      list.push(
        this.target
          ? { id: "today", title: "Challenge", text: `A friend's storm: ${weather.join(", ")}` }
          : { id: "today", title: "Today", text: `The same storm for everyone: ${weather.join(", ")}` },
      );
    }
    if (this.typhoonOpen) list.push({ id: "typhoon", title: "Typhoon", text: "All the weather at once, three hearts" });
    const first = list.length > 3 ? 322 : 356;
    this.choices = list.map((c, i) => ({ ...c, x: first + i * 78, y: ROOF_Y - 30 }));
  }

  startRun(save: Partial<RunSave> | null): void {
    this.charms = new Set(save?.charms);
    this.runS = save?.timeS ?? 0;
    this.losses = save?.losses ?? 0;
    this.hits = save?.hits ?? 0;
    this.parries = save?.parries ?? 0;
    this.bestChain = save?.bestChain ?? 0;
    this.splits = [...(save?.splits ?? [])];
    this.assisted = save?.assisted ?? false;
    this.seed = save?.seed ?? Math.floor(this.chance() * SEED_LIMIT);
    this.front = save?.front ?? null;
    this.bargains = save?.bargains ?? 0;
    this.setStorm(save?.storm ?? "normal", save?.day ?? this.today);
    this.finished = null;
    this.forgetLosses();
    const next = save?.wave ?? 0;
    // Left while choosing a charm: come back to the choice, not past it.
    if (next > 0 && this.charmsDue(next - 1)) {
      this.clearField();
      this.waveIndex = next - 1;
      this.deal(next - 1);
      this.enterArena(true);
      this.recover(save);
      this.offerCharms();
    } else {
      this.startWave(next, true, next > 0);
      this.recover(save);
      this.keep(next);
    }
  }

  private startWave(index: number, fresh: boolean, resumed = false): void {
    this.clearField();
    this.waveIndex = index;
    this.gatherWeather();
    this.deal(index);
    if (fresh || this.wave.act !== this.arena.id) this.enterArena(fresh);
    // The assist setting may have changed since the last wave.
    const p = this.player;
    const gained = this.heartsAtStart() - p.maxHearts;
    p.maxHearts += gained;
    p.hearts = clamp(p.hearts + Math.max(0, gained), 1, p.maxHearts);
    this.group = 0;
    this.groupS = 0;
    this.reached = 0;
    this.firstShotFired = false;
    this.setMode("wave");
    this.keep(index);
    this.emit({ t: "wave", index, ...(resumed && { resumed }) });
    if (this.bigWave && !this.again) this.emit({ t: "hush" });
  }

  /**
   * Decide everything chance has a say in before the wave starts, so nothing the player
   * does can change it. A retry meets the same kinds and charms, but they arrive in new
   * places: with the same places every time, a simple player can lose to one wave for ever.
   */
  private deal(index: number): void {
    const base = (this.storm === "today" ? this.day : this.seed) * 31 + index;
    const attempt = 1 + this.lossesHere;
    const random = seededRandom(base);
    const placing = seededRandom(base + 104729 * attempt);
    this.dice = seededRandom(base + 7919 * attempt);
    this.deck = shuffled(CHARM_IDS, random);
    this.bargainRoll = random();
    const { groups, second } = this.wave;
    this.hand = groups.map((taught, g) => {
      // A daily storm has its own way of mixing a group.
      const other = random() < 0.5 && this.storm !== "today" ? second?.[g] : null;
      const kinds = this.bigWave ? taught : this.stirred(other ?? taught, g, random);
      const swollen = index >= T.swollenFromWave && g > 0 ? kinds.findIndex((k) => SHAPES[k].hp === 1) : -1;
      return kinds.map((kind, i) => ({ kind, place: placing(), seed: placing(), swollen: i === swollen, high: kind === "puff" && this.gathersHigh(g) }));
    });
  }

  /** Whether the clouds of this group hang high over the roof's feature. */
  private gathersHigh(groupIndex: number): boolean {
    const { act, leans } = this.wave;
    return groupIndex > 0 && Boolean(leans && ARENAS[act].high);
  }

  /** Put the cat on the current wave's roof: rested if fresh, otherwise as it was. */
  private enterArena(fresh: boolean): void {
    this.arena = copyArena(this.wave.act, { brittle: this.has("brittle"), typhoon: this.storm === "typhoon" });
    this.planks = this.arena.ledges.filter((l) => l.frail).map((ledge) => ({ ledge, heldS: 0, goneS: 0 }));
    const old = this.player;
    this.player = newPlayer(this.arena.id === "towers" ? 180 : 320, ROOF_Y, this.heartsAtStart());
    if (!fresh) {
      this.player.hearts = Math.min(old.hearts, this.player.maxHearts);
      this.player.droplets = old.droplets;
    }
    refillAir(this.player, this.charms);
    this.snapCamera();
    this.emit({ t: "arena" });
  }

  /** Bring back the hearts and water a saved run had left, so leaving is not a way to heal. */
  private recover(save: Partial<RunSave> | null): void {
    if (!save?.hearts) return;
    this.player.hearts = Math.min(save.hearts, this.player.maxHearts);
    this.player.droplets = save.droplets ?? 0;
  }

  /** Remember the run as it stands, to continue from this wave. */
  private keep(wave: number): void {
    const { seed, front, bargains } = this;
    const { hearts, droplets } = this.player;
    this.save = { wave, charms: [...this.charms], seed, front, bargains, hearts, droplets, ...this.tally() };
  }

  /**
   * Walk out of the run. A wave left half way counts as lost, with its time and hits, and starts
   * over with all hearts. Only the save changes, so a player who comes back to the page plays on.
   */
  walkOut(): void {
    if (this.mode !== "wave" && this.mode !== "dead") return;
    this.keep(this.waveIndex);
    if (this.save) Object.assign(this.save, { losses: this.losses + 1, hearts: 0, droplets: 0 });
  }

  private tally(): Finished {
    const { runS: timeS, losses, hits, parries, bestChain, storm, day, assisted } = this;
    return { timeS, losses, hits, parries, bestChain, storm, day, assisted, splits: [...this.splits] };
  }

  /** Start the wave again. The clock keeps running and it counts as a loss. */
  retry(): void {
    this.losses++;
    this.lossesHere++;
    if (this.cause) this.lastCause = this.cause;
    // Big fights pick up from the last phase reached. The last one in a typhoon goes one phase back.
    const phase = Math.max(this.reached, this.big?.phase ?? 0);
    const reached = this.storm === "typhoon" && this.lastFight ? Math.max(0, phase - 1) : phase;
    this.cause = null;
    this.startWave(this.waveIndex, true);
    this.reached = reached;
  }

  private offerCharms(): void {
    const left = this.deck.filter((id) => !this.charms.has(id));
    // Keeps all three above the middle roof, clear of the raised ones at the sides.
    const mid = clamp((this.field.left + this.field.right) / 2, 280, WORLD_W - 280);
    this.choices = left.slice(0, 3).map((id, i) => ({
      id,
      x: mid + (i - 1) * 132,
      y: ROOF_Y - 58,
      title: CHARMS[id].name,
      text: CHARMS[id].text,
      ...(i === 2 && this.bargain(left[3])),
    }));
    this.setMode("choose");
  }

  /** Two charms for weather on the whole next roof. Only before a new roof, and only once a run has been finished. */
  private bargain(also: CharmId | undefined): Partial<Choice> | null {
    const next = WAVES[this.waveIndex + 1]?.act;
    const pool = next && this.newRoofNext ? BARGAIN_WEATHER[next] : undefined;
    const front = pool?.[Math.floor(this.bargainRoll * pool.length)];
    if (this.storm !== "normal" || !this.typhoonOpen || !also || !front) return null;
    return { also, front, title: "Bargain" };
  }

  private get newRoofNext(): boolean {
    return WAVES[this.waveIndex + 1]?.act !== this.wave.act;
  }

  private take(choice: Choice): void {
    if (choice.id === "start" || choice.id === "continue" || choice.id === "typhoon" || choice.id === "today") {
      this.startRun(choice.id === "continue" ? this.save : { storm: choice.id === "start" ? "normal" : choice.id });
      return;
    }
    this.charms.add(choice.id);
    if (choice.also) {
      this.charms.add(choice.also);
      this.bargains++;
    }
    // Weather from a bargain blows for one roof, then clears.
    if (this.newRoofNext) this.front = choice.front ?? null;
    this.keep(this.waveIndex + 1);
    this.emit({ t: "charm", x: choice.x, y: choice.y, id: choice.id });
    if (choice.id === "thickFur" || choice.also === "thickFur") {
      this.player.maxHearts++;
      this.player.hearts = this.player.maxHearts;
    }
    this.choices = [];
    this.setMode("cleared");
    this.modeS = 0.35;
  }

  private afterClear(): void {
    if (this.charmsDue(this.waveIndex)) this.offerCharms();
    else {
      this.forgetLosses();
      this.startWave(this.waveIndex + 1, false);
    }
  }

  /** Whether clearing this wave still owes a charm. The count, less the extra ones from bargains, says if it was taken. */
  private charmsDue(wave: number): boolean {
    return Boolean(WAVES[wave]?.charm) && this.charms.size - this.bargains < WAVES.slice(0, wave + 1).filter((w) => w.charm).length;
  }

  // ---------------------------------------------------------------- Services used by enemies

  /**
   * The stretch of roof a wave is dealt over: what the screen shows, within limits.
   * A phone held upright shows less of it, and still gets the same fight.
   */
  private get field(): { left: number; right: number } {
    return { left: this.fieldX, right: this.fieldX + this.fieldW };
  }

  private get fieldW(): number {
    return clamp(this.viewW, FIELD_PX.least, FIELD_PX.most);
  }

  inView(x: number, y: number): boolean {
    return x > this.camX - 4 && x < this.camX + this.viewW + 4 && y > WORLD_H - 270 - 20;
  }

  /** An enemy called in by a big one. */
  spawn(kind: EnemyKind, x: number): void {
    this.arrive({ kind, seed: this.dice(), swollen: false, high: false }, x, T.spawnWarningS);
  }

  private arrive({ kind, seed, swollen, high }: Omit<Dealt, "place">, x: number, inS: number): void {
    const y = high && this.arena.high ? this.arena.high.y : SHAPES[kind].flies ? FLYER_ARRIVES_Y : this.floorAt(x);
    this.arrivals.push({ kind, seed, swollen, high, x, y, inS });
  }

  /** The place nearest to x where nothing is written over a cloud at this height. */
  clearOfHud(x: number, y: number): number {
    if (y >= T.hudReachesYPx) return x;
    // The hearts and the clock go with the view, also where that looks past the end of the roofs.
    const left = this.viewW === this.fieldW ? this.camX : this.fieldX;
    return clamp(x, left + T.highInsetPx, left + this.fieldW - T.highInsetPx);
  }

  /** The top of the roof at x, or null over a gap. */
  private roofAt(x: number): number | null {
    const tops = this.arena.roofs.filter((b) => x > b.x && x < b.x + b.w).map((b) => b.y);
    return tops.length ? Math.min(...tops) : null;
  }

  floorAt(x: number): number {
    return this.roofAt(x) ?? ROOF_Y;
  }

  shoot(x: number, y: number, a: number, speed: number, owner: number): void {
    const v = speed * (this.has("quick") ? T.quickHailSpeed : 1);
    this.shots.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, owner, mine: false, lifeS: 6, fall: 0 });
    this.emit({ t: "shoot", x, y });
  }

  /** Throw hail in an arc that comes down to roof height after airS seconds. */
  lob(x: number, y: number, vx: number, airS: number, owner: number): void {
    const fall = 420;
    const vy = (ROOF_Y - y) / airS - (fall * airS) / 2;
    this.shots.push({ x, y, px: x, py: y, vx, vy, owner, mine: false, lifeS: 6, fall });
    this.emit({ t: "shoot", x, y });
  }

  warnFlood(): void {
    this.flood = { ageS: 0, warnS: T.floodWarnS, liveS: T.floodLiveS };
  }

  warnBolt(x: number, warnS: number): void {
    const at = clamp(x, 20, WORLD_W - 20);
    this.bolts.push({ x: at, y: this.roofAt(at) ?? WORLD_H, warnS, ageS: 0 });
  }

  sendWaves(e: Enemy, y: number): void {
    const out = SHAPES[e.kind].halfW * T.waveStartShare;
    for (const dir of [1, -1] as const) this.ripples.push({ x: e.x + dir * out, y, dir, lifeS: 1.5 });
  }

  // ---------------------------------------------------------------- Damage

  private freeze(ms: number): void {
    if (this.on.hitStop) this.freezeS = Math.max(this.freezeS, ms / 1000);
  }

  private slow(scale: number, seconds: number): void {
    if (!this.on.slowMo) return;
    this.slowScale = scale;
    this.slowS = seconds;
  }

  private dropWater(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.15 + 0.7 * ((i + 0.5) / n));
      this.droplets.push({ x, y, px: x, py: y, vx: Math.cos(a) * 95, vy: Math.sin(a) * 150, ageS: 0 });
    }
  }

  /** Hurt an enemy. dx, dy point the way the force goes. */
  strike(e: Enemy, dx: number, dy: number, o: { damage?: number; arc?: boolean; breaks?: boolean } = {}): void {
    if (e.hp <= 0 || e.state === "arriving") return;
    const x = e.x;
    const y = enemyMiddle(e);
    if (e.shell) {
      if (!o.breaks) {
        this.emit({ t: "clank", x, y, dx, shell: true });
        return;
      }
      e.shell = false;
      if (e.kind === "boss") stun(e, 2.3);
      this.shatter(x, y);
    }
    const damage = (o.damage ?? 1) * (this.charms.has("crescendo") && this.combo + 1 >= T.crescendoFrom ? 2 : 1);
    e.hp -= damage;
    e.taken += damage;
    e.sinceHitS = 0;
    e.flashS = T.hitFlashMs / 1000;
    this.combo++;
    this.comboS = T.comboResetS;
    this.bestChain = Math.max(this.bestChain, this.combo);
    if (e.hp <= 0) this.killed(e, dx, dy);
    else {
      this.freeze(damage > 1 ? T.hitStopHeavyMs : T.hitStopLightMs);
      this.emit({ t: "hit", x, y, dx, dy, kind: e.kind, damage, enemy: e });
      if (BIG[e.kind]) {
        if (e.state === "roam" && e.kind === "boss") e.vx += dx * 60;
        const phase =
          e.kind === "kettle" ? (e.hp <= e.maxHp / 2 ? 1 : 0) : e.hp <= e.maxHp / 3 ? 2 : e.hp <= (e.maxHp * 2) / 3 ? 1 : 0;
        if (phase > e.phase) {
          e.phase = phase;
          e.moveIndex = 0;
          e.script = [];
          e.pressed = 0;
          stun(e, 1.2);
          e.taken = this.openingLimit(e) - 3;
          this.shots = [];
          this.bolts = [];
          this.flood = null;
          this.dropWater(e.x, e.y, 8);
          this.emit({ t: "roar", x: e.x, y });
        } else if (e.state === "stunned") {
          if (e.taken >= this.openingLimit(e)) {
            this.buffet(e);
            shakeOff(this, e);
          }
        } else if (++e.pressed >= T.buffetAfterHits) this.buffet(e);
      } else if (!e.swollen || (e.state !== "windup" && e.state !== "strike")) {
        // Nothing light stops a swollen one that is already attacking.
        e.vx = dx * 150;
        daze(e, e.swollen ? T.swollenStunS : 0.7);
        if (e.swollen) e.coolS = 0;
      }
    }
    if (o.arc !== false && this.charms.has("conductor")) {
      const near = this.enemies
        .filter((o) => o !== e && o.hp > 0 && o.state !== "arriving" && Math.hypot(o.x - x, enemyMiddle(o) - y) < 130)
        .sort((a, b) => Math.hypot(a.x - x, enemyMiddle(a) - y) - Math.hypot(b.x - x, enemyMiddle(b) - y))[0];
      if (near) {
        this.emit({ t: "arc", x, y, x2: near.x, y2: enemyMiddle(near) });
        this.strike(near, Math.sign(near.x - x) || 1, -0.2, { arc: false });
      }
    }
  }

  /** A wind shell comes apart. */
  private shatter(x: number, y: number): void {
    this.emit({ t: "shatter", x, y });
    this.freeze(T.hitStopKillMs);
    this.dropWater(x, y, 4);
  }

  private openingLimit(e: Enemy): number {
    return e.kind === "boss" ? T.bossHitsPerOpening : T.kettleHitsPerOpening;
  }

  /** Both ends of the closest stretch of roof without a gap. Roofs that touch count as one. */
  private groundNear(x: number): [number, number] {
    const spans: [number, number][] = [];
    for (const b of this.arena.roofs) {
      const last = spans.at(-1);
      if (last && b.x <= last[1]) last[1] = b.x + b.w;
      else spans.push([b.x, b.x + b.w]);
    }
    const gap = ([l, r]: [number, number]): number => Math.max(l - x, x - r, 0);
    return spans.reduce((a, b) => (gap(b) < gap(a) ? b : a));
  }

  /** A big enemy that has been hit too often in a row throws the cat clear. */
  private buffet(e: Enemy): void {
    const p = this.player;
    e.pressed = 0;
    e.coolS = Math.min(e.coolS, 0.25);
    endDash(p, 0);
    // Off the enemy, unless the roof runs out that way. Then over it, to the longer side.
    const away = Math.sign(p.x - e.x) || 1;
    const [left, right] = this.groundNear(p.x);
    const room = away > 0 ? right - p.x : p.x - left;
    const over = p.x > left && p.x < right;
    p.vx = (over && room > T.buffetRoomPx ? away : Math.sign((left + right) / 2 - p.x) || away) * T.buffetPxS;
    p.vy = -190;
    p.risingS = -1;
    p.grounded = false;
    this.emit({ t: "buffet", x: e.x, y: enemyMiddle(e) });
  }

  private killed(e: Enemy, dx: number, dy: number): void {
    const y = enemyMiddle(e);
    this.emit({ t: "kill", x: e.x, y, dx, dy, kind: e.kind, combo: this.combo, enemy: e });
    if (e.kind === "boss") {
      this.freeze(T.hitStopKillMs * 2);
      this.slow(T.slowMoFinalScale, T.slowMoFinalS);
      this.enemies = [];
      this.arrivals = [];
      this.shots = [];
      this.bolts = [];
      this.ripples = [];
      this.flood = null;
      this.wind = null;
      this.splits.push(this.runS);
      this.finished = this.tally();
      this.save = null;
      this.setMode("win");
      this.emit({ t: "win", x: e.x, y });
      return;
    }
    this.freeze(T.hitStopKillMs);
    // Chains are what pay. A lone kill gives a single drop, and the last roof is drier still.
    const dry = this.arena.id === "mast" ? 1 : 0;
    this.dropWater(e.x, y, (this.combo < 3 ? 1 : Math.min(1 + Math.floor(this.combo / 2), 3)) - dry);
    if (e.kind === "kettle") {
      this.shots = [];
      this.ripples = [];
      this.freeze(T.hitStopKillMs * 1.6);
      this.dropWater(e.x, y, 8);
    }
    if (this.enemies.every((o) => o === e || o.hp <= 0) && !this.arrivals.length && this.group >= this.wave.groups.length)
      this.slow(T.slowMoParryScale, T.slowMoParryS * 1.6);
  }

  private hurt(cause: Cause, fromX: number): void {
    const p = this.player;
    if (p.mercyS > 0 || p.liftS > 0 || this.mode !== "wave") return;
    this.hits++;
    if (p.hearts === 1 && this.charms.has("spareLife") && !this.spareUsed) {
      this.spareUsed = true;
      this.emit({ t: "saved", x: p.x, y: p.y - 9 });
    } else if (!this.assist.invincible) p.hearts--;
    this.freeze(T.hitStopHurtMs);
    closeGlide(p);
    if (p.hearts <= 0) {
      this.cause = cause;
      this.setMode("dead");
      this.emit({ t: "die", x: p.x, y: p.y - 9, cause, fromX });
      return;
    }
    p.mercyS = this.on.mercy ? T.mercyS : 0.15;
    p.charge = 0;
    if (cause !== "fall") {
      const away = Math.sign(p.x - fromX) || -p.face;
      p.vx = away * T.hurtKickPxS;
      p.vy = -170;
      p.risingS = -1;
      p.grounded = false;
    }
    this.combo = 0;
    this.emit({ t: "hurt", x: p.x, y: p.y - 9, cause, fromX });
  }

  // ---------------------------------------------------------------- Step

  /**
   * Advance by real time. The simulation runs in fixed steps, so the result does
   * not depend on the frame rate. Presses go to the first step only.
   */
  advance(realS: number, controls: Controls, speed = 1): void {
    const real = Math.min(realS, T.maxCatchUpS);
    let scale = speed;
    if (this.slowS > 0 && this.freezeS <= 0) {
      this.slowS -= real;
      scale *= this.slowScale;
    }
    this.leftoverS += real * scale;
    let c = controls;
    // A tiny allowance keeps rounding from dropping a step.
    while (this.leftoverS >= T.stepS - 1e-9) {
      this.leftoverS -= T.stepS;
      this.step(c, T.stepS);
      c = { ...c, jumpPressed: false, dashPressed: false };
      this.steps++;
    }
  }

  /** How far between the last two steps the picture should be drawn, 0 to 1. */
  get between(): number {
    return this.freezeS > 0 ? 1 : clamp(this.leftoverS / T.stepS, 0, 1);
  }

  step(controls: Controls, dt: number): void {
    const locked = this.mode === "dead" || (this.mode === "win" && this.modeS < 0.9);
    const c = locked ? NO_INPUT : controls;
    if (!locked) rememberPresses(this.player, c, this.on);
    if (this.freezeS > 0) {
      this.freezeS -= dt;
      return;
    }

    this.timeS += dt;
    this.modeS += dt;
    if (this.mode === "wave") {
      this.runS += dt;
      if (this.assist.invincible) this.assisted = true;
    }
    if (this.comboS > 0 && (this.comboS -= dt) <= 0) this.combo = 0;
    if (this.pickupS > 0 && (this.pickupS -= dt) <= 0) this.pickupStreak = 0;
    this.stillAirS = Math.max(0, this.stillAirS - dt);

    if (this.mode === "dead") {
      if (this.modeS >= T.deathPauseS) this.retry();
      return;
    }

    this.stepWind(dt);
    this.stepPlanks(dt);
    this.stepCat(c, dt);
    this.stepPractice(dt);
    this.stepPinwheel(dt);
    this.stepRod(dt);
    this.stepWave(dt);
    const world = this.stillAirS > 0 ? 0 : dt;
    // Something beaten since the last step, by returned hail or the Pinwheel, must not get another move.
    if (world) for (const e of this.enemies) if (e.hp > 0) stepEnemy(this, e, dt);
    for (const e of this.enemies)
      if (e.hp <= 0 && e.y > WORLD_H + 30) this.emit({ t: "splash", x: e.x, y: WORLD_H - 20, r: 14 });
    this.touchEnemies();
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.stepShots(dt, world, c.touch);
    this.stepBolts(world);
    this.stepRipples(world);
    this.stepFlood(world);
    this.stepDroplets(dt);
    this.stepChoices();
    this.stepCamera(dt);
  }

  private stepCat(c: Controls, dt: number): void {
    const p = this.player;
    stepPlayer(p, c, this.playerWorld, dt);
    if (p.y > WORLD_H + 34 && p.liftS <= 0) {
      // The first fall in each wave costs only the time it takes.
      const free = !this.fallen;
      this.fallen = true;
      if (!free) this.hurt("fall", p.x);
      if (this.mode === "dead") return;
      endDash(p, 0);
      p.liftS = LIFT_S;
      p.grounded = false;
      lowerGuard(p);
      closeGlide(p);
      p.mercyS = Math.max(p.mercyS, LIFT_S + 0.5);
      refillAir(p, this.charms);
      this.emit({ t: "updraft", x: p.safeX, y: WORLD_H, free: free && this.mode === "wave" });
    }
  }

  /** The Pinwheel charm: an open umbrella grinds away at whatever it touches. */
  private stepPinwheel(dt: number): void {
    const p = this.player;
    this.spinS = Math.max(0, this.spinS - dt);
    if (this.spinS > 0 || !this.charms.has("pinwheel") || !(p.guarding || p.gliding)) return;
    const a = p.guarding ? p.guardAngle : -Math.PI / 2;
    const x = p.x + Math.cos(a) * 14;
    const y = p.y - 9 + Math.sin(a) * 14;
    for (const e of [...this.enemies]) {
      const s = SHAPES[e.kind];
      // Armour goes by the side the cat is on, not by where the umbrella points.
      const side = Math.sign(e.x - p.x) || p.face;
      if (e.state === "arriving" || e.shell || armoured(e, side, 0)) continue;
      if (Math.abs(e.x - x) > s.halfW + T.pinwheelReachPx / 2 || Math.abs(enemyMiddle(e) - y) > s.tall / 2 + T.pinwheelReachPx / 2) continue;
      this.spinS = T.pinwheelEveryS;
      this.strike(e, side, -0.2);
    }
  }

  private throwBlade(dx: number, dy: number): void {
    const p = this.player;
    const [x, y] = [p.x + dx * 12, p.y - 9 + dy * 12];
    const v = T.bladeSpeedPxS;
    this.shots.push({ x, y, px: x, py: y, vx: dx * v, vy: dy * v, owner: 0, mine: true, lifeS: T.bladeLifeS, fall: 0, blade: true });
  }

  private get playerWorld() {
    return {
      arena: this.arena,
      on: this.on,
      charms: this.charms,
      emit: (e: GameEvent) => {
        this.emit(e);
        if (e.t === "dash" && this.charms.has("windBlade")) this.throwBlade(e.dx, e.dy);
      },
      aim: (dx: number, dy: number, thumb?: number) => this.aim(dx, dy, thumb),
      landedLunge: (x: number, y: number) => this.splashdown(x, y),
      wind: this.windPush,
    };
  }

  /** Crosswinds on the last roofs: streaks first, then the push. Big fights are left alone. */
  private stepWind(dt: number): void {
    const w = this.wind;
    if (w) {
      w.ageS += dt;
      if (w.ageS >= T.windWarnS + T.windBlowS) this.wind = null;
      return;
    }
    if (this.mode !== "wave" || this.bigWave || !(this.arena.id === "mast" || this.has("wind"))) return;
    this.windInS -= dt;
    if (this.windInS > 0) return;
    this.windInS = T.windEveryS;
    // Blows towards the nearer edge. The streaks give a full second to brace or move.
    const dir = this.player.x < WORLD_W / 2 ? -1 : 1;
    this.wind = { dir, ageS: 0 };
    this.emit({ t: "wind", dir });
  }

  /** The lightning rod holds its charge for a while, and gives it to a lunge that passes through, with a clap of thunder. */
  private stepRod(dt: number): void {
    const rod = this.arena.rod;
    if (!rod) return;
    this.rodS = Math.max(0, this.rodS - dt);
    // In a big fight only the enemy's own lightning charges it.
    // Elsewhere the storm strikes it now and then, but never while other lightning is on its way.
    if (this.mode === "wave" && !this.bigWave && (this.rodInS -= dt) <= 0 && !this.lightningDue) {
      this.rodInS = T.rodEveryS;
      this.warnBolt(rod.x, T.rodWarnS);
    }
    const p = this.player;
    if (this.rodS <= 0 || p.dashS <= 0 || Math.abs(p.x - rod.x) >= T.rodTouchPx || p.y <= rod.top) return;
    this.rodS = 0;
    p.charge = Math.max(p.charge, 1);
    p.chargeS = T.chargeS;
    this.emit({ t: "rod", x: rod.x, y: rod.top, taken: true });
    this.thunderclap(rod.x, rod.top);
  }

  /** The charge leaps to every light enemy on its way out: shells break, attacks stop, and all of them are open for a while. */
  private thunderclap(x: number, y: number): void {
    for (const e of this.enemies) {
      if (e.hp <= 0 || BIG[e.kind] || e.state === "arriving") continue;
      const y2 = enemyMiddle(e);
      this.emit({ t: "arc", x, y, x2: e.x, y2 });
      if (e.shell) this.shatter(e.x, y2);
      e.shell = false;
      daze(e, T.rodStunS);
    }
  }

  private chargeRod(boltX: number): void {
    const rod = this.arena.rod;
    if (!rod || Math.abs(boltX - rod.x) > T.rodReachPx) return;
    this.rodS = T.rodHoldS;
    this.emit({ t: "rod", x: rod.x, y: rod.top, taken: false });
  }

  private stepPlanks(dt: number): void {
    const p = this.player;
    for (const k of this.planks) {
      if (k.goneS > 0) {
        k.goneS -= dt;
        if (k.goneS <= 0) {
          k.heldS = 0;
          this.arena.ledges.push(k.ledge);
        }
        continue;
      }
      const on = p.grounded && ledgeAt(this.arena, p.x, p.y) === k.ledge;
      if (!on && k.heldS <= 0) continue;
      const mid = k.ledge.x + k.ledge.w / 2;
      if (k.heldS === 0) this.emit({ t: "creak", x: mid, y: k.ledge.y });
      // Once it starts to go it goes, so hopping in place does not reset it.
      k.heldS += dt;
      if (k.heldS < T.plankHoldsS) continue;
      k.goneS = T.plankGoneS;
      this.arena.ledges = this.arena.ledges.filter((l) => l !== k.ledge);
      this.emit({ t: "snap", x: mid, y: k.ledge.y });
    }
  }

  private stepFlood(dt: number): void {
    const f = this.flood;
    if (!f || !dt) return;
    const before = f.ageS;
    f.ageS += dt;
    if (before < f.warnS && f.ageS >= f.warnS) this.emit({ t: "flood" });
    const p = this.player;
    // Touching the tiles hurts, lunge or not. A lunge is no way through this one.
    if (f.ageS >= f.warnS && p.y >= this.floorAt(p.x) - 3 && p.y < this.floorAt(p.x) + 2) this.hurt("flood", p.x + p.face);
    if (f.ageS >= f.warnS + f.liveS) this.flood = null;
  }

  /** Lunge magnetism: turn towards the closest enemy inside a cone. */
  private aim(dx: number, dy: number, thumb?: number): [number, number] {
    const p = this.player;
    const a = thumb ?? Math.atan2(dy, dx);
    let best: [number, number] = [dx, dy];
    let bestDist: number = T.magnetRangePx;
    for (const e of this.enemies) {
      if (e.state === "arriving") continue;
      const ex = e.x - p.x;
      const ey = enemyMiddle(e) - (p.y - 9);
      const dist = Math.hypot(ex, ey);
      if (dist < 8 || dist > bestDist || angleGap(a, Math.atan2(ey, ex)) > T.magnetConeDeg * RAD) continue;
      best = [ex / dist, ey / dist];
      bestDist = dist;
    }
    return best;
  }

  private splashdown(x: number, y: number): void {
    if (!this.charms.has("splashdown")) return;
    this.emit({ t: "splash", x, y, r: 62 });
    for (const e of [...this.enemies])
      if (Math.abs(e.x - x) < 62 + SHAPES[e.kind].halfW * 0.5 && Math.abs(enemyMiddle(e) - y) < 40)
        this.strike(e, Math.sign(e.x - x) || 1, -0.4, { arc: false });
  }

  private stepWave(dt: number): void {
    if (this.mode === "cleared") {
      if (this.modeS >= CLEAR_S) this.afterClear();
      return;
    }
    if (this.mode !== "wave") return;
    for (const a of this.arrivals) {
      a.inS -= dt;
      if (a.inS > 0) continue;
      const y = a.kind === "boss" ? -10 : a.kind === "swift" ? 90 : SHAPES[a.kind].flies ? 60 : 40;
      const e = newEnemy(this.nextId++, a.kind, a.x, y, a.seed);
      e.face = this.player.x > a.x ? 1 : -1;
      if (a.swollen) {
        e.swollen = true;
        e.hp = e.maxHp = T.swollenHp;
      }
      if (a.high) e.highS = T.highHangS;
      if (BIG[a.kind] && this.reached > 0) {
        e.phase = this.reached;
        e.hp = Math.ceil(e.maxHp * (1 - this.reached / (a.kind === "kettle" ? 2 : 3)));
        e.shell = a.kind === "boss";
      }
      this.enemies.push(e);
      this.emit({ t: "spawn", x: a.x, y: a.y, kind: a.kind });
    }
    this.arrivals = this.arrivals.filter((a) => a.inS > 0);
    const left = this.enemies.length + this.arrivals.length;
    const next = this.hand[this.group];
    if (next) {
      // Bring the next group when one is left, so the pace never drops to nothing.
      this.groupS += dt;
      const late = this.waveIndex > 1 && this.groupS > (this.arena.id === "mast" ? T.lastRoofGroupWaitS : T.groupWaitS) && left < 5;
      if (this.modeS > this.openingWaitS && (left <= (this.group > 1 ? 1 : 0) || late)) {
        this.group++;
        this.groupS = 0;
        const warningS = this.again ? T.retrySpawnWarningS : T.spawnWarningS;
        next.forEach((d, i) => this.arrive(d, this.spawnX(d, i, next.length), warningS));
        // The rod starts to glow once the shell it can break has come down.
        if (this.wave.leans && next.some((d) => d.kind === "gust")) this.rodInS = T.rodAfterShellS;
      }
    } else if (left === 0) {
      this.shots = this.shots.filter((s) => s.mine);
      this.bolts = [];
      this.flood = null;
      this.wind = null;
      this.splits[this.waveIndex] = this.runS;
      this.setMode("cleared");
      this.keep(this.waveIndex + 1);
      this.emit({ t: "clear", index: this.waveIndex, timeS: this.runS });
    }
  }

  /** Wait before the first group of a wave. */
  private get openingWaitS(): number {
    if (this.bigWave) return this.again ? T.retryHushS : T.hushS;
    return this.lossesHere > 0 ? T.retryGroupWaitS : T.firstGroupWaitS;
  }

  /** A group as this storm sends it. */
  private stirred(asPlanned: EnemyKind[], groupIndex: number, random: () => number): EnemyKind[] {
    // A daily storm deals its own mix, from kinds the run has already introduced. The first
    // group of a wave is left as planned, because it is the one that teaches.
    const met = [...new Set(WAVES.slice(0, this.waveIndex + 1).flatMap((w) => w.groups.flat()))].filter((k) => !BIG[k]);
    const planned =
      this.storm === "today" && groupIndex > 0 ? asPlanned.map((k) => (random() < 0.45 ? met[Math.floor(random() * met.length)]! : k)) : asPlanned;
    // The very first cloud stays plain, so its hail can be met before its shell. So do high ones, or
    // reaching them would be no use.
    const plain = (this.waveIndex === 1 && groupIndex === 0) || this.gathersHigh(groupIndex);
    const group = this.has("shells") && !plain ? planned.map((k): EnemyKind => (k === "puff" ? "gust" : k)) : [...planned];
    // Lightning is a crowd already. Extra kinds wait until the run has introduced them.
    if (this.has("crowd") && !group.includes("zap"))
      group.push(this.waveIndex > 4 && groupIndex % 3 === 2 ? "crab" : this.waveIndex > 1 && groupIndex % 2 ? "swift" : "drip");
    return group;
  }

  /** Arrive on a roof, in view, and never on top of the cat. */
  private spawnX({ kind, place, high }: Dealt, i: number, n: number): number {
    if (high && this.arena.high) return this.arena.high.xs[i % 2]!;
    if (kind === "boss") return clamp((this.field.left + this.field.right) / 2, 120, WORLD_W - 120);
    if (kind === "kettle") {
      // On the cat's own roof, at the far end, so the charge is the first thing it meets.
      const b = this.arena.roofs.find((q) => this.player.x > q.x && this.player.x < q.x + q.w) ?? this.arena.roofs[0]!;
      return this.player.x > b.x + b.w / 2 ? b.x + 40 : b.x + b.w - 40;
    }
    const field = this.field;
    const left = Math.max(field.left + 34, 40);
    const right = Math.min(field.right - 34, WORLD_W - 40);
    const wanted = left + ((i + 0.25 + place * 0.5) / n) * (right - left);
    const fits = (x: number): boolean =>
      x >= left && x <= right && Math.abs(x - this.player.x) > 64 && this.arena.roofs.some((b) => x > b.x + 16 && x < b.x + b.w - 16);
    // The nearest spot that fits, so no second roll is needed.
    for (let off = 0; off < right - left; off += T.spawnSearchPx) {
      const x = [wanted + off, wanted - off].find(fits);
      if (x !== undefined) return x;
    }
    return wanted;
  }

  private touchEnemies(): void {
    const p = this.player;
    if (p.liftS > 0) return;
    const midY = p.y - 9;
    for (const e of [...this.enemies]) {
      if (e.hp <= 0 || this.mode === "win") continue;
      const shape = SHAPES[e.kind];
      const ey = enemyMiddle(e);

      if (p.dashS > 0 && !p.struck.has(e.id) && e.state !== "arriving") {
        const reach = T.dashReachPx;
        if (Math.abs(e.x - p.x) < shape.halfW + reach && Math.abs(ey - midY) < shape.tall / 2 + reach) {
          p.struck.add(e.id);
          const loaded = p.charge > 0;
          const crown = crownOpen(e) && p.dashY > 0.4;
          if (!loaded && !crown && (e.shell || armoured(e, p.dashX, p.dashY))) {
            this.emit({ t: "clank", x: (e.x + p.x) / 2, y: ey, dx: p.dashX, shell: e.shell });
            this.freeze(T.hitStopLightMs);
            const back = -Math.sign(p.dashX) || -p.face;
            const above = p.dashY > 0.4;
            endDash(p, 0);
            // Off the top of something it bounces up; off the front it is thrown back.
            p.vx = above ? p.dashX * 90 : back * 190;
            p.vy = above ? -T.pogoSpeedPxS : -130;
            // After a forced vent it gets a move of its own first, or a cat at the lid's edge could keep it venting for ever.
            if (above && e.kind === "kettle" && e.state === "roam" && !e.vented && ++e.lid >= T.kettleLidHits) ventSteam(this, e);
            p.grounded = false;
            p.risingS = -1;
            refillAir(p, this.charms);
            continue;
          }
          const [dx, dy] = [p.dashX, p.dashY];
          refillAir(p, this.charms);
          if (dy > 0.4) {
            // Coming down on something bounces the cat back up.
            endDash(p, 0);
            p.vx = dx * 90;
            p.vy = -T.pogoSpeedPxS;
            p.grounded = false;
            p.risingS = -1;
          }
          if (dy <= 0.4 && BIG[e.kind]) {
            // Too big to pass through: bounce off, still facing it, ready to lunge again.
            const side = Math.sign(p.x - e.x) || -p.face;
            endDash(p, 0);
            p.vx = side * T.bigReboundPxS;
            p.vy = -T.bigReboundUpPxS;
            p.grounded = false;
            p.risingS = -1;
          }
          if (p.swoop && dy <= 0.4 && !BIG[e.kind]) {
            // A swoop does not pass through: it pops the cat up, ready for the next one.
            endDash(p);
            p.vy = -T.swoopPopPxS;
            p.grounded = false;
            p.risingS = -1;
          }
          if (loaded) this.release(e, dx, dy);
          else this.strike(e, dx, dy, { damage: p.swoop ? T.swoopDamage : 1, breaks: crown });
          continue;
        }
      }

      if (e.kind === "kettle" && e.state === "strike" && e.move === "steam") {
        const over = e.y - shape.tall - p.y;
        if (Math.abs(p.x - e.x) < T.steamHalfWidthPx + 3 && over > -14 && over < T.steamTallPx) {
          // An open umbrella rides it.
          if (p.gliding) {
            p.vy = -T.steamLiftPxS;
            closeGlide(p);
            p.risingS = -1;
            p.mercyS = Math.max(p.mercyS, T.steamS);
            refillAir(p, this.charms);
            this.emit({ t: "ride", x: p.x, y: p.y });
          } else this.hurt("steam", e.x);
        }
      }
      const cause = touchDamage(e);
      // A lunge slips past teeth and claws, but not under something that heavy.
      const heavy = cause === "slam" || (cause === "kettle" && e.move === "leap" && e.vy > 0);
      if (!cause || (p.dashS > 0 && !heavy)) continue;
      const [hw, hh] = this.hurtbox();
      const pad = e.kind === "boss" ? 0.8 : 0.75;
      if (Math.abs(e.x - p.x) > shape.halfW * pad + hw || Math.abs(ey - (p.y - hh / 2)) > (shape.tall / 2) * pad + hh / 2)
        continue;
      if (cause !== "slam" && !(cause === "kettle" && e.move === "leap") && this.guards(Math.atan2(ey - midY, e.x - p.x))) {
        this.blockBody(e);
        continue;
      }
      this.hurt(cause, e.x);
    }
  }

  /** Spend a loaded lunge: double damage, through armour and shells, and a burst around it. */
  private release(e: Enemy, dx: number, dy: number): void {
    const p = this.player;
    const x = e.x;
    const y = enemyMiddle(e);
    p.charge--;
    this.emit({ t: "burst", x, y });
    this.strike(e, dx, dy, { damage: 2, breaks: true });
    for (const o of [...this.enemies])
      if (o !== e && Math.hypot(o.x - x, enemyMiddle(o) - y) < T.chargeBurstPx + SHAPES[o.kind].halfW)
        this.strike(o, Math.sign(o.x - x) || 1, -0.3, { arc: false });
  }

  private hurtbox(): [number, number] {
    return this.on.smallHurtbox ? [T.hurtboxHalfWidthPx, T.hurtboxHeightPx] : [8, 20];
  }

  private guards(angle: number): boolean {
    return this.player.guarding && angleGap(angle, this.player.guardAngle) < CONE;
  }

  /** Droplets that mend one heart. */
  get flask(): number {
    return this.charms.has("rainBarrel") ? T.barrelDropletsPerHeart : T.dropletsPerHeart;
  }

  private get perfect(): boolean {
    return this.player.guardAge <= (this.charms.has("steadyPaws") ? T.steadyGuardMs : T.perfectGuardMs) / 1000;
  }

  /** A melee attack met the umbrella. */
  private blockBody(e: Enemy): void {
    const p = this.player;
    const a = p.guardAngle;
    const x = p.x + Math.cos(a) * 12;
    const y = p.y - 9 + Math.sin(a) * 12;
    const away = Math.sign(e.x - p.x) || p.face;
    if (this.perfect) {
      this.rewardParry(x, y, a);
      // Enough to finish a swollen one, which would otherwise attack straight on into a second block.
      if (e.kind === "drip" || e.kind === "swift") this.strike(e, away, -0.3, { damage: 2 });
      else {
        e.vx = away * 120;
        stun(e, 1.8);
      }
      return;
    }
    this.freeze(T.hitStopLightMs);
    e.vx = away * 90;
    if (e.kind !== "kettle") {
      e.vy = e.kind === "crab" ? 0 : -120;
      e.grounded = e.kind === "crab";
    }
    e.coolS = 1.2;
    stun(e, 0.5);
    p.vx = -away * (e.kind === "kettle" ? 320 : e.kind === "crab" ? 230 : 130);
    this.emit({ t: "block", x, y, a });
  }

  private rewardParry(x: number, y: number, a: number): void {
    this.freeze(T.hitStopLightMs);
    this.slow(T.slowMoParryScale, T.slowMoParryS);
    this.dropWater(x, y, 3);
    this.parries++;
    const p = this.player;
    p.charge = this.charms.has("loadedSpring") ? 2 : 1;
    p.chargeS = T.chargeS;
    refillAir(this.player, this.charms);
    if (this.charms.has("stillAir")) this.stillAirS = 1.3;
    this.emit({ t: "parry", x, y, a });
  }

  private stepShots(dt: number, world: number, touch = false): void {
    const p = this.player;
    const [hw, hh] = this.hurtbox();
    for (const s of this.shots) {
      const move = s.mine ? dt : world;
      s.px = s.x;
      s.py = s.y;
      s.vy += s.fall * move;
      s.x += s.vx * move;
      s.y += s.vy * move;
      s.lifeS -= move;
      // Hurt by something else meanwhile, or time stands still for the hail: it lets go of the cat.
      if (p.mercyS > 0 || !world) s.waits = undefined;
      if (s.waits) {
        s.waits.s += move;
        s.x = p.x + s.waits.x;
        s.y = p.y + s.waits.y;
      }
      if (s.x < -20 || s.x > WORLD_W + 20 || s.y < -60 || s.y > WORLD_H + 20) s.lifeS = 0;
      if (!s.waits && this.arena.roofs.some((b) => s.x > b.x && s.x < b.x + b.w && s.y > b.y - 2)) {
        s.lifeS = 0;
        this.emit({ t: "hailBreak", x: s.x, y: s.y });
      }
      if (s.lifeS <= 0) continue;

      if (s.mine) {
        for (const e of this.enemies) {
          const shape = SHAPES[e.kind];
          if (e.state === "arriving" || Math.abs(e.x - s.x) > shape.halfW + 6 || Math.abs(enemyMiddle(e) - s.y) > shape.tall / 2 + 6)
            continue;
          const speed = Math.hypot(s.vx, s.vy);
          if (s.blade) {
            // The lunge behind it still lands, so the blade must not hit armour or shells.
            if (e.shell || armoured(e, s.vx / speed, s.vy / speed) || this.player.struck.has(e.id)) continue;
            this.strike(e, s.vx / speed, s.vy / speed);
          } else this.strike(e, s.vx / speed, s.vy / speed, { damage: 2, breaks: true });
          s.lifeS = 0;
          break;
        }
        continue;
      }
      // A lunge beats bodies, not weather: hail hits it like anything else.
      if (p.liftS > 0 || world === 0) continue;
      const dx = s.x - p.x;
      const dy = s.y - (p.y - 9);
      const dist = Math.hypot(dx, dy);
      // It has waited for a thumb, but now a key or a gamepad is used: it is too late to stop it.
      const late = s.waits && !touch;
      if (!late && dist < T.guardReachPx && this.guards(Math.atan2(dy, dx))) {
        if (s.waits) {
          // The umbrella opens under it and carries it out to where it stops all hail.
          const k = T.guardReachPx / Math.max(1, dist);
          s.x = p.x + dx * k;
          s.y = p.y - 9 + dy * k;
          s.waits = undefined;
        }
        if (this.perfect || this.charms.has("returnToSender")) this.sendBack(s);
        else {
          s.lifeS = 0;
          p.vx -= Math.cos(p.guardAngle) * 70;
          this.emit({ t: "block", x: s.x, y: s.y, a: p.guardAngle });
        }
        continue;
      }
      // The open umbrella overhead keeps falling hail off while gliding.
      if (!late && p.gliding && dy < -6 && dist < 24 && Math.abs(dx) < 17) {
        s.lifeS = 0;
        this.emit({ t: "block", x: s.x, y: s.y, a: -Math.PI / 2 });
        continue;
      }
      if (Math.abs(dx) < hw + 4 && Math.abs(s.y - (p.y - hh / 2)) < hh / 2 + 4 && p.mercyS <= 0) {
        if (touch) {
          s.waits ??= { x: dx, y: s.y - p.y, s: 0 };
          if (s.waits.s < T.lateBlockMs / 1000) continue;
        }
        s.lifeS = 0;
        this.emit({ t: "hailBreak", x: s.x, y: s.y });
        this.hurt("hail", s.x);
        // Mercy counts from when the hail came, or the wait would spare a cat that never opens the umbrella some of the next.
        if (s.waits) p.mercyS -= s.waits.s;
      }
    }
    this.shots = this.shots.filter((s) => s.lifeS > 0);
  }

  private sendBack(s: Shot): void {
    const p = this.player;
    const target = this.enemies.find((e) => e.id === s.owner) ?? this.enemies[0];
    const speed = Math.hypot(s.vx, s.vy) * T.reflectSpeedFactor;
    const a = target ? Math.atan2(enemyMiddle(target) - s.y, target.x - s.x) : Math.atan2(-s.vy, -s.vx);
    s.vx = Math.cos(a) * speed;
    s.vy = Math.sin(a) * speed;
    s.mine = true;
    s.fall = 0;
    s.lifeS = 3;
    if (this.perfect) this.rewardParry(s.x, s.y, a);
    else this.emit({ t: "block", x: s.x, y: s.y, a: p.guardAngle });
  }

  private stepBolts(dt: number): void {
    if (!dt) return;
    const p = this.player;
    const [hw, hh] = this.hurtbox();
    for (const b of this.bolts) {
      const before = b.ageS;
      b.ageS += dt;
      if (before < b.warnS && b.ageS >= b.warnS) {
        this.emit({ t: "bolt", x: b.x, y: b.y });
        this.chargeRod(b.x);
      }
      const live = b.ageS >= b.warnS && b.ageS < b.warnS + 0.1;
      // It stops where it lands, so a cat below that beside the roof is out of its way.
      if (live && Math.abs(p.x - b.x) < BOLT_HALF_W + hw - 2 && p.y - hh < b.y) this.hurt("lightning", b.x);
    }
    this.bolts = this.bolts.filter((b) => b.ageS < b.warnS + BOLT_LIVE_S);
  }

  private stepRipples(dt: number): void {
    const p = this.player;
    for (const r of this.ripples) {
      r.x += r.dir * 185 * dt;
      r.lifeS -= dt;
      if (this.floorAt(r.x) !== r.y || r.x < 20 || r.x > WORLD_W - 20) r.lifeS = 0;
      if (dt && Math.abs(p.x - r.x) < 9 && p.y > r.y - RIPPLE_TALL * 0.8 && p.y <= r.y + 1) this.hurt("wave", r.x);
    }
    this.ripples = this.ripples.filter((r) => r.lifeS > 0);
  }

  private stepDroplets(dt: number): void {
    const p = this.player;
    for (const d of this.droplets) {
      d.px = d.x;
      d.py = d.y;
      d.ageS += dt;
      const dx = p.x - d.x;
      const dy = p.y - 9 - d.y;
      const dist = Math.hypot(dx, dy) || 1;
      // Once a wave is over everything left on the roof comes along.
      const pull = this.on.pickupMagnet && d.ageS > 0.35 && (dist < T.magnetPickupPx || this.mode !== "wave");
      if (pull) {
        const speed = 170 + d.ageS * 160;
        d.vx = (dx / dist) * speed;
        d.vy = (dy / dist) * speed;
      } else {
        d.vy = Math.min(d.vy + 520 * dt, 260);
        d.vx *= 1 - 1.6 * dt;
        const floor = this.floorAt(d.x) - 4;
        if (d.y >= floor && d.y < floor + 14 && d.vy > 0) {
          d.vy *= -0.35;
          d.vx *= 0.6;
          d.y = floor;
        }
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (dist < 13 && d.ageS > 0.2) {
        d.ageS = 99;
        this.pickupStreak = this.pickupS > 0 ? this.pickupStreak + 1 : 0;
        this.pickupS = 0.9;
        this.emit({ t: "pickup", x: d.x, y: d.y, streak: this.pickupStreak });
        p.droplets++;
        // Unhurt, the flask only fills halfway: a head start, not a spare heart.
        if (p.hearts >= p.maxHearts || p.droplets >= this.flask) {
          if (p.hearts < p.maxHearts) {
            p.droplets -= this.flask;
            p.hearts++;
            this.emit({ t: "heal", x: p.x, y: p.y - 12 });
          } else p.droplets = Math.min(p.droplets, this.flask / 2);
        }
      }
    }
    this.droplets = this.droplets.filter((d) => d.ageS < 9 && d.y < WORLD_H + 30);
  }

  private stepChoices(): void {
    const p = this.player;
    if (p.dashS <= 0 || (this.mode !== "title" && this.mode !== "choose") || this.modeS < 0.25) return;
    const hit = this.choices.find((c) => Math.abs(c.x - p.x) < 17 && Math.abs(c.y - (p.y - 9)) < 22);
    if (hit) this.take(hit);
  }

  // ---------------------------------------------------------------- Camera

  /** Middle of a view this wide that shows every lantern on the practice roof, clear of any thumbs, as long as the cat fits too. */
  private titleX(wide: number, past: number): number {
    return Math.min((this.choices.at(-1)?.x ?? 0) + 46 + past * 2, this.player.x - 50 + wide) - wide / 2;
  }

  private snapCamera(): void {
    this.camAnchor = this.player.x;
    this.camSide = this.player.face;
    this.camLead = 0;
    const at = (wide: number, past: number): number => {
      const mid = this.mode === "title" ? Math.max(this.player.x, this.titleX(wide, past)) : this.player.x;
      return clamp(mid - wide / 2, -past, WORLD_W + past - wide);
    };
    this.camX = at(this.viewW, this.pastPx);
    this.camPx = this.camX;
    this.fieldX = at(this.fieldW, 0);
  }

  private stepCamera(dt: number): void {
    const p = this.player;
    this.camPx = this.camX;
    // Looks ahead to the side the cat pushes out of the dead zone on. Turning on the spot moves nothing.
    if (Math.abs(p.x - this.camAnchor) > T.deadZonePx) this.camSide = p.x > this.camAnchor ? 1 : -1;
    this.camAnchor = clamp(this.camAnchor, p.x - T.deadZonePx, p.x + T.deadZonePx);
    this.camLead += (this.fullLead - this.camLead) * (1 - Math.exp(-T.lookAheadPerS * dt));
    const follow = (x: number, wide: number, past: number): number => {
      const want = this.camWants(this.camLead, wide, past);
      return this.on.smoothCam ? x + (want - x) * (1 - Math.exp(-T.cameraFollowPerS * dt)) : want;
    };
    this.camX = follow(this.camX, this.viewW, this.pastPx);
    this.fieldX = follow(this.fieldX, this.fieldW, 0);
  }

  /** How far ahead of the cat the camera looks once it has caught up, as a share of the view. */
  private get fullLead(): number {
    return this.on.lookAhead ? this.camSide * T.lookAheadShare : 0;
  }

  /** Where the camera comes to rest if the cat stays where it is. */
  get camRestX(): number {
    return this.camWants(this.fullLead, this.viewW, this.pastPx);
  }

  private camWants(lead: number, wide: number, past: number): number {
    let want = (this.on.smoothCam ? this.camAnchor : this.player.x) + lead * wide;
    const big = this.big;
    if (big) want = want * 0.68 + big.x * 0.32;
    if (this.mode === "choose" && this.choices[1]) {
      const mid = this.choices[1].x;
      // Too narrow for three signs at once, it leans to the side the cat goes to.
      want = wide < FIELD_PX.least ? (mid + this.player.x) / 2 : mid;
    }
    if (this.mode === "title") want = Math.max(want, this.titleX(wide, past));
    return clamp(want - wide / 2, -past, Math.max(-past, WORLD_W + past - wide));
  }
}
