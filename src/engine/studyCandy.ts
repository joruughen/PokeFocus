/**
 * Partner candies (GDD §12.2): studying with a team gives candies of the lines of its Pokémon, so a line that
 * almost never shows up in the wild (a starter) still gets the candies to evolve.
 *
 * Every valid session of at least `minMinutes` gives every distinct evolution line of the session team `amount`
 * candies; the line of the leader (slot 0) gets `amount + leaderBonus`. Two Pokémon of the same line count once
 * (the larger amount), so stacking duplicates gains nothing. Each line gets at most `dailyCap` partner candies
 * per local day: the leader gets there in half the sessions.
 */
import { defaultContext, getSpecies, type EngineContext } from './context'
import type { PlayerState } from './state'

export interface StudyCandyGrant {
  /** Evolution chain id (key of `candies.chains`). */
  chainId: string
  /** Species of the first team member of that line (for the name and sprite). */
  speciesSlug: string
  amount: number
  /** The line of the team leader. */
  leader: boolean
  /** Partner candies of this line earned that day, this grant included. */
  today: number
}

/** Does the session of `result` qualify for partner candies? (The daily cap per line is applied by the grants.) */
export function studyCandyDue(result: { valid: boolean; minutes: number; rewardFactor: number }, ctx: EngineContext = defaultContext()): boolean {
  const sc = ctx.config.progression.studyCandy
  if (sc.amount <= 0 && sc.leaderBonus <= 0) return false
  return result.valid && result.rewardFactor > 0 && result.minutes >= sc.minMinutes
}

/**
 * Candies per evolution line of the team (leader first), cut to what is left of each line's cap on `dayKey`
 * (without `dayKey`: a fresh day). Lines at their cap and members that no longer exist are skipped.
 */
export function studyCandyGrants(state: PlayerState, teamUids: readonly string[], ctx: EngineContext = defaultContext(), dayKey?: string): StudyCandyGrant[] {
  const sc = ctx.config.progression.studyCandy
  const byChain = new Map<string, Omit<StudyCandyGrant, 'today'>>()
  const leaderUid = teamUids[0]
  for (const uid of teamUids) {
    const p = state.pokemon[uid]
    if (!p) continue
    const chainId = String(getSpecies(p.speciesSlug, ctx).evolutionChainId)
    const isLeader = uid === leaderUid
    const amount = sc.amount + (isLeader ? sc.leaderBonus : 0)
    const have = byChain.get(chainId)
    if (!have) byChain.set(chainId, { chainId, speciesSlug: p.speciesSlug, amount, leader: isLeader })
    else if (amount > have.amount) byChain.set(chainId, { ...have, amount, leader: have.leader || isLeader })
  }
  const earned = (dayKey === undefined ? undefined : state.days[dayKey]?.candyByLine) ?? {}
  return [...byChain.values()].flatMap((g) => {
    const had = earned[g.chainId] ?? 0
    const amount = Math.min(g.amount, sc.dailyCap - had)
    return amount > 0 ? [{ ...g, amount, today: had + amount }] : []
  })
}
