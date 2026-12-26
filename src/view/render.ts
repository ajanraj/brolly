import { BOLT_HALF_W, BOLT_LIVE_S, RIPPLE_TALL, type Choice, type Finished, type Game } from "../sim/game";
import { chargeLeft, crownOpen, divePath, enemyMiddle, SHAPES, slamFloor, touchDamage, type Enemy } from "../sim/enemies";
import { ARENAS, BIG, CHARM_IDS, CHARMS, WAVES, WORLD_H, WORLD_W, type ActId, type CharmId, type Ledge } from "../sim/levels";
import { CAT_HALF_W, floorBetween, ledgeAt, LIFT_S, swoopReady } from "../sim/player";
import { WEATHERS } from "../sim/storm";
import { approach, clamp } from "../sim/types";
import { GRAVITY, TUNING as T } from "../tuning";
import { bestFor, clock, FEATS, medalOf, rankOf, streakOf, tenths, type FeatId, type Medal, type Rank, type Records } from "../records";
import { drawCat, drawEnemy, drawFace, drawFelled, drawLostUmbrella, drawShell, drawShot, UMBRELLA, type CatPose } from "./actors";
import { CAUSES, drawBolt, TIPS, type Effects } from "./effects";
import {
  actor,
  blinksOn,
  box,
  canvas,
  CX,
  CY,
  DANGER,
  disc,
  digits,
  dither,
  drawStrip,
  flushWords,
  INK,
  kept,
  line,
  measure,
  mix,
  noise,
  PAPER,
  poly,
  RED,
  RED_HI,
  RED_LO,
  unrolled,
  WATER,
  words,
  write,
  type Ctx,
  type Pt,
} from "./gfx";
import { canopy, Poster, POSTER_CANOPY_PX } from "./poster";
import { Banner, ClearedWords, nameSigns } from "./banner";
import { charmIcon } from "./icons";
import { Pace } from "./pace";
import { padPicture } from "./pads";
import { blockCue, CAPTION_UP_PX, lessonDue, LessonKey, nearestChoice, type LessonId } from "./lesson";
import { Morning, morningTop, STORM_HORNS_Y, type MorningLook } from "./morning";
import { buildScene, clothSag, inkFor, CAM_Y, CLOUD_W, drawDraft, drawFlags, drawProps, drawRod, FAR_PACE, lantern, MID_PACE, NEAR_PACE, MORE_SKY_PX, paintLedge, PAST, VIEW_H, type Mood, type Scene } from "./scenery";
import { drawBehind, drawEnd, drawFarHanging, drawHanging, drawKept, drawLine, drawSeeker } from "./stage";
import { frontHook, SHANK_PX } from "./storm";
import { CARD_FULL_S, SEEKER, skyShift, Story } from "./story";

/** Smaller words on paper. */
const SOFT_INK = "#33455f";
/** Sideways px per px of fall for the rain: at rest, and added by a full gust. */
const RAIN_SLANT = { still: -0.2, gust: 0.45 };
/** How much harder cloth flutters in a full gust. */
const GUST_SWAY = 1.5;
/** A charged rod shows through the lanterns that hang in front of it. */
const ROD_BEHIND_LANTERNS = 0.4;
/** Enemies drop in through the hearts and the clock. They form from this far down the view, over this many px. */
const FORMS_AT_PX = 70;
const FORMS_OVER_PX = 20;
/** High clouds hang above that line. They attack only from between the hearts and the clock. */
const HIGH_FORMS_AT_PX = 10;
/** A swoop is ready: the canopy snaps this much wider a side, for this long. */
const SNAP_PX = 1;
const SNAP_S = 0.08;
/** Ready at the top of a jump, the umbrella comes up this far open, before the glide opens it all the way. */
const READY_OPEN = 0.5;
/**
 * A big enemy hit again within this long of its last white moment gives way under the blow, with a white edge, instead of turning white all over. It fills enough of the
 * view that a quick chain would be a strobe: the limit for safe pictures is three large flashes in a second.
 */
const BIG_FLASH_GAP_S = 0.8;
/** How far the umbrella turns as it swings up to wipe the view, in radians. It is still by the time it is huge, or its ribs would flicker. */
const WIPE_TURN_RAD = 4;
/** It is plain red from this share of the wipe on, while it is still small. Striped, it would send band after band across the view as it grows. */
const WIPE_PLAIN_AT = 0.16;
const wipePlain = (k: number): number => clamp(k / WIPE_PLAIN_AT, 0, 1);
const wipeTurn = (k: number): number => WIPE_TURN_RAD * (1 - (1 - clamp(k / 0.35, 0, 1)) ** 2);
/** White flash of the umbrella when a lunge is earned back in the air. */
const EARNED_FLASH_S = 0.06;
/** The brush stroke behind a lunge, and behind a swoop. */
const TRAIL_S = { lunge: 0.16, swoop: 0.32 };
/** Its width where it is fresh, and how much of that is the darker edge. */
const TRAIL_PX = 9;
const TRAIL_EDGE_PX = 5;
/** A loaded lunge blinks this fast for its last moments. */
const CHARGE_BLINKS_PER_S = 8;
const CHARGE_BLINK_S = 1;
/** The beaten cat loses its umbrella to the wind, and everything else goes dim. */
const LOST_UMBRELLA_PX_S = { x: 62, y: -65 };
/** The storm tries that umbrella as well: its hook drops to meet it, hauls it up ever faster, and holds it under its teeth. The red runs out of it from here to here. */
const TAKEN = { s: 0.35, haulS: 0.3, heldPx: 32, drainS: [0.25, 0.7], fromEdgePx: 26 } as const;
/** Before it is let down the hook dangles this far under the storm's teeth. */
const DANGLES_PX = SHANK_PX + 6;
/** Where the hook has hold of it, from its middle, and how far the cord bows. */
const TAKEN_BY = { dx: 4, dy: -2, slack: 4 };
const DEATH_DIM = 0.4;
const DEATH_DRIPS = 7;
/** Half the width of the Kettle's body that hurts, in px. */
const KETTLE_FRONT_PX = 24;
/** Half of a cat, roughly, and of a piece of hail. */
const BODY_HALF_PX = 10;
const HAIL_HALF_PX = 6;
/** Half the width of a shock wave, from its tail to its claws. */
const RIPPLE_HALF_PX = 17;
const STEAM_SHADE = "#c3d6da";
/** Its lid, where the steam comes out, above its feet. */
const STEAM_FROM_PX = 40;
/** Half the landing shadow of a lost umbrella. */
const KASA_SHADOW_PX = 11;
/** The hearts and the charms under them: where the first one is, and the step to the next. */
const HEARTS = { x: 12, stepPx: 16 };
const CHARM_ROW = { x: 17, stepPx: 15 };
/** A charm's small round picture, across. */
const BADGE_PX = 11;
/** The clock and the storm's name keep this far from the right edge, and take up this much room. */
const HUD_RIGHT_PX = 12;
const HUD_WIDE_PX = 74;
const HUD_NAME_SIZE = 8.5;
/** A button of the page that comes lower than this is out of the clock's way. */
const HUD_TALL_PX = 50;
/** The wave's name hangs above where flyers fight, between the hearts and the clock. A long hint takes a second line to fit. */
const BANNER_Y = 5;
const BANNER_PAD_PX = 14;
const BANNER_GAP_PX = 8;
const BANNER_LEAST_PX = 150;
/** The Thunderhead fills that place, and others are let down there on the hook, so then the name hangs on the wall below the roof, clear of thumbs on a phone. Its health takes over from there. */
const LOW_BANNER = { fromFootPx: 5, hintPx: 200 };
const HINT_LINE_PX = 11;
/** Labels over the fight keep below this line, below the wave's name, or below the time at the end of a wave. */
const LABELS_FROM_Y = 40;
const LABELS_UNDER_SPLIT_Y = 114;
/** The words about a loss are on the wall below the roof, clear of whatever did it and of the storm taking the umbrella: their two lines, from the foot of the view. The health of a big enemy goes under them, without its name. */
const LOSS = { causePx: 23, retryPx: 11, barPx: 5 };
/** Lines of a lantern's sign: type size, width and height, and how much of them hangs around its middle before it grows upwards only. Its title is this far above the lantern. */
const SIGN = { size: 8.5, widePx: 112, linePx: 10, middlePx: 30, gapPx: 4, upPx: 46 };
/** The same in a narrow view, where only the closest lantern has one. */
const BIG_SIGN = { title: 18, size: 12, linePx: 15, widePx: 200 };
/** It makes way upwards for a cat that stands behind it: the room the cat takes with its umbrella, to either side and above its feet, the gap left, and how fast the sign goes. */
const SIGN_LIFT = { catHalfPx: 16, catTallPx: 30, gapPx: 3, pxS: 260 };
/** The names of the other charms there. */
const NAME_SIGN = { size: 10, linePx: 11 };
/** A bargain's sign has a line for each charm, behind its picture. */
const SIGN_ICON = { linePx: 14, roomPx: 16 };
/** The result card hangs in the empty sky on the left of the last picture: its width between the rods, its middle and its top. Just high enough to clear the cat's ears. Upright it hangs half way up the sky over the storm, no nearer to the edge than this. */
const CARD = { widePx: 250, midX: 136, topY: 4, uprightLeastY: 8 };
/** How the cat looks in the last picture, by how wet it got. */
const COATS: Record<Rank, MorningLook["coat"]> = { "Bone dry": "sleek", Damp: "sleek", Dripping: "ruffled", Soaked: "wrapped" };
/** The open umbrella over the cat's head: its middle above the feet, and its radius. */
const HELD_UMBRELLA = { upPx: 22, r: 15 };
/** Room between two keys shown side by side, and the words over the first. */
const KEY_GAP_PX = 8;
/** A key that is away from the cat presses itself, so that it is seen to be a key, and one to be pressed. */
const KEY_TAP = { everyS: 0.9, downS: 0.22 };
/** The one over the last drum is the only thing left to do, so it is this many times as big, and with every press a dotted ring closes in on the drum: from here to here, this far under the key. */
const LAST_KEY = { size: 2, ring: { fromPx: 46, toPx: 17, dots: 22, dotPx: 3 } };
/**
 * The shape of the picture. Up to 640 wide it shows the whole roof, and then loses a little sky rather than leave bars at the sides. A
 * phone held upright shows less roof, but 300 wide nearly every attack still begins in view, and the cat is as big as on its side.
 */
const SHAPE = { widest: 640, narrowest: 400, upright: 300, uprightCssPerPx: 1.31, cropsSky: 20 };
/** The home bar of an iPhone on its side lies on this much of the foot of the view, and words keep above it. */
const HOME_BAR_PX = 8;
/** A phone that is late gets a smaller canvas in steps, each this share of the one before, but never fewer of its pixels to a CSS px than words need. The step after the last of them leaves out part of the rain. */
const PLAINER = { share: 0.6, leastPerCssPx: 1.3, rain: 0.5 };
/** The wet tiles mirror what stands on them this far down, on up to so many roofs. */
const MIRROR_PX = 17;
const MOST_ROOFS = Math.max(...Object.values(ARENAS).map((a) => a.roofs.length));
/** A picture taller than the fight: the thumbs get this much below the roof's wall, in CSS px, then the sky this much, within limits, and the rest goes below. */
const TALL = { thumbsCss: 165, skyLeastPx: 86, skyMostPx: 150, from: 60 };
/** In a tall picture the hearts and the clock have the sky to themselves, and the wave's name or the health of a big enemy goes under them. */
const TALL_ROW_PX = 56;
/** Down to the row under that plate, where the chain goes in a big fight. */
const UNDER_PLATE_PX = TALL_ROW_PX + 28;
/** No words on a phone are set smaller than this, in CSS px. The sizes in game pixels are for larger screens. */
const LEAST_TYPE_CSS_PX = 12.5;
/** The game's own small figures are thin, and 7 px high whatever the screen. On a phone small numbers are set in the typeface instead, a little larger than the words beside them. */
const FIGURES_SIZE = 11;
/** After a pause the fight stands still while a dotted ring closes in on the cat: from here to here. */
const HOLD_RING = { fromPx: 40, toPx: 14, dots: 20, dotPx: 3, upPx: 9 };
const AIM_UP = "Aim up";
/** What the key for each roof's feature does. */
const LESSON_WORDS: Record<Exclude<LessonId, "swoop">, string> = { cloth: "Spring up", draft: "Hold over the alley", rod: "Lunge through" };

export interface Prompts {
  move: string;
  walk: string;
  left: string;
  right: string;
  up: string;
  jump: string;
  dash: string;
  guard: string;
  begin: string;
  /** Touch: the buttons carry pictures, and the drawn thumbs on the page teach them and the stick, so no words are needed for that. */
  touch: boolean;
}
/** What a prompt can show a key for. */
type Prompt = "move" | "left" | "right" | "up" | "jump" | "dash" | "guard";
/** Room for a button's picture where a key would be. */
const PICTURE_PX = 24;

/** A key as drawn: at rest, dim until its moment comes, or pressed and lit. */
type KeyState = "up" | "waiting" | "down";
const capWidth = (key: string): number => Math.max(15, measure(key, 11) + 11);

export class Renderer {
  private out: Ctx;
  private low: Ctx;
  private copy: Ctx;
  /** What the wet tiles mirror, a band for each roof with an empty row above it: rows on the edge of a sheet can be rounded to other colours. */
  private mirror: Ctx;
  private scenes = new Map<string, Scene>();
  /** Rooftops still to be painted. One goes with each frame of the opening picture, so changing roofs never stutters and the picture does not wait for them. */
  private unpainted: [Mood, ActId][] = [["laundry", "laundry"], ["towers", "towers"], ["mast", "mast"], ["dawn", "mast"]];
  /** Pixels of the canvas to a game pixel. */
  private m = 2;
  /** The share of the rain that is drawn. */
  private rainK = 1;
  private pace = new Pace();
  /** Steps down that this screen has. None away from phones and tablets. */
  private steps = 0;
  /** When the last picture was begun, and how long it kept the page at work, with all the browser does to show it. Unknown until that is over. */
  private begunAt = -Infinity;
  private workMs: number | null = null;
  /** A message sent through it with a picture arrives once the browser is done with that. */
  private through = new MessageChannel();
  private viewW = 480;
  private viewH = VIEW_H;
  /** Sky above the part of the world where the fight is. Below zero when the picture is too wide for all of it. */
  private sky = 0;
  /** CSS px to a game pixel, and where the picture's corner lies on the page. */
  private page = { css: 1, left: 0, top: 0 };
  /** The smallest type to use, in game pixels. Zero away from phones and tablets. */
  private leastType = 0;
  /** How much is left of the wait after a pause, 1 to 0. */
  holdK = 0;
  /** Room the notch and round corners take from the picture, in whole game pixels. */
  private inset = { top: 0, left: 0, right: 0, bottom: 0 };
  private tail: Pt[] = [];
  private angle = 0;
  private open = 1;
  private stride = 0;
  private lean = 0;
  private trail: { x: number; y: number; age: number; life: number; stroke: number }[] = [];
  /** Lunges earned back in the air as of the last frame. */
  private earned = 0;
  private earnedS = 0;
  private swoopWas = false;
  private snapS = 0;
  private bossShown = 1;
  private bossHoldS = 0;
  private bossHp = 1;
  private poster = new Poster();
  readonly story: Story;
  private morning = new Morning();
  /** Whether whoever is hit turns white. Not with flashes turned all the way down. */
  private get flashes(): boolean {
    return this.game.on.flash && this.flashK > 0;
  }

  /** How the big enemy shows the hit it is showing now, and when it was last white all over. */
  private bigLit: "all" | "edge" | null = null;
  private bigWhiteAt = -Infinity;
  /** The opening picture is up. Any press opens the umbrella and reveals the roof. */
  posterUp = true;
  private opening = 0;
  private taught = { move: false, jump: false, glide: false };
  /** The lower edge of the wave's name, 0 when it is not up. */
  private bannerFoot = 0;
  /** It is up, but below the roof. */
  private bannerLow = false;
  private banner = new Banner();
  private clearedWords = new ClearedWords();
  private lessonKey = new LessonKey();
  /** How far a button of the page reaches in from the top right corner, in game pixels. */
  private corner = 0;
  /** The part of the view beside the touch buttons, in game pixels from the left. No limits when there are none. */
  private clear = { from: -Infinity, to: Infinity };
  private wipe = 0;
  private time = 0;
  prompts: Prompts = { move: "A D", walk: "Walk", left: "A", right: "D", up: "W", jump: "Space", dash: "J", guard: "K", begin: "Press any key", touch: false };
  records: Records = { normal: null, typhoon: null, today: null, feats: [], lessons: [], thumbs: [], pages: [], days: [] };
  /** Feats earned by the run that has just ended. */
  fresh: FeatId[] = [];
  showCaptions = false;
  /** Strength of light flashes, 0 to 1. */
  flashK = 1;

  constructor(
    private el: HTMLCanvasElement,
    private game: Game,
    private fx: Effects,
  ) {
    const out = el.getContext("2d", { alpha: false });
    if (!out) throw new Error("This browser cannot draw to a canvas, so the game cannot start.");
    this.out = out;
    this.story = new Story(game);
    this.low = canvas(480, VIEW_H, false);
    this.copy = canvas(480, VIEW_H);
    this.mirror = canvas(SHAPE.widest, 1 + MOST_ROOFS * (MIRROR_PX + 1));
    this.through.port1.onmessage = ({ data: begunAt }) => {
      if (begunAt === this.begunAt) this.workMs = performance.now() - begunAt;
    };
  }

  /** Fill the window. `safe` is what the notch and the corners take of it on each side, in CSS px. `touch`: may be a phone held upright. */
  resize(safe: { top: number; left: number; right: number; bottom: number }, touch: boolean): void {
    // Not innerWidth: on iPhones that shrinks with a zoom and is late after a turn.
    const { clientWidth: w, clientHeight: h } = this.el.parentElement!;
    const least = touch ? clamp(Math.round(w / SHAPE.uprightCssPerPx), SHAPE.upright, SHAPE.narrowest) : SHAPE.narrowest;
    this.viewW = Math.round(clamp((w / h) * VIEW_H, least, SHAPE.widest));
    this.viewH = Math.max(VIEW_H - SHAPE.cropsSky, Math.round((this.viewW * h) / w));
    const css = Math.min(w / this.viewW, h / this.viewH);
    const extra = this.viewH - VIEW_H;
    this.sky = extra <= TALL.from ? extra : Math.round(clamp(extra - (TALL.thumbsCss + safe.bottom) / css, TALL.skyLeastPx, TALL.skyMostPx) + safe.top / css);
    for (const c of [this.low, this.copy]) {
      c.canvas.width = this.viewW;
      c.canvas.height = this.viewH;
      c.imageSmoothingEnabled = false;
    }
    this.el.style.width = `${this.viewW * css}px`;
    this.el.style.height = `${this.viewH * css}px`;
    this.leastType = touch ? LEAST_TYPE_CSS_PX / css : 0;
    const side = (w - this.viewW * css) / 2;
    this.page = { css, left: side, top: (h - this.viewH * css) / 2 };
    this.setCanvas(touch);
    const room = (px: number): number => Math.ceil(Math.max(0, px) / css);
    this.inset = { top: room(safe.top), left: room(safe.left - side), right: room(safe.right - side), bottom: room(safe.bottom) };
    // Turned in the middle of a fight, the phone keeps looking at the same place.
    const g = this.game;
    g.pastPx = touch && this.viewW > PAST.fromViewW ? PAST.px : 0;
    g.camX = g.camPx = this.within(g.camX + (g.viewW - this.viewW) / 2);
    g.viewW = this.viewW;
  }

  /** The canvas as large as the screen can show, or as this phone keeps up with. */
  private setCanvas(touch: boolean): void {
    const { css } = this.page;
    // Enlarge by a whole number, then let the page scale it to fit.
    const sizes = [clamp(Math.ceil(css * Math.min(devicePixelRatio || 1, 3)), 1, 8)];
    const least = Math.ceil(css * PLAINER.leastPerCssPx);
    if (touch) for (let m = sizes[0]!; m > least; sizes.push(m)) m = Math.max(least, Math.ceil(m * PLAINER.share));
    this.steps = touch ? sizes.length : 0;
    const { step } = this.pace;
    this.m = sizes[Math.min(step, sizes.length - 1)]!;
    this.rainK = this.poster.rainK = touch && step >= sizes.length ? PLAINER.rain : 1;
    this.el.width = this.viewW * this.m;
    this.el.height = this.viewH * this.m;
  }

  /** Once a picture. Takes the time since the last one, and gives way if the phone is late. */
  private keepPace(): void {
    if (!this.steps) return;
    const now = performance.now();
    const gapMs = now - this.begunAt;
    // The umbrella or the rain that sweeps across to another scene is heavier than any fight, and soon over.
    const sweeping = this.opening > 0 || this.wipe > 0 || this.story.wipe > 0;
    // No message yet: there has not been a moment without work.
    if (this.pace.frame(sweeping ? Infinity : gapMs, this.workMs ?? gapMs, this.steps)) this.setCanvas(true);
    this.begunAt = now;
    this.workMs = null;
    this.through.port2.postMessage(now);
  }

  /** The nearest place to x for the camera. */
  private within(x: number): number {
    const { pastPx } = this.game;
    return clamp(x, -pastPx, WORLD_W + pastPx - this.viewW);
  }

  /** The size to set small words in, so that they can be read on a phone. */
  private type(size: number): number {
    return Math.max(size, this.leastType);
  }
  /** Room for a line of them, which is `px` at that size. */
  private lineOf(size: number, px: number): number {
    return Math.round((px * this.type(size)) / size);
  }
  /** A number among small words, with its upper edge at y. Returns how wide it is. */
  private figures(c: Ctx, text: string, x: number, y: number, col: string, o: { align?: "left" | "right"; edge?: string | null } = {}): number {
    if (!this.phone) {
      digits(c, text, x, y, col, o);
      return text.length * 5;
    }
    const size = this.type(FIGURES_SIZE);
    write(text, x, y + 4, size, col, { align: "left", edge: INK, ...o });
    return measure(text, size);
  }
  /** Whether the usual small type would be too small here, as on every phone. */
  private get phone(): boolean {
    return this.leastType > HUD_NAME_SIZE;
  }

  /** Whether the cat, an enemy or anything else that hurts is behind a round button of the page: its middle and radius, in CSS px. */
  behind(x: number, y: number, r: number): boolean {
    const g = this.game;
    const { css, left, top } = this.page;
    const [wx, wy, wr] = [(x - left) / css + g.camX, (y - top) / css + this.camY, r / css];
    /** A box around (cx, cy), by its half width and half height. */
    const over = (cx: number, cy: number, halfW: number, halfH = halfW): boolean =>
      Math.hypot(Math.max(0, Math.abs(cx - wx) - halfW), Math.max(0, Math.abs(cy - wy) - halfH)) < wr;
    /** One that stands on `foot`. */
    const stands = (cx: number, foot: number, halfW: number, tall: number): boolean => over(cx, foot - tall / 2, halfW, tall / 2);
    const steams = (e: Enemy): boolean => e.move === "steam" && (e.state === "windup" || e.state === "strike");
    return (
      over(g.player.x, g.player.y - BODY_HALF_PX, BODY_HALF_PX) ||
      g.enemies.some((e) => e.hp > 0 && (over(e.x, enemyMiddle(e), SHAPES[e.kind].halfW, SHAPES[e.kind].tall / 2) || (steams(e) && stands(e.x, e.y - STEAM_FROM_PX, T.steamHalfWidthPx, T.steamTallPx)))) ||
      g.shots.some((s) => !s.mine && over(s.x, s.y, HAIL_HALF_PX)) ||
      g.ripples.some((s) => stands(s.x, s.y, RIPPLE_HALF_PX, RIPPLE_TALL)) ||
      g.bolts.some((b) => stands(b.x, b.y, BOLT_HALF_W, b.y - this.camY))
    );
  }

  /** Top of the picture in the world. */
  private get camY(): number {
    return CAM_Y - this.sky;
  }
  /** Down the picture to the end of the part of the world where the fight is. In a tall picture the thumbs are below it. */
  private get foot(): number {
    return this.sky + VIEW_H;
  }
  /** Down to here there may be words. */
  private get wordsFoot(): number {
    return this.foot - (this.tall ? 0 : Math.min(this.inset.bottom, HOME_BAR_PX));
  }
  /** The hearts, the clock and the names have the sky above the fight to themselves. */
  private get tall(): boolean {
    return this.sky >= TALL.from;
  }

  /** Moves the clock over when a button of the page lies on the top right corner, and the rod's key when the Lunge button lies on it. */
  keepClear(button: DOMRect, lunge: DOMRect): void {
    const { css, left, top } = this.page;
    this.clear = { from: -Infinity, to: Infinity };
    // A hidden button has no size.
    if (lunge.width > 0 && lunge.top < top + this.foot * css) {
      const wide = this.viewW * css;
      if (lunge.left + lunge.width / 2 > left + wide / 2) this.clear.to = (lunge.left - left) / css;
      else this.clear.from = (lunge.right - left) / css;
    }
    const inWay = button.bottom > top && button.top < top + (this.inset.top + HUD_TALL_PX) * css;
    this.corner = inWay ? Math.max(0, this.viewW - (button.left - left) / css) : 0;
  }

  /** The right edge of the clock and everything under it. */
  private get hudRight(): number {
    return this.viewW - Math.max(HUD_RIGHT_PX + this.inset.right, this.corner + BANNER_GAP_PX);
  }

  /** Where the hearts and the charms under them end. */
  private get heartsEndX(): number {
    const { player, charms } = this.game;
    return this.inset.left + Math.max(HEARTS.x + player.maxHearts * HEARTS.stepPx, CHARM_ROW.x + (charms.size - 0.5) * CHARM_ROW.stepPx);
  }

  /** The number of the wave under the clock, and the name of the storm in front of it. */
  private get waveNumber(): string {
    return `${this.game.waveIndex + 1}/${WAVES.length}`;
  }
  private get numberWide(): number {
    return this.waveNumber.length * 5 + 6;
  }
  /** How wide the clock and the names under it can get. */
  private get hudWide(): number {
    return this.phone ? Math.max(HUD_WIDE_PX, measure(`${this.stormName} ${this.waveNumber}`, this.type(HUD_NAME_SIZE))) : HUD_WIDE_PX;
  }
  private get stormName(): string {
    const { storm, day, today } = this.game;
    return { normal: "Wave", typhoon: "Typhoon", today: this.rival !== null ? "Challenge" : day === today ? "Today" : "Daily" }[storm];
  }

  /** A friend's time to beat in the storm being played, if there is one. */
  private get rival(): number | null {
    const g = this.game;
    return g.storm === "today" && g.day === g.today ? g.target : null;
  }

  showPoster(): void {
    this.poster.reset();
    this.posterUp = true;
    this.opening = 0;
    this.taught = { move: false, jump: false, glide: false };
  }

  /** Returns false until the picture has been up long enough to be a choice, not an accident. */
  leavePoster(): boolean {
    if (!this.posterUp || this.opening > 0 || this.poster.age < 0.4) return false;
    this.opening = 0.001;
    return true;
  }

  /** A wave has begun, so its name goes up. */
  nameWave(): void {
    this.banner.begin(Boolean(this.hint));
  }

  /** The line under the wave's name. The first lesson comes before the weather, until a run has been finished. */
  private get hint(): string | undefined {
    const g = this.game;
    if (g.typhoonOpen && g.waveIndex === 0 && g.weather.length) return g.weather.map((q) => WEATHERS[q]).join(", ");
    return g.tip ? TIPS[g.tip] : g.wave.hint;
  }

  startWipe(): void {
    // The opening picture has a change of scene of its own.
    this.wipe = this.posterUp || this.opening > 0 ? 0 : 1;
    this.tail = [];
    this.trail = [];
  }

  private scene(mood: Mood, act: ActId = this.game.arena.id): Scene {
    const ink = mood === "dawn" ? null : inkFor(this.game.storm, this.game.day);
    const key = `${act}/${mood}/${ink}`;
    let s = this.scenes.get(key);
    if (!s) this.scenes.set(key, (s = buildScene(ARENAS[act], mood, ink)));
    return s;
  }

  draw(dt: number): void {
    const g = this.game;
    const c = this.low;
    this.keepPace();
    this.time += dt;
    this.story.leansBelow = this.tall;
    this.story.clockX = this.hudRight - (this.phone ? this.hudWide : this.numberWide + measure(this.stormName, HUD_NAME_SIZE));
    this.story.heartsEndX = this.heartsEndX;
    this.wipe = Math.max(0, this.wipe - dt * 2.2);
    if (g.mode !== "title") {
      this.posterUp = false;
      this.opening = 0;
    }
    if (this.opening > 0) {
      this.opening += dt / 1.05;
      if (this.opening >= 0.45) this.posterUp = false;
      if (this.opening >= 1) this.opening = 0;
    }
    if (this.posterUp) {
      // The very first frame has to be seen first.
      const next = this.poster.age > 0 && this.unpainted.shift();
      if (next) this.scene(...next);
      c.setTransform(1, 0, 0, 1, 0, 0);
      this.poster.notchLeft = this.inset.left;
      this.poster.again = this.records.feats.includes("finish");
      this.poster.draw(c, this.viewW, this.viewH, this.inset.top, dt, this.flashK, this.opening > 0 ? "" : this.prompts.begin, g.target ? `A friend dares you to beat ${clock(g.target)}` : "");
      this.openCanopy(c);
      this.present();
      return;
    }
    const { story } = this;
    const look = this.look;
    // Painted during the hit stop of the last blow, so it is ready long before the umbrella opens on it.
    if (look) this.morning.prepare(this.viewW, this.viewH, this.inset.top, look);
    if (look && story.pictureUp) {
      this.lastPicture(c, look);
      return;
    }
    const k = g.between;
    const camX = this.within(Math.round(g.camPx + (g.camX - g.camPx) * k + story.pan));
    const [qx, qy] = this.fx.offset;
    const { dawn } = story;
    const scene = this.scene(g.arena.id);
    const p = scene.palette;

    // The fight's part of the sky is painted from its own top.
    c.setTransform(1, 0, 0, 1, 0, this.sky);
    if (dawn < 1) this.backdrop(c, scene, camX, true);
    if (dawn > 0) {
      c.globalAlpha = dawn;
      this.backdrop(c, this.scene("dawn"), camX, false);
      c.globalAlpha = 1;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    const slant = RAIN_SLANT.still + (RAIN_SLANT.gust * g.windPush) / T.windPxS;
    const wet = (g.storm === "typhoon" ? 2 : g.bigWave ? 1.35 : 1) * story.rain;
    this.rain(c, camX, p.rain, 0.55 * wet, 0, slant);

    c.setTransform(1, 0, 0, 1, Math.round(-camX + qx), Math.round(-this.camY + qy));
    drawStrip(c, scene.stage, 0, 0);
    if (dawn > 0) {
      c.globalAlpha = dawn;
      drawStrip(c, this.scene("dawn").stage, 0, 0);
      c.globalAlpha = 1;
    }
    this.fx.drawPuddles(c, p.edge);
    drawDraft(c, g.arena, this.time, g.player.draftS / T.draftRideS);
    drawRod(c, g.arena, story.rodS, this.time, g.mode === "choose" ? ROD_BEHIND_LANTERNS : 1);
    drawProps(c, g.arena, p, this.time, (1 + (GUST_SWAY * Math.abs(g.windPush)) / T.windPxS) * (1 - dawn * 0.7), g.windPush, g.player.x, g.player.vx);
    this.ledges(c, dawn > 0.5 ? this.scene("dawn").palette : p);
    this.heldOver(c, p);
    drawBehind(c, story, p, this.time);
    this.floodLight(c);
    this.landings(c);
    this.choices(c, dt);
    this.arrivals(c);
    for (const b of g.bolts) drawBolt(c, b.x, b.y, clamp(b.ageS / b.warnS, 0, 1), b.ageS < b.warnS ? -1 : (b.ageS - b.warnS) / BOLT_LIVE_S, this.time);
    // The rules keep a beaten enemy until the hit stop ends. The effects draw it then, and it threatens nobody.
    const living = g.enemies.filter((e) => e.hp > 0);
    for (const e of living) if (e.kind === "swift" && e.state === "windup") this.diveLine(c, e);
    for (const e of living) this.enemy(c, e, k);
    for (const e of living)
      if (e.move === "steam" && (e.state === "windup" || e.state === "strike")) this.steam(c, e.x, e.y - STEAM_FROM_PX, e.age / e.span, e.state === "strike");
    drawHanging(c, story, this.time);
    this.ripples(c);
    this.droplets(c, k);
    // In front of the water that spills from it, which shows once the body has left.
    for (const b of this.fx.felled) drawFelled(c, b, this.time, this.flashes && b.age <= 0 ? "#ffffff" : null, g.on.squash);
    if (g.mode === "dead") {
      this.shots(c, k, g.shots);
      this.spotlight(c, k);
      this.beaten(c);
    } else {
      if (story.end && g.freezeS <= 0) drawEnd(c, story.end, p, this.time, g.on.particles);
      // Hail that waits for the umbrella strikes the cat from behind: it would hide the face.
      this.shots(c, k, g.shots.filter((s) => s.waits));
      this.cat(c, dt, k);
      this.shots(c, k, g.shots.filter((s) => !s.waits));
    }
    this.fx.draw(c);
    this.windStreaks(c);

    c.setTransform(1, 0, 0, 1, 0, 0);
    this.reflect(c, camX, qx, qy, 1 - dawn * 0.5);
    this.rain(c, camX, p.rainFront, 0.4 * wet, 1, slant);
    this.splashes(c, camX, p.edge, wet);
    if (this.wipe > 0) this.curtain(c);
    if (g.mode !== "title") this.hud(c, dt);
    const key = story.end?.key;
    // Named after nothing: the drum says what it is for.
    if (key) this.lastKey(c, key.x - camX, key.y - this.camY, key.drumY - this.camY);
    this.banners(c, camX, dt);
    this.openCanopy(c);
    const cat = story.cat ?? g.player;
    this.iris(c, story.wipe, cat.x - camX, cat.y - this.camY - HELD_UMBRELLA.upPx, HELD_UMBRELLA.r);
    this.present();
  }

  /** What the last picture takes from the run that has just been finished. */
  private get look(): MorningLook | null {
    const { mode, finished, charms } = this.game;
    if (mode !== "win" || !finished) return null;
    return { charms: [...charms], coat: COATS[rankOf(finished)], torn: finished.storm === "typhoon", drying: this.records.feats.length };
  }

  /** After the storm has gone home: the cat asleep in its umbrella, and later how the run went. */
  private lastPicture(c: Ctx, look: MorningLook): void {
    const { story } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.morning.draw(c, this.viewW, this.viewH, this.inset.top, look, story.pictureS);
    if (story.cardS > 3) this.ending(c, clamp((story.cardS - 3) * 2, 0, 1));
    this.captions(c);
    // Past the half where it grows, so it does not matter where from.
    this.iris(c, story.wipe, 0, 0, 0);
    this.present();
  }

  /** The way from the opening picture to the practice roof, through the umbrella in it. */
  private openCanopy(c: Ctx): void {
    this.iris(c, this.opening, ...this.poster.hub(this.viewW, this.viewH, this.inset.top), POSTER_CANOPY_PX);
  }

  /** The cat's umbrella swings up to fill the view, then opens from the middle. (x, y) and r are where it starts, k is how far it is. */
  private iris(c: Ctx, k: number, x: number, y: number, r: number): void {
    if (k <= 0) return;
    const far = Math.hypot(this.viewW, this.viewH) / 2 + 12;
    if (k < 0.45) {
      const q = (k / 0.45) ** 2.2;
      canopy(c, x + (this.viewW / 2 - x) * q, y + (this.viewH / 2 - y) * q, r + (far * 1.45 - r) * q, wipeTurn(k), true, wipePlain(k));
      words.length = 0;
      return;
    }
    const q = 1 - (1 - (k - 0.45) / 0.55) ** 2.6;
    const o = this.copy;
    o.globalCompositeOperation = "source-over";
    canopy(o, this.viewW / 2, this.viewH / 2, far * 1.45, wipeTurn(k), true, wipePlain(k));
    o.globalCompositeOperation = "destination-out";
    disc(o, this.viewW / 2, this.viewH / 2, far * q, "#000000");
    o.globalCompositeOperation = "source-over";
    c.drawImage(o.canvas, 0, 0);
    const hole = new Path2D();
    hole.arc(this.viewW / 2, this.viewH / 2, far * q, 0, Math.PI * 2);
    // What is still unrolling shows no more than that.
    for (const w of words) w.clip ??= hole;
  }

  private present(): void {
    const c = this.low;
    const o = this.out;
    o.imageSmoothingEnabled = false;
    o.globalAlpha = 1;
    o.drawImage(c.canvas, 0, 0, this.viewW * this.m, this.viewH * this.m);
    flushWords(o, this.m);
  }

  // ---------------------------------------------------------------- World

  private enemy(c: Ctx, e: Enemy, k: number): void {
    const g = this.game;
    const x = e.px + (e.x - e.px) * k;
    const y = e.py + (e.y - e.py) * k;
    const forming = e.state === "arriving" && !BIG[e.kind];
    const struck = g.on.flash && (e.flashS > 0 || (g.freezeS > 0 && e.sinceHitS < 0.02));
    if (BIG[e.kind]) {
      // Decided as each flash begins, and kept to its end.
      if (!struck) this.bigLit = null;
      else this.bigLit ??= !this.flashes || this.time - this.bigWhiteAt < BIG_FLASH_GAP_S ? "edge" : "all";
      if (this.bigLit === "all") this.bigWhiteAt = this.time;
    }
    const edged = struck && this.bigLit === "edge" && BIG[e.kind] !== undefined;
    drawEnemy(c, e, {
      x: e.kind === "kettle" && e.state === "arriving" ? this.story.kettleX(x, y) : x,
      y,
      t: g.stillAirS > 0 ? 0 : g.timeS,
      solid: struck && this.flashes && !edged ? "#ffffff" : null,
      dented: edged,
      squash: g.on.squash,
      gazeX: e.kind === "boss" ? this.story.bed?.x : undefined,
      tremor: this.story.tremor,
      alpha: forming ? clamp((y - CAM_Y - (e.highS > 0 ? HIGH_FORMS_AT_PX : FORMS_AT_PX)) / FORMS_OVER_PX, 0, 1) : 1,
    });
    if (!e.shell || e.state === "arriving") return;
    const big = e.kind === "boss";
    const open = crownOpen(e);
    drawShell(c, e.x, enemyMiddle(e) + (big ? -4 : 0), big ? 56 : 21, big ? 40 : 18, this.time, big ? Infinity : e.sinceHitS, open);
    const bob = Math.sin(this.time * 9) * 2;
    if (open) for (let i = 0; i < 2; i++) for (const d of [-1, 1]) line(c, e.x + d * 8, e.y - 64 + i * 7 + bob, e.x, e.y - 58 + i * 7 + bob, "#ffffff", 2);
  }

  private shots(c: Ctx, k: number, shots: Game["shots"]): void {
    for (const s of shots) drawShot(c, s, s.px + (s.x - s.px) * k, s.py + (s.y - s.py) * k, this.time);
  }

  /** stormy: the storm's fishing line hangs behind the clouds, until the storm leans out in front of them with it. It fishes behind the town, but in front of the ships in the bay, or their masts would hide what it finds. */
  private backdrop(c: Ctx, s: Scene, camX: number, stormy: boolean): void {
    c.drawImage(s.sky, -skyShift(camX, this.viewW), 0);
    // Counted from as far to the left as the camera can go, so that the town has no end in view.
    const gone = camX + this.game.pastPx;
    const { line: fishing, resting, seeker } = this.story;
    const bay = this.game.arena.id === "mast";
    const storm = (): void => {
      drawFarHanging(c, this.story, camX, s.palette, this.time);
      if (seeker) drawSeeker(c, seeker, fishing, s.palette, this.time);
      else if (fishing) drawKept(c, fishing, s.palette, this.time);
    };
    if (stormy && resting) drawLine(c, resting, s.palette);
    const drift = Math.round((this.time * 5 + gone * 0.1) % CLOUD_W);
    c.drawImage(s.clouds, -drift, 0);
    c.drawImage(s.clouds, CLOUD_W - drift, 0);
    if (this.sky > 0) for (const x of [-drift, CLOUD_W - drift]) c.drawImage(s.above, x, -MORE_SKY_PX);
    // The town goes on below the fight's part of the picture, between and beside the houses.
    if (this.viewH > this.foot) box(c, 0, VIEW_H, this.viewW, this.viewH - this.foot, mix(s.palette.near, INK, 0.5));
    drawStrip(c, s.far, -Math.round(gone * FAR_PACE), 0);
    if (stormy && !bay) storm();
    // Out in the bay the big waves heave.
    const heave = bay ? Math.round(Math.sin(this.time * 0.9) * 3 + 3) : 0;
    drawStrip(c, s.mid, -Math.round(gone * MID_PACE), heave);
    drawStrip(c, s.near, -Math.round(gone * NEAR_PACE), 0);
    if (bay) drawFlags(c, Math.round(gone * NEAR_PACE), this.game.windPush, this.time);
    if (stormy && bay) storm();
    if (this.fx.flash > 0) {
      // Lightning lights the sky, never the whole screen.
      c.globalAlpha *= this.fx.flash * 0.3 * this.flashK;
      box(c, 0, -this.sky, this.viewW, this.viewH, "#ffffff");
      c.globalAlpha = 1;
    }
  }

  /** What the storm holds out towards us, where the washing would hide it. */
  private heldOver(c: Ctx, p: Scene["palette"]): void {
    const { heldOver: over, seeker, line: fishing } = this.story;
    if (!over || !seeker) return;
    c.save();
    c.beginPath();
    c.rect(over.x, over.y, over.w, over.h);
    c.clip();
    c.setTransform(1, 0, 0, 1, 0, this.sky);
    drawSeeker(c, seeker, fishing, p, this.time);
    c.restore();
  }

  /** Thin slanted strokes, dark behind the cast and pale in front of it. */
  private rain(c: Ctx, camX: number, col: string, amount: number, layer: number, slant: number): void {
    const n = Math.round((layer ? 70 : 150) * amount * this.rainK * (this.viewW / 480) * (this.viewH / VIEW_H));
    const speed = layer ? 620 : 430;
    c.fillStyle = col;
    c.globalAlpha = layer ? 0.5 : 0.55;
    const span = this.viewW + 90;
    for (let i = 0; i < n; i++) {
      const seed = i + layer * 1000;
      const len = (layer ? 20 : 13) + Math.floor(noise(seed) * 16);
      const y = ((noise(seed * 3) * (this.viewH + 130) + this.time * speed * (0.85 + noise(seed * 7) * 0.3)) % (this.viewH + 70)) - 40;
      let x = noise(seed * 5) * span - camX * (layer ? 1.15 : 0.7) + y * slant;
      x = (((x % span) + span) % span) - 20;
      for (let j = 0; j < len; j += 5) c.fillRect(Math.round(x + j * slant), Math.round(y + j), 1, Math.min(5, len - j));
    }
    c.globalAlpha = 1;
  }

  /** Small crowns where drops meet the tiles. */
  private splashes(c: Ctx, camX: number, col: string, amount: number): void {
    const beat = this.time * 9;
    for (const b of this.game.arena.roofs)
      for (let i = 0; i < (b.w / 26) * amount; i++) {
        const turn = Math.floor(beat + i * 0.37);
        const age = (beat + i * 0.37) % 1;
        const x = b.x + noise(turn * 7 + i * 31) * b.w - camX;
        const y = b.y - this.camY;
        if (age < 0.5) box(c, x, y - 2, 1, 2, col);
        else {
          box(c, x - 2, y - 2, 1, 1, col);
          box(c, x + 2, y - 2, 1, 1, col);
        }
      }
  }

  /** The wet tiles mirror whatever stands on them. */
  private reflect(c: Ctx, camX: number, qx: number, qy: number, amount: number): void {
    const m = this.mirror;
    const spans = this.game.arena.roofs.map((b, i) => {
      const left = Math.round(b.x - camX + qx);
      const l = Math.max(0, left);
      return { l, w: Math.min(this.viewW, left + b.w) - l, top: Math.round(b.y - this.camY + qy), at: 1 + i * (MIRROR_PX + 1) };
    }).filter(({ w }) => w > 0);
    // Upside down, and squeezed to half height, as if seen from a low angle: every other row, taken through its middle.
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.clearRect(0, 0, m.canvas.width, m.canvas.height);
    for (const { l, w, top, at } of spans) {
      m.setTransform(1, 0, 0, -1, 0, at + MIRROR_PX);
      m.drawImage(c.canvas, l, top - MIRROR_PX * 2 - 0.5, w, MIRROR_PX * 2, l, 0, w, MIRROR_PX);
    }
    c.globalAlpha = 0.3 * amount;
    // Neighbouring rows that waver alike go together.
    for (let j = 0, rows = 1; j < MIRROR_PX; j += rows) {
      const shift = this.waver(j);
      for (rows = 1; j + rows < MIRROR_PX && this.waver(j + rows) === shift; rows++);
      for (const { l, w, top, at } of spans) c.drawImage(m.canvas, l, at + j, w, rows, l + shift, top + j + 2, w, rows);
    }
    c.globalAlpha = 1;
  }

  /** How far to the side that row of the mirror picture lies now. */
  private waver(row: number): number {
    return Math.round(Math.sin(this.time * 5 + (row + 1) * 0.9) * (0.4 + (row + 1) * 0.09));
  }

  private arrivals(c: Ctx): void {
    for (const a of this.game.arrivals) {
      const k = 1 - a.inS / T.spawnWarningS;
      if (a.kind === "boss") continue;
      if (SHAPES[a.kind].flies) {
        const r = 18 * (1 - k) + 5;
        for (let i = 0; i < 8; i++) {
          const t = this.time * 5 + (i / 8) * Math.PI * 2;
          disc(c, a.x + Math.cos(t) * r, a.y + Math.sin(t) * r * 0.6, 1.5 + k * 2, PAPER);
        }
      } else {
        const w = 5 + k * 12;
        box(c, a.x - w, a.y - 1, w * 2, 2, PAPER);
        box(c, a.x - w * 0.6, a.y - 4, 2, 2, PAPER);
        box(c, a.x + w * 0.6, a.y - 4, 2, 2, PAPER);
      }
    }
  }

  /** Shock waves drawn as curling crests with claws of foam. */
  private ripples(c: Ctx): void {
    for (const r of this.game.ripples) {
      const t = RIPPLE_TALL + Math.sin(this.time * 20) * 1.5;
      const d = r.dir;
      const at = (dx: number, dy: number): Pt => [r.x + dx * d, r.y + dy];
      poly(c, [at(-20, 1), at(-9, -t * 0.7), at(1, -t - 3), at(9, -t), at(13, -t * 0.55), at(7, -t * 0.7), at(5, 1)], INK);
      poly(c, [at(-17, 0), at(-8, -t * 0.65), at(1, -t - 1), at(7, -t + 1), at(4, -t * 0.55), at(4, 0)], "#3f7fa8");
      poly(c, [at(-6, -t * 0.7), at(1, -t - 1), at(9, -t + 1), at(12, -t * 0.6), at(6, -t * 0.75)], DANGER);
      for (let i = 0; i < 3; i++) {
        const [x, y] = at(6 + i * 3, -t * 0.62 + i * 2);
        box(c, x, y, 2, 2, DANGER);
      }
    }
  }

  private droplets(c: Ctx, k: number): void {
    for (const d of this.game.droplets) {
      if (d.ageS > 7 && Math.floor(d.ageS * 10) % 2) continue;
      const x = d.px + (d.x - d.px) * k;
      const y = d.py + (d.y - d.py) * k;
      poly(c, [[x - 3, y], [x, y - 7], [x + 3, y]], INK);
      disc(c, x, y + 0.5, 4, INK);
      poly(c, [[x - 2, y], [x, y - 5], [x + 2, y]], WATER);
      disc(c, x, y + 0.5, 3, WATER);
      box(c, x - 1, y - 1, 1, 2, "#ffffff");
    }
  }

  private ledges(c: Ctx, p: Scene["palette"]): void {
    const g = this.game;
    for (const l of g.arena.ledges) {
      const held = g.planks.find((k) => k.ledge === l)?.heldS ?? 0;
      paintLedge(c, l, g.arena, p, this.sag(l) + (held > 0 ? Math.round(Math.sin(this.time * 60) * (0.5 + held)) : 0));
    }
    for (const { ledge: l, goneS } of g.planks) {
      if (goneS <= 0) continue;
      // The board drops away, then a pale outline shows where it will return.
      const fell = T.plankGoneS - goneS;
      if (fell < 0.5) paintLedge(c, l, g.arena, p, fell ** 2 * 420);
      else if (goneS < 0.9 && Math.floor(goneS * 12) % 2) for (let x = 0; x < l.w; x += 6) box(c, l.x + x, l.y, 3, 1, PAPER);
    }
  }

  /** How far a ledge gives under the cat, in px. */
  private sag(l: Ledge): number {
    const sprung = this.fx.sprung;
    return clothSag(l, this.game.player.x, this.underfoot() === l, sprung?.ledge === l ? sprung.age : Infinity);
  }

  private underfoot(): Ledge | undefined {
    const p = this.game.player;
    return p.grounded ? ledgeAt(this.game.arena, p.x, p.y) : undefined;
  }

  /** The roofs before and during a flood of lightning. */
  private floodLight(c: Ctx): void {
    const f = this.game.flood;
    if (!f) return;
    const live = f.ageS >= f.warnS;
    const k = clamp(f.ageS / f.warnS, 0, 1);
    for (const b of this.game.arena.roofs) {
      if (!live) {
        // Fills from both ends and meets in the middle as time runs out.
        const w = (b.w / 2) * k;
        const on = Math.floor(this.time * (4 + k * 10)) % 2 ? 3 : 2;
        box(c, b.x, b.y - on, w, on + 1, DANGER);
        box(c, b.x + b.w - w, b.y - on, w, on + 1, DANGER);
        continue;
      }
      box(c, b.x, b.y - 3, b.w, 5, DANGER);
      box(c, b.x, b.y - 1, b.w, 2, "#fff6d8");
      for (let x = b.x + 4; x < b.x + b.w; x += 13) {
        const h = 5 + noise(Math.floor(this.time * 24) + x) * 11;
        line(c, x, b.y - 2, x + 4, b.y - h * 0.6, DANGER, 2);
        line(c, x + 4, b.y - h * 0.6, x + 1, b.y - h, "#fff6d8");
      }
    }
  }

  /** Where something heavy is about to come down. */
  private landings(c: Ctx): void {
    for (const e of this.game.enemies) {
      if (e.hp <= 0) continue;
      if (e.kind === "kasa" && e.state === "strike") this.kasaShadow(c, e);
      if (e.move === "charge" && (e.state === "windup" || e.state === "strike")) this.chargeStrip(c, e);
      const leap = e.move === "leap" && (e.state === "windup" || (e.state === "strike" && !e.grounded));
      const slam = e.move === "slam" && (e.state === "windup" || e.state === "strike");
      if (!leap && !slam) continue;
      const x = leap ? e.aimX : e.x;
      const half = leap ? 27 : 34;
      const y = (slam ? slamFloor(this.game.arena, e, WORLD_H) : null) ?? this.game.floorAt(x);
      const locked = e.state === "strike" || e.age > e.span * (leap ? T.kettleLeapLocksAt : T.slamLocksAt);
      // Only the tiles it will meet, not the air past the end of a raised roof.
      for (const b of this.game.arena.roofs) {
        const left = Math.max(x - half, b.x);
        const right = Math.min(x + half, b.x + b.w);
        if (b.y === y && right > left) box(c, left, y - 2, right - left, 3, DANGER);
      }
      for (let i = 0; i < 3; i++) {
        const dy = locked ? i * 7 : ((this.time * 40 + i * 7) % 21) - 2;
        for (const d of [-1, 1]) line(c, x + d * 9, y - 28 + dy, x, y - 22 + dy, DANGER, 2);
      }
    }
  }

  /** The roof or ledge a falling umbrella will come down on. Nothing over an alley. */
  private kasaShadow(c: Ctx, e: Enemy): void {
    const y = floorBetween(this.game.arena, e.x, SHAPES.kasa.halfW * 0.5, e.y, WORLD_H, true);
    if (y === null) return;
    box(c, e.x - KASA_SHADOW_PX, y - 1, KASA_SHADOW_PX * 2, 3, DANGER);
    box(c, e.x - KASA_SHADOW_PX + 4, y - 2, KASA_SHADOW_PX * 2 - 8, 1, DANGER);
  }

  /** The stretch of roof the Kettle is about to run over, up to where its front will stop. */
  private chargeStrip(c: Ctx, e: Enemy): void {
    const reach = chargeLeft(this.game.arena, e) + KETTLE_FRONT_PX;
    box(c, e.face > 0 ? e.x : e.x - reach, e.y - 2, reach, 3, DANGER);
    const end = e.x + e.face * reach;
    box(c, end - 1, e.y - 10, 3, 11, DANGER);
    // Arrows run along it the way the charge will go.
    for (let d = 34 + ((this.time * 90) % 24); d < reach - 6; d += 24)
      for (const up of [-1, 1]) line(c, e.x + e.face * (d - 5), e.y - 9 + up * 4, e.x + e.face * d, e.y - 9, DANGER, 2);
  }

  /** The jet above the Kettle's lid and the warning before it, both exactly as wide as the harm. */
  private steam(c: Ctx, x: number, y: number, warn: number, live: boolean): void {
    const half = T.steamHalfWidthPx;
    if (live) {
      const puffs = Array.from({ length: 46 }, (_, i) => {
        const k = (this.time * 2.6 + noise(i)) % 1;
        const r = 6 + k * 6;
        const across = noise(i * 3) * 2 - 1;
        return { px: x + across * (half - r), py: y + 10 - k * (T.steamTallPx + 10 - r), r, across };
      });
      // One ink edge round the whole billow, then its shade, then its light.
      for (const q of puffs) disc(c, q.px, q.py, q.r + 1, INK);
      for (const q of puffs) disc(c, q.px, q.py, q.r, Math.abs(q.across) > 0.75 ? DANGER : STEAM_SHADE);
      for (const q of puffs) disc(c, q.px - q.r * 0.2, q.py - q.r * 0.3, q.r * 0.66, "#ffffff");
    }
    const tall = live ? T.steamTallPx : T.steamTallPx * warn;
    for (let j = 0; j < tall; j += 8) for (const d of [-half, half - 2]) box(c, x + d, y - j - 4, 2, live ? 8 : 4, DANGER);
  }

  /** Flies the dive ahead of the swallow and dots its whole way: down the aim, then along the tiles until it is over. */
  private diveLine(c: Ctx, e: Enemy): void {
    const locked = e.age > e.span * T.swiftLocksAt;
    const gap = locked ? 5 : 9;
    const size = locked ? 3 : 2;
    let flown = 0;
    let next = 16 + ((this.time * 60) % gap);
    let [x, y] = [e.x, e.y];
    for (const [toX, toY] of divePath(this.game, e)) {
      const step = Math.hypot(toX - x, toY - y);
      for (; next <= flown + step; next += gap) {
        const k = (next - flown) / step;
        box(c, x + (toX - x) * k - 1, y + (toY - y) * k - 1, size, size, DANGER);
      }
      flown += step;
      [x, y] = [toX, toY];
    }
  }

  /** Long pale strokes: thin while the wind gathers, thick once it pushes. */
  private windStreaks(c: Ctx): void {
    const w = this.game.wind;
    if (!w) return;
    const blow = Math.abs(this.game.windPush) / T.windPxS;
    const n = 12 + Math.round(blow * 22);
    const speed = w.dir * (260 + blow * 420);
    c.globalAlpha = 0.45 + blow * 0.25;
    for (let i = 0; i < n; i++) {
      const len = 22 + noise(i) * 40 + blow * 30;
      const span = this.viewW + 160;
      const x = this.game.camX - 80 + ((((noise(i * 3) * span + this.time * speed) % span) + span) % span);
      const y = CAM_Y + 40 + noise(i * 7) * 165 + Math.sin(this.time * 3 + i) * 3;
      box(c, x, y, len, blow > 0.5 && i % 3 === 0 ? 2 : 1, PAPER);
      if (i % 4 === 0) box(c, x + (w.dir > 0 ? len : -3), y - 2, 3, 2, PAPER);
    }
    c.globalAlpha = 1;
  }

  /** How far the big sign has made way for the cat, in px. */
  private signLift = 0;

  private choices(c: Ctx, dt: number): void {
    const g = this.game;
    const near = nearestChoice(g);
    /** Where the sign before this one ends. The lanterns hang from left to right. */
    let signEnd = -Infinity;
    /** Goes over the cords of the lanterns beside it. Returns its upper edge. */
    let large = (): number | null => null;
    /** The other lanterns that are down by now, where only the closest has its whole sign. */
    const others: Choice[] = [];
    for (const [i, ch] of g.choices.entries()) {
      const drop = 1 - (1 - clamp(g.modeS * 2 - i * 0.16, 0, 1)) ** 3;
      const sway = Math.sin(this.time * 2 + i * 1.7) * 3;
      const x = ch.x + sway;
      const y = ch.y - (1 - drop) * 170;
      line(c, ch.x, this.camY, x, y - 14, INK);
      const lit = ch === near && Math.abs(ch.x - g.player.x) < 70;
      const ring = ch.also ? 32 : 21;
      if (lit) for (let r = 0; r < 14; r++) box(c, x + Math.cos(this.time + r * 0.45) * ring, y + Math.sin(this.time + r * 0.45) * 21, 1, 1, PAPER);
      // A bargain is two lanterns on one string, a charm in each.
      const hung = ch.also ? ([[ch.id, -11], [ch.also, 11]] as const) : ([[ch.id, 0]] as const);
      actor(c, x, y + 20, (s) => {
        if (ch.also) line(s, CX - 11, CY - 35, CX + 11, CY - 35, INK, 2);
        for (const [id, dx] of hung) {
          lantern(s, CX + dx, CY - 20, id === "continue" ? PAPER : RED, 1.5);
          charmIcon(s, id, CX + dx, CY - 20, id === "continue" ? RED : PAPER);
          line(s, CX + dx, CY - 5, CX + dx, CY + 1, RED_LO, 2);
        }
      });
      if (drop < 0.9) continue;
      const sy = ch.y - this.camY - SIGN.upPx;
      // On the title roof only the closest lantern explains itself.
      const focus = near && Math.abs(near.x - g.player.x) < 60;
      if (g.mode === "title" && focus && ch !== near) continue;
      // Nor is there room for three signs upright: the closest one is written large, and the others only say what they are called.
      const upright = this.viewW < SHAPE.narrowest;
      if (upright && g.mode === "choose" && ch !== near) {
        others.push(ch);
        continue;
      }
      if (upright && (focus || g.mode === "choose")) {
        large = (): number => this.bigSign(c, ch, sy, dt);
        continue;
      }
      const type = this.type(SIGN.size);
      const linePx = this.lineOf(SIGN.size, SIGN.linePx);
      const lines = g.mode === "title" && !focus ? [] : signLines(ch, type, SIGN.widePx);
      const tall = lines.reduce((sum, l) => sum + lineTall(l, linePx), 0);
      const top = sy - (tall - SIGN.linePx) / 2 - Math.max(0, tall - SIGN.middlePx) / 2 + (tall ? 0 : 6);
      const size = g.mode === "title" && !focus ? this.type(10) : 13;
      const w = Math.max(measure(ch.title, size), ...lines.map((l) => measure(l.text, type) + (l.icon ? SIGN_ICON.roomPx : 0))) + 16;
      // A wide one moves over for the one before it.
      const signX = Math.max(ch.x, signEnd + SIGN.gapPx + w / 2);
      const sx = signX - Math.round(g.camX);
      // Half a word says nothing.
      if (upright && (sx < w / 2 || sx > this.viewW - w / 2)) continue;
      signEnd = signX + w / 2;
      this.paper(c, signX - w / 2, top + this.camY - 10, w, (tall ? 25 : 20) + tall);
      write(ch.title, sx, top - 1, size, INK);
      let foot = top + 7;
      for (const l of lines) {
        const mid = foot + lineTall(l, linePx) / 2;
        foot += lineTall(l, linePx);
        if (!l.icon) {
          write(l.text, sx, mid, type, l.ink);
          continue;
        }
        const left = Math.round(signX - w / 2) + 7;
        charmBadge(c, l.icon, left + BADGE_PX / 2, Math.round(mid + this.camY));
        write(l.text, left + SIGN_ICON.roomPx - g.camX, mid, type, l.ink, { align: "left" });
      }
    }
    const bigTop = large();
    if (bigTop !== null) this.charmNames(c, others, bigTop);
  }

  /** The names of the charms that the big sign does not tell of. */
  private charmNames(c: Ctx, others: readonly Choice[], bigTop: number): void {
    const size = this.type(NAME_SIGN.size);
    const linePx = this.lineOf(NAME_SIGN.size, NAME_SIGN.linePx);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (const s of nameSigns(this.game, others, this.camY, bigTop, (name) => measure(name, size), linePx)) {
      this.paper(c, s.x, s.y, s.w, s.h);
      s.names.forEach((name, i) => write(name, s.x + s.w / 2, s.y + (s.h - s.names.length * linePx) / 2 + (i + 0.4) * linePx, size, INK));
      if (s.out) this.arrow(c, s.out, s.y + s.h / 2, PAPER);
    }
    c.restore();
  }

  /** The sign of the closest lantern in a narrow view, in larger type. It leans back into the view rather than run off it. Returns its upper edge. */
  private bigSign(c: Ctx, ch: Choice, sy: number, dt: number): number {
    const { title, size, linePx, widePx } = BIG_SIGN;
    const lines = signLines(ch, size, widePx);
    const w = Math.max(measure(ch.title, title), ...lines.map((l) => measure(l.text, size) + (l.icon ? SIGN_ICON.roomPx : 0))) + 20;
    const h = 26 + lines.length * linePx;
    const mid = Math.round(clamp(ch.x - this.game.camX, w / 2 + 4, this.viewW - w / 2 - 4));
    const { x, y: feet, grounded } = this.game.player;
    const [foot, catTop] = [sy + 18, feet - this.camY - SIGN_LIFT.catTallPx];
    // One that only jumps past does not set it going.
    const behind = grounded && Math.abs(x - this.game.camX - mid) < w / 2 + SIGN_LIFT.catHalfPx && catTop < foot && feet - this.camY > foot - h;
    this.signLift = approach(this.signLift, behind ? foot - catTop + SIGN_LIFT.gapPx : 0, SIGN_LIFT.pxS * dt);
    const top = foot - h - Math.round(this.signLift);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.paper(c, mid - w / 2, top, w, h);
    write(ch.title, mid, top + 13, title, INK);
    lines.forEach((l, i) => {
      const y = top + 26 + (i + 0.4) * linePx;
      const left = Math.round(mid - w / 2) + 10;
      if (l.icon) charmBadge(c, l.icon, left + BADGE_PX / 2, Math.round(y));
      write(l.text, l.icon ? left + SIGN_ICON.roomPx : mid, y, size, l.ink, { align: l.icon ? "left" : "center" });
    });
    c.restore();
    return top;
  }

  /** A slip of printing paper with an ink edge. */
  private paper(c: Ctx, x: number, y: number, w: number, h: number): void {
    box(c, x - 1, y - 1, w + 2, h + 2, INK);
    box(c, x, y, w, h, PAPER);
    box(c, x, y + h - 1, w, 1, "#cdbd98");
  }

  // ---------------------------------------------------------------- Cat

  private cat(c: Ctx, dt: number, k: number): void {
    const g = this.game;
    const p = g.player;
    // Asleep on its bed and after the last blow, the story moves it.
    const told = this.story.cat;
    const x = told?.x ?? p.px + (p.x - p.px) * k;
    const ledge = told && (told.x !== p.x || told.y !== p.y) ? undefined : this.underfoot();
    const y = (told?.y ?? p.py + (p.y - p.py) * k) + (ledge ? this.sag(ledge) : 0);
    const airborne = told?.airborne ?? !p.grounded;
    const moving = !told && Math.abs(p.vx) > 12;
    const live = g.freezeS > 0 ? 0 : dt;
    // A lunge or an open umbrella always shows, even straight after a hit.
    const acting = p.dashS > 0 || p.guarding || p.gliding || p.liftS > 0;
    const recoil = this.fx.wincing && !acting ? this.fx.thrown : 0;
    // The pose at contact is held through the hit stop. A block and a wince still snap into place.
    const posing = p.guarding || recoil ? dt : live;

    // Umbrella: pick a target, then chase it from wherever it is now.
    let angle: number;
    let open = 0;
    const f = told?.face ?? p.face;
    const ready = swoopReady(p);
    if (told) ({ angle, open } = told);
    else if (recoil) angle = recoil > 0 ? -Math.PI * 0.85 : -Math.PI * 0.15;
    else if (p.dashS > 0) angle = Math.atan2(p.dashY, p.dashX);
    else if (p.guarding) [angle, open] = [p.guardAngle, 1];
    else if (p.gliding || p.liftS > 0) [angle, open] = [-Math.PI / 2 - (p.vx / T.runSpeedPxS) * 0.25, 1];
    else if (ready) [angle, open] = [-Math.PI / 2, READY_OPEN];
    else if (!p.grounded) angle = f > 0 ? Math.PI * 0.8 : Math.PI * 0.2;
    else if (moving) angle = f > 0 ? Math.PI * 0.92 : Math.PI * 0.08;
    else [angle, open] = [-Math.PI / 2 + f * 0.12, 1];
    if (p.refusedS > 0) angle += Math.sin(p.refusedS * 70) * 0.35;
    const quick = p.dashS > 0 || p.guarding || recoil ? 60 : 20;
    let turn = (angle - this.angle) % (Math.PI * 2);
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    this.angle += turn * (1 - Math.exp(-quick * posing));
    this.open += (open - this.open) * (1 - Math.exp(-(quick + 4) * posing));

    this.stride += Math.abs(p.vx) * live * 0.13;
    const leanTo = clamp((p.vx / T.runSpeedPxS) * f * 2, -1.5, 3) + (p.dashS > 0 ? 2 : 0);
    this.lean += (leanTo - this.lean) * (1 - Math.exp(-14 * posing));

    // Tail: each point trails the one before it.
    const root: Pt = [x - 5 * f, y - 5];
    if (this.tail.length !== 6 || Math.hypot(this.tail[0]![0] - root[0], this.tail[0]![1] - root[1]) > 24)
      this.tail = Array.from({ length: 6 }, (_, i): Pt => [root[0] - f * i * 2, root[1] - i * 2]);
    if (g.on.tail && live <= 0) {
      // Held in the hit stop, the tail keeps its shape and stays joined to the body.
      const [dx, dy] = [root[0] - this.tail[0]![0], root[1] - this.tail[0]![1]];
      this.tail = this.tail.map(([tx, ty]): Pt => [tx + dx, ty + dy]);
    } else if (g.on.tail) {
      this.tail[0] = root;
      for (let i = 1; i < 6; i++) {
        const a = this.tail[i - 1]!;
        const b = this.tail[i]!;
        const curl = Math.sin(this.time * 2.4 - i * 0.7) * 0.7;
        const wantX = a[0] - f * (i < 4 ? 2.6 : 0.6) + curl;
        const wantY = a[1] - (i < 3 ? 0.8 : 3) + (airborne ? clamp(-p.vy * 0.008, -2, 2) : 0);
        const q = 1 - Math.exp(-26 * live);
        b[0] += (wantX - b[0]) * q;
        b[1] += (wantY - b[1]) * q;
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        if (d > 4) {
          b[0] = a[0] + ((b[0] - a[0]) / d) * 4;
          b[1] = a[1] + ((b[1] - a[1]) / d) * 4;
        }
      }
    } else this.tail = Array.from({ length: 6 }, (_, i): Pt => [root[0] - f * i * 2, root[1] - i * 1.6]);

    // The lunge leaves a brush stroke of umbrella red. A swoop's is twice as long.
    if (p.dashS > 0 && live > 0) this.trail.push({ x, y: y - 8, age: 0, life: p.swoop ? TRAIL_S.swoop : TRAIL_S.lunge, stroke: this.fx.lunges });
    for (const t of this.trail) t.age += live;
    this.trail = this.trail.filter((t) => t.age < t.life);
    if (g.on.particles)
      for (const [ink, thinner] of [[RED, 0], [RED_HI, TRAIL_EDGE_PX]] as const)
        for (let i = 1; i < this.trail.length; i++) {
          const a = this.trail[i - 1]!;
          const b = this.trail[i]!;
          if (a.stroke !== b.stroke) continue;
          const w = Math.round(TRAIL_PX * (1 - b.age / b.life)) - thinner;
          if (w > 0) line(c, a.x, a.y, b.x, b.y, ink, w);
        }

    const charged = !told && p.charge > 0 && blinksOn(p.chargeS, CHARGE_BLINK_S, CHARGE_BLINKS_PER_S);
    if (charged && g.on.particles) {
      // A loaded lunge glows white at the umbrella's tip.
      const reach = this.open > 0.5 ? 18 : 24;
      const tx = x + 5 * f + Math.cos(this.angle) * reach;
      const ty = y - 7 + Math.sin(this.angle) * reach;
      for (let i = 0; i < 6 * p.charge; i++) {
        const a = this.time * 9 + (i / (6 * p.charge)) * Math.PI * 2;
        const q = 5 + Math.sin(this.time * 14 + i) * 2;
        box(c, tx + Math.cos(a) * q, ty + Math.sin(a) * q, 2, 2, i % 2 ? "#ffffff" : RED_HI);
      }
    }
    // A lunge given back in the air was earned, and flashes. Landing gives it back quietly.
    this.earnedS = Math.max(0, this.earnedS - dt);
    if (p.earned > this.earned) this.earnedS = EARNED_FLASH_S;
    this.earned = p.earned;
    const spent = !p.grounded && p.dashS <= 0 && p.dashes === 0;
    this.snapS = Math.max(0, this.snapS - dt);
    if (ready && !this.swoopWas) this.snapS = SNAP_S;
    this.swoopWas = ready;

    // After the last blow nothing can hurt it any more.
    const blink = g.mode !== "win" && p.mercyS > 0 && g.on.mercy && p.liftS <= 0 && Math.floor(p.mercyS * 11) % 2 === 1;
    const sleepy = Math.sin(this.time * 0.9) > 0.985;
    const mood = told?.look ?? (g.mode === "win" || g.mode === "cleared" ? "glad" : "open");
    const pose: CatPose = {
      face: f,
      look: this.fx.wincing ? "hurt" : sleepy ? "shut" : mood,
      stride: this.stride,
      running: moving && p.grounded,
      airborne,
      lean: this.lean,
      angle: this.angle,
      open: this.open,
      tail: this.tail.map(([tx, ty]): Pt => [tx - x, ty - y]),
      breath: Math.sin(this.time * (told?.lying ? 1.6 : 3)) * 0.5 + 0.5,
      lying: told?.lying ?? null,
      recoil,
      umbrella: this.earnedS > 0 && this.flashes ? UMBRELLA.earned : spent ? UMBRELLA.spent : UMBRELLA.ready,
      snap: this.snapS > 0 ? SNAP_PX : 0,
      spin: g.charms.has("pinwheel") ? this.time * 14 : 0,
    };
    const lift = p.liftS > 0 ? 1 - p.liftS / LIFT_S : 1;
    drawCat(c, x, y, pose, {
      sx: this.fx.sx,
      sy: this.fx.sy,
      solid: this.flashes && g.freezeS > 0 && p.mercyS > T.mercyS - 0.05 ? "#ffffff" : null,
      alpha: blink ? 0.45 : lift < 0.1 ? 0 : 1,
    });
  }

  /** Everything but the cat and whatever is nearest the blow goes dim. */
  private spotlight(c: Ctx, k: number): void {
    const g = this.game;
    c.globalAlpha = DEATH_DIM;
    box(c, g.camX - 20, this.camY - 20, this.viewW + 40, this.viewH + 40, INK);
    c.globalAlpha = 1;
    if (g.cause === "fall") return;
    const from = this.fx.hitFromX;
    const near = g.enemies.filter((e) => e.hp > 0).sort((a, b) => Math.abs(a.x - from) - Math.abs(b.x - from))[0];
    if (near) this.enemy(c, near, k);
  }

  /** The cat that has lost its last heart: thrown back, then flat on the roof without its umbrella. */
  private beaten(c: Ctx): void {
    const g = this.game;
    const p = g.player;
    const away = this.fx.thrown;
    const held = g.freezeS > 0;
    const t = g.modeS;
    // The rules leave it where it was hit, so the drop to the roof below is drawn here.
    const floor = floorBetween(g.arena, p.x, CAT_HALF_W, p.y, WORLD_H, true) ?? WORLD_H + 60;
    const y = Math.min(Math.max(p.y, floor), p.y + (GRAVITY * t ** 2) / 2);
    const down = !held && y >= floor;
    this.tail = [];
    this.trail = [];
    this.open = 0;
    // Up out of the alley as well, after a fall.
    const top = Math.min(p.y, CAM_Y + VIEW_H - 10);
    this.takeUmbrella(c, away, top - 22, t);
    const pose: CatPose = {
      face: p.face,
      look: "hurt",
      stride: 0,
      running: false,
      airborne: true,
      lean: 0,
      angle: 0,
      open: 0,
      tail: Array.from({ length: 6 }, (_, i): Pt => [-away * (4 + i * 3), -5 - i * 1.5]),
      breath: 0,
      lying: down ? "beaten" : null,
      recoil: away,
      umbrella: null,
      snap: 0,
      spin: 0,
    };
    drawCat(c, p.x, y, pose, { sx: this.fx.sx, sy: this.fx.sy, solid: held && this.flashes ? "#ffffff" : null, alpha: 1 });
    if (held) return;
    for (let i = 0; i < DEATH_DRIPS; i++) {
      const q = (t * 2.2 + noise(i * 3)) % 1;
      const dx = ((i + 0.5) / DEATH_DRIPS - 0.5) * 30;
      box(c, p.x + dx, y - 9 + q * q * 8, 1, 3, WATER);
    }
  }

  /** The lost umbrella blows away, until the storm's hook comes down for it. That is not what it was looking for either. In the last fight the rope is gone, and so is the umbrella. */
  private takeUmbrella(c: Ctx, away: number, fromY: number, t: number): void {
    const g = this.game;
    const { seeker } = this.story;
    const free = seeker ? Math.min(t, TAKEN.s) : t;
    const hauled = t - free;
    const at = (s: number): Pt => [
      clamp(g.player.x + away * (10 + LOST_UMBRELLA_PX_S.x * s), g.camX + TAKEN.fromEdgePx, g.camX + this.viewW - TAKEN.fromEdgePx),
      fromY + LOST_UMBRELLA_PX_S.y * s + Math.sin(s * 9) * 3,
    ];
    const [from, to] = TAKEN.drainS;
    const drained = clamp((t - from) / (to - from), 0, 1);
    const angle = -Math.PI / 2 + away * (0.5 + free * 2.4 + hauled);
    if (!seeker) {
      drawLostUmbrella(c, ...at(free), angle, drained);
      return;
    }
    const [mouthX, mouthY] = [g.camX + seeker.x, CAM_Y + seeker.y + SEEKER.teeth];
    const [blownX, blownY] = at(free);
    const up = clamp(hauled / TAKEN.haulS, 0, 1) ** 2;
    const x = blownX + (mouthX - TAKEN_BY.dx - blownX) * up;
    const y = blownY + (mouthY + TAKEN.heldPx - blownY) * up;
    drawLostUmbrella(c, x, y, angle, drained);
    const [meetX, meetY] = hauled > 0 ? [x, y] : at(TAKEN.s);
    const down = (free / TAKEN.s) ** 2;
    frontHook(c, mouthX, mouthY, mouthX + (meetX + TAKEN_BY.dx - mouthX) * down, mouthY + DANGLES_PX + (meetY + TAKEN_BY.dy - mouthY - DANGLES_PX) * down, TAKEN_BY.slack);
  }

  // ---------------------------------------------------------------- Interface

  private hud(c: Ctx, dt: number): void {
    const g = this.game;
    const p = g.player;
    if (g.mode === "win") return;
    const { left, top } = this.inset;
    for (let i = 0; i < p.maxHearts; i++) {
      const lost = i >= p.hearts;
      const last = p.hearts === 1 && i === 0 && Math.sin(this.time * 9) > 0;
      drawFace(c, left + HEARTS.x + i * HEARTS.stepPx, top + 10 - (last ? 1 : 0), lost);
    }
    // Water shaken off the storm. A full flask mends a heart.
    const w = 60;
    box(c, left + 11, top + 26, w + 2, 6, INK);
    box(c, left + 12, top + 27, w, 4, "#1e3957");
    const full = p.droplets / g.flask;
    box(c, left + 12, top + 27, w * full, 4, full >= 1 && Math.sin(this.time * 6) > 0 ? "#ffffff" : WATER);

    // Whoever is out of view gets an arrow at the edge, yellow from the wind-up until the attack is over.
    const side = (at: number): -1 | 0 | 1 => (at < g.camX - 4 ? -1 : at > g.camX + this.viewW + 4 ? 1 : 0);
    for (const e of g.enemies) {
      const out = side(e.x);
      if (!out || e.hp <= 0) continue;
      const threat = touchDamage(e) !== null || (e.state === "windup" && e.move !== "call");
      this.edgeArrow(c, out, enemyMiddle(e), threat ? DANGER : PAPER);
    }
    // A phone shows less of the roofs, so there hail and shock waves on their way in are announced as well.
    if (this.phone)
      for (const s of [...g.shots.filter((q) => !q.mine), ...g.ripples]) {
        const out = side(s.x);
        if (out && ("dir" in s ? s.dir : s.vx) * out < 0) this.edgeArrow(c, out, s.y, DANGER);
      }

    const right = this.hudRight;
    // Weather a bargain brought. It is in force from the first wave on the new roof.
    const front = g.front && g.weather.includes(g.front) ? WEATHERS[g.front] : null;
    // On a phone, and wherever there is room, the clock can be read at arm's length.
    const large = this.tall || this.phone;
    const nameY = top + (large ? 34 : 28);
    const frontY = nameY + this.lineOf(HUD_NAME_SIZE, 11);
    if (g.big) {
      // A plate behind the clock, for when something large hangs over it.
      c.globalAlpha = 0.6;
      box(c, right - this.hudWide - 4, top + 7, this.hudWide + 10, (front ? frontY + 7 : nameY + 7) - top - 7, INK);
      c.globalAlpha = 1;
    }
    digits(c, clock(g.runS), right, top + 11, PAPER, { align: "right", size: large ? 2 : 1 });
    if (this.phone) write(`${this.stormName} ${this.waveNumber}`, right, nameY, this.type(HUD_NAME_SIZE), PAPER, { align: "right", edge: INK });
    else {
      digits(c, this.waveNumber, right, nameY - 4, PAPER, { align: "right" });
      write(this.stormName, right - this.numberWide, nameY, HUD_NAME_SIZE, PAPER, { align: "right", edge: INK });
    }
    if (front) write(front, right, frontY, this.type(HUD_NAME_SIZE), PAPER, { align: "right", edge: INK });
    if (g.combo > 2 && g.mode === "wave") {
      // The chain, with the time left to extend it.
      const y = g.big && this.tall ? top + UNDER_PLATE_PX : front ? frontY + 9 : nameY + 10;
      digits(c, String(g.combo), right, y, PAPER, { align: "right", size: 2 });
      const w2 = 34 * clamp(g.comboS / T.comboResetS, 0, 1);
      box(c, right - w2 - 1, y + 17, w2 + 2, 4, INK);
      box(c, right - w2, y + 18, w2, 2, RED_HI);
    }
    [...g.charms].forEach((id, i) => {
      const badge = kept(`badge/${id}`, BADGE_PX + 4, BADGE_PX + 4, (q) => charmBadge(q, id, BADGE_PX / 2 + 1.5, BADGE_PX / 2 + 1.5));
      c.drawImage(badge, left + CHARM_ROW.x + i * CHARM_ROW.stepPx - 7, top + 36);
    });

    const boss = g.big;
    if (boss && boss.state !== "arriving" && !this.bannerLow && !(this.tall && this.bannerFoot)) {
      const hp = clamp(boss.hp / boss.maxHp, 0, 1);
      if (hp < this.bossHp) this.bossHoldS = 0.4;
      this.bossHp = hp;
      this.bossHoldS -= dt;
      if (this.bossHoldS <= 0) this.bossShown = Math.max(hp, this.bossShown - dt * 0.6);
      const bw = 210;
      const x = (this.viewW - bw) / 2;
      const lost = g.mode === "dead";
      const y = this.tall ? this.inset.top + TALL_ROW_PX + (lost ? 44 : 14) : this.wordsFoot - (lost ? LOSS.barPx : 15);
      // One plate for the name and the bar, over the lit windows.
      if (lost) box(c, x - 1, y - 1, bw + 2, 7, INK);
      else {
        box(c, x - 6, y - 18, bw + 12, 28, INK);
        write(BIG[boss.kind] ?? "", this.viewW / 2, y - 9, 11, PAPER);
      }
      box(c, x, y, bw, 5, "#1e3957");
      box(c, x, y, bw * this.bossShown, 5, PAPER);
      box(c, x, y, bw * hp, 5, RED);
      for (const n of boss.kind === "boss" ? [1 / 3, 2 / 3] : [1 / 2]) box(c, x + bw * n, y - 1, 1, 7, INK);
    } else this.bossShown = this.bossHp = 1;
  }

  /** Points at something out of view on that side, at the height y in the world, or as near to it as the hearts and the thumbs allow. */
  private edgeArrow(c: Ctx, side: -1 | 1, y: number, col: string): void {
    this.arrow(c, side, Math.round(clamp(y - this.camY, this.sky + 60, this.foot - 40)), col);
  }

  /** An arrow at that edge of the view, with its middle at ay. */
  private arrow(c: Ctx, side: -1 | 1, ay: number, col: string): void {
    // Held upright, things are out of view more often, so there it is larger.
    const n = this.viewW < SHAPE.narrowest ? 1.6 : 1;
    const ax = side < 0 ? 5 * n : this.viewW - 1 - 5 * n;
    const tip = ax + side * 3 * n;
    const back = ax - side * 3 * n;
    poly(c, [[tip + side * 2, ay], [back - side * 2, ay - 5 * n - 3], [back - side * 2, ay + 5 * n + 3]], INK);
    poly(c, [[tip, ay], [back, ay - 5 * n], [back, ay + 5 * n]], col);
  }

  private banners(c: Ctx, camX: number, dt: number): void {
    const g = this.game;
    const mid = this.viewW / 2;
    // Upright not all the lanterns of the title fit in the view. The arrow is in the row of their signs.
    if (this.viewW < SHAPE.narrowest && g.mode === "title")
      for (const side of [-1, 1] as const) {
        const out = g.choices.find((ch) => (side < 0 ? ch.x < camX : ch.x > camX + this.viewW));
        if (out) this.edgeArrow(c, side, out.y - SIGN.upPx, PAPER);
      }
    for (const l of this.fx.labels) {
      const k = l.age / 0.8;
      const top = g.mode === "cleared" ? this.splitTop + LABELS_UNDER_SPLIT_Y + (this.phone ? 14 : 0) : Math.max(this.tall ? this.inset.top + TALL_ROW_PX : LABELS_FROM_Y, this.bannerFoot);
      const size = this.type(10);
      const half = Math.min(measure(l.text, size) / 2 + 3, mid);
      write(l.text, clamp(l.x - camX, half, this.viewW - half), Math.max(top, l.y - this.camY - (1 - (1 - k) ** 3) * 12), size, "#ffffff", { edge: INK, alpha: 1 - Math.max(0, k - 0.7) / 0.3 });
    }
    if (g.mode === "title" && this.opening <= 0) this.title(c, camX, dt);

    if (g.mode === "wave") {
      this.waveName(c, this.hint, this.banner.open(g.modeS, g.enemies.some((e) => e.state === "windup")));
    } else {
      this.bannerFoot = 0;
      this.bannerLow = false;
    }
    if (g.mode === "cleared" && g.splits.length > g.waveIndex) this.split(c, g.splits[g.waveIndex]!);
    else this.clearedWords.leave();
    // The umbrella is taught by the first hail to come close.
    const blocking = g.mode === "wave" && g.waveIndex === 1 && this.blockPrompt(c, camX);
    if (g.mode === "wave" && !blocking) this.lesson(c, camX, dt);
    // On a touch screen the drawn thumbs say it the first time, and from then on the lanterns speak for themselves.
    if (g.mode === "choose" && !(this.prompts.touch && this.records.thumbs.includes("aim"))) write("Lunge through one to keep it", mid, this.tall ? this.inset.top + TALL_ROW_PX + 6 : 24, 11, PAPER, { edge: INK });
    if (g.mode === "dead" && g.cause) {
      // Upright a thumb may lie on that wall, but the sky is free.
      const [cause, retry, size] = this.tall ? [this.inset.top + TALL_ROW_PX + 14, this.inset.top + TALL_ROW_PX + 32, 12] : [this.wordsFoot - LOSS.causePx - (this.phone ? 4 : 0), this.wordsFoot - LOSS.retryPx, this.type(9.5)];
      write(CAUSES[g.cause], mid, cause, 16, PAPER, { edge: INK });
      write("Back to the start of this wave", mid, retry, size, PAPER, { edge: INK });
    }
    if (this.holdK > 0) {
      const { fromPx, toPx, dots, dotPx, upPx } = HOLD_RING;
      const [x, y] = [g.player.x - camX, g.player.y - this.camY - upPx];
      const r = toPx + (fromPx - toPx) * this.holdK;
      for (const [s, col] of [[dotPx + 2, INK], [dotPx, PAPER]] as const) dotted(c, x, y, r, dots, s, col);
    }
    this.captions(c);
  }

  private captions(c: Ctx): void {
    // The umbrella on its way up hides all words, so a caption takes its plate with it.
    if (!this.showCaptions || !this.fx.caption || (this.story.wipe > 0 && !this.story.pictureUp)) return;
    const mid = this.viewW / 2;
    const text = `[${this.fx.caption.text}]`;
    const size = this.type(11);
    const w = measure(text, size) + 12;
    const y = this.bannerLow ? 8 : this.wordsFoot - (this.game.big && !this.tall ? 56 : CAPTION_UP_PX);
    box(c, mid - w / 2, y, w, 17, INK);
    write(text, mid, y + 9, size, "#ffffff");
  }

  /** The wave's name and its lesson, on a scroll that unrolls from the middle. `k` is how far, 0 to 1. */
  private waveName(c: Ctx, hint: string | undefined, k: number): void {
    const { name } = this.game.wave;
    const low = !this.tall && (this.game.lastFight || this.story.lowersFirst);
    this.bannerFoot = 0;
    this.bannerLow = low && k > 0;
    if (k <= 0) return;
    const [from, to] = this.tall ? [BANNER_GAP_PX, this.viewW - BANNER_GAP_PX] : [this.heartsEndX + BANNER_GAP_PX, this.hudRight - this.hudWide - BANNER_GAP_PX];
    // Upright the hint has more room than it needs, so it is written larger.
    const [usual, usualLine] = this.tall ? [12, 14] : [9.5, HINT_LINE_PX];
    const size = this.type(usual);
    const linePx = this.lineOf(usual, usualLine);
    const lines = hint ? wrap(hint, size, low ? LOW_BANNER.hintPx : Math.max(BANNER_LEAST_PX, to - from - BANNER_PAD_PX * 2)) : [];
    const w = Math.max(measure(name, 18), ...lines.map((l) => measure(l, size))) + BANNER_PAD_PX * 2;
    const h = 26 + (lines.length ? 3 : 0) + lines.length * linePx;
    // In the middle of the view, or as near to it as the hearts and the clock allow.
    const mid = low || this.tall ? this.viewW / 2 : clamp(this.viewW / 2, from + w / 2, to - w / 2);
    const y = low ? this.wordsFoot - LOW_BANNER.fromFootPx - h : this.tall ? this.inset.top + TALL_ROW_PX : this.inset.top + BANNER_Y;
    const cur = w * (1 - (1 - k) ** 3);
    this.scroll(c, mid, y, cur, h);
    unrolled(c, mid - cur / 2, mid + cur / 2, () => {
      write(name, mid, y + 13, 18, INK);
      lines.forEach((l, i) => write(l, mid, y + 19 + linePx + i * linePx, size, SOFT_INK));
    });
    if (!low) this.bannerFoot = y + h + 12;
  }

  /** A sheet of paper between two red rods. */
  private scroll(c: Ctx, mid: number, y: number, w: number, h: number): void {
    this.paper(c, mid - w / 2, y, w, h);
    box(c, mid - w / 2 - 3, y - 3, 4, h + 6, RED_LO);
    box(c, mid + w / 2 - 1, y - 3, 4, h + 6, RED_LO);
  }

  /** Time so far, against the best run in this mode. */
  private split(c: Ctx, time: number): void {
    const g = this.game;
    const { seeker, line: fishing } = this.story;
    // Upright they are above the storm, not beside it.
    const mid = this.tall ? this.viewW / 2 : this.clearedWords.at(this.viewW, seeker, fishing?.find ?? null);
    const top = this.splitTop;
    const best = bestFor(this.records, g)?.splits[g.waveIndex];
    const k = clamp(g.modeS * 5, 0, 1);
    // The times count here, so on a phone they are as large as the clock.
    const size = this.phone ? 2 : 1;
    const more = (size - 1) * 7;
    write("Cleared", mid, top + 58, 17, PAPER, { edge: INK, alpha: k });
    digits(c, clock(time), mid, top + 72, PAPER, { align: "center", size });
    if (best === undefined) return;
    const diff = time - best;
    digits(c, `${diff < 0 ? "-" : "+"}${Math.abs(diff).toFixed(1)}`, mid, top + 85 + more, diff < 0 ? "#9fe0b4" : RED_HI, { align: "center", size });
    write(diff < 0 ? "ahead of your best" : "behind your best", mid, top + 101 + more * 2, this.type(8.5), PAPER, { edge: INK });
  }
  /** Those words are placed from here. */
  private get splitTop(): number {
    // Between the clock and the storm that leans out below, which on a phone leaves just enough room.
    return this.inset.top + (this.tall ? (this.phone ? -8 : 6) : 0);
  }

  /** The practice roof. One key at a time, over the cat's head, and only until it is used. */
  private title(c: Ctx, camX: number, dt: number): void {
    const g = this.game;
    const p = g.player;
    const seen = this.taught;
    if (Math.abs(p.x - 230) > 26) seen.move = true;
    if (seen.move && p.vy < 0) seen.jump = true;
    if (p.gliding) seen.glide = true;
    const closest = nearestChoice(g);
    const near = closest && Math.abs(closest.x - p.x) < 84 ? closest : undefined;
    const { touch } = this.prompts;
    if (touch) {
      // The drawn thumbs do the teaching. The roof only says which way.
      if (!seen.move && !this.records.thumbs.includes("walk")) this.chevrons(c, p.x - camX + 26, p.y - this.camY - 12);
    } else if (!seen.move) this.overCat(c, camX, "move", this.prompts.walk);
    else if (near) this.keycap(c, near.x - camX, near.y - this.camY + 62, "dash", "Lunge", true);
    else if (!seen.jump) this.overCat(c, camX, "jump", "Jump");

    // Under a lantern its sign fills the place over the cat, so these wait.
    if (seen.jump && !near && !this.lesson(c, camX, dt)) {
      if (seen.glide) this.blockPrompt(c, camX);
      else if (!touch) this.overCat(c, camX, "jump", "Hold to glide");
    }

    const { normal, typhoon, feats } = this.records;
    const small = this.type(9);
    const row = (label: string, value: string, y: number): void => {
      const wide = this.figures(c, value, this.hudRight, this.inset.top + y, PAPER, { align: "right" });
      write(label, this.hudRight - wide - 6, this.inset.top + y + 4, small, PAPER, { align: "right", edge: INK });
    };
    if (normal) row("Best", clock(normal.timeS), 11);
    if (typhoon) row("Typhoon", clock(typhoon.timeS), 24);
    if (g.target) row("To beat", clock(g.target), 37);
    else if (streakOf(this.records.days) > 1) row("Days in a row", String(streakOf(this.records.days)), 37);
    // Standing by the daily lantern brings up the last few days.
    if (near?.id === "today")
      this.records.days.slice(-5).reverse().forEach((d, i) =>
        row(`${d.day % 100} ${MONTHS[(Math.floor(d.day / 100) % 100) - 1] ?? ""}`, clock(d.timeS), 56 + i * 13));
    if (feats.length) {
      const wide = this.figures(c, `${feats.length}/${Object.keys(FEATS).length}`, this.inset.left + 14, this.inset.top + 11, PAPER);
      write("feats", this.inset.left + 21 + wide, this.inset.top + 15, small, PAPER, { align: "left", edge: INK });
    }
  }

  /** Three marks running along the roof towards the lanterns. */
  private chevrons(c: Ctx, x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      const lit = Math.floor(this.time * 5) % 4 === i;
      for (const [col, w] of [[INK, 5], [lit ? "#ffffff" : mix(PAPER, INK, 0.35), 3]] as const)
        for (const up of [-1, 1]) line(c, x + i * 12, y + up * 5, x + i * 12 + 5, y, col, w);
    }
  }

  private overCat(c: Ctx, camX: number, key: Prompt, what: string): void {
    const p = this.game.player;
    this.keycap(c, p.x - camX, p.y - this.camY - 56 + Math.sin(this.time * 4) * 1.5, key, what);
  }

  /**
   * Teaches the perfect block, until the first one. A ring closes in with the hail, and the
   * key goes down at the moment when opening the umbrella is perfect. The umbrella opens the
   * way the cat faces, so a cat with its back to the hail is told to turn first. For hail from
   * overhead the key for up stands beside it, and both go down together.
   */
  private blockPrompt(c: Ctx, camX: number): boolean {
    const g = this.game;
    const p = g.player;
    const cue = g.parries > 0 ? null : blockCue(p, g.shots);
    if (!cue) return false;
    const { far, ask, now } = cue;
    const [x, y] = [p.x - camX, p.y - this.camY];
    dotted(c, x, y - 9, far, Math.max(14, Math.round(far * 0.9)), now ? 3 : 2, now ? "#ffffff" : PAPER);
    if (this.prompts.touch) return true;
    const cap = (at: number, key: Prompt, what: string, state: KeyState): void => this.keycap(c, at, y - 56, key, what, false, state);
    if (ask === "left" || ask === "right") {
      cap(x, ask, ask === "left" ? "Turn left" : "Turn right", "up");
      return true;
    }
    let openAt = x;
    if (ask === "openUp") {
      // Side by side, each key keeps clear of the other and of its words.
      cap(x - (KEY_GAP_PX + this.pairWide("up", AIM_UP)) / 2, "up", AIM_UP, now ? "down" : "up");
      openAt += (KEY_GAP_PX + this.pairWide("guard", "Open")) / 2;
    }
    cap(openAt, "guard", now ? "Open" : "Wait", now ? "down" : "waiting");
    return true;
  }

  /** The key for the roof's feature, until it has been used once in any run. Returns whether one is due, even if it has to wait for a free place. */
  private lesson(c: Ctx, camX: number, dt: number): boolean {
    const g = this.game;
    const id = lessonDue(g, this.records.lessons);
    if (!id) return false;
    const place = (halfW: number): Pt | null => {
      const spot = this.lessonKey.place(g, id, halfW, this.camY + this.bannerFoot, dt, { from: camX + this.clear.from, to: camX + this.clear.to });
      return spot && [spot.x - camX, spot.y - this.camY + (id === "rod" ? 0 : Math.sin(this.time * 4) * 1.5)];
    };
    if (id === "swoop") {
      // The drawn thumb shows the whole of it.
      if (this.prompts.touch) return true;
      const [hold, lunge] = [this.pairWide("jump", "Hold"), this.pairWide("dash", "Lunge")];
      const wide = hold + KEY_GAP_PX + lunge;
      const at = place(wide / 2);
      if (!at) return true;
      const p = g.player;
      // The first key goes down with the jump, and the second at the moment a lunge would be a swoop.
      this.keycap(c, at[0] - (wide - hold) / 2, at[1], "jump", "Hold", false, p.heldS > 0 || p.gliding ? "down" : "up");
      this.keycap(c, at[0] + (wide - lunge) / 2, at[1], "dash", "Lunge", false, swoopReady(p) ? "down" : "waiting");
      return true;
    }
    const key = id === "rod" ? "dash" : "jump";
    const what = LESSON_WORDS[id];
    const at = place(this.pairWide(key, what) / 2);
    if (!at) return true;
    this.keycap(c, ...at, key, what, false, id === "rod" ? this.tapping : "up");
    return true;
  }

  /** How wide a key and the word over it are. */
  private pairWide(key: Prompt, what: string): number {
    return Math.max(this.prompts.touch ? PICTURE_PX : capWidth(this.prompts[key]), measure(what, this.type(9.5)));
  }

  private get tapping(): KeyState {
    return this.time % KEY_TAP.everyS < KEY_TAP.downS ? "down" : "up";
  }

  /** The player's own lunge key over the drum the cat has been sleeping on. (x, y) is the middle of the key. */
  private lastKey(c: Ctx, x: number, y: number, drumY: number): void {
    const { size, ring } = LAST_KEY;
    // It has closed in just as the key goes down, and starts again once that comes up.
    const k = clamp(((this.time % KEY_TAP.everyS) - KEY_TAP.downS) / (KEY_TAP.everyS - KEY_TAP.downS), 0, 1);
    const far = ring.fromPx + (ring.toPx - ring.fromPx) * k ** 1.6;
    if (k > 0) dotted(c, x, drumY, far, ring.dots, ring.dotPx, "#ffffff");
    this.cap(c, x, y, "dash", this.tapping, size);
  }

  /** A key by itself, n times the usual size. */
  private cap(c: Ctx, x: number, y0: number, key: Prompt, state: KeyState, n = 1): void {
    // On a touch screen the stick has no picture. The drawn thumb shows it.
    if (this.prompts.touch && (key === "jump" || key === "dash" || key === "guard")) {
      c.save();
      c.translate(Math.round(x), Math.round(y0 + (state === "down" ? 3 : 0) * n));
      c.scale(n, n);
      if (state === "waiting") c.globalAlpha = 0.45;
      padPicture(c, key);
      c.restore();
      return;
    }
    const label = this.prompts[key];
    const w = capWidth(label) * n;
    // Pressed, the key sinks to its base and lights up.
    const down = state === "down";
    const y = y0 + (down ? 3 * n : 0);
    const face = down ? "#ffffff" : state === "waiting" ? mix(PAPER, INK, 0.45) : PAPER;
    box(c, x - w / 2 - n, y - 9 * n, w + 2 * n, (down ? 15 : 18) * n, INK);
    box(c, x - w / 2, y - 8 * n, w, 13 * n, face);
    if (!down) box(c, x - w / 2, y + 5 * n, w, 3 * n, mix(face, INK, 0.3));
    write(label, x, y - 1.5 * n, 11 * n, INK);
  }

  private keycap(c: Ctx, x: number, y0: number, key: Prompt, what: string, beside = false, state: KeyState = "up"): void {
    this.cap(c, x, y0, key, state);
    const w = capWidth(this.prompts[key]);
    const y = y0 + (state === "down" ? 3 : 0);
    if (beside) write(what, x + w / 2 + 6, y - 1, this.type(9.5), PAPER, { edge: INK, align: "left" });
    else write(what, x, y - (this.prompts.touch ? 20 : 17), this.type(9.5), PAPER, { edge: INK });
  }

  private ending(c: Ctx, k: number): void {
    const g = this.game;
    const done = g.finished;
    if (!done) return;
    // Upright, the card has the sky over the picture to itself.
    const mid = this.tall ? this.viewW / 2 : this.inset.left + CARD.midX;
    const h = this.fresh.length ? 126 : 108;
    const sky = morningTop(this.viewH, this.inset.top) + STORM_HORNS_Y - this.inset.top;
    const top = this.tall ? this.inset.top + Math.max(CARD.uprightLeastY, Math.round((sky - h) / 2)) : CARD.topY;
    const w = CARD.widePx * (1 - (1 - k) ** 3);
    this.scroll(c, mid, top, w, h);
    if (k < 1) unrolled(c, mid - w / 2, mid + w / 2, () => this.result(c, done, mid, top));
    else this.result(c, done, mid, top);
    if (this.story.offersTitle && !this.prompts.touch) {
      const text = `${this.prompts.jump}: back to the title`;
      // Upright, the way back and the button for the result are in the middle, one above the other.
      const upright = this.viewW < SHAPE.narrowest;
      const left = upright ? Math.round((this.viewW - measure(text, 9.5) - 12) / 2) : this.inset.left + 8;
      const foot = this.viewH - this.inset.bottom - (upright ? 58 : 0);
      box(c, left, foot - 23, measure(text, 9.5) + 12, 17, INK);
      write(text, left + 6, foot - 14, 9.5, PAPER, { align: "left" });
    }
  }

  private result(c: Ctx, done: Finished, mid: number, top: number): void {
    const g = this.game;
    const { cardS } = this.story;
    const count = clamp((cardS - 3.4) / 0.9, 0, 1);
    const left = mid - 112;
    const [small, note] = [this.type(8.5), this.type(9.5)];
    write("Dry at last", left, top + 18, 23, INK, { align: "left" });
    const target = this.rival;
    const storm = { normal: null, typhoon: "Typhoon", today: target !== null ? "Friend's storm" : done.day === g.today ? "Today's storm" : "Daily storm" }[done.storm];
    if (storm) write(storm, left + 78, top + 42, this.type(10), RED, { align: "left" });
    digits(c, clock(done.timeS * count), left, top + 35, INK, { size: 2, edge: null });
    const best = bestFor(this.records, done);
    if (done.assisted) write("Damage was off, so no record", left, top + 58, note, SOFT_INK, { align: "left" });
    else if (target !== null) {
      // Compared as shown, so two equal times on the screen are a tie.
      const ahead = (tenths(target) - tenths(done.timeS)) / 10;
      const text = ahead > 0 ? "Beat your friend by" : ahead < 0 ? "Behind your friend by" : "Level with your friend";
      const gap = Math.abs(ahead);
      write(text, left, top + 58, note, ahead >= 0 ? RED : SOFT_INK, { align: "left" });
      if (gap) this.figures(c, gap < 60 ? gap.toFixed(1) : clock(gap), left + measure(text, note) + 5, top + 55, INK, { edge: null });
    } else if (best && done.timeS <= best.timeS + 0.01) write("Your best yet", left, top + 58, note, RED, { align: "left" });
    else if (best) {
      write("Best", left, top + 58, note, SOFT_INK, { align: "left" });
      this.figures(c, clock(best.timeS), left + measure("Best", note) + 6, top + 55, SOFT_INK, { edge: null });
    }
    const rows: [string, number][] = [
      ["Hits taken", done.hits],
      ["Waves lost", done.losses],
      ["Perfect blocks", done.parries],
      ["Longest chain", done.bestChain],
    ];
    // Two columns, each as wide as its longest name and a number.
    const step = Math.max(88, Math.ceil(measure("Perfect blocks", small)) + 24);
    rows.forEach(([name, n], i) => {
      const x = left + (i % 2) * step;
      const y = top + 73 + Math.floor(i / 2) * 12;
      write(name, x, y, small, SOFT_INK, { align: "left" });
      this.figures(c, String(Math.round(n * count)), x + step - 10, y - 4, INK, { align: "right", edge: null });
    });
    const medal = medalOf(done);
    if (medal && cardS > 4.4) {
      medalMark(c, medal, mid + 86, top + 76);
      write(medal, mid + 86, top + 92, this.type(9), INK);
    }
    // The rank lands like a printer's seal.
    if (cardS > 4.6) {
      const drop = clamp((cardS - 4.6) * 7, 0, 1);
      const sx = mid + 86;
      const sy = top + 28;
      const r = 28 + (1 - drop) * 26;
      disc(c, sx, sy, r, RED);
      disc(c, sx, sy, r - 2, PAPER);
      disc(c, sx, sy, r - 3.5, RED);
      if (drop >= 1) {
        const parts = rankOf(done).split(" ");
        const size = Math.min(12, (12 * 44) / Math.max(...parts.map((q) => measure(q, 12))));
        parts.forEach((q, i) => write(q, sx, sy + (i - (parts.length - 1) / 2) * 12, size, PAPER));
      }
    }
    if (this.fresh.length && cardS > CARD_FULL_S) {
      const names = this.fresh.map((id) => FEATS[id].name);
      write(`New: ${names.slice(0, 2).join(", ")}${names.length > 2 ? ` and ${names.length - 2} more` : ""}`, left, top + 112, small, RED, { align: "left" });
    }
  }

  /** Sheets of rain that sweep across between rooftops. */
  private curtain(c: Ctx): void {
    const k = this.wipe;
    const span = this.viewW + 70;
    for (let y = 0; y < this.viewH; y += 3) {
      // Solid up to here, then a dithered edge a quarter of the view wide.
      const solid = Math.floor(((k - 0.25) * span - y * 0.25) / 3) * 3;
      if (solid > 0) box(c, 0, y, solid, 3, INK);
      for (let x = Math.max(0, solid); x < Math.min(this.viewW, solid + span * 0.25 + 3); x += 3)
        if (dither(x / 3, y / 3, (k - (x + y * 0.25) / span) * 4)) box(c, x, y, 3, 3, INK);
    }
  }
}

/** A ring of n square dots of s px around (x, y). */
const dotted = (c: Ctx, x: number, y: number, r: number, n: number, s: number, col: string): void => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    box(c, x + Math.cos(a) * r - s / 2, y + Math.sin(a) * r - s / 2, s, s, col);
  }
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Medals for time: a sun, a cloud or a drop of rain. Told apart by shape first. */
const medalMark = (c: Ctx, medal: Medal, x: number, y: number): void => {
  if (medal === "Sun") {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      line(c, x + Math.cos(a) * 7, y + Math.sin(a) * 7, x + Math.cos(a) * 10, y + Math.sin(a) * 10, RED, 2);
    }
    disc(c, x, y, 5.5, RED);
  } else if (medal === "Cloud") {
    for (const [dx, dy, r] of [[-5, 1, 5], [5, 1, 5], [0, -3, 6]] as const) disc(c, x + dx, y + dy, r, "#5b86a0");
    box(c, x - 8, y + 2, 16, 4, "#5b86a0");
  } else {
    poly(c, [[x - 5, y + 1], [x, y - 9], [x + 5, y + 1]], "#3f7fa8");
    disc(c, x, y + 2, 5.5, "#3f7fa8");
  }
};

interface SignLine {
  text: string;
  ink: string;
  icon?: CharmId;
}
const lineTall = (l: SignLine, linePx: number): number => (l.icon ? SIGN_ICON.linePx : linePx);

/** The lines under a lantern's title. A bargain says what each charm does in a few words, and sets its price apart. */
const signLines = (ch: Choice, size: number, widePx: number): SignLine[] => {
  const first = CHARM_IDS.find((id) => id === ch.id);
  if (!first || !ch.also || !ch.front) return wrap(ch.text, size, widePx).map((text) => ({ text, ink: SOFT_INK }));
  return [...[first, ch.also].map((id) => ({ text: CHARMS[id].brief, ink: INK, icon: id })), ...wrap(`${WEATHERS[ch.front]} on the next roof`, size, widePx).map((text) => ({ text, ink: RED }))];
};

const wrapped = new Map<string, string[]>();
/** Breaks text into as few lines as fit the width, and those as even as they can be, so no word is left on its own. */
const wrap = (text: string, size: number, width: number): string[] => {
  const key = `${size}/${Math.round(width)}/${text}`;
  let lines = wrapped.get(key);
  if (!lines) {
    lines = fill(text, size, width);
    const few = lines.length;
    for (let w = Math.ceil(measure(text, size) / few); w < width; w += 2) {
      const even = fill(text, size, w);
      if (even.length > few) continue;
      lines = even;
      break;
    }
    wrapped.set(key, lines);
  }
  return lines;
};

const fill = (text: string, size: number, width: number): string[] => {
  const out: string[] = [];
  let row = "";
  for (const word of text.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (row && measure(next, size) > width) {
      out.push(row);
      row = word;
    } else row = next;
  }
  if (row) out.push(row);
  return out;
};

/** The same picture, small, on a red disc. */
const charmBadge = (c: Ctx, id: CharmId, x: number, y: number): void => {
  disc(c, x, y, BADGE_PX / 2 + 1, INK);
  disc(c, x, y, BADGE_PX / 2, RED);
  charmIcon(c, id, x, y, PAPER, 0.62);
};
