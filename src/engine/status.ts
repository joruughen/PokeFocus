/**
 * Wild statuses (GDD §11.4): immunities as in the main series (Gen 6+), the paralysis counter roll,
 * poison from Poison-type hits and the per-turn poison damage. Pure and deterministic (the RNG is passed in).
 *
 * - A wild has at most one status.
 * - Electric types cannot be paralyzed; an Electric-type move (Thunder Wave) does not affect Ground types.
 * - Powder and spore moves (Stun Spore, Sleep Powder, Spore, Poison Powder…) do not affect Grass types.
 * - Poison and Steel types cannot be poisoned (regular or badly).
 * - Poison-type damage moves may poison: one roll per attack (damage token) and wild reached (`rollAttackPoison`).
 * - A **turn** is one attack (one damage token) against any wild of the wave (its counterattack included): every
 *   poisoned wild of that wave then loses HP (`poisonPerTurn`, or n × `toxicPerTurnStep` on its n-th turn badly
 *   poisoned). The `capture.minHpFraction` floor still applies.
 */
import type { GameConfig, WildStatus } from './config'
import { defaultContext, getSpecies, type EngineContext } from './context'
import type { TypeSlug } from './data-types'
import { chance, type Rng } from './rng'
import type { WaveHit, WildPokemon } from './state'
import { hpFractionAfter } from './waves'

/** Powder and spore moves: Grass types are immune to them (Gen 6+). */
export const POWDER_MOVES: ReadonlySet<string> = new Set(['stun-spore', 'sleep-powder', 'spore', 'poison-powder', 'cotton-spore', 'rage-powder', 'powder', 'magic-powder'])

/** What inflicts a status: the move's type (null for abilities or unknown moves) and whether it is a powder. */
export interface StatusSource {
  moveType: TypeSlug | null
  powder: boolean
}

/** No move behind it (an ability, e.g. Static): only the type immunities of the status itself apply. */
export const NO_MOVE_SOURCE: StatusSource = { moveType: null, powder: false }

/** The source of a status inflicted by technique `move` (unknown slugs count as no move). */
export function moveStatusSource(move: string, ctx: EngineContext = defaultContext()): StatusSource {
  const m = ctx.movesBySlug.get(move)
  return { moveType: m?.type ?? null, powder: POWDER_MOVES.has(move) }
}

/**
 * Why a wild of these types is immune to `status` from `src` (null = it is not):
 * `electric` (Electric types are never paralyzed), `ground` (Electric-type paralysis on a Ground type),
 * `powder` (a powder/spore move on a Grass type), `poison` / `steel` (those types are never poisoned).
 */
export type StatusImmunity = 'electric' | 'ground' | 'powder' | 'poison' | 'steel'

export function statusImmunity(status: WildStatus, wildTypes: readonly TypeSlug[], src: StatusSource): StatusImmunity | null {
  if (src.powder && wildTypes.includes('grass')) return 'powder'
  if (status === 'paralysis') {
    if (wildTypes.includes('electric')) return 'electric'
    if (src.moveType === 'electric' && wildTypes.includes('ground')) return 'ground'
  }
  if (status === 'poison' || status === 'toxic') {
    if (wildTypes.includes('poison')) return 'poison'
    if (wildTypes.includes('steel')) return 'steel'
  }
  return null
}

/** Why `status` cannot be put on this wild: it already has one, or an immunity. null = it can. */
export function statusBlock(
  wild: Pick<WildPokemon, 'status' | 'speciesSlug'>,
  status: WildStatus,
  src: StatusSource,
  ctx: EngineContext = defaultContext(),
): StatusImmunity | 'has_status' | null {
  if (wild.status) return 'has_status'
  return statusImmunity(status, getSpecies(wild.speciesSlug, ctx).types, src)
}

/** Put `status` on a wild (no checks). Poison starts its turn count at 0. */
export function withStatus(wild: WildPokemon, status: WildStatus): WildPokemon {
  return status === 'poison' || status === 'toxic' ? { ...wild, status, poisonTurns: 0 } : { ...wild, status }
}

export function isPoisoned(wild: Pick<WildPokemon, 'status'>): boolean {
  return wild.status === 'poison' || wild.status === 'toxic'
}

/**
 * Does the wild skip its counterattack against an attacker? Asleep: always (no draw). Paralyzed: with
 * `capture.paralysisSkipCounter` (one draw at the moment of the attack). Any other status (poison) or none: never
 * (no draw, so teams that never paralyze consume the same random numbers as before).
 */
export function counterSkip(wild: Pick<WildPokemon, 'status'>, rng: Rng, cfg: GameConfig): 'asleep' | 'paralyzed' | null {
  if (wild.status === 'sleep') return 'asleep'
  if (wild.status === 'paralysis') return chance(rng, cfg.capture.paralysisSkipCounter) ? 'paralyzed' : null
  return null
}

/**
 * Poison a Poison-type damage move can inflict on an attack: the move's own secondary-effect chance (PokeAPI
 * `meta.ailment_chance`, e.g. Poison Jab 30 %, Poison Fang 50 % badly poisoned), or `capture.poisonChancePerAttack`
 * when the data has none. null = it cannot poison (not Poison-type, or the no-damage-move hit).
 */
export function hitPoison(hit: Pick<WaveHit, 'move' | 'type'>, ctx: EngineContext = defaultContext()): { status: 'poison' | 'toxic'; chance: number } | null {
  if (hit.type !== 'poison' || !hit.move) return null
  const a = ctx.movesBySlug.get(hit.move)?.ailment
  if (a && (a.status === 'poison' || a.status === 'toxic') && a.chance > 0) return { status: a.status, chance: a.chance }
  return { status: 'poison', chance: ctx.config.capture.poisonChancePerAttack }
}

/**
 * Roll whether one attack (a damage token) poisons a wild it reaches: **one** draw per token and wild, whatever
 * the number of hits, with the best chance among its Poison-type moves that reached it (`hitPoison`; a tie keeps
 * the first, in hit order). Draws nothing when no hit can poison, the wild already has a status or it is immune.
 */
export function rollAttackPoison(wild: WildPokemon, hits: readonly WaveHit[], rng: Rng, ctx: EngineContext = defaultContext()): 'poison' | 'toxic' | null {
  if (wild.outcome !== 'pending' || wild.status) return null
  let best: { status: 'poison' | 'toxic'; chance: number } | null = null
  for (const h of hits) {
    const p = hitPoison(h, ctx)
    if (p && p.chance > 0 && (!best || p.chance > best.chance)) best = p
  }
  if (!best) return null
  if (statusImmunity(best.status, getSpecies(wild.speciesSlug, ctx).types, NO_MOVE_SOURCE)) return null
  return chance(rng, Math.min(1, best.chance)) ? best.status : null
}

/** Share of max HP the wild's next poisoned turn removes (0 when it is not poisoned). */
export function poisonLossNext(wild: Pick<WildPokemon, 'status' | 'poisonTurns'>, cfg: GameConfig): number {
  if (wild.status === 'poison') return cfg.capture.poisonPerTurn
  if (wild.status === 'toxic') return ((wild.poisonTurns ?? 0) + 1) * cfg.capture.toxicPerTurnStep
  return 0
}

/** HP fraction of a wild from its hits' damage plus the losses that are not hits (counterReflect, poison). */
export function wildHpFraction(wild: Pick<WildPokemon, 'damage' | 'maxHp' | 'extraHpLoss' | 'poisonHpLoss'>, cfg: GameConfig): number {
  return hpFractionAfter(wild.damage + ((wild.extraHpLoss ?? 0) + (wild.poisonHpLoss ?? 0)) * wild.maxHp, wild.maxHp, cfg)
}

/** One turn passes for a wild: a pending poisoned wild loses its poison share (never below the HP floor). */
export function poisonTick(wild: WildPokemon, cfg: GameConfig): WildPokemon {
  if (wild.outcome !== 'pending' || !isPoisoned(wild)) return wild
  const loss = poisonLossNext(wild, cfg)
  const next = { ...wild, poisonTurns: (wild.poisonTurns ?? 0) + 1, poisonHpLoss: (wild.poisonHpLoss ?? 0) + loss }
  return { ...next, hpFraction: Math.min(wild.hpFraction, wildHpFraction(next, cfg)) }
}
