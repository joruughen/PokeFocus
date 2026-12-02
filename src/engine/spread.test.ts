import { describe, expect, it } from 'vitest'
import { createEngineContext, defaultContext, type EngineContext } from './context'
import { assignDamage, damageTokens, effectiveHits, estimateTokenDamage, lockWaveAttacks, spreadEntries, tokenKey } from './damage'
import { getTechnique, isSpreadMove } from './moves'
import { createRng } from './rng'
import { applySessionResult } from './session'
import type { PlayerState, WaveHit } from './state'
import { makeMon, makePlayer, runSession } from './test-helpers'
import { damageFromHits, expandSpreadHits } from './waves'

const base = defaultContext()

/** Charmander with Heat Wave (spread, Fire) + Scratch (Normal), Squirtle with Water Gun; 50-min session. */
function claimed(ctx: EngineContext, autoDamage: boolean, seed = 3) {
  const team = [
    makeMon('charmander', 30, { uid: 'b', equippedMoves: ['heat-wave', 'scratch'] }, ctx),
    makeMon('squirtle', 30, { uid: 'a', equippedMoves: ['water-gun'] }, ctx),
  ]
  const { result, state } = runSession(makePlayer(team, { autoDamage }, ctx), 50, seed, {}, ctx)
  const r = applySessionResult(state, result, ctx)
  if (!r.ok) throw new Error(r.error)
  return { result, state: r.value.state }
}

const wave0 = (s: PlayerState) => s.encounter!.waves[0]!
const must = <T,>(r: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!r.ok) throw new Error(r.error)
  return r.value
}

describe('spread moves (GDD §7.1)', () => {
  it('the move data target decides: hit-all damage moves are spread, the rest are not', () => {
    for (const m of ['earthquake', 'surf', 'rock-slide', 'heat-wave', 'blizzard', 'discharge', 'razor-leaf', 'explosion', 'self-destruct', 'twister', 'acid', 'swift', 'hyper-voice']) {
      expect(isSpreadMove(m), m).toBe(true)
      expect(getTechnique(m)!.kind, m).toBe('damage')
    }
    for (const m of ['ember', 'tackle', 'hurricane', 'flamethrower', 'thunderbolt', 'hypnosis', 'calm-mind']) expect(isSpreadMove(m), m).toBe(false)
    // Screech hits one foe and is a status move; Magnitude has no fixed power: neither is a damage technique.
    expect(getTechnique('magnitude')).toBeNull()
  })

  it('expandSpreadHits: one hit per wild at ×spreadMult with 2+ wilds, ×1 alone; other hits untouched', () => {
    const cfg = base.config
    expect(cfg.capture.spreadMult).toBe(0.75)
    const h: WaveHit = { uid: 'b', target: 1, move: 'heat-wave', type: 'fire', power: 95, damageClass: 'special', level: 30, attack: 50, stab: true, units: 2, unitsVsLegendary: 2, effectivenessFloors: [], spread: true }
    const single: WaveHit = { ...h, move: 'ember', spread: undefined, target: 0 }
    const three = expandSpreadHits([single, h], 3, cfg)
    expect(three).toHaveLength(4)
    expect(three[0]).toBe(single)
    expect(three.slice(1).map((x) => x.target)).toEqual([0, 1, 2])
    expect(three.slice(1).every((x) => x.units === 2 * 0.75 && x.unitsVsLegendary === 2 * 0.75)).toBe(true)
    const alone = expandSpreadHits([h], 1, cfg)
    expect(alone).toEqual([{ ...h, target: 0 }])
  })

  it('each action with a spread move rolls actions.spreadChance; activations are logged as an activable and counted', () => {
    const always = createEngineContext({ config: { actions: { spreadChance: 1 } } })
    const { result } = claimed(always, true)
    const b = result.members.find((m) => m.uid === 'b')!
    const log = b.activables!.find((x) => x.move === 'heat-wave')!
    expect(log.spread).toBe(true)
    expect(log.attempts).toBeGreaterThan(0)
    expect(log.activations).toBe(log.attempts)
    expect(log.chanceAvg).toBe(1)
    expect(log.attempts).toBe(b.damageMoves!.find((d) => d.move === 'heat-wave')!.count)
    expect(b.techniques.find((t) => t.move === 'heat-wave')!.count).toBe(log.activations)
    for (const w of result.waves) for (const h of w.hits!.filter((x) => x.move === 'heat-wave')) expect(h.spread).toBe(true)
    // Never: no spread hits, but the move still logs its rolls.
    const never = createEngineContext({ config: { actions: { spreadChance: 0 } } })
    const r0 = claimed(never, true).result
    expect(r0.waves.flatMap((w) => w.hits!).some((h) => h.spread)).toBe(false)
    expect(r0.members.find((m) => m.uid === 'b')!.activables!.find((x) => x.move === 'heat-wave')!.activations).toBe(0)
    // The default: about spreadChance of the uses.
    expect(base.config.actions.spreadChance).toBeGreaterThan(0)
  })

  it('automatic mode: a spread hit damages every wild of the wave', () => {
    const always = createEngineContext({ config: { actions: { spreadChance: 1 } } })
    const s = claimed(always, true).state
    const w = wave0(s)
    expect(w.wilds.length).toBeGreaterThan(1)
    const reach = expandSpreadHits(w.hits!, w.wilds.length, always.config)
    w.wilds.forEach((x, i) => expect(x.damage).toBeCloseTo(damageFromHits(reach, i, x, x.isLegendary, always)))
    // Every wild takes Charmander's Fire damage.
    for (let i = 0; i < w.wilds.length; i++) expect(effectiveHits(w, always).some((h) => h.target === i && h.move === 'heat-wave')).toBe(true)
    // At the first ball the Fire token is one attack: one counterattack, from the wild that takes most of it.
    const locked = wave0(lockWaveAttacks(s, 0, createRng(4), always))
    expect(locked.attacks![tokenKey('b', 'fire')]!.spread).toBe(true)
  })

  it('manual mode: the token sent to one wild spreads to all; only its target strikes back', () => {
    const always = createEngineContext({ config: { actions: { spreadChance: 1 } } })
    const s = claimed(always, false).state
    const w = wave0(s)
    const fire = damageTokens(w).find((t) => t.key === 'b:fire')!
    expect(fire.spreadHits).toBe(fire.hits)
    expect(spreadEntries(w)).toEqual([{ uid: 'b', move: 'heat-wave', type: 'fire', hits: fire.spreadHits, key: 'b:fire', landed: false }])
    const r = must(assignDamage(s, { waveIndex: 0, uid: 'b', type: 'fire', wildIndex: 0 }, createRng(5), always))
    const w1 = wave0(r)
    // Every wild got the spread damage (× 0.75), not only the target.
    w1.wilds.forEach((x, i) => {
      const est = estimateTokenDamage(fire, w.wilds[i]!, always, w.wilds.length)
      expect(est.spreadDamage).toBeCloseTo(est.damage)
      expect(x.damage).toBeCloseTo(est.damage)
      expect(x.damage).toBeGreaterThan(0)
    })
    const atk = w1.attacks!['b:fire']!
    expect(atk.wildIndex).toBe(0)
    expect(atk.spread).toBe(true)
    expect(Object.keys(w1.attacks!)).toEqual(['b:fire'])
    expect(spreadEntries(w1)[0]!.landed).toBe(true)
    // Other tokens are untouched: Squirtle has not attacked.
    expect(damageTokens(w1).find((t) => t.uid === 'a')!.assigned).toBeNull()
  })

  it('spreadChance in between: some actions spread, some do not, deterministic per seed', () => {
    const half = createEngineContext({ config: { actions: { spreadChance: 0.5 } } })
    const a = claimed(half, false, 9).result
    const b = claimed(half, false, 9).result
    expect(a.waves.map((w) => w.hits)).toEqual(b.waves.map((w) => w.hits))
    const log = a.members.find((m) => m.uid === 'b')!.activables!.find((x) => x.move === 'heat-wave')!
    expect(log.activations).toBeGreaterThan(0)
    expect(log.activations).toBeLessThan(log.attempts)
  })
})
