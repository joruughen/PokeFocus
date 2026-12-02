/**
 * Every technique a Pokémon's species can ever have in PokeFocus, and where this individual stands on each one
 * (equipped, known, or missing and why). Pure: the techniques popup of the Pokémon sheet only renders it.
 *
 * What "possible" means follows the engine (src/engine/moves.ts, individual.ts, advanced.ts):
 *  - level-up moves (`learnset.levelUp`): learned for good at their level (`levelUpMovesUpTo` / `applyLevel`);
 *  - extra moves: each individual rolls a few at random among the egg, tutor and machine moves that are not
 *    level-up moves (`extraMoveCandidates`, `rollExtraMoves`); they unlock at a level that depends on their power
 *    (`extraMoveUnlockLevel`);
 *  - TMs (`tmCandidates`, `useTm`): teach any machine move the individual cannot equip yet, from a trainer level
 *    (`config.advanced.tm`). Egg and tutor moves cannot be taught: the ones an individual did not roll never come.
 * Only usable moves count (`isUsableMove`), and the copy move of Ditto is left out because it is never equipped.
 * The moves the individual already has (they stay when it evolves) are always part of the pool, so "known" never
 * exceeds "possible".
 */
import { defaultContext, getSpecies, type EngineContext } from '../../../engine/context'
import { tmCandidates, unlockLevel } from '../../../engine/advanced'
import { equippableMoves, extraMoveCandidates, extraMoveUnlockLevel, getTechnique, isCopyMove, isUsableMove, type TechniqueInfo } from '../../../engine/moves'
import type { OwnedPokemon } from '../../../engine/state'

/** Why an individual does not have a technique yet. `viaTm`: a TM could teach it right now. */
export type MissingReason =
  /** Level-up move of the species, level not reached yet. */
  | { kind: 'level'; level: number; viaTm: boolean }
  /** The individual rolled it as an extra move, but it unlocks at a higher level. */
  | { kind: 'unlock'; level: number; viaTm: boolean }
  /** In the machine learnset and not rolled by this individual: only a TM can teach it. */
  | { kind: 'tm' }
  /** Egg or tutor move this individual did not roll (other individuals can); no TM teaches it. */
  | { kind: 'notRolled' }

export type PoolState = 'equipped' | 'known' | 'missing'

export interface PoolMove {
  info: TechniqueInfo
  state: PoolState
  /** Equipped slot (0-based), else null. */
  slot: number | null
  /** Learned with a TM (it carries the MT tag). */
  learnedWithTm: boolean
  /** Only for `missing`. */
  why: MissingReason | null
}

export interface TechniquePool {
  /** Ordered: equipped (by slot), then the other known ones, then the missing ones (soonest reason first). */
  moves: PoolMove[]
  /** Every technique the species can ever have (plus what the individual keeps from earlier forms). */
  total: number
  /** Equipped + known. */
  known: number
  equipped: number
  missing: number
  /** Trainer level that unlocks TMs while the player is below it; null when TMs are already unlocked. */
  tmFrom: number | null
}

const REASON_ORDER: Record<MissingReason['kind'], number> = { level: 0, unlock: 1, tm: 2, notRolled: 3 }

/** Damage first (strongest first), then special techniques; the slug breaks ties so the order is stable. */
function byStrength(a: TechniqueInfo, b: TechniqueInfo): number {
  return b.power - a.power || a.slug.localeCompare(b.slug)
}

export function techniquePool(
  p: Pick<OwnedPokemon, 'speciesSlug' | 'level' | 'learnedMoves' | 'extraMoves' | 'equippedMoves' | 'tmMoves'>,
  trainerLevel: number,
  ctx: EngineContext = defaultContext(),
): TechniquePool {
  const sp = getSpecies(p.speciesSlug, ctx)
  const counts = (m: string) => isUsableMove(m, ctx) && !isCopyMove(m, ctx)

  // Lowest level at which the species learns each move by leveling up.
  const levelOf = new Map<string, number>()
  for (const { move, level } of sp.learnset.levelUp) {
    if (counts(move) && level < (levelOf.get(move) ?? Infinity)) levelOf.set(move, level)
  }
  const slugs = new Set<string>([
    ...levelOf.keys(),
    ...extraMoveCandidates(sp, ctx).filter(counts),
    ...sp.learnset.machine.filter(counts),
    ...p.learnedMoves.filter(counts),
    ...p.extraMoves.filter(counts),
  ])

  const equippable = new Set(equippableMoves(p, ctx))
  const tm = new Set(tmCandidates(p, ctx))
  const rolled = new Set(p.extraMoves)

  const moves: PoolMove[] = []
  for (const slug of slugs) {
    const info = getTechnique(slug, ctx)
    if (!info) continue
    const slot = p.equippedMoves.indexOf(slug)
    const learnedWithTm = p.tmMoves?.includes(slug) ?? false
    if (equippable.has(slug)) {
      moves.push({ info, state: slot >= 0 ? 'equipped' : 'known', slot: slot >= 0 ? slot : null, learnedWithTm, why: null })
      continue
    }
    // Missing: the soonest way to get it by leveling (level-up level or the unlock level of a rolled extra),
    // else a TM, else never for this individual.
    const lv = levelOf.get(slug)
    const unlock = rolled.has(slug) ? extraMoveUnlockLevel(slug, ctx) : null
    const viaTm = tm.has(slug)
    let why: MissingReason
    if (lv !== undefined && lv > p.level && (unlock === null || lv <= unlock)) why = { kind: 'level', level: lv, viaTm }
    else if (unlock !== null && unlock > p.level) why = { kind: 'unlock', level: unlock, viaTm }
    else if (viaTm) why = { kind: 'tm' }
    else why = { kind: 'notRolled' }
    moves.push({ info, state: 'missing', slot: null, learnedWithTm, why })
  }

  const rank = (m: PoolMove) => (m.state === 'equipped' ? 0 : m.state === 'known' ? 1 : 2)
  moves.sort((a, b) => {
    const r = rank(a) - rank(b)
    if (r !== 0) return r
    if (a.state === 'equipped') return (a.slot ?? 0) - (b.slot ?? 0)
    if (a.state === 'known') return byStrength(a.info, b.info)
    const wa = a.why!
    const wb = b.why!
    const level = (w: MissingReason) => ('level' in w ? w.level : 0)
    return REASON_ORDER[wa.kind] - REASON_ORDER[wb.kind] || level(wa) - level(wb) || byStrength(a.info, b.info)
  })

  const equipped = moves.filter((m) => m.state === 'equipped').length
  const known = moves.filter((m) => m.state !== 'missing').length
  const tmLevel = unlockLevel('tm', ctx)
  return { moves, total: moves.length, known, equipped, missing: moves.length - known, tmFrom: trainerLevel < tmLevel ? tmLevel : null }
}
