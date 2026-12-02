/**
 * Pomodoro rhythm (GDD §5.4): study → full break → back in time.
 *
 * A session of `rhythm.minMinutes` or more starts or extends a chain. If its break is started within
 * `breakStartMinutes` of the session's end, completed, and the next session starts within `returnMinutes` of the
 * break's end, that next session earns `stepBonus` more EXP and points per chained cycle (up to `maxSteps`).
 * Skipping the break or missing a window just starts a new chain: nothing is taken away.
 *
 * The break heals more the longer it is, but only up to what the session earned: one tier per full wave block
 * after the first, or the long break every `longBreakEvery` cycles.
 */
import { defaultContext, type EngineContext } from './context'
import type { PlayerState, RestRecord } from './state'
import { MINUTE_MS } from './time'

/** Break lengths that make up the heal tiers (index = tier). */
export const BREAK_TIER_MINUTES = [5, 10, 15] as const
const TOP_TIER = BREAK_TIER_MINUTES.length - 1

/** Heal tier of a break length: under 10 min → 0, 10–14 → 1, 15 or more → 2. */
export function breakTier(minutes: number): number {
  let tier = 0
  BREAK_TIER_MINUTES.forEach((m, i) => {
    if (minutes >= m) tier = i
  })
  return tier
}

/** Highest heal tier the last session earned (its length, or the long break of every Nth cycle). */
export function earnedBreakTier(state: PlayerState, ctx: EngineContext = defaultContext()): number {
  const r = state.rhythm
  const minutes = r?.minutes ?? state.history[state.history.length - 1]?.minutes ?? 0
  const every = ctx.config.rhythm.longBreakEvery
  if (r && every > 0 && r.cycle > 0 && r.cycle % every === 0) return TOP_TIER
  return Math.max(0, Math.min(TOP_TIER, Math.floor(minutes / ctx.config.session.waveMinutes) - 1))
}

/** Fraction of max Energy a completed break of `minutes` gives each team member. */
export function breakHealPct(state: PlayerState, minutes: number, ctx: EngineContext = defaultContext()): number {
  const e = ctx.config.energy
  return e.breakRecoverPct + e.breakRecoverStepPct * Math.min(breakTier(minutes), earnedBreakTier(state, ctx))
}

/** EXP and points bonus (0.10 = +10 %) of a session that follows `steps` chained cycles. */
export function rhythmBonus(steps: number, ctx: EngineContext = defaultContext()): number {
  const r = ctx.config.rhythm
  return r.stepBonus * Math.max(0, Math.min(steps, r.maxSteps))
}

/** Latest moment to start the break so it counts for the rhythm; null when the last session started no chain. */
export function breakStartDeadline(state: PlayerState, ctx: EngineContext = defaultContext()): number | null {
  const r = state.rhythm
  return r && r.cycle > 0 ? r.sessionEndedAt + ctx.config.rhythm.breakStartMinutes * MINUTE_MS : null
}

/** Does a break (running or completed) count for the rhythm? */
export function breakCounts(state: PlayerState, rest: Pick<RestRecord, 'startedAt' | 'minutes'>, ctx: EngineContext = defaultContext()): boolean {
  const deadline = breakStartDeadline(state, ctx)
  return deadline !== null && rest.startedAt <= deadline && rest.minutes >= BREAK_TIER_MINUTES[0]
}

/** Latest moment to start the next session and keep the chain; null when there is no completed break that counts. */
export function returnDeadline(state: PlayerState, ctx: EngineContext = defaultContext()): number | null {
  const rest = state.rhythm?.rest
  if (!rest || !breakCounts(state, rest, ctx)) return null
  return rest.endedAt + ctx.config.rhythm.returnMinutes * MINUTE_MS
}

/** Chained cycles a session started at `startAt` would follow (0 = no rhythm bonus). */
export function rhythmStepsAt(state: PlayerState, startAt: number, ctx: EngineContext = defaultContext()): number {
  const deadline = returnDeadline(state, ctx)
  return deadline !== null && startAt <= deadline ? (state.rhythm?.cycle ?? 0) : 0
}

/** Minutes of the completed break after the last session: they do not count against "back-to-back" conditions (Electric). */
export function restedMinutes(state: PlayerState): number {
  return state.rhythm?.rest?.minutes ?? 0
}
