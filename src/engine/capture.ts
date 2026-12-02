/**
 * Capture (GDD §11): balls, guarantees, capture formula, counterattacks,
 * fleeing, status/reroll charges and wave progression.
 */
import type { BallSlug, GameConfig, WildStatus } from './config'
import { defaultContext, getSpecies, type EngineContext } from './context'
import { encounterModifiers, resolveCounter } from './counter'
import { effectiveHits, isManualWave, lockWaveAttacks } from './damage'
import { isBoxFull, releaseCandyGain } from './box'
import { toOwnedPokemon } from './individual'
import { recordMissionEvent } from './missions'
import { grantTrainerLevelUp, trainerLevelFromExp } from './progression'
import { chance, type Rng } from './rng'
import { err, ok, type Charge, type CounterResult, type PlayerState, type Result, type WildPokemon, type EncounterState } from './state'
import { moveStatusSource, NO_MOVE_SOURCE, statusBlock, withStatus, type StatusImmunity, type StatusSource } from './status'
import { ballCovers, rollWild } from './waves'

export { ballCounterTarget, counterDamage, encounterModifiers, resolveCounter, resolveCounterOn } from './counter'
export type { CounterResult } from './state'

export type ThrowBall = BallSlug | 'study-ball'

/**
 * Catch probability: p = min(1, (1 − 2h/3) · (R/255) · ball · status · extra),
 * R = captureRate (≥ legendaryMinCaptureRate for legendaries/mythicals).
 */
export function captureChance(
  captureRate: number,
  isLegendary: boolean,
  hpFraction: number,
  ballMult: number,
  status: WildStatus | null,
  cfg: GameConfig,
  extraMult = 1,
): number {
  const R = isLegendary ? Math.max(captureRate, cfg.capture.legendaryMinCaptureRate) : captureRate
  const h = Math.max(cfg.capture.minHpFraction, Math.min(1, hpFraction))
  const statusMult = cfg.capture.statusMult[status ?? 'none']
  return Math.min(1, (1 - (2 * h) / 3) * (R / 255) * ballMult * statusMult * extraMult)
}

/** Catch chance of a wild with a ball given the current team (0..1; 1 when guaranteed). */
export function wildCatchChance(state: PlayerState, wild: WildPokemon, ball: ThrowBall, ctx: EngineContext = defaultContext()): number {
  return catchBreakdown(state, wild, ball, ctx).chance
}

/**
 * Why a catch chance is what it is (the factors of `captureChance`), for the UI tooltip.
 * `chance` is exactly `wildCatchChance`. `ifAsleep` / `ifParalyzed` / `withUltra` are the
 * chance the same throw would have with that status or ball (null when it would not change
 * or does not apply).
 */
export interface CatchBreakdown {
  chance: number
  /** 'study' = Study Ball on an eligible wild; 'ball' = a ball that guarantees this wild (shiny). */
  guaranteed: 'study' | 'ball' | null
  /** Species capture rate (0–255) actually used (legendaries get at least `legendaryMinCaptureRate`). */
  captureRate: number
  /** `captureRate / 255`. */
  rateFactor: number
  /** True when a legendary's rate was raised to the minimum. */
  legendaryFloor: boolean
  /** Remaining HP fraction used (never below `capture.minHpFraction`). */
  hpFraction: number
  /** True when the HP is already at the minimum that still counts. */
  hpAtFloor: boolean
  /** `1 − 2h/3`. */
  hpFactor: number
  /** Multiplier of the ball itself. */
  ballMult: number
  /** Multiplier from team abilities (1 = none). */
  abilityMult: number
  status: WildStatus | null
  statusMult: number
  /** One-off bonus on the next throw (e.g. from a counterattack effect); 1 = none. */
  nextThrowBonus: number
  /** True when the product exceeds 100 % and is capped. */
  capped: boolean
  ifAsleep: number | null
  ifParalyzed: number | null
  withUltra: number | null
}

export function catchBreakdown(state: PlayerState, wild: WildPokemon, ball: ThrowBall, ctx: EngineContext = defaultContext()): CatchBreakdown {
  const cfg = ctx.config
  const sp = getSpecies(wild.speciesSlug, ctx)
  const R = wild.isLegendary ? Math.max(sp.captureRate, cfg.capture.legendaryMinCaptureRate) : sp.captureRate
  const h = Math.max(cfg.capture.minHpFraction, Math.min(1, wild.hpFraction))
  const status = wild.status ?? null
  const base = {
    captureRate: R,
    rateFactor: R / 255,
    legendaryFloor: wild.isLegendary && R > sp.captureRate,
    hpFraction: h,
    hpAtFloor: wild.hpFraction <= cfg.capture.minHpFraction,
    hpFactor: 1 - (2 * h) / 3,
    status,
    statusMult: cfg.capture.statusMult[status ?? 'none'],
    nextThrowBonus: wild.nextThrowBonus ?? 1,
  }
  const study = ball === 'study-ball'
  const guaranteed = study ? (wild.studyBallEligible ? 'study' : null) : ballCovers(ball, wild.guaranteedBall) ? 'ball' : null
  if (study || guaranteed) {
    return { ...base, chance: study ? (wild.studyBallEligible ? 1 : 0) : 1, guaranteed, ballMult: 1, abilityMult: 1, capped: false, ifAsleep: null, ifParalyzed: null, withUltra: null }
  }
  const mods = encounterModifiers(state, ctx)
  const ballMult = cfg.capture.balls[ball].mult
  const p = (b: number, st: WildStatus | null) => captureChance(sp.captureRate, wild.isLegendary, wild.hpFraction, b * mods.ballMult, st, cfg, wild.nextThrowBonus)
  const chance = p(ballMult, status)
  const raw = base.hpFactor * base.rateFactor * ballMult * mods.ballMult * base.statusMult * base.nextThrowBonus
  const alt = (v: number) => (v > chance + 1e-9 ? v : null)
  return {
    ...base,
    chance,
    guaranteed: null,
    ballMult,
    abilityMult: mods.ballMult,
    capped: raw > 1,
    ifAsleep: status === null ? alt(p(ballMult, 'sleep')) : null,
    ifParalyzed: status === null ? alt(p(ballMult, 'paralysis')) : null,
    withUltra: ball !== 'ultra-ball' ? alt(p(cfg.capture.balls['ultra-ball'].mult, status)) : null,
  }
}

export type ThrowOutcome =
  | { kind: 'caught'; uid: string; ball: ThrowBall; chance: number; guaranteed: 'study' | 'shiny' | null; /** Box full (GDD §12.9): the capture waits as pending (`pending`) or, with the pending list full, became these candies. */ boxFull?: { pending: true } | { pending: false; candies: number } }
  | { kind: 'failed'; ball: ThrowBall; chance: number; counter: CounterResult | null; failedThrows: number; throwsLeft: number }
  | { kind: 'fled'; ball: ThrowBall; chance: number; counter: CounterResult | null; roaming: boolean }

export type ThrowError =
  | 'no_encounter'
  | 'wave_not_current'
  | 'unknown_wild'
  | 'wild_resolved'
  | 'no_ball'
  | 'study_ball_unavailable'
  | 'not_study_eligible'
  | 'session_active'

export interface WildRef {
  waveIndex: number
  wildIndex: number
}

function replaceWild(enc: EncounterState, ref: WildRef, wild: WildPokemon, patch: Partial<EncounterState['waves'][number]> = {}): EncounterState {
  return {
    ...enc,
    waves: enc.waves.map((w) =>
      w.index === ref.waveIndex ? { ...w, ...patch, wilds: w.wilds.map((x, i) => (i === ref.wildIndex ? wild : x)) } : w,
    ),
  }
}

/**
 * Throw a ball at a wild of the current wave. Consumes the ball (Study Ball:
 * one per wave, only on eligible wilds, never in the inventory). On a fail the
 * wild counterattacks (except the first fail with counterNoFirst); after
 * `maxFailedThrows` (+ team bonus) fails it flees (legendaries become roaming).
 */
export function throwBall(
  state: PlayerState,
  ref: WildRef,
  ball: ThrowBall,
  rng: Rng,
  now: number,
  ctx: EngineContext = defaultContext(),
): Result<{ state: PlayerState; outcome: ThrowOutcome }, ThrowError> {
  const cfg = ctx.config
  const enc = state.encounter
  if (!enc) return err('no_encounter')
  if (state.activeSession) return err('session_active')
  if (ref.waveIndex !== enc.currentWave) return err('wave_not_current')
  const rawWave = enc.waves[ref.waveIndex]
  if (!rawWave?.wilds[ref.wildIndex]) return err('unknown_wild')
  if (rawWave.wilds[ref.wildIndex]?.outcome !== 'pending') return err('wild_resolved')
  // The first ball locks the wave: every member that has not attacked yet (and has Energy) attacks
  // with the automatic split, and each attacked wild strikes back at its attacker (GDD §11.4).
  // The Study Ball is the exception: it is a sure catch that needs no damage, so it neither locks
  // the wave nor makes anyone attack; you can still assign your team to the other wilds after it.
  // A manual wave (the player assigns the attacks) is never locked by a throw: nobody attacks unless the player sent
  // them, and whoever is left simply does not attack this wave (no counterattack, their damage is lost). Only an
  // automatic-mode wave (the "Auto" preference) attacks with everyone at the first ball.
  const manualWave = isManualWave(rawWave)
  let s: PlayerState = ball === 'study-ball' || manualWave ? state : lockWaveAttacks(state, ref.waveIndex, rng, ctx)
  let encounter: EncounterState = s.encounter as EncounterState
  const wave = encounter.waves[ref.waveIndex] as EncounterState['waves'][number]
  const wild = wave.wilds[ref.wildIndex] as WildPokemon
  let guaranteed: 'study' | 'shiny' | null = null
  let p: number
  if (ball === 'study-ball') {
    if (wave.studyBall !== 'available') return err('study_ball_unavailable')
    if (!wild.studyBallEligible) return err('not_study_eligible')
    guaranteed = 'study'
    p = 1
  } else {
    if ((s.inventory[ball] ?? 0) <= 0) return err('no_ball')
    s = { ...s, inventory: { ...s.inventory, [ball]: (s.inventory[ball] ?? 0) - 1 } }
    if (ballCovers(ball, wild.guaranteedBall)) {
      guaranteed = 'shiny'
      p = 1
    } else {
      p = wildCatchChance(s, wild, ball, ctx)
    }
  }
  const usedWild: WildPokemon = { ...wild, nextThrowBonus: 1 }
  const wavePatch = ball === 'study-ball' ? { studyBall: 'used' as const } : {}

  if (guaranteed || chance(rng, p)) {
    const uid = `p${s.counters.pokemon + 1}`
    const sp = getSpecies(wild.speciesSlug, ctx)
    const isNewSpecies = !s.pokedex.caught.includes(sp.slug)
    const chainKey = String(sp.evolutionChainId)
    // Box full (GDD §12.9): the capture waits as pending until the player swaps it for a Pokémon, converts it into
    // candies or keeps it. With `maxPending` waiting, a normal capture becomes candies at once; shinies and
    // legendaries always wait (the player is never forced to lose one).
    const pendingList = s.pendingCaptures ?? []
    const boxFull = isBoxFull(s, ctx)
    const pending = boxFull && (wild.isShiny || wild.isLegendary || pendingList.length < cfg.box.maxPending)
    const converted = boxFull && !pending
    const candies = cfg.progression.candiesOnCatch + (converted ? releaseCandyGain(sp.slug, ctx).gain : 0)
    const owned = converted ? null : toOwnedPokemon(wild, uid, now, ball, ctx)
    encounter = replaceWild(encounter, ref, { ...usedWild, outcome: 'caught', caughtUid: converted ? null : uid }, wavePatch)
    const trainerExp = s.trainer.exp + (isNewSpecies ? cfg.trainer.expPerNewSpecies : 0)
    s = {
      ...s,
      pokemon: owned && !boxFull ? { ...s.pokemon, [uid]: owned } : s.pokemon,
      ...(pending && owned ? { pendingCaptures: [...pendingList, owned] } : {}),
      candies: { ...s.candies, chains: { ...s.candies.chains, [chainKey]: (s.candies.chains[chainKey] ?? 0) + candies } },
      pokedex: {
        seen: s.pokedex.seen.includes(sp.slug) ? s.pokedex.seen : [...s.pokedex.seen, sp.slug],
        caught: isNewSpecies ? [...s.pokedex.caught, sp.slug] : s.pokedex.caught,
      },
      roaming: s.roaming.filter((r) => r.speciesSlug !== sp.slug),
      trainer: { exp: trainerExp, level: s.trainer.level },
      counters: converted ? s.counters : { ...s.counters, pokemon: s.counters.pokemon + 1 },
      history: s.history.map((h) => (h.id === enc.sessionId ? { ...h, caught: h.caught + 1 } : h)),
      encounter,
    }
    const levelBefore = s.trainer.level
    const levelAfter = Math.max(levelBefore, trainerLevelFromExp(s.trainer.exp, ctx))
    s = { ...s, trainer: { exp: s.trainer.exp, level: levelAfter } }
    s = grantTrainerLevelUp(s, levelBefore, levelAfter, now, ctx)
    s = recordMissionEvent(s, { kind: 'catch', types: sp.types, ball, firstThrow: wild.failedThrows === 0 }, now, ctx)
    return ok({ state: s, outcome: { kind: 'caught', uid, ball, chance: p, guaranteed, ...(pending ? { boxFull: { pending: true as const } } : converted ? { boxFull: { pending: false as const, candies } } : {}) } })
  }

  // Failed throw
  const mods = encounterModifiers(s, ctx)
  const failed = usedWild.failedThrows + 1
  let nextWild: WildPokemon = { ...usedWild, failedThrows: failed }
  let counter: CounterResult | null = null
  if (!(mods.counterNoFirst && failed === 1)) {
    const r = resolveCounter(s, nextWild, rng, ctx)
    if (r) {
      counter = r.counter
      nextWild = r.wild
      s = { ...s, pokemon: { ...s.pokemon, [r.target.uid]: r.target } }
    }
  }
  if (failed >= mods.maxFailedThrows) {
    nextWild = { ...nextWild, outcome: 'fled' }
    encounter = replaceWild(encounter, ref, nextWild, wavePatch)
    s = { ...s, encounter, roaming: nextWild.isLegendary ? addRoaming(s.roaming, nextWild.speciesSlug, cfg) : s.roaming }
    return ok({ state: s, outcome: { kind: 'fled', ball, chance: p, counter, roaming: nextWild.isLegendary } })
  }
  encounter = replaceWild(encounter, ref, nextWild, wavePatch)
  s = { ...s, encounter }
  return ok({ state: s, outcome: { kind: 'failed', ball, chance: p, counter, failedThrows: failed, throwsLeft: mods.maxFailedThrows - failed } })
}

function addRoaming(list: PlayerState['roaming'], slug: string, cfg: GameConfig): PlayerState['roaming'] {
  return [...list.filter((r) => r.speciesSlug !== slug), { speciesSlug: slug, sessionsLeft: cfg.encounters.roamingSessions }]
}

export type ChargeError =
  | 'no_encounter'
  | 'unknown_charge'
  | 'wrong_charge_kind'
  | 'unknown_wild'
  | 'wild_resolved'
  | 'wave_passed'
  | 'charge_other_wave'
  | 'already_has_status'
  | `status_immune_${StatusImmunity}`

/**
 * Can charge `c` be used on wave `waveIndex`? Only on the wave of its block while that wave is the current one;
 * a charge without block (older saves) on the current or a later wave, as before.
 */
export function chargeUsableOn(c: Pick<Charge, 'block'>, waveIndex: number, currentWave: number): boolean {
  return c.block === undefined ? waveIndex >= currentWave : c.block === waveIndex && waveIndex === currentWave
}

/** The charges the player can use in the current wave (those of its block, plus any older charge without block). */
export function chargesForWave(enc: Pick<EncounterState, 'charges' | 'currentWave'>): Charge[] {
  return enc.charges.filter((c) => chargeUsableOn(c, enc.currentWave, enc.currentWave))
}

function chargeTarget(state: PlayerState, chargeId: string, kind: 'status' | 'reroll', ref: WildRef) {
  const enc = state.encounter
  if (!enc) return err('no_encounter' as const)
  const charge = enc.charges.find((c) => c.id === chargeId)
  if (!charge) return err('unknown_charge' as const)
  if (charge.kind !== kind) return err('wrong_charge_kind' as const)
  if (ref.waveIndex < enc.currentWave) return err('wave_passed' as const)
  if (!chargeUsableOn(charge, ref.waveIndex, enc.currentWave)) return err('charge_other_wave' as const)
  const wild = enc.waves[ref.waveIndex]?.wilds[ref.wildIndex]
  if (!wild) return err('unknown_wild' as const)
  if (wild.outcome !== 'pending') return err('wild_resolved' as const)
  return ok({ enc, charge, wild })
}

/** What inflicts a status charge: its technique (type, powder), or nothing for an ability (e.g. Static). */
export function chargeStatusSource(state: PlayerState, charge: Pick<Charge, 'source' | 'sourceUid'>, ctx: EngineContext = defaultContext()): StatusSource {
  return state.pokemon[charge.sourceUid]?.ability === charge.source ? NO_MOVE_SOURCE : moveStatusSource(charge.source, ctx)
}

/** Why status charge `charge` cannot go on this wild (it already has a status, or it is immune); null = it can. */
export function chargeBlock(state: PlayerState, charge: Charge, wild: WildPokemon, ctx: EngineContext = defaultContext()): StatusImmunity | 'has_status' | null {
  if (charge.kind !== 'status' || !charge.status) return null
  return statusBlock(wild, charge.status, chargeStatusSource(state, charge, ctx), ctx)
}

/**
 * Use a status charge (sleep/paralysis/poison/bad poison) on a wild of its wave. Applying a charge is not an
 * attack: it never draws a counterattack nor passes a turn. Refused when the wild already has a status or is
 * immune (GDD §11.4: Electric never paralyzed, Thunder Wave not on Ground, powders not on Grass, Poison/Steel
 * never poisoned).
 */
export function applyStatusCharge(state: PlayerState, chargeId: string, ref: WildRef, ctx: EngineContext = defaultContext()): Result<PlayerState, ChargeError> {
  const r = chargeTarget(state, chargeId, 'status', ref)
  if (!r.ok) return r
  const { enc, charge, wild } = r.value
  const block = chargeBlock(state, charge, wild, ctx)
  if (block === 'has_status') return err('already_has_status')
  if (block) return err(`status_immune_${block}`)
  const next = replaceWild(enc, ref, charge.status ? withStatus(wild, charge.status) : wild)
  return ok({ ...state, encounter: { ...next, charges: enc.charges.filter((c) => c.id !== chargeId) } })
}

/** Use a reroll charge: replace a wild with a freshly rolled one (it takes the hits aimed at that slot). */
export function rerollWild(state: PlayerState, chargeId: string, ref: WildRef, rng: Rng, ctx: EngineContext = defaultContext()): Result<PlayerState, ChargeError> {
  const r = chargeTarget(state, chargeId, 'reroll', ref)
  if (!r.ok) return r
  const { enc } = r.value
  const wave = enc.waves[ref.waveIndex]
  if (!wave) return err('unknown_wild')
  // The new wild takes the damage aimed at its slot (in manual mode: the tokens assigned to it).
  const hits = wave.hits ? effectiveHits(wave, ctx) : undefined
  const fresh = rollWild(rng, { waveIndex: ref.waveIndex, gen: enc.gen, activeConditionTypes: wave.activeConditionTypes, contributions: wave.contributions, hits, slot: ref.wildIndex, env: enc.env }, ctx)
  let next = replaceWild(enc, ref, fresh)
  let inventory = state.inventory
  const nw = next.waves[ref.waveIndex]
  if (nw && nw.studyBall === 'available' && !nw.wilds.some((w) => w.studyBallEligible && w.outcome === 'pending')) {
    // No eligible wild left: the Study Ball becomes a Poké Ball (GDD §11.1).
    next = { ...next, waves: next.waves.map((w) => (w.index === nw.index ? { ...w, studyBall: 'converted' } : w)) }
    inventory = { ...inventory, 'poke-ball': (inventory['poke-ball'] ?? 0) + 1 }
  }
  const seen = state.pokedex.seen.includes(fresh.speciesSlug) ? state.pokedex.seen : [...state.pokedex.seen, fresh.speciesSlug]
  return ok({ ...state, inventory, pokedex: { ...state.pokedex, seen }, encounter: { ...next, charges: enc.charges.filter((c) => c.id !== chargeId) } })
}

/**
 * Move to the next wave. An unused Study Ball is lost, and so are the unused charges of that wave;
 * uncaught legendaries of the wave left behind become roaming. After the last wave the encounter ends.
 */
export function advanceWave(state: PlayerState, ctx: EngineContext = defaultContext()): PlayerState {
  const enc = state.encounter
  if (!enc) return state
  const cur = enc.waves[enc.currentWave]
  let roaming = state.roaming
  const waves = enc.waves.map((w) => {
    if (w.index !== enc.currentWave) return w
    return { ...w, studyBall: w.studyBall === 'available' ? ('lost' as const) : w.studyBall }
  })
  if (cur) for (const w of cur.wilds) if (w.outcome === 'pending' && w.isLegendary) roaming = addRoaming(roaming, w.speciesSlug, ctx.config)
  const nextIndex = enc.currentWave + 1
  if (nextIndex >= enc.waves.length) return { ...state, roaming, encounter: null }
  // Charges of the wave left behind are lost unused (they belong to their 25-min block, like damage tokens).
  const charges = enc.charges.filter((c) => c.block === undefined || c.block >= nextIndex)
  return { ...state, roaming, encounter: { ...enc, waves, currentWave: nextIndex, charges } }
}

/** End the encounter now (remaining waves are skipped, charges expire). */
export function finishEncounter(state: PlayerState, ctx: EngineContext = defaultContext()): PlayerState {
  let s = state
  while (s.encounter) s = advanceWave(s, ctx)
  return s
}
