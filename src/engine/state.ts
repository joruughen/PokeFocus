/**
 * Serializable player state (JSON-safe: plain objects, arrays, strings, numbers,
 * booleans, null). Persisted by zustand now and by Supabase later. All reducers
 * in the engine are pure: they return a new state and never mutate their input.
 */
import type { BaseStats, LocaleCode, StatKey, TypeSlug } from './data-types'
import type { BallSlug, FocusLabel, LeagueId, WildStatus } from './config'
import type { TimeZoneSpec } from './time'
import type { MissionsState } from './missions'
import type { TeamPreset } from './teams'

// ---------------------------------------------------------------------------
// Inputs shared by several APIs
// ---------------------------------------------------------------------------

export interface WeatherInput {
  rain: boolean
  sun: boolean
  snow?: boolean
  /** Null if unknown. */
  tempC: number | null
}

/** Shares of the session (0–1); they need not sum exactly to 1. */
export interface SoundProfile {
  silence: number
  music: number
  voice: number
  noise: number
}

// ---------------------------------------------------------------------------
// Pokémon
// ---------------------------------------------------------------------------

/** Data every individual has (owned or wild). */
export interface IndividualCore {
  speciesSlug: string
  level: number
  ivs: BaseStats
  /** Nature slug. */
  nature: string
  /** Ability slug (always one defined in custom-abilities), or null if the species has none defined. */
  ability: string | null
  isShiny: boolean
  /** 2–3 extra techniques rolled at creation from egg/tutor/machine (usable only). */
  extraMoves: string[]
}

export interface OwnedPokemon extends IndividualCore {
  uid: string
  /** Player-given name (1–12 graphemes, validated in teams.ts). Absent = none: the species name is shown. */
  nickname?: string
  /** Total EXP (level L needs `expForLevel(L)`). */
  exp: number
  /** Minutes studied in the team (Bond, GDD §8). */
  bondMinutes: number
  /** Level-up techniques learned so far (usable only, no duplicates). */
  learnedMoves: string[]
  /** Equipped techniques, at most `techniqueSlots(level)`. */
  equippedMoves: string[]
  /** Minutes each technique has been equipped during sessions (Mastery, GDD §7.2). */
  moveMasteryMinutes: Record<string, number>
  /** Daily energy (= HP). `current` is valid as of `updatedAt` (ms). */
  energy: { current: number; updatedAt: number }
  /**
   * Set by Rest: skips the next session (still gets EXP). Cleared after that
   * session, when it sits out a completed session, or at the daily energy reset.
   */
  asleepNextSession: boolean
  /** When Rest put it to sleep (ms; absent in older saves). */
  asleepSetAt?: number | null
  /** Terastallization (GDD §9.4, `useTera`): the type its conditions use until `teraUntil` (ms) or `teraSessionsLeft` sessions, whichever comes first. */
  teraType: TypeSlug | null
  teraUntil: number | null
  teraSessionsLeft: number
  /**
   * Mint (GDD §6.2, `useMint`): nature whose effect replaces the original one in the stats. `nature`
   * stays as caught (shown, and used by Synchronize). Absent = no mint (older saves too).
   */
  mintNature?: string
  /** Stats whose IV a Bottle Cap raised to the max (GDD §6.1, `useBottleCap`), for the UI. Absent = none. */
  bottleCapped?: StatKey[]
  /** Moves taught by a TM (GDD §7, `useTm`); they are also in `learnedMoves`. Absent = none. */
  tmMoves?: string[]
  caughtAt: number
  caughtBall: BallSlug | 'study-ball' | 'starter'
  metLevel: number
  /** Trade record (GDD §12.8, trade.ts). Absent = never traded. */
  traded?: TradeRecord
  /**
   * Transformación (GDD §7.3, transform.ts): uid of the teammate this Pokémon copies. Absent = not copying.
   * Only meaningful while that Pokémon is in the team; `pruneCopies` clears it when it leaves.
   */
  copyOfUid?: string
}

/** Where a traded Pokémon comes from (shown on its sheet). */
export interface TradeRecord {
  /** Original trainer: who had it before its first trade (kept on later trades). */
  originalTrainer: string
  /** Trainer it came from in its last trade. */
  receivedFrom: string
  /** When the last trade completed (ms). */
  receivedAt: number
  /** Trades completed in its life (a legendary or mythical can only be traded once). */
  count: number
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export interface ActiveSession {
  id: string
  startedAt: number
  plannedMinutes: number
  /** Team snapshot at start (leader first). Teams can only change between sessions. */
  teamUids: string[]
  /** Energy of each team member at start (after daily reset/regen and Wish). */
  startEnergy: Record<string, number>
  /** Members asleep from Rest: they skip this session (still get EXP). */
  asleepUids: string[]
  note: string | null
  subjectTag: string | null
  /** Heals applied at start (Wish). */
  startHeals: { uid: string; amount: number; sourceUid: string }[]
  /**
   * Weather of the session, fixed when it starts (real weather of the
   * profile location or city; null = unknown). Absent in older saves: claim
   * then uses no weather (or `profile.weather` with DEV_TOOLS=1).
   */
  weather?: WeatherInput | null
  /**
   * Live content the session runs on (docs/admin-plan.md «Fijado por sesión»),
   * fixed at start: the claim uses it even if a new version is published or an
   * event ends meanwhile. Absent = 'base' (shipped data; older saves too).
   */
  contentHash?: string
  /**
   * Pomodoro rhythm fixed at start (rhythm.ts): chained cycles this session follows and the minutes of the completed
   * break before it (they pause the "back-to-back" clock). Absent in older saves = none.
   */
  rhythm?: { steps: number; restedMinutes: number }
}

/** A completed pomodoro break. */
export interface RestRecord {
  startedAt: number
  endedAt: number
  minutes: number
}

/** Pomodoro rhythm (rhythm.ts) since the last session. */
export interface RhythmState {
  /** Position of the last session in its chain (1 = first); 0 = it did not count (too short or cancelled). */
  cycle: number
  sessionEndedAt: number
  /** Minutes studied in it (decides the break it earned). */
  minutes: number
  /** The completed break after it; null = none (yet). */
  rest: RestRecord | null
}

export interface SessionSummary {
  id: string
  startedAt: number
  endedAt: number
  claimedAt: number
  dayKey: string
  weekKey: string
  minutes: number
  pausedSeconds: number
  focus: number
  screenshotLabels: string[] | null
  lateClaim: boolean
  rewardFactor: number
  points: number
  exp: number
  dust: number
  pokeBalls: number
  conditions: TypeSlug[]
  soundProfile: SoundProfile | null
  wilds: number
  caught: number
  techniqueActivations: number
  note: string | null
  subjectTag: string | null
  /** Cancelled before its end; kept the minutes studied and the waves of its full blocks (GDD §3.4). Absent = completed. */
  cancelled?: boolean
}

export interface DaySummary {
  minutes: number
  sessions: number
  /** Local minute of day of the first session start. */
  firstStartMinute: number
  /** Partner candies already paid today per evolution chain (`progression.studyCandy.dailyCap`); absent = none. */
  candyByLine?: Record<string, number>
}

// ---------------------------------------------------------------------------
// Encounters
// ---------------------------------------------------------------------------

/** Catch energy of one team member against one type, for one wave. */
export interface EnergyContribution {
  uid: string
  type: TypeSlug
  amount: number
  /** Same energy computed with `targetLegendary: true` effects. */
  amountVsLegendary: number
  effectivenessFloors: { from: number; to: number }[]
}

/**
 * Hits of one team member's move on one wild of a wave (GDD §11.3, classic
 * damage formula). Each action of the 25-min block targets one wild of its
 * wave at random; actions with the same member, move and target are summed.
 */
export interface WaveHit {
  uid: string
  /** Index of the targeted wild in `Wave.wilds`. */
  target: number
  /** Move slug, or null for the no-damage-move Normal hit. */
  move: string | null
  type: TypeSlug
  power: number
  damageClass: 'physical' | 'special'
  /** Attacker level. */
  level: number
  /** Attacker Attack (physical) or Sp. Atk (special) stat. */
  attack: number
  /** Same-type attack bonus (move type is one of the attacker's types). */
  stab: boolean
  /** Number of actions, each weighted by its captureEnergy mods (and noDamageMoveEnergyFactor). */
  units: number
  /** Same with `targetLegendary: true` effects. */
  unitsVsLegendary: number
  effectivenessFloors: { from: number; to: number }[]
  /**
   * Spread hits (GDD §7.1): the actions where a spread move activated. They reach **every** wild of the wave
   * (× `capture.spreadMult` with 2+ wilds) once their damage token attacks, whatever its target (`expandSpreadHits`
   * in damage.ts). `target` is the rolled one and only keys the group. Absent = a single-target hit.
   */
  spread?: boolean
}

export interface WildPokemon extends IndividualCore {
  isLegendary: boolean
  isRoaming: boolean
  maxHp: number
  damage: number
  /** Remaining HP fraction, never below `capture.minHpFraction`. */
  hpFraction: number
  status: WildStatus | null
  studyBallEligible: boolean
  /** Lowest ball that guarantees the catch because it is shiny (GDD §11.1), or null. */
  guaranteedBall: BallSlug | null
  failedThrows: number
  /** Multiplier for the next throw (nextThrowBonus), 1 if none. */
  nextThrowBonus: number
  /** HP fraction removed by counterReflect (kept when the wave's damage is recomputed); absent = 0. */
  extraHpLoss?: number
  /** Share of max HP removed by poison so far (status.ts `poisonTick`, kept when the damage is recomputed); absent = 0. */
  poisonHpLoss?: number
  /** Turns spent poisoned (badly poisoned loses n/16 on its n-th turn); absent = 0. */
  poisonTurns?: number
  outcome: 'pending' | 'caught' | 'fled'
  caughtUid: string | null
}

export interface Wave {
  index: number
  wilds: WildPokemon[]
  /** available → used/lost; `converted` = no eligible wild, became a Poké Ball in the inventory. */
  studyBall: 'available' | 'used' | 'lost' | 'converted'
  contributions: EnergyContribution[]
  /** Per-wild hits that produced each wild's `damage` (absent in encounters saved before the damage model). */
  hits?: WaveHit[]
  /**
   * Manual damage split (`EncounterState.damageMode: 'manual'`): damage token key (`tokenKey(uid, type)`, one token
   * per member and attack type) → wild slot that takes all of its hits, or `'auto'` (its hits keep their
   * `WaveHit.target`, today's maxHp-weighted split). Tokens missing here deal no damage yet. Saves from before the
   * per-type tokens are keyed by member uid (all of its types at once): still read as such (`tokenAssignment`).
   * Absent = automatic mode (or an older save): `hits` apply as rolled.
   */
  assignments?: Record<string, DamageAssignment>
  /** The first ball of the wave was thrown: no more attacks (unassigned members with Energy went to `'auto'`). */
  damageLocked?: boolean
  /**
   * Attacks already made (GDD §11.4): damage token key (`tokenKey`; member uid in older saves) → the wild that
   * struck back and its counterattack. Assigning is an attack and is irreversible.
   */
  attacks?: Record<string, WaveAttack>
  /** Types whose condition counted as active for species weighting. */
  activeConditionTypes: TypeSlug[]
}

/** Counterattack of a wild against one team member (a failed ball, or an attack). */
export interface CounterResult {
  /** Who took it. */
  targetUid: string
  attackType: TypeSlug
  effectiveness: number
  /** Energy removed (0 if missed, healed or immune). */
  damage: number
  missed: boolean
  /** Energy healed by counterImmuneType (0 otherwise). */
  healed: number
  /** Wild HP fraction removed by counterReflect. */
  reflected: number
  statusInflicted: WildStatus | null
  /** counterMinHp1 kept it at 1. */
  survivedWith1: boolean
  energyAfter: number
}

/** One member's attack of a wave and the counterattack it drew. */
export interface WaveAttack {
  /** Wild that struck back: the assigned slot, or (automatic split) the one that took most of its damage; null = none pending. */
  wildIndex: number | null
  /** null when the wild could not strike back (`skipped`) or there was no wild. */
  counter: CounterResult | null
  /** Why there was no counterattack: the wild was asleep, or paralysis stopped it (`capture.paralysisSkipCounter`). */
  skipped: 'asleep' | 'paralyzed' | null
  /** Wild slots this attack's Poison-type hits poisoned (absent = none). */
  poisoned?: number[]
  /** The token's spread hits reached every wild of the wave (absent = it had none). */
  spread?: boolean
}

/** Where a damage token goes: a wild slot, or the automatic split. */
export type DamageAssignment = number | 'auto'

/** How the session's damage reaches the wilds (copied from `PlayerState.autoDamage` at claim). */
export type DamageMode = 'auto' | 'manual'

export interface Charge {
  id: string
  kind: 'status' | 'reroll'
  status?: WildStatus
  sourceUid: string
  /** Technique or ability slug that produced it. */
  source: string
  /**
   * 25-min block of the session in which it triggered = the wave it belongs to (usable only there, lost when
   * that wave ends unused). Absent (older saves) = usable on the current or any later wave.
   */
  block?: number
}

/** Everything needed to roll a replacement wild (reroll charge). */
export interface WaveGenParams {
  focus: number
  trainerLevel: number
  soundDominant: 'silence' | 'music' | 'voice' | 'noise' | null
  teamTypes: TypeSlug[]
  typeWeightMults: Partial<Record<TypeSlug, number>>
  syncNature: { nature: string; chance: number } | null
  /**
   * League rung of the session (GDD §10.2): decides which evolved stages and legendaries can appear.
   * Absent (encounters saved before the subranks) = no restriction.
   */
  rank?: { league: LeagueId; sub: number }
}

export interface EncounterState {
  sessionId: string
  waves: Wave[]
  currentWave: number
  charges: Charge[]
  gen: WaveGenParams
  /** When-context of the session, for counterattack effects. */
  env: { localHour: number; weekend: boolean; weather: WeatherInput | null; noPauses: boolean; sessionMinutes: number }
  /** Fixed at claim. Absent (older saves) = `'auto'`. */
  damageMode?: DamageMode
  /** Live content of the claimed session (copied from `ActiveSession.contentHash`); the wave actions use it. Absent = 'base'. */
  contentHash?: string
}

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------

export interface PlayerProfile {
  trainerName: string
  locale: LocaleCode
  /** IANA zone (e.g. 'America/Lima') or fixed UTC offset in minutes. */
  timezone: TimeZoneSpec
  /** Typed city: fallback for the real weather when there is no device location. */
  city: string | null
  /**
   * Device location rounded to a ~0.1° cell (~10 km) by the client, for the
   * real weather (wins over `city`). Only the rounded cell is ever stored, so
   * the server can look up the weather when it starts a session (study groups
   * start invitees' sessions without their client). Absent in older saves = null.
   */
  location?: { lat: number; lon: number } | null
  /** Last time the timezone was changed (ms). Changes are locked for 30 days (anti-cheat on day/week keys). */
  timezoneChangedAt?: number | null
  /**
   * Manual weather. Only honored with DEV_TOOLS=1 (dev panel override): in
   * production the server ignores it, so old saves that still carry one get
   * no weather unless it is detected (GDD §9.2 "Clima").
   */
  weather: WeatherInput | null
  createdAt: number
}

export interface PlayerState {
  version: 1
  profile: PlayerProfile
  trainer: { level: number; exp: number }
  dust: number
  /** Item slug → amount (balls, potions, stones, mints…). The Study Ball never enters the inventory. */
  inventory: Record<string, number>
  candies: { chains: Record<string, number>; types: Partial<Record<TypeSlug, number>> }
  pokemon: Record<string, OwnedPokemon>
  /** Up to 6 uids, compact, slot 0 = leader. */
  team: string[]
  pokedex: { seen: string[]; caught: string[] }
  history: SessionSummary[]
  streak: {
    current: number
    best: number
    lastDayKey: string | null
    /** Days without sessions right before `lastDayKey` (for the Dark condition). */
    gapBeforeLastDay: number
    /** Week key in which streakProtect was last consumed. */
    protectUsedWeek: string | null
  }
  league: {
    weeklyPoints: Record<string, number>
    monthlyPoints: Record<string, number>
    bestLeague: LeagueId
    /** Best ladder rung ever reached (0 = Base 1). Absent in saves from before the subranks: first subrank of `bestLeague`. */
    bestRank?: number
    /** Week keys whose podium prize was already settled (kept short), see `settlePodium`. */
    podiumSettled?: string[]
  }
  roaming: { speciesSlug: string; sessionsLeft: number }[]
  pendingWishes: { sourceUid: string; pct: number; target: 'self' | 'team' | 'lowestAlly' }[]
  activeSession: ActiveSession | null
  encounter: EncounterState | null
  /** Per local day: minutes, sessions, first start (pruned to the last 14 days). */
  days: Record<string, DaySummary>
  lastSessionEndedAt: number | null
  /** Pomodoro rhythm (rhythm.ts). Absent in older saves = no chain. */
  rhythm?: RhythmState
  /** Uses of techniques with `limitPerWeek` (key `uid:move`), for `weekKey`. */
  techniqueWeekUses: { weekKey: string; uses: Record<string, number> }
  counters: { pokemon: number; session: number; charge: number }
  /** Daily/weekly missions and claimed Pokédex milestones (absent in older saves; see missions.ts). */
  missions?: MissionsState
  /** Saved teams (at most 10, see teams.ts). Absent in older saves = none. */
  teamPresets?: TeamPreset[]
  /**
   * Captures waiting for room in the Box (it was full, GDD §12.9): the player picks whom to release, converts the
   * capture into candies or keeps it once there is room. Absent in older saves = none.
   */
  pendingCaptures?: OwnedPokemon[]
  /** Preference: split the wave damage automatically (no assignment step). Absent = false. */
  autoDamage?: boolean
  /**
   * Trainer level-ups whose "Congratulations" window has not been dismissed yet (the rewards are already in
   * `inventory`/`dust`). Emptied by the `ackLevelUp` action. Absent in older saves = none.
   */
  pendingLevelUps?: PendingLevelUp[]
  /**
   * Gifts from support with a message whose window has not been dismissed yet (the items and Dust are already in
   * `inventory`/`dust`). Emptied by the `ackGifts` action. Absent = none. A grant without a message adds nothing here.
   */
  pendingGifts?: PendingGift[]
  /**
   * League news not yet seen (GDD §14): rungs climbed this week and the podium of a closed week. The Dust is
   * already in `dust`. Emptied by the `ackLeagueNotices` action. Absent = none.
   */
  pendingLeagueNotices?: LeagueNotice[]
  /** Completed trades of the local day `dayKey` (GDD §12.8 daily limit). Absent = none yet. */
  trades?: { dayKey: string; count: number }
  /** Pokémon received by trade whose arrival window has not been closed yet (`ackTrade`). Absent = none. */
  pendingTrades?: TradeArrival[]
}

/** A Pokémon that arrived by trade: what the arrival window (and the evolution moment) shows. */
export interface TradeArrival {
  /** Uid of the received Pokémon in this player's box. */
  uid: string
  /** Species it was sent as. */
  fromSpecies: string
  /** Species it is now (≠ `fromSpecies` when it evolved on arrival). */
  toSpecies: string
  shiny: boolean
  /** Trainer it came from. */
  partnerName: string
  at: number
}

/**
 * League news awaiting its notice. `from`/`to`/`rank` are ladder positions (0 = the first rung).
 * - `rankUp`: rungs climbed in the week `weekKey` (consecutive climbs of a week are merged).
 * - `podium`: place on the board of `rank` (the player's country, or the global one) when `weekKey` closed.
 */
export type LeagueNotice =
  | { kind: 'rankUp'; weekKey: string; from: number; to: number; dust: number; at: number }
  | { kind: 'podium'; weekKey: string; rank: number; place: number; scope: 'country' | 'global'; dust: number; at: number }

/** A trainer level-up awaiting its window: levels `from`→`to`, the rewards granted (summed) and when (ms). */
export interface PendingLevelUp {
  from: number
  to: number
  items: Record<string, number>
  dust: number
  at: number
}

/** A support gift awaiting its window: what was added, the admin's short plain-text message (ES and/or EN) and when (ms). */
export interface PendingGift {
  items: Record<string, number>
  dust: number
  message: { es?: string; en?: string }
  at: number
}

export type FocusInputs = {
  /** Labels returned by the classifier; null = no screen permission. */
  screenshotLabels: (FocusLabel | string)[] | null
  /** Scheduled screenshots that no tab could take. */
  missedCaptures: number
}

export type Result<T, E extends string = string> = { ok: true; value: T } | { ok: false; error: E }

export function ok<T>(value: T): { ok: true; value: T } {
  return { ok: true, value }
}
export function err<E extends string>(error: E): { ok: false; error: E } {
  return { ok: false, error }
}

/** structuredClone-free deep copy for plain JSON state. */
export function cloneState<T>(s: T): T {
  return JSON.parse(JSON.stringify(s)) as T
}
