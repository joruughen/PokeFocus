import { describe, expect, it } from 'vitest'
import { advanceWave, applyStatusCharge, chargesForWave, rerollWild, throwBall } from './capture'
import { createEngineContext, defaultContext, type EngineContext } from './context'
import { assignDamage } from './damage'
import type { TechniqueDef } from './effect-types'
import { createRng } from './rng'
import { applySessionResult } from './session'
import type { Charge, PlayerState, WaveHit, WildPokemon } from './state'
import {
  hitPoison,
  moveStatusSource,
  NO_MOVE_SOURCE,
  poisonLossNext,
  poisonTick,
  rollAttackPoison,
  statusImmunity,
} from './status'
import { makeMon, makePlayer, runSession, T0 } from './test-helpers'

const ctx = defaultContext()
const cfg = ctx.config

/** Claim a 50-min session (2 waves) with a 2-member team in manual mode. */
function claimed(seed = 3): PlayerState {
  const team = [makeMon('squirtle', 20, { uid: 'a' }), makeMon('charmander', 20, { uid: 'b' })]
  const { result, state } = runSession(makePlayer(team, { autoDamage: false }), 50, seed)
  const r = applySessionResult(state, result)
  if (!r.ok) throw new Error(r.error)
  return r.value.state
}

const must = <T,>(r: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!r.ok) throw new Error(r.error)
  return r.value
}
const wave0 = (s: PlayerState) => s.encounter!.waves[0]!

/** Patch wave 0: wild slot `i` becomes `species` (status and HP kept), and the given charges replace the encounter's. */
function withWild(s: PlayerState, i: number, patch: Partial<WildPokemon>, charges?: Charge[]): PlayerState {
  const enc = s.encounter!
  return {
    ...s,
    encounter: {
      ...enc,
      ...(charges ? { charges } : {}),
      waves: enc.waves.map((w) => (w.index === 0 ? { ...w, wilds: w.wilds.map((x, k) => (k === i ? { ...x, ...patch } : x)) } : w)),
    },
  }
}

const charge = (id: string, status: Charge['status'], source: string, block?: number): Charge => ({ id, kind: 'status', status, sourceUid: 'a', source, ...(block === undefined ? {} : { block }) })

describe('status immunities (Gen 6+, GDD §11.4)', () => {
  const tw = moveStatusSource('thunder-wave')
  const glare = moveStatusSource('glare')
  const stun = moveStatusSource('stun-spore')

  it('Electric types are never paralyzed; Thunder Wave (Electric) does not affect Ground', () => {
    expect(tw).toEqual({ moveType: 'electric', powder: false })
    expect(statusImmunity('paralysis', ['electric'], tw)).toBe('electric')
    expect(statusImmunity('paralysis', ['electric'], glare)).toBe('electric')
    expect(statusImmunity('paralysis', ['electric'], NO_MOVE_SOURCE)).toBe('electric')
    expect(statusImmunity('paralysis', ['rock', 'ground'], tw)).toBe('ground')
    // Non-Electric paralysis reaches Ground types.
    expect(statusImmunity('paralysis', ['rock', 'ground'], glare)).toBeNull()
    expect(statusImmunity('paralysis', ['ground'], stun)).toBeNull()
    expect(statusImmunity('paralysis', ['normal'], tw)).toBeNull()
  })

  it('powder and spore moves do not affect Grass types', () => {
    expect(stun.powder).toBe(true)
    for (const m of ['stun-spore', 'sleep-powder', 'spore', 'poison-powder']) expect(moveStatusSource(m).powder).toBe(true)
    expect(statusImmunity('paralysis', ['grass'], stun)).toBe('powder')
    expect(statusImmunity('sleep', ['grass'], moveStatusSource('sleep-powder'))).toBe('powder')
    expect(statusImmunity('sleep', ['grass'], moveStatusSource('spore'))).toBe('powder')
    expect(statusImmunity('poison', ['grass'], moveStatusSource('poison-powder'))).toBe('powder')
    // Not powders: Hypnosis and Toxic reach Grass types.
    expect(statusImmunity('sleep', ['grass'], moveStatusSource('hypnosis'))).toBeNull()
    expect(statusImmunity('toxic', ['grass'], moveStatusSource('toxic'))).toBeNull()
  })

  it('Poison and Steel types cannot be poisoned (regular or badly)', () => {
    expect(statusImmunity('poison', ['poison'], NO_MOVE_SOURCE)).toBe('poison')
    expect(statusImmunity('toxic', ['grass', 'poison'], moveStatusSource('toxic'))).toBe('poison')
    expect(statusImmunity('toxic', ['electric', 'steel'], moveStatusSource('toxic'))).toBe('steel')
    expect(statusImmunity('sleep', ['poison'], moveStatusSource('hypnosis'))).toBeNull()
  })

  it('applyStatusCharge refuses an immune wild or one that already has a status, and spends nothing', () => {
    const s0 = claimed()
    const cases: [string, Charge, string][] = [
      ['pikachu', charge('c1', 'paralysis', 'thunder-wave'), 'status_immune_electric'],
      ['geodude', charge('c1', 'paralysis', 'thunder-wave'), 'status_immune_ground'],
      ['tangela', charge('c1', 'paralysis', 'stun-spore'), 'status_immune_powder'],
      ['tangela', charge('c1', 'sleep', 'sleep-powder'), 'status_immune_powder'],
      ['ekans', charge('c1', 'toxic', 'toxic'), 'status_immune_poison'],
      ['magnemite', charge('c1', 'poison', 'poison-powder'), 'status_immune_steel'],
    ]
    for (const [species, c, error] of cases) {
      const s = withWild(s0, 0, { speciesSlug: species, status: null }, [c])
      const r = applyStatusCharge(s, 'c1', { waveIndex: 0, wildIndex: 0 })
      expect(r.ok ? 'ok' : r.error, `${c.source} on ${species}`).toBe(error)
    }
    // Glare paralyzes a Ground type; Hypnosis puts a Grass type to sleep.
    const g = must(applyStatusCharge(withWild(s0, 0, { speciesSlug: 'geodude', status: null }, [charge('c1', 'paralysis', 'glare')]), 'c1', { waveIndex: 0, wildIndex: 0 }))
    expect(wave0(g).wilds[0]!.status).toBe('paralysis')
    expect(g.encounter!.charges).toHaveLength(0)
    const h = must(applyStatusCharge(withWild(s0, 0, { speciesSlug: 'tangela', status: null }, [charge('c1', 'sleep', 'hypnosis')]), 'c1', { waveIndex: 0, wildIndex: 0 }))
    expect(wave0(h).wilds[0]!.status).toBe('sleep')
    // At most one status.
    const r = applyStatusCharge(withWild(s0, 0, { speciesSlug: 'rattata', status: 'poison' }, [charge('c1', 'sleep', 'hypnosis')]), 'c1', { waveIndex: 0, wildIndex: 0 })
    expect(r.ok ? 'ok' : r.error).toBe('already_has_status')
  })

  it('an ability charge (Static) has no move behind it: no Ground immunity', () => {
    const s0 = claimed()
    const s = withWild({ ...s0, pokemon: { ...s0.pokemon, a: { ...s0.pokemon.a!, ability: 'static' } } }, 0, { speciesSlug: 'diglett', status: null }, [charge('c1', 'paralysis', 'static')])
    expect(wave0(must(applyStatusCharge(s, 'c1', { waveIndex: 0, wildIndex: 0 }))).wilds[0]!.status).toBe('paralysis')
  })
})

describe('poison (GDD §11.4)', () => {
  it('Poison-type damage moves poison with the move data chance, else the config default', () => {
    expect(hitPoison({ move: 'sludge-bomb', type: 'poison' })).toEqual({ status: 'poison', chance: 0.3 })
    expect(hitPoison({ move: 'poison-fang', type: 'poison' })).toEqual({ status: 'toxic', chance: 0.5 })
    // Acid: Poison-type with no poison of its own → the default.
    expect(hitPoison({ move: 'acid', type: 'poison' })).toEqual({ status: 'poison', chance: cfg.capture.poisonChancePerAttack })
    expect(cfg.capture.poisonChancePerAttack).toBe(0.1)
    // Not Poison-type (even with a poison ailment, like Twineedle), or the no-move hit: never.
    expect(hitPoison({ move: 'twineedle', type: 'bug' })).toBeNull()
    expect(hitPoison({ move: null, type: 'normal' })).toBeNull()
  })

  it('rollAttackPoison: one roll per attack with the move chance, whatever the hits; the best move decides', () => {
    const s = claimed()
    const wild: WildPokemon = { ...wave0(s).wilds[0]!, speciesSlug: 'rattata', status: null }
    const hit = (units: number, move = 'sludge-bomb'): WaveHit => ({ ...wave0(s).hits![0]!, move, type: 'poison', units, target: 0 })
    const rate = (hits: WaveHit[]) => {
      let n = 0
      for (let seed = 1; seed <= 2000; seed++) if (rollAttackPoison(wild, hits, createRng(seed))) n++
      return n / 2000
    }
    // Sludge Bomb 30 %: the same with 1 or 8 hits (one roll per token, not per hit).
    for (const units of [1, 8]) {
      expect(rate([hit(units)])).toBeGreaterThan(0.25)
      expect(rate([hit(units)])).toBeLessThan(0.35)
    }
    // Sludge Bomb + Poison Fang in one token: one roll with Poison Fang's 50 % (badly poisoned).
    expect(rate([hit(3), hit(2, 'poison-fang')])).toBeGreaterThan(0.45)
    expect(rate([hit(3), hit(2, 'poison-fang')])).toBeLessThan(0.55)
    const fang = [...Array(200).keys()].map((k) => rollAttackPoison(wild, [hit(3), hit(2, 'poison-fang')], createRng(k + 1))).filter(Boolean)
    expect(new Set(fang)).toEqual(new Set(['toxic']))
    expect(rollAttackPoison(wild, [hit(3)], createRng(9))).toBe(rollAttackPoison(wild, [hit(3)], createRng(9)))
    // Immune (Poison or Steel), already statused, or a hit that cannot poison: no draw at all.
    for (const w of [{ ...wild, speciesSlug: 'ekans' }, { ...wild, speciesSlug: 'magnemite' }, { ...wild, status: 'sleep' as const }]) {
      const r = createRng(4)
      expect(rollAttackPoison(w, [hit(50)], r)).toBeNull()
      expect(r.next()).toBe(createRng(4).next())
    }
    const r = createRng(4)
    expect(rollAttackPoison(wild, [{ ...hit(5), move: 'tackle', type: 'normal' }], r)).toBeNull()
    expect(r.next()).toBe(createRng(4).next())
  })

  it('per turn: regular −1/8 of max HP, badly poisoned n/16 on its n-th turn, never under the HP floor', () => {
    expect(cfg.capture.poisonPerTurn).toBe(0.125)
    expect(cfg.capture.toxicPerTurnStep).toBe(0.0625)
    const base: WildPokemon = { ...wave0(claimed()).wilds[0]!, damage: 0, hpFraction: 1, extraHpLoss: 0 }
    let w: WildPokemon = { ...base, status: 'poison', poisonTurns: 0 }
    w = poisonTick(w, cfg)
    expect(w.hpFraction).toBeCloseTo(0.875)
    w = poisonTick(w, cfg)
    expect(w.hpFraction).toBeCloseTo(0.75)
    let t: WildPokemon = { ...base, status: 'toxic', poisonTurns: 0 }
    expect(poisonLossNext(t, cfg)).toBeCloseTo(1 / 16)
    t = poisonTick(t, cfg)
    expect(t.hpFraction).toBeCloseTo(15 / 16)
    expect(poisonLossNext(t, cfg)).toBeCloseTo(2 / 16)
    t = poisonTick(t, cfg)
    t = poisonTick(t, cfg)
    expect(t.hpFraction).toBeCloseTo(1 - 6 / 16)
    for (let k = 0; k < 10; k++) t = poisonTick(t, cfg)
    expect(t.hpFraction).toBe(cfg.capture.minHpFraction)
    // Not poisoned or not pending: nothing.
    expect(poisonTick({ ...base, status: 'sleep' }, cfg)).toEqual({ ...base, status: 'sleep' })
    expect(poisonTick({ ...base, status: 'poison', outcome: 'caught' }, cfg).hpFraction).toBe(1)
  })

  it('a turn = any attack in the wave: every poisoned wild loses HP; poison does not block the counterattack', () => {
    const s0 = claimed()
    const w = wave0(s0)
    expect(w.wilds.length).toBeGreaterThan(1)
    // Wild 1 is badly poisoned by a Toxic charge: applying it is not an attack (no turn, no counterattack).
    const charged = withWild(s0, 1, { speciesSlug: 'rattata', status: null }, [charge('t1', 'toxic', 'toxic', 0)])
    const toxic = must(applyStatusCharge(charged, 't1', { waveIndex: 0, wildIndex: 1 }))
    expect(wave0(toxic).wilds[1]!.status).toBe('toxic')
    expect(wave0(toxic).wilds[1]!.hpFraction).toBe(1)
    expect(wave0(toxic).attacks ?? {}).toEqual({})
    // 'a' attacks wild 0: wild 1 (not hit) still loses 1/16; then 'b' attacks wild 1 itself: 2/16 more on top of its damage.
    const t1 = must(assignDamage(toxic, { waveIndex: 0, uid: 'a', wildIndex: 0 }, createRng(1)))
    expect(wave0(t1).wilds[1]!.hpFraction).toBeCloseTo(15 / 16)
    expect(wave0(t1).wilds[1]!.poisonTurns).toBe(1)
    const t2 = must(assignDamage(t1, { waveIndex: 0, uid: 'b', type: 'fire', wildIndex: 1 }, createRng(2)))
    const w1 = wave0(t2).wilds[1]!
    expect(w1.poisonHpLoss).toBeCloseTo(3 / 16)
    expect(w1.hpFraction).toBeCloseTo(Math.max(cfg.capture.minHpFraction, 1 - w1.damage / w1.maxHp - 3 / 16 - (w1.extraHpLoss ?? 0)))
    // A poisoned wild still strikes back.
    expect(wave0(t2).attacks!['b:fire']!.skipped).toBeNull()
    expect(wave0(t2).attacks!['b:fire']!.counter).not.toBeNull()
    // Charmander's Normal token is another attack: another turn (3/16 more).
    const t3 = must(assignDamage(t2, { waveIndex: 0, uid: 'b', type: 'normal', wildIndex: 0 }, createRng(3)))
    expect(wave0(t3).wilds[1]!.poisonHpLoss).toBeCloseTo(6 / 16)
  })

  it('a Poison-type token poisons the wild it reaches with one roll per attack (recorded on the attack)', () => {
    const s0 = claimed()
    const enc = s0.encounter!
    // 'a' hits with Poison Jab (30 %): one roll for the whole token, however many hits it has.
    const poisonHits = (s: PlayerState): PlayerState => ({
      ...s,
      encounter: { ...enc, waves: enc.waves.map((w) => (w.index === 0 ? { ...w, hits: w.hits!.map((h) => (h.uid === 'a' ? { ...h, move: 'poison-jab', type: 'poison' as const, units: 6 } : h)) } : w)) },
    })
    const s = withWild(poisonHits(s0), 0, { speciesSlug: 'rattata', status: null })
    let poisoned = 0
    const N = 300
    for (let seed = 1; seed <= N; seed++) {
      const r = must(assignDamage(s, { waveIndex: 0, uid: 'a', wildIndex: 0 }, createRng(seed)))
      const atk = wave0(r).attacks!['a:poison']!
      if (atk.poisoned) {
        poisoned++
        expect(atk.poisoned).toEqual([0])
        expect(wave0(r).wilds[0]!.status).toBe('poison')
        // Its own attack is its first poisoned turn.
        expect(wave0(r).wilds[0]!.poisonHpLoss).toBeCloseTo(0.125)
      }
    }
    expect(poisoned / N).toBeGreaterThan(0.22)
    expect(poisoned / N).toBeLessThan(0.38)
    // A Poison-type wild is never poisoned.
    const immune = withWild(poisonHits(s0), 0, { speciesSlug: 'ekans', status: null })
    for (let seed = 1; seed <= 20; seed++) expect(wave0(must(assignDamage(immune, { waveIndex: 0, uid: 'a', wildIndex: 0 }, createRng(seed)))).attacks!['a:poison']!.poisoned).toBeUndefined()
  })

  it('poison raises the catch chance ×1.5 (statusMult)', () => {
    expect(cfg.capture.statusMult.poison).toBe(1.5)
    expect(cfg.capture.statusMult.toxic).toBe(1.5)
  })
})

describe('charges belong to the wave of their 25-min block', () => {
  it('a session makes charges with the block in which they triggered', () => {
    const techniques: Record<string, TechniqueDef> = { ...ctx.techniques, hypnosis: { ...(ctx.techniques.hypnosis as TechniqueDef), baseChance: 0.5, limitPerSession: 99 } }
    const c: EngineContext = createEngineContext({ techniques, config: { actions: { maxActivationChance: 1 } } })
    const g = makeMon('gengar', 40, { uid: 'g', equippedMoves: ['hypnosis'], learnedMoves: ['hypnosis'] }, c)
    const { result } = runSession(makePlayer([g], {}, c), 75, 1, {}, c)
    expect(result.waves).toHaveLength(3)
    const blocks = result.charges.map((x) => x.block)
    expect(blocks.every((b) => b !== undefined && b >= 0 && b < 3)).toBe(true)
    expect(new Set(blocks).size).toBe(3)
    // In trigger order: blocks never go back.
    for (let i = 1; i < blocks.length; i++) expect(blocks[i]!).toBeGreaterThanOrEqual(blocks[i - 1]!)
  })

  it('usable only in their wave; lost when it ends; older charges without block keep working', () => {
    const s0 = claimed()
    const s = withWild(s0, 0, { speciesSlug: 'rattata', status: null }, [charge('w0', 'sleep', 'hypnosis', 0), charge('w1', 'sleep', 'hypnosis', 1), charge('old', 'sleep', 'hypnosis'), { id: 'r1', kind: 'reroll', sourceUid: 'a', source: 'roar', block: 1 }])
    expect(chargesForWave(s.encounter!).map((c) => c.id)).toEqual(['w0', 'old'])
    // A wave-1 charge cannot be used in wave 0 (nor aimed at wave 1 ahead of time).
    for (const wi of [0, 1]) {
      const r = applyStatusCharge(s, 'w1', { waveIndex: wi, wildIndex: 0 })
      expect(r.ok ? 'ok' : r.error).toBe('charge_other_wave')
    }
    const rr = rerollWild(s, 'r1', { waveIndex: 0, wildIndex: 0 }, createRng(1))
    expect(rr.ok ? 'ok' : rr.error).toBe('charge_other_wave')
    // The old charge (no block) still works on a later wave, as before.
    expect(applyStatusCharge(s, 'old', { waveIndex: 1, wildIndex: 0 }).ok).toBe(true)
    // Next wave: the unused wave-0 charge is gone, wave-1 ones become usable.
    const n = advanceWave(s)
    expect(n.encounter!.charges.map((c) => c.id)).toEqual(['w1', 'old', 'r1'])
    expect(chargesForWave(n.encounter!).map((c) => c.id)).toEqual(['w1', 'old', 'r1'])
    expect(applyStatusCharge(n, 'w1', { waveIndex: 1, wildIndex: 0 }).ok).toBe(true)
  })

  it('a throw is not a turn: poison does not tick on balls', () => {
    const s0 = claimed()
    const s = withWild(s0, 0, { speciesSlug: 'rattata', status: 'poison', poisonTurns: 0, damage: 0, hpFraction: 1 })
    const r = must(throwBall(s, { waveIndex: 0, wildIndex: 0 }, 'poke-ball', createRng(3), T0))
    const w = wave0(r.state).wilds[0]!
    if (w.outcome === 'pending') expect(w.poisonHpLoss ?? 0).toBe(0)
  })
})
