import { describe, expect, it } from 'vitest'
import { defaultContext } from '../../../engine'
import { equippableMoves, extraMoveCandidates, extraMoveUnlockLevel, isCopyMove, isUsableMove, levelUpMovesUpTo } from '../../../engine/moves'
import { unlockLevel } from '../../../engine/advanced'
import { makeMon } from '../../../engine/test-helpers'
import { techniquePool } from './techniquePool'

const ctx = defaultContext()
const species = (slug: string) => ctx.speciesBySlug.get(slug)!

/** A usable extra move of the species that is in the machine learnset (a TM can teach it) or not (egg/tutor only). */
function extra(slug: string, machine: boolean, skip: string[] = []): string {
  const sp = species(slug)
  const m = extraMoveCandidates(sp, ctx).find((c) => !skip.includes(c) && !isCopyMove(c, ctx) && sp.learnset.machine.includes(c) === machine)
  if (!m) throw new Error(`no ${machine ? 'machine' : 'egg/tutor'} extra move for ${slug}`)
  return m
}

describe('techniquePool', () => {
  it('lists every possible technique once: level-up, extra candidates and machine moves, all usable', () => {
    const mon = makeMon('charizard', 50, { extraMoves: [] })
    const pool = techniquePool(mon, 1)
    const slugs = pool.moves.map((m) => m.info.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    expect(pool.total).toBe(slugs.length)
    const sp = species('charizard')
    const expected = new Set([...sp.learnset.levelUp.map((m) => m.move), ...extraMoveCandidates(sp, ctx), ...sp.learnset.machine].filter((m) => isUsableMove(m, ctx) && !isCopyMove(m, ctx)))
    expect(new Set(slugs)).toEqual(expected)
    expect(pool.total).toBeGreaterThan(pool.known)
  })

  it('"known" is exactly what the Pokémon can equip, and equipped ones come first in slot order', () => {
    const mon = makeMon('bulbasaur', 30)
    const pool = techniquePool(mon, 1)
    expect(pool.known).toBe(equippableMoves(mon, ctx).length)
    expect(pool.moves.filter((m) => m.state !== 'missing').map((m) => m.info.slug).sort()).toEqual([...equippableMoves(mon, ctx)].sort())
    const eq = pool.moves.filter((m) => m.state === 'equipped')
    expect(eq.map((m) => m.info.slug)).toEqual(mon.equippedMoves)
    expect(eq.map((m) => m.slot)).toEqual(mon.equippedMoves.map((_, i) => i))
    // Order: equipped, then known, then missing.
    const ranks = pool.moves.map((m) => ({ equipped: 0, known: 1, missing: 2 })[m.state])
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b))
    expect(pool.equipped).toBe(eq.length)
    expect(pool.known + pool.missing).toBe(pool.total)
  })

  it('level-up moves above its level are missing with their learn level, soonest first', () => {
    const mon = makeMon('bulbasaur', 5, { extraMoves: [] })
    const pool = techniquePool(mon, 1)
    const future = species('bulbasaur').learnset.levelUp.filter((m) => m.level > 5 && isUsableMove(m.move, ctx))
    expect(future.length).toBeGreaterThan(0)
    const levels = pool.moves.flatMap((m) => (m.why?.kind === 'level' ? [m.why.level] : []))
    expect(levels.length).toBeGreaterThan(0)
    expect(levels.every((l) => l > 5)).toBe(true)
    expect(levels).toEqual([...levels].sort((a, b) => a - b))
    for (const f of future) {
      const entry = pool.moves.find((m) => m.info.slug === f.move)!
      expect(entry.state).toBe('missing')
      expect(entry.why?.kind === 'level' || entry.why?.kind === 'unlock').toBe(true)
    }
    // Reaching the level moves it to the known ones.
    const later = techniquePool({ ...mon, level: 60, learnedMoves: levelUpMovesUpTo(species('bulbasaur'), 60, ctx) }, 1)
    expect(later.moves.some((m) => m.why?.kind === 'level')).toBe(false)
  })

  it('an extra move this individual rolled but has not unlocked shows its unlock level (and a TM if the machine teaches it)', () => {
    const tmMove = extra('bulbasaur', true)
    const eggMove = extra('bulbasaur', false)
    // Level 1 so that every extra with a power-based unlock level above 1 is locked.
    const mon = makeMon('bulbasaur', 1, { extraMoves: [tmMove, eggMove] })
    const pool = techniquePool(mon, 1)
    for (const [slug, viaTm] of [[tmMove, true], [eggMove, false]] as const) {
      const lvl = extraMoveUnlockLevel(slug, ctx)!
      const entry = pool.moves.find((m) => m.info.slug === slug)!
      if (lvl > 1) expect(entry.why).toEqual({ kind: 'unlock', level: lvl, viaTm })
      else expect(entry.state).not.toBe('missing')
    }
    // At a level above the unlock level the extra move is known.
    const strong = makeMon('bulbasaur', 60, { extraMoves: [tmMove, eggMove] })
    const known = techniquePool(strong, 1).moves.filter((m) => m.state !== 'missing').map((m) => m.info.slug)
    expect(known).toContain(tmMove)
    expect(known).toContain(eggMove)
  })

  it('a machine move the individual did not roll is "tm"; an egg/tutor move it did not roll is "notRolled"', () => {
    const rolledTm = extra('bulbasaur', true)
    const rolledEgg = extra('bulbasaur', false)
    const mon = makeMon('bulbasaur', 60, { extraMoves: [rolledTm, rolledEgg] })
    const pool = techniquePool(mon, 1)
    const levelUp = new Set(species('bulbasaur').learnset.levelUp.map((m) => m.move))
    const tm = pool.moves.filter((m) => m.why?.kind === 'tm')
    const never = pool.moves.filter((m) => m.why?.kind === 'notRolled')
    expect(tm.length).toBeGreaterThan(0)
    expect(never.length).toBeGreaterThan(0)
    for (const m of tm) {
      expect(species('bulbasaur').learnset.machine).toContain(m.info.slug)
      expect(m.info.slug).not.toBe(rolledTm)
      expect(levelUp.has(m.info.slug)).toBe(false)
    }
    for (const m of never) {
      expect(species('bulbasaur').learnset.machine).not.toContain(m.info.slug)
      expect(m.info.slug).not.toBe(rolledEgg)
    }
    // Missing ones are sorted by reason: level, unlock, tm, notRolled.
    const kinds = pool.moves.filter((m) => m.state === 'missing').map((m) => m.why!.kind)
    const order = ['level', 'unlock', 'tm', 'notRolled']
    expect(kinds.map((k) => order.indexOf(k))).toEqual([...kinds.map((k) => order.indexOf(k))].sort((a, b) => a - b))
  })

  it('a move taught with a TM is known and carries the TM mark', () => {
    const base = makeMon('bulbasaur', 60, { extraMoves: [] })
    const target = techniquePool(base, 1).moves.find((m) => m.why?.kind === 'tm')!.info.slug
    const taught = techniquePool({ ...base, learnedMoves: [...base.learnedMoves, target], tmMoves: [target] }, 1)
    const entry = taught.moves.find((m) => m.info.slug === target)!
    expect(entry.state).not.toBe('missing')
    expect(entry.learnedWithTm).toBe(true)
    expect(taught.known).toBe(techniquePool(base, 1).known + 1)
  })

  it('keeps moves inherited from an earlier form in the pool, so known never exceeds possible', () => {
    const early = makeMon('metapod', 10, { extraMoves: [] })
    // Pretend it learned a move of Caterpie that Metapod's own pool does not contain.
    const own0 = techniquePool(early, 1)
    const own = new Set(own0.moves.map((m) => m.info.slug))
    const foreign = species('caterpie').learnset.levelUp.map((m) => m.move).find((m) => isUsableMove(m, ctx) && !isCopyMove(m, ctx) && !own.has(m))
    expect(foreign).toBeDefined()
    const evolved = { ...early, learnedMoves: [...early.learnedMoves, foreign!] }
    const pool = techniquePool(evolved, 1)
    expect(pool.moves.find((m) => m.info.slug === foreign)?.state).not.toBe('missing')
    expect(pool.known).toBeLessThanOrEqual(pool.total)
    expect(pool.total).toBe(own0.total + 1)
  })

  it('leaves out the copy move of Ditto: nothing to show', () => {
    const pool = techniquePool(makeMon('ditto', 20), 1)
    expect(pool.total).toBe(0)
    expect(pool.moves).toEqual([])
  })

  it('says from which trainer level TMs unlock while the player is below it', () => {
    const mon = makeMon('bulbasaur', 10)
    const from = unlockLevel('tm', ctx)
    expect(techniquePool(mon, from - 1).tmFrom).toBe(from)
    expect(techniquePool(mon, from).tmFrom).toBeNull()
  })
})
