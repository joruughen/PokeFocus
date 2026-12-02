import { describe, expect, it } from 'vitest'
import { conditionEnvAt, applySessionResult, startSession, type SessionResult } from './session'
import { defaultContext } from './context'
import { completeBreak } from './energy'
import { pointsBreakdown } from './explain'
import { breakHealPct, returnDeadline, rhythmStepsAt } from './rhythm'
import type { PlayerState } from './state'
import { makeMon, makePlayer, MIN, runSession, T0 } from './test-helpers'

const ctx = defaultContext()

const player = () => makePlayer([makeMon('pikachu', 20, { uid: 'a' })])

/** Run and apply one session starting at `at`. */
function study(state: PlayerState, at: number, minutes = 25, input: Parameters<typeof runSession>[3] = {}): { state: PlayerState; result: SessionResult; end: number } {
  const { result, state: running } = runSession(state, minutes, 7, { startedAt: at, ...input })
  const applied = applySessionResult(running, result, ctx)
  if (!applied.ok) throw new Error(applied.error)
  return { state: applied.value.state, result, end: result.endedAt }
}

/** Take a full break `wait` minutes after the session ended. */
function rest(state: PlayerState, end: number, minutes = 5, wait = 2): { state: PlayerState; over: number } {
  const startedAt = end + wait * MIN
  const over = startedAt + minutes * MIN
  return { state: completeBreak(state, over, ctx, { startedAt, endedAt: over, minutes }), over }
}

/** `n` chained cycles (session + full break); returns the state and the moment to start the next one. */
function chain(n: number): { state: PlayerState; next: number } {
  let state = player()
  let at = T0
  for (let i = 0; i < n; i++) {
    const s = study(state, at)
    const r = rest(s.state, s.end)
    state = r.state
    at = r.over + MIN
  }
  return { state, next: at }
}

describe('pomodoro rhythm (GDD §5.4)', () => {
  it('a full break and a timely return add 5 % of EXP and points per cycle, up to 15 %', () => {
    expect(study(player(), T0).result.rhythm).toBeUndefined()
    for (const [cycles, bonus] of [[1, 0.05], [2, 0.1], [3, 0.15], [5, 0.15]] as const) {
      const c = chain(cycles)
      const { result } = study(c.state, c.next)
      expect(result.rhythm?.steps).toBe(cycles)
      expect(result.rhythm?.bonus).toBeCloseTo(bonus)
    }
  })

  it('the bonus multiplies points and EXP, and the points breakdown adds up', () => {
    const c = chain(2)
    const withRhythm = study(c.state, c.next).result
    const without = study({ ...c.state, rhythm: undefined }, c.next).result
    const [a, b] = [withRhythm.members[0]!, without.members[0]!]
    expect(a.exp / b.exp).toBeCloseTo(1.1, 2)
    expect(a.points).toBe(Math.round(a.pointsStages!.raw * 1.1 * withRhythm.rewardFactor))
    const steps = pointsBreakdown(a.pointsStages!, withRhythm.rewardFactor, a.points, 1.1)
    expect(steps.map((s) => s.kind)).toContain('rhythm')
    expect(steps.reduce((sum, s) => sum + s.delta, 0)).toBe(a.points)
  })

  it('skipping the break, starting it late or coming back late starts a new chain', () => {
    const s = study(player(), T0)
    expect(rhythmStepsAt(s.state, s.end + MIN, ctx)).toBe(0)
    const onTime = rest(s.state, s.end, 5, 10)
    expect(rhythmStepsAt(onTime.state, onTime.over + 10 * MIN, ctx)).toBe(1)
    expect(rhythmStepsAt(onTime.state, onTime.over + 11 * MIN, ctx)).toBe(0)
    const lateBreak = rest(s.state, s.end, 5, 11)
    expect(returnDeadline(lateBreak.state, ctx)).toBeNull()
  })

  it('short and cancelled sessions neither earn the bonus nor continue the chain', () => {
    const c = chain(2)
    const short = study(c.state, c.next, 15)
    expect(short.result.rhythm).toBeUndefined()
    expect(short.state.rhythm?.cycle).toBe(0)
    const cancelled = study(c.state, c.next, 100, { endedAt: c.next + 30 * MIN, cancelled: true })
    expect(cancelled.result.rhythm).toBeUndefined()
    expect(cancelled.state.rhythm?.cycle).toBe(0)
  })

  it('a longer break heals more, only up to what the session earned', () => {
    const after = (minutes: number) => study(player(), T0, minutes).state
    expect(breakHealPct(after(25), 15, ctx)).toBeCloseTo(0.1)
    expect(breakHealPct(after(50), 15, ctx)).toBeCloseTo(0.15)
    expect(breakHealPct(after(75), 15, ctx)).toBeCloseTo(0.2)
    expect(breakHealPct(after(75), 5, ctx)).toBeCloseTo(0.1)
  })

  it('the fourth cycle in a row earns the long break', () => {
    const c = chain(3)
    const fourth = study(c.state, c.next)
    expect(fourth.state.rhythm?.cycle).toBe(4)
    expect(breakHealPct(fourth.state, 15, ctx)).toBeCloseTo(0.2)
  })

  it('a completed break pauses the Electric back-to-back clock', () => {
    const s = study(player(), T0)
    const r = rest(s.state, s.end, 15, 2)
    const start = r.over + 8 * MIN // 25 minutes after the session ended, 15 of them resting
    expect(conditionEnvAt(r.state, start, 25, {}, ctx).minutesSincePreviousEnd).toBeCloseTo(10)
    const started = startSession(r.state, { plannedMinutes: 25, startedAt: start }, ctx)
    expect(started.ok && started.value.session.rhythm).toEqual({ steps: 1, restedMinutes: 15 })
    expect(study(r.state, start).result.conditions).toContain('electric')
    expect(study(s.state, start).result.conditions).not.toContain('electric')
  })
})
