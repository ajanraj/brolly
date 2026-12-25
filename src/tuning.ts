/**
 * Every number that decides how the game feels lives here, with its unit in the name.
 * Distances are in game pixels: the view is 270 px tall and the cat is 20 px tall.
 * The starting values come from Second Nature (https://secondnature.sunilpai.dev).
 */
export const TUNING = {
  /** Simulation step. Fixed, so a jump is the same height on every machine. */
  stepS: 1 / 120,
  /** Longest slice of real time simulated in one frame, so a slow frame cannot spiral. */
  maxCatchUpS: 0.1,

  // Running
  runSpeedPxS: 138,
  runUpS: 0.08,
  runStopS: 0.06,
  turnFactor: 2,
  airControlShare: 0.8,
  guardWalkShare: 0.4,

  // Jumping: choose the height and the time to the top, gravity follows from them.
  jumpHeightPx: 62,
  jumpToTopS: 0.36,
  shortHopKeep: 0.45,
  minHopS: 0.05,
  fallGravityFactor: 1.7,
  fallCapPxS: 380,
  hangGravityFactor: 0.5,
  hangBelowShare: 0.15,
  coyoteTimeMs: 100,
  jumpBufferMs: 120,
  cornerNudgePx: 5,
  /** How far below a roof's edge the cat can be and still scramble up, lunging and falling. */
  ledgeCatchPx: 15,
  ledgeGrabPx: 11,
  /** A jump that tops out this close under a ledge steps up onto it. */
  ledgePopPx: 8,
  dropThroughS: 0.16,
  /** Cloth throws a jump, or the first plunge, this much faster than a roof does. */
  springFactor: 1.22,

  // Gliding under the open umbrella
  glideFallPxS: 46,
  /** The wind sets a fallen cat down at least this far from the edge. */
  safeInsetPx: 58,
  /** Climb while gliding in a crosswind, and on the Kettle's steam. */
  windLiftPxS: 42,
  steamLiftPxS: 330,
  glideOpensAtPxS: 60,
  /** How hard the opening umbrella slows a fall. */
  glideBrakePxS2: 1900,
  /** The alley's draught lifts a glider this fast, for this long before it must land or hit something. */
  draftLiftPxS: 120,
  draftRideS: 1.6,

  // The swoop: a lunge out of a glide, or from the top of a held jump. It goes further, hits harder and keeps the cat up.
  /** The umbrella has to be open this long first. */
  swoopAfterS: 0.12,
  /** Out of a jump, holding the key this long is enough. The lunge opens the umbrella itself, just past the top. */
  swoopHoldS: 0.44,
  swoopReach: 1.4,
  swoopDamage: 2,
  swoopPopPxS: 200,

  // The lunge
  dashS: 0.15,
  dashSpeedPxS: 440,
  dashKeepShare: 0.42,
  /** Wait on the ground after a lunge that struck something, and after one that did not. */
  dashHitCooldownS: 0.08,
  dashMissCooldownS: 0.26,
  dashReachPx: 14,
  actionBufferMs: 150,
  /** A lunge runs at least this long before the umbrella can cut it short. */
  dashGuardCancelS: 0.05,
  /** A direction pressed this soon after the lunge still turns it. */
  lungeAimGraceMs: 50,
  pogoSpeedPxS: 290,
  magnetRangePx: 90,
  magnetConeDeg: 32,

  // The umbrella as a shield
  /** Blocks this soon after opening are perfect. A tap keeps the umbrella up for as long. */
  perfectGuardMs: 140,
  steadyGuardMs: 220,
  guardRearmS: 0.22,
  /**
   * On touch, hail that reaches the cat waits this long before it hurts, and an umbrella opened by then still stops it.
   * About what a thumb loses on its way to the button: with it the test bot is hit as often with thumbs, 90 ms apart, as with keys.
   */
  lateBlockMs: 60,
  guardConeDeg: 80,
  /** The open umbrella meets hail this far from the cat's middle. */
  guardReachPx: 17,
  reflectSpeedFactor: 2.3,
  /** A perfect block loads the next lunge that lands: double damage, and it breaks shells. */
  chargeS: 5,
  chargeBurstPx: 38,

  // Getting hit
  startHearts: 4,
  mercyS: 1.1,
  hurtboxHalfWidthPx: 3.5,
  hurtboxHeightPx: 13,
  hurtKickPxS: 170,

  // Impact
  hitStopLightMs: 50,
  /** For an enemy that survives two or more damage at once. */
  hitStopHeavyMs: 80,
  hitStopKillMs: 100,
  hitStopHurtMs: 120,
  slowMoParryScale: 0.3,
  slowMoParryS: 0.22,
  slowMoFinalScale: 0.22,
  slowMoFinalS: 1.1,
  shakeDrainPerS: 1.7,
  shakeMaxPx: 7,
  hitFlashMs: 60,

  // Camera
  lookAheadShare: 0.1,
  /** How quickly the view swings over to the side the cat is heading for. */
  lookAheadPerS: 3,
  deadZonePx: 26,
  cameraFollowPerS: 3.6,

  // Enemies
  /** Enemies that may attack at once, early on. One more of each joins later. */
  meleeTokens: 1,
  rangedTokens: 1,
  secondRangedFromWave: 3,
  secondMeleeFromWave: 5,
  thirdRangedFromWave: 9,
  onScreenBeforeAttackS: 0.4,
  spawnWarningS: 0.7,
  /** Step of the search for clear footing around where an enemy would arrive. */
  spawnSearchPx: 8,
  dripWindUpS: 0.5,
  /** Drips wait for their turn about this far away, just out of the lunge's reach. */
  dripWaitPx: 104,
  dripWaitNearerPx: 8,
  dripWaitFurtherPx: 12,
  dripTriggerPx: 128,
  dripAdvancePxS: 60,
  dripRetreatPxS: 52,
  /** How far above or below a walker the cat has to be to count as out of reach. */
  outOfReachPx: 20,
  /** A drip or crab goes up onto a ledge after the cat has stayed overhead this long. */
  climbAfterS: 6,
  climbHopPxS: 350,
  /** It hops once it is this far in from the ledge's end. */
  climbInsetPx: 12,
  puffWindUpS: 0.7,
  crabWalkPxS: 26,
  crabWindUpS: 0.7,
  zapWindUpS: 0.95,
  /**
   * Aimed at a cat this close to a gap, lightning lands this far towards the gap, so the way back in is
   * the short one. Less than the 12 px the column reaches, or standing still would be safe there.
   */
  zapNearGapPx: 56,
  zapLeansPx: 10,
  kasaWindUpS: 0.7,
  /** A lost umbrella leaps at where the cat will be after this long, up to this far off. */
  kasaLeadS: 0.45,
  kasaReachPx: 220,
  /** Its fall once it opens, its top speed sideways, and how fast it changes that speed. */
  kasaFallPxS: 84,
  kasaSteerPxS: 150,
  kasaTurnPxS2: 420,
  /** Sideways speed it wants for each pixel it is off the cat. */
  kasaSteerPerS: 4,
  swiftWindUpS: 0.75,
  swiftSpeedPxS: 370,
  /** The aim follows the cat for this share of the wind-up, then locks. */
  swiftLocksAt: 0.62,
  swiftDiveS: 0.75,
  /** A dive that meets the roof runs on along it, this far above the tiles. */
  swiftSkimPx: 8,
  kettleWindUpS: 1.25,
  /** Its landing spot follows the cat for this share of the wind-up, then locks. So does the Thunderhead above a slam. */
  kettleLeapLocksAt: 0.7,
  slamLocksAt: 0.72,
  /** The Kettle's charge: its speed, what each later phase adds, how long it lasts, and how far short of an edge it stops. */
  kettleChargePxS: 250,
  kettleChargePerPhasePxS: 40,
  kettleChargeS: 1.3,
  kettleStopsShortPx: 58,
  /** Quick hits a big enemy takes in a row before it blows the cat away. */
  buffetAfterHits: 6,
  /** Rebound of the cat from a lunge into something too big to pass through. */
  bigReboundPxS: 70,
  bigReboundUpPxS: 150,
  /** Damage it takes in one opening before it shakes the cat off and recovers. */
  bossHitsPerOpening: 10,
  kettleHitsPerOpening: 9,
  /** Where a shock wave starts, from the middle of the body to its side. Within the body's own reach, so nobody can stand between the two. */
  waveStartShare: 0.85,
  /** Landings on the lid before the Kettle vents steam upwards. */
  kettleLidHits: 2,
  steamWindUpS: 0.6,
  steamS: 0.45,
  /** Reaches as far out as a lunge can strike the lid from, so there is no safe place to pound on it. */
  steamHalfWidthPx: 38,
  steamTallPx: 96,
  /** Steam it chooses to let off leaves it winded, and open from every side. */
  kettleSteamWindedS: 1.4,
  /** From this wave on (counted from 0), one light enemy in each group after the first arrives swollen. */
  swollenFromWave: 3,
  swollenHp: 2,
  /** The flinch of a swollen enemy caught between attacks. */
  swollenStunS: 0.25,
  /** Rests between attacks shrink to this share by the last wave. */
  lateRestShare: 0.5,
  /** Wait before the first group of a wave, and before a big enemy. */
  firstGroupWaitS: 0.9,
  hushS: 1.6,
  bossDescentPerS: 1.7,
  /** In crowded weather a bolt comes with the Thunderhead's hail, this far beyond the cat. */
  bossExtraBoltPx: 60,
  /** The next group comes after this long, even if the last one is still up. */
  groupWaitS: 6.5,
  lastRoofGroupWaitS: 4.2,
  buffetPxS: 300,
  /** Clear roof the cat needs on the far side of a throw. It flies about 110 px. */
  buffetRoomPx: 150,
  hailSpeedPxS: 135,
  /** High clouds come down to the usual height after this long. */
  highHangS: 4,
  /** Until then they rest this many times as long between shots. */
  highRest: 3,
  /** The hearts, the charms and the clock may be written over a cloud above this height. */
  hudReachesYPx: 160,
  /** Up there it attacks only this far in from both sides of the view, clear of them. */
  highInsetPx: 124,
  /** How far wind-ups may stretch after repeated losses on the same wave. */
  mercyWindUpMax: 0.2,
  mercyWindUpPerLoss: 0.07,

  // Weather and roofs
  windEveryS: 8.5,
  windWarnS: 1.1,
  windBlowS: 2.3,
  windPxS: 76,
  plankHoldsS: 1.1,
  plankGoneS: 3.2,
  floodWarnS: 1.1,
  floodLiveS: 1.15,
  /** Lightning this close charges the rod, which holds the charge for a while. */
  rodReachPx: 44,
  rodHoldS: 5,
  /** A lunge this close takes the charge, and its thunder leaves every light enemy open this long. */
  rodTouchPx: 14,
  rodStunS: 2,
  /** Outside big fights the storm strikes the rod by itself. */
  rodFirstS: 7,
  rodEveryS: 17,
  rodWarnS: 1.1,
  /** Where the wave leans on the rod, its warning starts this long after a shelled cloud is sent, so it glows once the cloud is down. */
  rodAfterShellS: 0.7,

  // Weather
  quickWindUp: 0.8,
  quickRest: 0.65,
  quickHailSpeed: 1.2,
  typhoonHearts: 3,

  // Rewards
  dropletsPerHeart: 50,
  barrelDropletsPerHeart: 34,
  crescendoFrom: 8,
  kiteLiftPxS: 250,
  magnetPickupPx: 46,
  comboResetS: 2.2,

  // Retry
  deathPauseS: 0.85,
  /** A wave tried again wastes less time before the fight. */
  retryGroupWaitS: 0.2,
  retryHushS: 0.4,
  retrySpawnWarningS: 0.35,
  retryBossDescentPerS: 4,
  /** A spare heart for this many losses on one wave, up to two of them. */
  mercyHeartEvery: 3,
  /** Charms that change how the umbrella fights. */
  pinwheelEveryS: 0.4,
  pinwheelReachPx: 26,
  bladeSpeedPxS: 560,
  bladeLifeS: 0.26,
  /** Losses on one wave before its banner explains what keeps going wrong. */
  tipAfterLosses: 2,
} as const;

/** Launch speed and gravity for the chosen jump. */
export const JUMP_SPEED = (2 * TUNING.jumpHeightPx) / TUNING.jumpToTopS;
export const GRAVITY = (2 * TUNING.jumpHeightPx) / TUNING.jumpToTopS ** 2;

/**
 * One switch per pattern. The pause menu lists them under "Feel lab", where
 * they all start on, so you can compare the game with and without each trick.
 * The id opens the animated explanation at https://secondnature.sunilpai.dev/#id.
 */
export const PATTERNS = {
  coyote: { label: "Coyote time", id: "coyote-time" },
  jumpBuffer: { label: "Jump buffering", id: "jump-buffering" },
  actionBuffer: { label: "Lunge buffering", id: "action-buffering" },
  corner: { label: "Corner correction", id: "head-corner-correction" },
  ledge: { label: "Ledge catch", id: "ledge-catch-for-dashes" },
  jumpCut: { label: "Variable jump height", id: "variable-jump-height" },
  fastFall: { label: "Faster fall", id: "faster-fall-than-rise" },
  hang: { label: "Hang time", id: "hang-time-at-the-top" },
  accel: { label: "Quick start and stop", id: "quick-start-quicker-stop" },
  magnet: { label: "Lunge magnetism", id: "attack-magnetism" },
  smallHurtbox: { label: "Small hurtbox", id: "small-hurtbox-large-pickup-box" },
  mercy: { label: "Mercy after a hit", id: "mercy-invincibility" },
  tokens: { label: "Enemies take turns", id: "attack-tokens" },
  firstMiss: { label: "First shot misses", id: "the-first-shot-misses" },
  adaptive: { label: "Gentler after losses", id: "adaptive-pressure" },
  hitStop: { label: "Hit stop", id: "hit-stop" },
  slowMo: { label: "Slow motion", id: "slow-motion-on-the-decisive-moment" },
  shake: { label: "Screen shake", id: "trauma-based-screen-shake" },
  flash: { label: "Hit flash", id: "hit-flash" },
  particles: { label: "Dust and sparks", id: "directional-particles" },
  squash: { label: "Squash and stretch", id: "squash-and-stretch" },
  tail: { label: "Tail follow-through", id: "follow-through" },
  lookAhead: { label: "Camera look ahead", id: "look-ahead" },
  smoothCam: { label: "Camera smoothing", id: "frame-rate-safe-smoothing" },
  pickupMagnet: { label: "Droplets fly to you", id: "pickups-that-fly-to-you" },
  risingPitch: { label: "Rising notes", id: "rising-pitch-for-streaks" },
  musicLayers: { label: "Music follows danger", id: "music-that-follows-the-action" },
} as const;

export type Pattern = keyof typeof PATTERNS;
export const PATTERN_KEYS = Object.keys(PATTERNS) as Pattern[];

export type Switches = Record<Pattern, boolean>;

export const allSwitches = (on: boolean): Switches =>
  Object.fromEntries(PATTERN_KEYS.map((key) => [key, on])) as Switches;
