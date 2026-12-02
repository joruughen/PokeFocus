/**
 * Damage split and attacks (docs/session-depth-plan.md §A, GDD §11.4).
 *
 * Every team member that acted during a wave's 25-min block has one **damage
 * token per attack type** (`tokenKey(uid, type)`): all of its hits of that type
 * in that block (`Wave.hits`, grouped by move). Charmander with Ember and Tackle
 * has a Fire token and a Normal token. In manual mode the player sends each
 * token to one wild. **Assigning is an attack and is irreversible**: the wild
 * strikes back at the attacker right away (recorded in `Wave.attacks[key]`),
 * unless it is asleep (never strikes back) or paralysis stops it
 * (`capture.paralysisSkipCounter`). Every token is its own attack, so a member
 * with two types draws two counterattacks. Each attack is a **turn**: a
 * Poison-type token may poison each wild it reaches (one roll per token and wild),
 * and every poisoned wild of the wave loses HP at the end of it (`status.ts`).
 * An exhausted member (0 Energy) cannot attack. The Auto button attacks with
 * every token left, each on the pending wild where it does the most useful
 * damage (`autoTokenTarget`). An automatic-mode wave attacks at its first ball
 * with every token left, its hits keeping their rolled maxHp-weighted targets
 * (`'auto'`): the wild that takes most of a token's damage strikes back.
 *
 * Spread hits (GDD §7.1, `WaveHit.spread`) reach every wild of the wave once
 * their token attacks, whatever its target (`expandSpreadHits`); only the
 * token's target strikes back. Saves from before the per-type tokens keep their
 * per-member assignments and attacks (`tokenAssignment`, `tokenAttack`).
 *
 * Damage per wild is always derived from the hits that reach its slot with the
 * same formulas as before (`hitDamage`, `hpFractionAfter`): damage below
 * `capture.minHpFraction` is wasted.
 */
import type { GameConfig } from './config'
import { defaultContext, getSpecies, type EngineContext } from './context'
import { resolveCounterOn } from './counter'
import type { TypeSlug } from './data-types'
import type { Rng } from './rng'
import { err, ok, type DamageAssignment, type EncounterState, type PlayerState, type Result, type Wave, type WaveAttack, type WaveHit, type WildPokemon } from './state'
import { computeStats } from './stats'
import { counterSkip, poisonTick, rollAttackPoison, wildHpFraction, withStatus } from './status'
import { damageFromHits, expandSpreadHits, hitDamage, typeEffectiveness } from './waves'

export interface DamageTokenMove {
  /** Move slug, or null for the no-damage-move Normal hit. */
  move: string | null
  type: TypeSlug
  power: number
  damageClass: 'physical' | 'special'
  /** Shown count ("×N"): Σ max(1, round(units)) of the hit groups, as the wave cards always counted. */
  hits: number
  /** All hits of this member with this move, merged (target is meaningless here). */
  hit: WaveHit
  /** Spread hits of the move (they reach every wild of the wave). The same move's single-target hits are another entry. */
  spread: boolean
}

export interface DamageToken {
  /** `tokenKey(uid, type)`: the key of `Wave.assignments` / `Wave.attacks`. */
  key: string
  uid: string
  /** Attack type of every hit of the token. */
  type: TypeSlug
  /** Total shown count of the token (sum of its moves, spread hits included). */
  hits: number
  /** Shown count of its spread hits (0 = none). */
  spreadHits: number
  moves: DamageTokenMove[]
  /** Current assignment, or null = not assigned yet (deals no damage until assigned or locked). */
  assigned: DamageAssignment | null
}

/** Key of a damage token: one per member and attack type. */
export function tokenKey(uid: string, type: TypeSlug): string {
  return `${uid}:${type}`
}

/** Where the token (uid, type) went: its own key, or the member's (saves from before the per-type tokens). */
export function tokenAssignment(wave: Pick<Wave, 'assignments'>, uid: string, type: TypeSlug): DamageAssignment | undefined {
  const a = wave.assignments
  if (!a) return undefined
  return a[tokenKey(uid, type)] ?? a[uid]
}

/** The attack the token (uid, type) made: its own record, or the member's (older saves: one attack for all its types). */
export function tokenAttack(wave: Pick<Wave, 'attacks'>, uid: string, type: TypeSlug): WaveAttack | undefined {
  const a = wave.attacks
  if (!a) return undefined
  return a[tokenKey(uid, type)] ?? a[uid]
}

/** The wave uses the manual split (claimed with `autoDamage` off, and it has hits). */
export function isManualWave(wave: Pick<Wave, 'assignments' | 'hits'>): boolean {
  return wave.assignments !== undefined && Boolean(wave.hits)
}

/** Damage tokens of a wave (one per member and type), in order of first appearance in `Wave.hits` (empty for legacy waves). */
export function damageTokens(wave: Pick<Wave, 'hits' | 'assignments'>): DamageToken[] {
  const tokens = new Map<string, DamageToken>()
  for (const h of wave.hits ?? []) {
    const key = tokenKey(h.uid, h.type)
    let tk = tokens.get(key)
    if (!tk) {
      tk = { key, uid: h.uid, type: h.type, hits: 0, spreadHits: 0, moves: [], assigned: tokenAssignment(wave, h.uid, h.type) ?? null }
      tokens.set(key, tk)
    }
    const n = Math.max(1, Math.round(h.units))
    tk.hits += n
    const spread = Boolean(h.spread)
    if (spread) tk.spreadHits += n
    let m = tk.moves.find((x) => x.move === h.move && x.spread === spread)
    if (!m) {
      m = { move: h.move, type: h.type, power: h.power, damageClass: h.damageClass, hits: 0, hit: { ...h, units: 0, unitsVsLegendary: 0 }, spread }
      tk.moves.push(m)
    }
    m.hits += n
    m.hit.units += h.units
    m.hit.unitsVsLegendary += h.unitsVsLegendary
  }
  for (const tk of tokens.values()) tk.moves.sort((a, b) => Number(a.spread) - Number(b.spread) || b.hits - a.hits)
  return [...tokens.values()]
}

/**
 * The hits that actually reach the wilds: in manual mode each token's hits go
 * to its assigned slot (`'auto'` keeps the rolled target); unassigned tokens
 * deal nothing. Automatic / legacy waves: `Wave.hits` as stored. Then spread
 * hits reach every wild of the wave (`expandSpreadHits`).
 */
export function effectiveHits(wave: Pick<Wave, 'hits' | 'assignments' | 'wilds'>, ctx: EngineContext = defaultContext()): WaveHit[] {
  const hits = wave.hits ?? []
  const a = wave.assignments
  let out: WaveHit[] = hits
  if (a) {
    out = []
    for (const h of hits) {
      const to = tokenAssignment(wave, h.uid, h.type)
      if (to === undefined) continue
      out.push(to === 'auto' || h.spread ? h : { ...h, target: to })
    }
  }
  return expandSpreadHits(out, wave.wilds.length, ctx.config)
}

/** Recompute `damage` / `hpFraction` of the pending wilds from the effective hits (manual waves only). */
export function recomputeWaveDamage(wave: Wave, ctx: EngineContext = defaultContext()): Wave {
  if (!isManualWave(wave)) return wave
  const hits = effectiveHits(wave, ctx)
  return {
    ...wave,
    wilds: wave.wilds.map((w, slot) => {
      if (w.outcome !== 'pending') return w
      const damage = damageFromHits(hits, slot, w, w.isLegendary, ctx)
      // counterReflect and poison losses are not hits: keep them on top of the recomputed damage.
      return { ...w, damage, hpFraction: wildHpFraction({ ...w, damage }, ctx.config) }
    }),
  }
}

/** Turn a freshly rolled wave (automatic hits) into a manual one: nothing assigned, wilds at full HP. */
export function toManualWave(wave: Wave, ctx: EngineContext = defaultContext()): Wave {
  if (!wave.hits) return wave
  return recomputeWaveDamage({ ...wave, assignments: {}, damageLocked: false }, ctx)
}

/**
 * The wave as the first ball will lock it (pure preview, no counterattacks): every token not
 * assigned yet whose member can still attack (`canAttackUid`, default: everyone) takes the
 * automatic split. Automatic-mode waves become all-`'auto'`. No-op when already locked or
 * without hits (legacy).
 */
export function lockWaveDamage(wave: Wave, ctx: EngineContext = defaultContext(), canAttackUid: (uid: string) => boolean = () => true): Wave {
  if (!wave.hits || wave.damageLocked) return wave
  const assignments = { ...(wave.assignments ?? {}) }
  for (const tk of damageTokens(wave)) if (tokenAssignment({ assignments }, tk.uid, tk.type) === undefined && canAttackUid(tk.uid)) assignments[tk.key] = 'auto'
  return recomputeWaveDamage({ ...wave, assignments, damageLocked: true }, ctx)
}

/** Has Energy left to attack (GDD §5.3: an exhausted Pokémon does not act). */
export function canAttack(state: PlayerState, uid: string): boolean {
  return (state.pokemon[uid]?.energy.current ?? 0) > 0
}

/**
 * The wild that strikes back at a token's attack: its assigned slot, or (automatic split) the
 * pending wild that takes most of its damage. null when none is pending.
 */
export function attackTarget(wave: Wave, uid: string, type: TypeSlug, ctx: EngineContext = defaultContext()): number | null {
  const a = tokenAssignment(wave, uid, type)
  if (typeof a === 'number') return wave.wilds[a]?.outcome === 'pending' ? a : null
  const by = new Map<number, number>()
  for (const h of effectiveHits(wave, ctx)) {
    if (h.uid !== uid || h.type !== type) continue
    const w = wave.wilds[h.target]
    if (!w || w.outcome !== 'pending') continue
    by.set(h.target, (by.get(h.target) ?? 0) + hitDamage(h, computeStats(w, ctx), w.level, getSpecies(w.speciesSlug, ctx).types, w.isLegendary, ctx))
  }
  let best: number | null = null
  let bestDmg = -1
  for (const [slot, d] of by) {
    if (d > bestDmg) {
      best = slot
      bestDmg = d
    }
  }
  return best
}

/**
 * Where the Auto button sends a token: the pending wild on which its single-target hits do the most
 * useful damage, as a share of the wild's max HP (type effectiveness included; damage below the
 * `capture.minHpFraction` floor, after the token's own spread hits, does not count). Ties: the
 * higher effectiveness of its type, then the lower slot. null when no wild is pending.
 */
export function autoTokenTarget(wave: Wave, token: DamageToken, ctx: EngineContext = defaultContext()): number | null {
  const cfg = ctx.config
  let best: number | null = null
  let bestUseful = -1
  let bestEff = -1
  wave.wilds.forEach((w, i) => {
    if (w.outcome !== 'pending') return
    const est = estimateTokenDamage(token, w, ctx, wave.wilds.length)
    const room = Math.max(0, (w.hpFraction - cfg.capture.minHpFraction) * w.maxHp - est.spreadDamage)
    const useful = w.maxHp > 0 ? Math.min(est.damage - est.spreadDamage, room) / w.maxHp : 0
    const eff = typeEffectiveness(token.type, getSpecies(w.speciesSlug, ctx).types, ctx.chart, token.moves[0]?.hit.effectivenessFloors)
    if (useful > bestUseful + 1e-9 || (Math.abs(useful - bestUseful) <= 1e-9 && eff > bestEff)) {
      best = i
      bestUseful = useful
      bestEff = eff
    }
  })
  return best
}

/**
 * Token (uid, type) attacks: it is assigned `to` in wave `waveIndex` (irreversible), the damage is
 * recomputed, a Poison-type token may poison each wild it reaches (`rollAttackPoison`, one roll per
 * wild), the target wild strikes back at the member unless asleep or paralysis stops it
 * (`counterSkip`), and the turn ends: every poisoned wild of the wave loses its poison share
 * (`poisonTick`). Records `Wave.attacks[key]`. No validation: callers check the rules.
 */
function attackWith(state: PlayerState, waveIndex: number, uid: string, type: TypeSlug, to: DamageAssignment, rng: Rng, ctx: EngineContext): PlayerState {
  const enc = state.encounter as EncounterState
  const before = enc.waves[waveIndex] as Wave
  const key = tokenKey(uid, type)
  let wave = recomputeWaveDamage({ ...before, assignments: { ...(before.assignments ?? {}), [key]: to } }, ctx)
  // Poison from this attack, wild by wild (slot order: deterministic).
  const mine = effectiveHits(wave, ctx).filter((h) => h.uid === uid && h.type === type)
  const poisoned: number[] = []
  if (mine.length > 0) {
    wave = {
      ...wave,
      wilds: wave.wilds.map((w, i) => {
        const st = rollAttackPoison(w, mine.filter((h) => h.target === i), rng, ctx)
        if (!st) return w
        poisoned.push(i)
        return withStatus(w, st)
      }),
    }
  }
  const slot = attackTarget(wave, uid, type, ctx)
  const spread = mine.some((h) => h.spread)
  let record: WaveAttack = { wildIndex: slot, counter: null, skipped: null, ...(poisoned.length > 0 ? { poisoned } : {}), ...(spread ? { spread: true } : {}) }
  let pokemon = state.pokemon
  const wild = slot === null ? undefined : wave.wilds[slot]
  if (slot !== null && wild) {
    const skip = counterSkip(wild, rng, ctx.config)
    if (skip) {
      record = { ...record, skipped: skip }
    } else {
      const s0: PlayerState = { ...state, encounter: { ...enc, waves: enc.waves.map((w) => (w.index === waveIndex ? wave : w)) } }
      const r = resolveCounterOn(s0, uid, wild, rng, ctx)
      if (r) {
        record = { ...record, counter: r.counter }
        pokemon = { ...pokemon, [uid]: r.target }
        const hit = r.wild
        wave = { ...wave, wilds: wave.wilds.map((w, i) => (i === slot ? hit : w)) }
      }
    }
  }
  // End of the turn: poison eats every poisoned wild of the wave.
  wave = { ...wave, wilds: wave.wilds.map((w) => poisonTick(w, ctx.config)) }
  const done = { ...wave, attacks: { ...(wave.attacks ?? {}), [key]: record } }
  return { ...state, pokemon, encounter: { ...enc, waves: enc.waves.map((w) => (w.index === waveIndex ? done : w)) } }
}

/**
 * Every token not assigned yet whose member has Energy attacks (team order first, then the member's
 * tokens in order). `'auto'`: the automatic split (automatic-mode waves at their first ball);
 * `'best'`: each on `autoTokenTarget`, chosen with the wave as the earlier attacks left it (Auto button).
 */
function attackWithRest(state: PlayerState, waveIndex: number, how: 'auto' | 'best', rng: Rng, ctx: EngineContext): PlayerState {
  const wave = state.encounter?.waves[waveIndex]
  if (!wave) return state
  const order = (uid: string) => {
    const i = state.team.indexOf(uid)
    return i < 0 ? 99 : i
  }
  const left = damageTokens(wave)
    .filter((tk) => tk.assigned === null)
    .map((tk, i) => ({ tk, i }))
    .sort((a, b) => order(a.tk.uid) - order(b.tk.uid) || a.i - b.i)
    .map(({ tk }) => tk)
  let s = state
  for (const tk of left) {
    if (!canAttack(s, tk.uid)) continue
    let to: DamageAssignment = 'auto'
    if (how === 'best') {
      const now = s.encounter?.waves[waveIndex] as Wave
      const best = autoTokenTarget(now, damageTokens(now).find((x) => x.key === tk.key) ?? tk, ctx)
      if (best === null) continue
      to = best
    }
    s = attackWith(s, waveIndex, tk.uid, tk.type, to, rng, ctx)
  }
  return s
}

/**
 * First ball of a wave: whoever has not attacked (and has Energy) attacks with the automatic
 * split, then the wave locks. Automatic-mode waves become all-`'auto'` assignments here. No-op
 * when already locked or without hits (legacy saves).
 */
export function lockWaveAttacks(state: PlayerState, waveIndex: number, rng: Rng, ctx: EngineContext = defaultContext()): PlayerState {
  const enc = state.encounter
  const wave = enc?.waves[waveIndex]
  if (!enc || !wave || !wave.hits || wave.damageLocked) return state
  const start: PlayerState = wave.assignments
    ? state
    : { ...state, encounter: { ...enc, waves: enc.waves.map((w) => (w.index === waveIndex ? recomputeWaveDamage({ ...w, assignments: {} }, ctx) : w)) } }
  const s = attackWithRest(start, waveIndex, 'auto', rng, ctx)
  const e = s.encounter as EncounterState
  return { ...s, encounter: { ...e, waves: e.waves.map((w) => (w.index === waveIndex ? { ...w, damageLocked: true } : w)) } }
}

/** Damage above what can be dealt (HP never drops below `capture.minHpFraction`): wasted. */
export function wastedDamage(wild: Pick<WildPokemon, 'damage' | 'maxHp'>, cfg: GameConfig): number {
  return Math.max(0, wild.damage - (1 - cfg.capture.minHpFraction) * wild.maxHp)
}

export interface TokenEstimate {
  /** Total damage the token would deal to this wild if sent to it (its spread hits included). */
  damage: number
  /** Same, as a fraction of the wild's max HP. */
  fraction: number
  /** Part of `damage` from its spread hits: this wild takes it wherever the token is sent. */
  spreadDamage: number
  moves: { move: string | null; type: TypeSlug; hits: number; damage: number; effectiveness: number; spread: boolean }[]
}

/**
 * What a token would do to a wild (tooltip / preview). Same formula as the real damage. `waveSize`
 * = wilds in the wave, for the spread multiplier (`capture.spreadMult` with 2+).
 */
export function estimateTokenDamage(token: DamageToken, wild: WildPokemon, ctx: EngineContext = defaultContext(), waveSize = 1): TokenEstimate {
  const stats = computeStats(wild, ctx)
  const types = getSpecies(wild.speciesSlug, ctx).types
  const spreadMult = waveSize >= 2 ? ctx.config.capture.spreadMult : 1
  let total = 0
  let spreadDamage = 0
  const moves = token.moves.map((m) => {
    const damage = hitDamage(m.hit, stats, wild.level, types, wild.isLegendary, ctx) * (m.spread ? spreadMult : 1)
    total += damage
    if (m.spread) spreadDamage += damage
    return { move: m.move, type: m.type, hits: m.hits, damage, effectiveness: typeEffectiveness(m.type, types, ctx.chart, m.hit.effectivenessFloors), spread: m.spread }
  })
  return { damage: total, fraction: wild.maxHp > 0 ? total / wild.maxHp : 0, spreadDamage, moves }
}

/** The wave as it would look with token `key` assigned to `wildIndex` (null = unassigned). For live previews. */
export function previewAssignment(wave: Wave, key: string, wildIndex: number | null, ctx: EngineContext = defaultContext()): Wave {
  if (!isManualWave(wave) || wave.damageLocked) return wave
  const assignments = { ...wave.assignments }
  if (wildIndex === null) delete assignments[key]
  else assignments[key] = wildIndex
  return recomputeWaveDamage({ ...wave, assignments }, ctx)
}

/** Spread activations of a wave, per member and move (informational: they land when that member's token of the type attacks). */
export interface SpreadEntry {
  uid: string
  move: string
  type: TypeSlug
  /** Shown count (Σ max(1, round(units))). */
  hits: number
  /** Key of the token that carries them. */
  key: string
  /** That token already attacked (or the wave applies its hits as rolled): the spread hits have landed. */
  landed: boolean
}

export function spreadEntries(wave: Pick<Wave, 'hits' | 'assignments'>): SpreadEntry[] {
  const out = new Map<string, SpreadEntry>()
  for (const h of wave.hits ?? []) {
    if (!h.spread || !h.move) continue
    const k = `${h.uid}|${h.move}`
    const e = out.get(k) ?? { uid: h.uid, move: h.move, type: h.type, hits: 0, key: tokenKey(h.uid, h.type), landed: !wave.assignments || tokenAssignment(wave, h.uid, h.type) !== undefined }
    e.hits += Math.max(1, Math.round(h.units))
    out.set(k, e)
  }
  return [...out.values()]
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type DamageError =
  | 'no_encounter'
  | 'session_active'
  | 'unknown_wave'
  | 'wave_passed'
  | 'damage_auto'
  | 'damage_locked'
  | 'unknown_token'
  | 'unknown_wild'
  | 'wild_resolved'
  | 'already_attacked'
  | 'attacker_exhausted'

function editableWave(state: PlayerState, waveIndex: number): Result<{ enc: EncounterState; wave: Wave }, DamageError> {
  const enc = state.encounter
  if (!enc) return err('no_encounter')
  if (state.activeSession) return err('session_active')
  const wave = enc.waves[waveIndex]
  if (!wave) return err('unknown_wave')
  if (waveIndex < enc.currentWave) return err('wave_passed')
  if (!isManualWave(wave)) return err('damage_auto')
  if (wave.damageLocked) return err('damage_locked')
  return ok({ enc, wave })
}

/**
 * Attack: send a member's damage token of `type` in a wave to one wild (`wildIndex`). Irreversible:
 * the wild strikes back at the attacker at once (unless asleep, or paralysis stops it). Exhausted
 * members cannot attack. Without `type` (older clients) every token of the member not sent yet
 * attacks that wild, one after the other (each its own attack and counterattack). Allowed on the
 * current or a later wave until its first ball.
 */
export function assignDamage(
  state: PlayerState,
  input: { waveIndex: number; uid: string; type?: TypeSlug; wildIndex: number },
  rng: Rng,
  ctx: EngineContext = defaultContext(),
): Result<PlayerState, DamageError> {
  const r = editableWave(state, input.waveIndex)
  if (!r.ok) return r
  const { wave } = r.value
  const mine = damageTokens(wave).filter((tk) => tk.uid === input.uid && (input.type === undefined || tk.type === input.type))
  if (mine.length === 0) return err('unknown_token')
  const left = mine.filter((tk) => tk.assigned === null)
  if (left.length === 0) return err('already_attacked')
  if (!canAttack(state, input.uid)) return err('attacker_exhausted')
  const wild = wave.wilds[input.wildIndex]
  if (!wild) return err('unknown_wild')
  if (wild.outcome !== 'pending') return err('wild_resolved')
  let s = state
  for (const tk of left) {
    if (!canAttack(s, tk.uid)) break
    s = attackWith(s, input.waveIndex, tk.uid, tk.type, input.wildIndex, rng, ctx)
  }
  return ok(s)
}

/**
 * "Auto" button: every token not sent yet (of members with Energy) attacks, each on the pending wild
 * where it does the most useful damage (`autoTokenTarget`). Irreversible.
 */
export function autoAssignDamage(state: PlayerState, waveIndex: number, rng: Rng, ctx: EngineContext = defaultContext()): Result<PlayerState, DamageError> {
  const r = editableWave(state, waveIndex)
  if (!r.ok) return r
  return ok(attackWithRest(state, waveIndex, 'best', rng, ctx))
}

/** Preference for the next claims. An encounter already claimed keeps its `damageMode`. */
export function setAutoDamage(state: PlayerState, value: boolean): PlayerState {
  return { ...state, autoDamage: value }
}
