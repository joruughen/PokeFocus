import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import i18n from 'i18next'
import { useTranslation } from 'react-i18next'
import {
  BALL_ORDER,
  ballCounterTarget,
  canAttack,
  chargeBlock,
  chargesForWave,
  damageTokens,
  effectiveHits,
  encounterModifiers,
  estimateTokenDamage,
  isFeatured,
  isManualWave,
  lockWaveDamage,
  previewAssignment,
  spreadEntries,
  tokenAttack,
  wastedDamage,
  studyBallMaxLevelFor,
  pokemonView,
  poisonLossNext,
  catchBreakdown,
  wildCatchChance,
  type Charge,
  type CounterResult,
  type DamageToken,
  type PokemonView,
  type SpreadEntry,
  type ThrowBall,
  type TypeSlug,
  type ThrowOutcome,
  type Wave,
  type WildPokemon,
  type WildRef,
} from '../../../engine'
import { CatchTip } from './CatchTip'
import { usableBall } from './ballChoice'
import { clearThrowFx, loadThrowFx, saveThrowFx, throwTimeline, type ThrowFx } from './throwFx'
import { ArtIcon, BallIcon, Button, HelpDot, IvQuality, Panel, PixelIcon, Platform, PokemonCard, ProgressBar, Sprite, Stage, StudyBallIcon, toast, Tooltip, TYPE_BG, TypeBadge } from '../../components'
import { emitHintEvent, hintAnchor, useHintEvent, useHintScreen, useHints } from '../../hints'
import { cx } from '../../lib/cx'
import { errorText } from '../../lib/errors'
import { fmtPct } from '../../lib/format'
import { lookOfMon } from '../../lib/look'
import { useNames } from '../../lib/names'
import { sfx, sfxLater } from '../../lib/sound'
import { useNow } from '../../store/clock'
import { useGame } from '../../store/game'
import { useBusy, usePlayer, useScene, useTeamViews } from '../../store/selectors'
import { ChargeChip } from './ChargeChip'
import { GroupHealPanel } from './GroupHealPanel'
import { SessionReportButton } from './SessionReport'
import { TeamEnergy } from './TeamEnergy'
import { useContent } from '../../store/content'
import { usePendingUi } from '../box/pendingCapture'

type Anim = {
  ref: WildRef
  ball: ThrowBall
  stage: 'throw' | 'wobble' | 'result'
  outcome: ThrowOutcome
  /** The wild as it was before the throw (shown until the result lands). */
  before: WildPokemon
}

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Waves after a claimed session: lower HP shows what your team did; catch with balls. */
export function Waves() {
  const ctx = useContent()
  useHintScreen('waves')
  const { t, i18n } = useTranslation()
  const lng = i18n.language
  const names = useNames()
  const now = useNow()
  const player = usePlayer()
  const doThrow = useGame((s) => s.throwBall)
  const applyStatus = useGame((s) => s.applyStatus)
  const reroll = useGame((s) => s.reroll)
  const assignDamage = useGame((s) => s.assignDamage)
  const autoAssignDamage = useGame((s) => s.autoAssignDamage)
  const nextWave = useGame((s) => s.nextWave)
  const finishWaves = useGame((s) => s.finishWaves)
  const busy = useBusy()
  const enc = player.encounter!
  const wave = enc.waves[enc.currentWave]!
  const scene = useScene(player, now)
  const mods = useMemo(() => encounterModifiers(player), [player])
  const studyMax = studyBallMaxLevelFor(player.trainer.level, ctx.config)

  const firstPending = wave.wilds.findIndex((w) => w.outcome === 'pending')
  const [selected, setSelected] = useState(Math.max(0, firstPending))
  const [ball, setBall] = useState<ThrowBall>(wave.studyBall === 'available' ? 'study-ball' : 'poke-ball')
  const [anim, setAnim] = useState<Anim | null>(null)
  /** While the server rolls a throw: keep showing the wild as it was (no flash of the result). */
  const [hold, setHold] = useState<{ wildIndex: number; before: WildPokemon } | null>(null)
  // `source`: 'ball' = a failed ball hit the leader (shown in the throw dock); 'attack' = the counter an
  // assigned attack drew (shown on the team Energy row only: the dock always shows who a failed ball hits).
  const [counterFx, setCounterFx] = useState<{ key: number; counter: CounterResult; energyBefore: number; source: 'ball' | 'attack' } | null>(null)
  /** Team Energy as it was before the throw (kept while the ball shakes, see `frozenCard`). */
  const [frozenEnergy, setFrozenEnergy] = useState<Record<string, number> | null>(null)
  /**
   * The counter card as it was before the throw. The server answers before the
   * animation starts and that answer already carries the counterattack, so
   * without this the energy number would drop while the ball is still shaking.
   */
  const [frozenCard, setFrozenCard] = useState<PokemonView | null>(null)
  const [targeting, setTargeting] = useState<Charge | null>(null)
  /** Damage token picked in the tray (`DamageToken.key`: member and attack type): the next wild tapped receives it. */
  const [picked, setPicked] = useState<string | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  // New wave → reset the selection and the default ball.
  useEffect(() => {
    setSelected(Math.max(0, wave.wilds.findIndex((w) => w.outcome === 'pending')))
    setBall(wave.studyBall === 'available' ? 'study-ball' : 'poke-ball')
    setTargeting(null)
    setPicked(null)
    // The wave arrives: rustle, then one "!" per wild, a shimmer for a shiny.
    sfx('waveAppear')
    wave.wilds.forEach((_, i) => sfxLater('wildAppear', 450 + i * 160, { pan: wave.wilds.length > 1 ? -0.6 + (1.2 * i) / (wave.wilds.length - 1) : 0, volume: 0.7 }))
    if (wave.wilds.some((w) => w.isShiny)) sfxLater('shinyAppear', 500 + wave.wilds.length * 160)
  }, [enc.currentWave, enc.sessionId])

  // Charges belong to the wave of the 25-min block in which they fired: only this wave's are shown and usable.
  const waveCharges = useMemo(() => chargesForWave(enc), [enc])
  // Spread hits of this wave (GDD §7.1): informational, they land when that member's token of the type attacks.
  const spreads = useMemo(() => spreadEntries(wave), [wave])
  useHintEvent('charges', waveCharges.length > 0)
  useHintEvent('shiny', wave.wilds.some((w) => w.isShiny && w.outcome === 'pending'))
  useHintEvent('ivReveal', mods.revealWildIvs)
  // The Study Ball hint quotes the current level limit.
  useEffect(() => {
    useHints.setState((h) => ({ values: { ...h.values, 'waves.studyBall': { level: studyMax } } }))
  }, [studyMax])

  // Manual damage split: tokens, what a throw would lock in, and the live preview of the picked token.
  const manual = isManualWave(wave)
  const editable = manual && !wave.damageLocked
  const tokens = useMemo(() => {
    if (!manual) return []
    const order = (uid: string) => {
      const i = player.team.indexOf(uid)
      return i < 0 ? 99 : i
    }
    // Team order; a member's tokens (one per attack type) stay together, in order of appearance.
    return damageTokens(wave)
      .filter((tk) => player.pokemon[tk.uid])
      .sort((a, b) => order(a.uid) - order(b.uid))
  }, [wave, manual, player])
  // (a manual wave is not changed by a throw: nobody attacks unless the player sent them; an automatic one attacks with everyone)
  const atThrow = useMemo(() => (manual ? wave : lockWaveDamage(wave, ctx, (uid) => canAttack(player, uid))), [wave, player, manual])
  // Only a token that has not attacked yet, of a member with Energy, can be picked (attacks are irreversible).
  const pickedToken = editable ? (tokens.find((tk) => tk.key === picked && tk.assigned === null && canAttack(player, tk.uid)) ?? null) : null
  const previews = useMemo(
    () => (pickedToken ? wave.wilds.map((_, i) => previewAssignment(wave, pickedToken.key, i, ctx).wilds[i] ?? null) : null),
    [wave, pickedToken, ctx],
  )
  const effHits = useMemo(() => effectiveHits(wave, ctx), [wave, ctx])
  useHintEvent('damageTokens', editable && tokens.length > 0)
  useEffect(() => {
    if (!picked) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPicked(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picked])

  const sel = wave.wilds[selected]
  /** The selected wild as the throw will see it (the first ball makes whoever has not attacked attack). */
  const selAtThrow = atThrow.wilds[selected]
  // A failed ball is always answered on the leader, or the next member with Energy (GDD §11.4).
  const ballTargetUid = ballCounterTarget(player) ?? player.team[0]
  const ballTarget = ballTargetUid ? pokemonView(player, ballTargetUid, now) : null
  const ballFx = counterFx?.source === 'ball' ? counterFx : null
  const lastHit = ballFx ? pokemonView(player, ballFx.counter.targetUid, now) : null
  const card = frozenCard ?? lastHit ?? ballTarget
  const teamViews = useTeamViews(player, now)
  const targetWhy = ballTargetUid === player.team[0] ? t('waves.counterWhyLeader') : t('waves.counterWhyNext')

  const balls: { ball: ThrowBall; count: number | null; usable: boolean; reason?: string }[] = [
    ...(wave.studyBall === 'available'
      ? [{ ball: 'study-ball' as const, count: null, usable: Boolean(sel?.studyBallEligible), reason: sel && !sel.studyBallEligible ? t('waves.studyNotEligible', { level: studyMax }) : undefined }]
      : []),
    ...BALL_ORDER.map((b) => ({ ball: b as ThrowBall, count: player.inventory[b] ?? 0, usable: (player.inventory[b] ?? 0) > 0 })),
  ]
  const ballOk = balls.find((b) => b.ball === ball)?.usable ?? false
  // The selected ball became unusable (Study Ball on a wild it does not fit, or the last ball spent): pick a usable one (QA R-08).
  const fallbackBall = usableBall(ball, balls)
  useEffect(() => {
    if (fallbackBall !== ball) setBall(fallbackBall)
  }, [fallbackBall, ball])
  const chance = selAtThrow && selAtThrow.outcome === 'pending' ? wildCatchChance(player, selAtThrow, ball) : 0
  const canThrow = Boolean(sel && sel.outcome === 'pending' && ballOk && !anim && !targeting && !pickedToken && !busy)

  const onThrow = async () => {
    if (!sel || !canThrow) return
    const ref = { waveIndex: enc.currentWave, wildIndex: selected }
    // Show the HP the throw locks in (manual waves), not the half-assigned one.
    const before = selAtThrow ?? sel
    const energyBy = Object.fromEntries(player.team.map((u) => [u, player.pokemon[u]?.energy.current ?? 0]))
    // The server rolls the throw; the animation plays once its answer is here
    // (the wild keeps showing `before` until the result lands).
    setHold({ wildIndex: selected, before })
    setFrozenCard(card)
    setFrozenEnergy(energyBy)
    const r = await doThrow(ref, ball)
    if (!r.ok) {
      setHold(null)
      setFrozenCard(null)
      setFrozenEnergy(null)
      toast.add({ title: errorText(r.error, 'throw', { level: studyMax }), type: 'danger' })
      return
    }
    playThrow({ sessionId: enc.sessionId, ref, ball, outcome: r.outcome, before, energyBy, cardUid: card?.pokemon.uid ?? null, at: Date.now() })
  }

  /**
   * The throw animation: ball flight, wobble, result, then `land` applies the counterattack feedback.
   * `elapsed` > 0 resumes it after a reload (the answer is kept in sessionStorage, see `throwFx.ts`).
   */
  const playThrow = (fx: ThrowFx, elapsed = 0) => {
    const { ref, ball, outcome, before, energyBy } = fx
    const tl = throwTimeline(outcome)
    const resultSfx = () => sfx(outcome.kind === 'caught' ? 'catchSuccess' : 'catchFail')
    const land = () => {
      clearThrowFx()
      setAnim(null)
      setFrozenCard(null)
      setFrozenEnergy(null)
      if (outcome.kind !== 'caught' && outcome.counter) {
        const c = outcome.counter
        sfx(c.missed ? 'counterMiss' : 'counterHit')
        if (!c.missed && c.energyAfter <= 0) sfxLater('exhausted', 450)
      }
      if (outcome.kind === 'fled') sfxLater('flee', 250)
      if (outcome.kind === 'caught') {
        setCounterFx(null)
        toast.add(
          outcome.boxFull
            ? outcome.boxFull.pending
              ? { title: t('waves.boxFullPendingToast', { name: names.species(before.speciesSlug) }), description: t('waves.boxFullPendingToastBody'), type: 'info' }
              : { title: t('waves.boxFullToast', { name: names.species(before.speciesSlug) }), description: t('waves.boxFullToastBody', { candies: outcome.boxFull.candies }), type: 'info' }
            : { title: t('waves.caughtToast', { name: names.species(before.speciesSlug) }), description: t('waves.caughtToastBody'), type: 'success' },
        )
        emitHintEvent('throw.caught')
        // A capture left pending (Box full): open the window to settle it, unless another window is up (the banner stays).
        if (outcome.boxFull?.pending) {
          timers.current.push(
            setTimeout(() => {
              if (!document.querySelector('[role="dialog"], [role="alertdialog"]')) usePendingUi.getState().setOpen(true)
            }, 700),
          )
        }
      } else {
        if (outcome.counter) {
          setCounterFx({ key: Date.now(), counter: outcome.counter, energyBefore: energyBy[outcome.counter.targetUid] ?? 0, source: 'ball' })
          emitHintEvent('throw.failed', {
            name: names.pokemon(player.pokemon[outcome.counter.targetUid]),
            damage: Math.round(outcome.counter.damage),
          })
        }
        if (outcome.kind === 'fled') emitHintEvent('throw.fled')
      }
      // Move the selection to the next pending wild when this one is done.
      if (outcome.kind !== 'failed') {
        const w = useGame.getState().player?.encounter?.waves[ref.waveIndex]
        const next = w ? w.wilds.findIndex((x) => x.outcome === 'pending') : -1
        if (next >= 0) setSelected(next)
      }
      if (ball === 'study-ball') setBall('poke-ball')
    }
    if (elapsed === 0) saveThrowFx(fx)
    if (reduceMotion()) {
      setHold(null)
      resultSfx()
      land()
      return
    }
    const at = (ms: number, fn: () => void) => {
      if (ms >= elapsed) timers.current.push(setTimeout(fn, ms - elapsed))
    }
    if (elapsed === 0) sfx('ballThrow')
    setAnim({ ref, ball, stage: elapsed >= tl.result ? 'result' : elapsed >= tl.wobble ? 'wobble' : 'throw', outcome, before })
    setHold(null)
    at(tl.wobble, () => {
      setAnim((a) => (a ? { ...a, stage: 'wobble' } : a))
      sfx('ballShake')
    })
    at(tl.result, () => {
      setAnim((a) => (a ? { ...a, stage: 'result' } : a))
      resultSfx()
    })
    timers.current.push(setTimeout(land, tl.land - elapsed))
  }

  // Reloaded in the middle of a throw: pick the animation up where it was (the saved state is already final).
  useEffect(() => {
    const saved = loadThrowFx(enc.sessionId, Date.now())
    if (!saved) return
    const { fx, elapsed } = saved
    const view = fx.cardUid ? pokemonView(player, fx.cardUid, now) : null
    setFrozenCard(view && fx.cardUid ? { ...view, energy: fx.energyBy[fx.cardUid] ?? view.energy } : null)
    setFrozenEnergy(fx.energyBy)
    playThrow(fx, elapsed)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onTarget = async (i: number) => {
    if (!targeting || busy) return
    // A status charge on a wild that already has a status, or that is immune to it, would be wasted (the server refuses it).
    const target = wave.wilds[i]
    const blocked = targeting.kind === 'status' && target ? chargeBlock(player, targeting, target, ctx) : null
    if (blocked) {
      toast.add({ title: errorText(blocked === 'has_status' ? 'already_has_status' : `status_immune_${blocked}`, 'charge'), type: 'danger' })
      return
    }
    const ref = { waveIndex: enc.currentWave, wildIndex: i }
    const charge = targeting
    setTargeting(null)
    const err = charge.kind === 'status' ? await applyStatus(charge.id, ref) : await reroll(charge.id, ref)
    if (err) toast.add({ title: errorText(err, 'charge'), type: 'danger' })
  }
  /** Show the counterattack an attack drew (read back from the saved wave). `keys` = the tokens that attacked. */
  const showAttack = (keys: string[], energyBy: Record<string, number>) => {
    const w = useGame.getState().player?.encounter?.waves[enc.currentWave]
    const last = [...keys].reverse().map((k) => w?.attacks?.[k]).find((a) => a?.counter)
    if (last?.counter) {
      const c = last.counter
      setCounterFx({ key: Date.now(), counter: c, energyBefore: energyBy[c.targetUid] ?? 0, source: 'attack' })
      sfx(c.missed ? 'counterMiss' : 'counterHit')
      if (!c.missed && c.energyAfter <= 0) sfxLater('exhausted', 450)
    }
    const attacks = keys.map((k) => w?.attacks?.[k])
    const slept = attacks.find((a) => a?.skipped)
    if (slept) toast.add({ title: t(slept.skipped === 'asleep' ? 'damage.noCounterAsleep' : 'damage.noCounterParalyzed') })
    // Poison-type hits that poisoned a wild (the status shows on its card; say it once).
    for (const slot of new Set(attacks.flatMap((a) => a?.poisoned ?? []))) {
      const wild = w?.wilds[slot]
      if (wild) toast.add({ title: t(wild.status === 'toxic' ? 'damage.badlyPoisoned' : 'damage.poisoned', { wild: names.species(wild.speciesSlug) }), type: 'info' })
    }
    // A token with spread hits damaged every wild of the wave: say it once per attack.
    for (const k of keys) {
      const sp = spreads.find((e) => e.key === k)
      if (sp && w?.attacks?.[k]?.spread) toast.add({ title: t('damage.spreadLanded', { name: names.pokemon(player.pokemon[sp.uid]), move: names.move(sp.move) }), type: 'info' })
    }
    emitHintEvent('counter.attack')
  }
  const onAssign = async (i: number) => {
    if (!pickedToken || busy) return
    const tk = pickedToken
    setPicked(null)
    setSelected(i)
    const energyBy = Object.fromEntries(player.team.map((u) => [u, player.pokemon[u]?.energy.current ?? 0]))
    const err = await assignDamage(enc.currentWave, tk.uid, tk.type, i)
    if (err) return void toast.add({ title: damageErrorText(err), type: 'danger' })
    showAttack([tk.key], energyBy)
  }
  const onAutoAssign = async () => {
    setPicked(null)
    const energyBy = Object.fromEntries(player.team.map((u) => [u, player.pokemon[u]?.energy.current ?? 0]))
    const left = tokens.filter((tk) => tk.assigned === null).map((tk) => tk.key)
    const err = await autoAssignDamage(enc.currentWave)
    if (err) return void toast.add({ title: damageErrorText(err), type: 'danger' })
    showAttack(left, energyBy)
  }
  const advance = async (fn: () => Promise<string | null>) => {
    const err = await fn()
    if (err) toast.add({ title: errorText(err), type: 'danger' })
  }

  const isLast = enc.currentWave >= enc.waves.length - 1
  const pending = wave.wilds.filter((w) => w.outcome === 'pending').length
  useHintEvent('waveDone', pending === 0 && !anim)
  const caughtHere = wave.wilds.filter((w) => w.outcome === 'caught').length

  return (
    <div className="flex flex-col gap-6 pb-4">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl">{t('waves.title', { n: enc.currentWave + 1, total: enc.waves.length })}</h1>
          <p className="mt-1 text-mist-300">{t('waves.subtitle', { count: wave.wilds.length })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SessionReportButton sessionId={enc.sessionId} />
          <StudyBallStatus status={wave.studyBall} />
          <ol className={cx('flex gap-1.5', enc.waves.length < 2 && 'hidden')} aria-label={t('waves.progress')}>
            {enc.waves.map((w) => (
              <li
                key={w.index}
                aria-current={w.index === enc.currentWave ? 'step' : undefined}
                className={cx('h-3 w-8 shadow-frame', w.index < enc.currentWave ? 'bg-mist-400' : w.index === enc.currentWave ? 'bg-volt-400' : 'bg-dusk-700')}
              >
                <span className="sr-only">{t('waves.waveN', { n: w.index + 1 })}</span>
              </li>
            ))}
          </ol>
        </div>
      </header>

      <Stage time={scene.time} weather={scene.weather} variant="field" className="px-4 pt-6 pb-6">
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-6">
          {wave.wilds.map((w, i) => {
            const showing = anim && anim.ref.wildIndex === i ? anim.before : hold?.wildIndex === i ? hold.before : w
            return (
              <li key={`${enc.currentWave}-${i}-${w.speciesSlug}`} className={wave.wilds.length >= 5 ? 'w-[11.5rem]' : 'w-52'}>
                <WildCard
                  wild={showing}
                  index={i}
                  selected={i === selected}
                  first={i === 0}
                  maxFails={mods.maxFailedThrows}
                  revealIvs={mods.revealWildIvs}
                  hitters={hittersOf(effHits, i)}
                  anim={anim && anim.ref.wildIndex === i ? anim : null}
                  targeting={targeting}
                  assigning={pickedToken ? 'assign' : null}
                  preview={previews?.[i] ?? null}
                  manual={manual}
                  busy={busy}
                  night={scene.time === 'night'}
                  studyAvailable={wave.studyBall === 'available'}
                  onSelect={() => (targeting ? void onTarget(i) : pickedToken ? void onAssign(i) : setSelected(i))}
                />
              </li>
            )
          })}
        </ul>
      </Stage>

      <Panel variant="frame" title={t('teamEnergy.title')} help="waves.teamEnergy" headingLevel={3} {...hintAnchor('waves.teamEnergy')}>
        <TeamEnergy
          views={teamViews}
          leaderUid={player.team[0]}
          target={anim ? null : (pickedToken?.uid ?? ballTargetUid)}
          energyOverride={frozenEnergy ?? undefined}
          hit={
            counterFx && !anim
              ? {
                  uid: counterFx.counter.targetUid,
                  from: counterFx.energyBefore,
                  key: counterFx.key,
                  text: counterFx.counter.missed ? t('waves.missed') : counterFx.counter.healed > 0 ? `+${Math.round(counterFx.counter.healed)}` : `-${Math.round(counterFx.counter.damage)}`,
                }
              : null
          }
        />
        <p className="mt-2 text-xs text-mist-400">{t('teamEnergy.wavesNote')}</p>
      </Panel>

      {manual && tokens.length > 0 && (
        <DamageTray
          tokens={tokens}
          wave={wave}
          editable={editable}
          picked={pickedToken?.key ?? null}
          selectedWild={sel && sel.outcome === 'pending' ? sel : null}
          disabled={busy || Boolean(anim)}
          onPick={(key) => {
            setTargeting(null)
            setPicked(picked === key ? null : key)
          }}
          onAuto={() => void onAutoAssign()}
        />
      )}

      {(waveCharges.length > 0 || spreads.length > 0) && (
        <Panel variant="frame" title={t('waves.charges.title')} help="waves.charges" headingLevel={3} {...hintAnchor('waves.charges')}>
          <ul className="flex flex-wrap gap-3">
            {waveCharges.map((c) => (
              <li key={c.id}>
                <ChargeChip charge={c} player={player} selected={targeting?.id === c.id} disabled={busy} onToggle={() => {
                  setPicked(null)
                  setTargeting(targeting?.id === c.id ? null : c)
                }} />
              </li>
            ))}
            {spreads.map((e) => (
              <li key={`${e.uid}-${e.move}`}>
                <SpreadChip entry={e} />
              </li>
            ))}
          </ul>
          {waveCharges.length > 0 && <p className="mt-3 text-sm text-mist-300">{targeting ? t('waves.charges.pick') : t('waves.charges.note')}</p>}
          {spreads.length > 0 && <p className={cx('text-sm text-mist-300', waveCharges.length > 0 ? 'mt-1.5' : 'mt-3')}>{t(manual ? 'waves.spread.note' : 'waves.spread.noteAuto')}</p>}
        </Panel>
      )}

      {/* Throw dock: in the page flow at every width (it used to be sticky and moved with the scroll;
          on phones it covered most of the screen). */}
      <div>
        <Panel padded={false} className="grid grid-cols-1 items-center gap-3 p-3 sm:gap-5 sm:p-4 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)_minmax(0,16rem)]">
          <div {...hintAnchor('waves.leader')}>
            <p className="mb-1.5 flex items-center gap-2 text-sm text-mist-300">
              {t(ballFx && !anim ? 'waves.counterTook' : 'waves.counterTarget')}
              <HelpDot hint="waves.counter" />
            </p>
            {card && (
              <PokemonCard
                key={ballFx?.key}
                view={card}
                variant="compact"
                leader={card.pokemon.uid === player.team[0]}
                energyFrom={ballFx && !anim ? ballFx.energyBefore : undefined}
                shake={Boolean(ballFx && !anim)}
                floating={ballFx && !anim ? (ballFx.counter.missed ? t('waves.missed') : ballFx.counter.healed > 0 ? `+${Math.round(ballFx.counter.healed)}` : `-${Math.round(ballFx.counter.damage)}`) : undefined}
              />
            )}
            {ballFx && !anim ? (
              <p className="mt-2 text-sm text-mist-300" aria-live="polite">
                {counterLine(ballFx.counter, t, names)}
              </p>
            ) : (
              targetWhy && <p className="mt-2 text-xs text-mist-400">{targetWhy}</p>
            )}
          </div>

          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm text-mist-300">{sel ? t('waves.pickBall', { name: names.species(sel.speciesSlug) }) : t('waves.pickWild')}</legend>
            <div className="grid grid-cols-2 gap-2" role="radiogroup">
              {balls.map((b) => (
                <BallOption
                  key={b.ball}
                  ball={b.ball}
                  count={b.count}
                  checked={ball === b.ball}
                  disabled={!b.usable}
                  reason={b.reason}
                  chance={selAtThrow && selAtThrow.outcome === 'pending' && b.usable ? wildCatchChance(player, selAtThrow, b.ball) : null}
                  tip={selAtThrow && selAtThrow.outcome === 'pending' && b.usable ? <CatchTip b={catchBreakdown(player, selAtThrow, b.ball)} ball={b.ball} speciesSlug={selAtThrow.speciesSlug} /> : null}
                  onPick={() => setBall(b.ball)}
                />
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col items-stretch gap-2 lg:items-end">
            <Button {...hintAnchor('waves.throw')} data-sfx="none" size="lg" onClick={() => void onThrow()} disabled={!canThrow} aria-busy={busy} beacon={canThrow && caughtHere === 0 && player.history.length <= 1}>
              <BallIcon ball={ball} size={30} />
              {t('waves.throw')}
            </Button>
            {/* When the chosen ball can't be thrown, say why in plain sight (the option's tooltip is hover-only). */}
            <p className={cx('text-right text-sm', sel && sel.outcome === 'pending' && !ballOk ? 'max-w-[28ch] text-amber-400' : 'text-mist-300')} aria-live="polite">
              {sel && sel.outcome === 'pending' ? (
                ballOk && selAtThrow ? (
                  <Tooltip variant="help" side="left" content={<CatchTip b={catchBreakdown(player, selAtThrow, ball)} ball={ball} speciesSlug={selAtThrow.speciesSlug} />}>
                    <button type="button" className="cursor-help underline decoration-dotted underline-offset-4">
                      {t('waves.chance', { pct: fmtPct(chance, lng) })}
                    </button>
                  </Tooltip>
                ) : ballOk ? (
                  t('waves.chance', { pct: fmtPct(chance, lng) })
                ) : (
                  (balls.find((b) => b.ball === ball)?.reason ?? t('errors.throw.no_ball'))
                )
              ) : (
                ' '
              )}
            </p>
            {editable && tokens.length > 0 && ball !== 'study-ball' && <p className="text-right text-xs text-mist-400">{t('damage.throwLocks')}</p>}
          </div>
        </Panel>
      </div>

      <GroupHealPanel />

      <footer className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[60ch] text-sm text-mist-300">
          {pending === 0 ? t('waves.waveDone') : wave.studyBall === 'available' ? t('waves.leaveWarnStudy', { count: pending }) : t('waves.leaveWarn', { count: pending })}
        </p>
        <div className="flex gap-3" {...hintAnchor('waves.next')}>
          {!isLast && (
            <Button variant="ghost" onClick={() => void advance(finishWaves)} disabled={Boolean(anim) || busy}>
              {t('waves.finishAll')}
            </Button>
          )}
          <Button variant={pending === 0 ? 'primary' : 'secondary'} icon="next" onClick={() => void advance(isLast ? finishWaves : nextWave)} disabled={Boolean(anim) || busy}>
            {isLast ? t('waves.finish') : t('waves.next', { n: enc.currentWave + 2 })}
          </Button>
        </div>
      </footer>
    </div>
  )
}

/** One member's hits on a wild, per attack type (`spread`: some came from a hit on every wild). */
export interface Hitter {
  uid: string
  slug: string
  shiny?: boolean
  /** Shown count of all its hits on this wild. */
  hits: number
  /** Per attack type (the damage tokens), most hits first. Absent = one count only (older waves). */
  types?: { type: TypeSlug; hits: number; spread: boolean }[]
}

/** Team members whose hits weakened wild `index` (effective hits of the wave), most hits first, split by attack type like their tokens. */
function hittersOf(hits: Wave['hits'], index: number): Hitter[] {
  if (!hits) return []
  const player = useGame.getState().player
  const by = new Map<string, { hits: number; types: Map<TypeSlug, { hits: number; spread: boolean }> }>()
  for (const h of hits) {
    if (h.target !== index) continue
    const n = Math.max(1, Math.round(h.units))
    const m = by.get(h.uid) ?? { hits: 0, types: new Map() }
    m.hits += n
    const ty = m.types.get(h.type) ?? { hits: 0, spread: false }
    ty.hits += n
    ty.spread ||= Boolean(h.spread)
    m.types.set(h.type, ty)
    by.set(h.uid, m)
  }
  return [...by.entries()]
    .map(([uid, m]): Hitter => {
      const p = player?.pokemon[uid]
      const look = player && p ? lookOfMon(player, p) : null
      return {
        uid,
        slug: look?.slug ?? '',
        shiny: look?.shiny,
        hits: m.hits,
        types: [...m.types.entries()].map(([type, x]) => ({ type, ...x })).sort((a, b) => b.hits - a.hits),
      }
    })
    .filter((h) => h.slug)
    .sort((a, b) => b.hits - a.hits)
}

/** Rule errors of the damage actions: `damage.errors.*`, then the shared charge/wave texts. */
function damageErrorText(code: string): string {
  return i18n.exists(`damage.errors.${code}`) ? i18n.t(`damage.errors.${code}`) : errorText(code, 'charge')
}

/**
 * Damage tokens of a manual wave, one per member and attack type, grouped by member (one sprite,
 * then a token per type): pick one, then tap a wild. "Auto" sends every token left where it does
 * the most useful damage.
 */
function DamageTray({
  tokens,
  wave,
  editable,
  picked,
  selectedWild,
  disabled,
  onPick,
  onAuto,
}: {
  tokens: DamageToken[]
  wave: Wave
  editable: boolean
  /** `DamageToken.key` of the picked token. */
  picked: string | null
  selectedWild: WildPokemon | null
  disabled: boolean
  onPick: (key: string) => void
  onAuto: () => void
}) {
  const { t } = useTranslation()
  const names = useNames()
  const player = usePlayer()
  // Exhausted members cannot attack: their tokens do not count as "left to send".
  const unassigned = tokens.filter((tk) => tk.assigned === null && canAttack(player, tk.uid)).length
  const pickedToken = picked ? tokens.find((tk) => tk.key === picked) : undefined
  const pickedName = pickedToken ? t('damage.tokenName', { name: names.pokemon(player.pokemon[pickedToken.uid]), type: names.type(pickedToken.type) }) : ''
  const groups: { uid: string; tokens: DamageToken[] }[] = []
  for (const tk of tokens) {
    const g = groups.find((x) => x.uid === tk.uid)
    if (g) g.tokens.push(tk)
    else groups.push({ uid: tk.uid, tokens: [tk] })
  }
  return (
    <Panel
      variant="frame"
      title={t('damage.title')}
      help="waves.damage"
      headingLevel={3}
      {...hintAnchor('waves.damage')}
      actions={
        editable ? (
          <Tooltip content={t('damage.autoTip')}>
            <Button size="sm" variant="secondary" onClick={onAuto} disabled={disabled || unassigned === 0}>
              {t('damage.auto')}
            </Button>
          </Tooltip>
        ) : (
          <span className="inline-flex max-w-[18ch] items-center gap-1.5 text-right text-sm text-mist-400 sm:max-w-none">
            <PixelIcon name="lock" size={10} />
            {t('damage.locked')}
          </span>
        )
      }
    >
      <ul className="flex flex-wrap gap-2.5">
        {groups.map((g) => (
          <TokenGroup key={g.uid} uid={g.uid} tokens={g.tokens} wave={wave} editable={editable} picked={picked} selectedWild={selectedWild} disabled={disabled} onPick={onPick} />
        ))}
      </ul>
      {editable && (
        <p className="mt-3 text-sm text-mist-300" aria-live="polite">
          {picked ? t('damage.pickWild', { name: pickedName }) : `${t('damage.howTo')} ${t('damage.lockNote')}`}
          {!picked && <span className="ml-2 text-mist-400">· {unassigned > 0 ? t('damage.unassigned', { count: unassigned }) : t('damage.allAssigned')}</span>}
        </p>
      )}
    </Panel>
  )
}

/** One member's tokens: its sprite once, then one button per attack type. */
function TokenGroup({
  uid,
  tokens,
  wave,
  editable,
  picked,
  selectedWild,
  disabled,
  onPick,
}: {
  uid: string
  tokens: DamageToken[]
  wave: Wave
  editable: boolean
  picked: string | null
  selectedWild: WildPokemon | null
  disabled: boolean
  onPick: (key: string) => void
}) {
  const names = useNames()
  const player = usePlayer()
  const mon = player.pokemon[uid]
  const look = mon ? lookOfMon(player, mon) : null
  const name = names.pokemon(mon ?? { speciesSlug: '' })
  // Older saves: one attack for the whole member (keyed by uid). Its counter shows on the first token only.
  const legacy = Boolean(wave.attacks?.[uid])
  return (
    <li className="flex items-center gap-1 bg-dusk-800 py-1 pr-1 pl-0.5 shadow-frame" role="group" aria-label={name}>
      <Sprite kind="icon" slug={look?.slug ?? ''} shiny={look?.shiny} alt="" className="-my-2 shrink-0" />
      <span className="flex flex-wrap items-center gap-1">
        {tokens.map((tk, i) => (
          <TokenButton
            key={tk.key}
            token={tk}
            name={name}
            wave={wave}
            editable={editable}
            picked={picked === tk.key}
            selectedWild={selectedWild}
            disabled={disabled}
            showAttack={!legacy || i === 0}
            onPick={() => onPick(tk.key)}
          />
        ))}
      </span>
    </li>
  )
}

function TokenButton({
  token,
  name,
  wave,
  editable,
  picked,
  selectedWild,
  disabled,
  showAttack,
  onPick,
}: {
  token: DamageToken
  name: string
  wave: Wave
  editable: boolean
  picked: boolean
  selectedWild: WildPokemon | null
  disabled: boolean
  /** Show the counterattack its attack drew (an older save shares one attack among the member's tokens). */
  showAttack: boolean
  onPick: () => void
}) {
  const { t, i18n: inst } = useTranslation()
  const lng = inst.language
  const ctx = useContent()
  const names = useNames()
  const player = usePlayer()
  const a = token.assigned
  const exhausted = a === null && !canAttack(player, token.uid)
  const attack = showAttack ? tokenAttack(wave, token.uid, token.type) : undefined
  const struck = attack?.counter ? (attack.counter.missed ? t('waves.missed') : attack.counter.healed > 0 ? `+${Math.round(attack.counter.healed)}` : `−${Math.round(attack.counter.damage)}`) : attack?.skipped ? t(`damage.skipped.${attack.skipped}`) : null
  const target = typeof a === 'number' ? wave.wilds[a] : undefined
  const where = typeof a === 'number' ? (target ? names.species(target.speciesSlug) : '?') : a === 'auto' ? t('damage.auto') : null
  const est = selectedWild ? estimateTokenDamage(token, selectedWild, ctx, wave.wilds.length) : null
  const moveName = (m: string | null) => (m ? names.move(m) : t('damage.noMove'))
  const effText = (e: number) => (e === 0 ? t('damage.eff.immune') : e > 1 ? t('damage.eff.super', { mult: e }) : e < 1 ? t('damage.eff.weak', { mult: e }) : t('damage.eff.normal'))
  const typeName = names.type(token.type)
  const eff = est?.moves[0]?.effectiveness ?? null
  const tip = (
    <div className="flex flex-col gap-1">
      <p className="font-display text-base">{t('damage.tokenName', { name, type: typeName })}</p>
      <p>{token.moves.filter((m) => !m.spread).map((m) => `${moveName(m.move)} ×${m.hits}`).join(' · ')}</p>
      {token.moves.filter((m) => m.spread).map((m) => (
        <p key={`s-${m.move}`} className="flex items-center gap-1 text-volt-700">
          <PixelIcon name="spread" size={10} />
          {t('damage.spreadLine', { move: moveName(m.move), count: m.hits, mult: ctx.config.capture.spreadMult })}
        </p>
      ))}
      {est && selectedWild ? (
        <>
          <p className="mt-1 border-t border-dusk-500/30 pt-1">{t('damage.vs', { name: names.species(selectedWild.speciesSlug), pct: fmtPct(Math.min(1, est.fraction), lng) })}</p>
          {eff !== null && <p className={cx('text-xs', eff > 1 && 'text-leaf-700', eff < 1 && 'text-cheek-600')}>{typeName}: {effText(eff)}</p>}
        </>
      ) : (
        <p className="text-xs text-dusk-600">{t('damage.pickForEstimate')}</p>
      )}
    </div>
  )
  const state = exhausted ? t('damage.exhausted') : where ? (a === 'auto' ? t('damage.toAuto') : t('damage.to', { name: where })) : t('damage.notAssigned')
  const pickable = editable && a === null && !exhausted
  return (
    <Tooltip variant="help" content={tip}>
      <button
        type="button"
        aria-pressed={pickable ? picked : undefined}
        aria-disabled={!pickable || disabled}
        aria-label={`${t('damage.tokenLabel', { name, type: typeName, count: token.hits })}${token.spreadHits > 0 ? `, ${t('damage.spreadAria', { count: token.spreadHits })}` : ''}, ${state}${struck ? `, ${t('damage.struckBack', { what: struck })}` : ''}${est ? `, ${t('damage.vs', { name: names.species(selectedWild!.speciesSlug), pct: fmtPct(Math.min(1, est.fraction), lng) })}` : ''}`}
        onClick={() => pickable && !disabled && onPick()}
        className={cx(
          'flex items-center gap-1 py-1 pr-2 pl-1 shadow-raised transition-[translate,background-color] duration-75',
          picked ? 'translate-y-[3px] bg-volt-400 text-ink shadow-pressed' : 'bg-dusk-700 text-mist-100 hover:bg-dusk-600',
          pickable && !picked && 'outline-2 -outline-offset-2 outline-volt-300/70 outline-dashed',
          (!pickable || disabled) && 'cursor-default',
          exhausted && 'opacity-50',
        )}
      >
        <TypeBadge type={token.type} />
        <span className="font-num text-lg leading-none">×{token.hits}</span>
        {token.spreadHits > 0 && <PixelIcon name="spread" size={10} className={picked ? 'text-ink' : 'text-volt-300'} />}
        {/* Effectiveness against the selected wild, at a glance (the tooltip has the numbers). */}
        {pickable && eff !== null && eff !== 1 && (
          <span className={cx('font-num text-sm leading-none', eff > 1 ? (picked ? 'text-leaf-700' : 'text-leaf-400') : picked ? 'text-cheek-600' : 'text-cheek-400')}>×{eff}</span>
        )}
        {/* On phones the dashed outline alone says "unassigned", so the tokens stay small. */}
        <span className={cx('ml-0.5 max-w-[9ch] truncate text-xs', picked ? 'text-dusk-800' : 'text-mist-300', !where && !exhausted && 'max-sm:hidden')}>
          {exhausted ? t('damage.exhausted') : where ? `→ ${where}` : t('damage.notAssigned')}
        </span>
        {struck && <span className="ml-0.5 font-num text-sm leading-none text-cheek-400">{struck}</span>}
      </button>
    </Tooltip>
  )
}

/** A spread activation of this wave: informational, not targetable ("Charizard: Onda Ígnea ×2 — golpea a todos"). */
function SpreadChip({ entry }: { entry: SpreadEntry }) {
  const { t } = useTranslation()
  const names = useNames()
  const player = usePlayer()
  const mon = player.pokemon[entry.uid]
  const look = mon ? lookOfMon(player, mon) : null
  const text = t('waves.spread.chip', { name: names.pokemon(mon ?? { speciesSlug: '' }), move: names.move(entry.move), count: entry.hits })
  const tip = t(entry.landed ? 'waves.spread.tipLanded' : 'waves.spread.tip', { type: names.type(entry.type), name: names.pokemon(mon ?? { speciesSlug: '' }) })
  return (
    <Tooltip content={tip}>
      <span tabIndex={0} className={cx('inline-flex min-h-10 items-center gap-1.5 bg-dusk-800 py-1 pr-3 pl-2 text-sm text-mist-100 shadow-frame outline-offset-2', entry.landed && 'opacity-70')}>
        <PixelIcon name="spread" size={20} className="shrink-0 text-volt-300" />
        <span>{text}</span>
        <span className={cx('size-2.5 shrink-0 shadow-frame', TYPE_BG[entry.type])} aria-hidden />
        {look && <Sprite kind="icon" slug={look.slug} shiny={look.shiny} alt="" className="-my-3 -mr-2" />}
        <span className="sr-only">{`. ${tip}`}</span>
      </span>
    </Tooltip>
  )
}

function counterLine(c: CounterResult, t: (k: string, o?: Record<string, unknown>) => string, names: ReturnType<typeof useNames>): string {
  if (c.missed) return t('waves.counterMissed')
  if (c.healed > 0) return t('waves.counterHealed', { type: names.type(c.attackType), amount: Math.round(c.healed) })
  const eff = c.effectiveness > 1 ? t('waves.effSuper') : c.effectiveness < 1 ? t('waves.effWeak') : ''
  return t('waves.counterHit', { type: names.type(c.attackType), damage: Math.round(c.damage), eff }) + (c.survivedWith1 ? ` ${t('waves.survived')}` : '')
}

/**
 * "Hits" row of a wild card: every team member that hit it (up to 6), each with its count per
 * attack type (a small type swatch, ✦-like mark for hits on every wild). They wrap instead of
 * overflowing the 11.5 rem card.
 */
export function HittersRow({ hitters }: { hitters: Hitter[] }) {
  const { t } = useTranslation()
  const names = useNames()
  const team = useGame((s) => s.player?.pokemon)
  const nameOf = (h: { uid: string; slug: string }) => names.pokemon(team?.[h.uid] ?? { speciesSlug: h.slug })
  if (hitters.length === 0) return null
  const title = hitters
    .map((h) => (h.types && h.types.length > 0 ? `${nameOf(h)} ${h.types.map((x) => `${names.type(x.type)} ×${x.hits}`).join(', ')}` : `${nameOf(h)} ×${h.hits}`))
    .join(' · ')
  return (
    <div className="mt-1.5 flex min-w-0 items-start gap-2">
      <span className="w-12 shrink-0 font-display text-sm text-dusk-600">{t('waves.hitBy')}</span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5" title={title}>
        {hitters.map((h) => (
          <span key={h.uid} className="inline-flex min-w-0 items-center">
            <Sprite kind="icon" slug={h.slug} shiny={h.shiny} alt={nameOf(h)} className="-my-2 -mx-2 shrink-0" />
            {h.types && h.types.length > 0 ? (
              <span className="inline-flex items-center gap-1">
                {h.types.map((x) => (
                  <span key={x.type} className="inline-flex items-center gap-0.5">
                    <span className={cx('size-2 shrink-0 shadow-frame', TYPE_BG[x.type])} aria-hidden />
                    <span className="sr-only">{names.type(x.type)}</span>
                    <span className="font-num text-sm leading-none">×{x.hits}</span>
                    {x.spread && <PixelIcon name="spread" size={10} className="text-volt-700" label={t('waves.spread.hitAll')} />}
                  </span>
                ))}
              </span>
            ) : (
              <span className="font-num text-sm leading-none">×{h.hits}</span>
            )}
          </span>
        ))}
      </span>
    </div>
  )
}

function StudyBallStatus({ status }: { status: 'available' | 'used' | 'lost' | 'converted' }) {
  const { t } = useTranslation()
  return (
    <span {...hintAnchor('waves.studyBall')} className={cx('inline-flex items-center gap-2 bg-dusk-800 py-1 pr-3 pl-1.5 text-sm shadow-frame', status !== 'available' && 'text-mist-400')}>
      <StudyBallIcon size={24} className={status === 'available' ? '' : 'opacity-50 grayscale'} />
      {t(`waves.study.${status}`)}
    </span>
  )
}

function BallOption({
  ball,
  count,
  checked,
  disabled,
  reason,
  chance,
  tip,
  onPick,
}: {
  ball: ThrowBall
  count: number | null
  checked: boolean
  disabled: boolean
  reason?: string
  chance: number | null
  /** Catch chance breakdown, shown on hover (the line under the Throw button also opens it on tap). */
  tip?: ReactNode
  onPick: () => void
}) {
  const { t, i18n } = useTranslation()
  const names = useNames()
  const label = ball === 'study-ball' ? t('balls.study') : names.item(ball)
  const body = (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-disabled={disabled}
      onClick={() => !disabled && onPick()}
      className={cx(
        'flex w-full items-center gap-2 px-2.5 py-2 text-left shadow-raised transition-[translate,background-color] duration-75',
        checked ? 'translate-y-[3px] bg-volt-400 text-ink shadow-pressed' : 'bg-dusk-700 text-mist-100 hover:bg-dusk-600',
        disabled && 'cursor-not-allowed opacity-45',
      )}
    >
      <BallIcon ball={ball} size={30} />
      <span className="min-w-0">
        <span className="block truncate font-display text-base leading-tight">{label}</span>
        <span className={cx('block text-xs', checked ? 'text-dusk-800' : 'text-mist-300')}>
          {count === null ? t('waves.studyOnlyThis') : t('waves.count', { count })}
          {chance !== null && <span className={cx('ml-2 font-num text-base leading-none', checked ? 'text-ink' : 'text-volt-300')}>{t('waves.chanceShort', { pct: fmtPct(chance, i18n.language) })}</span>}
        </span>
      </span>
    </button>
  )
  return reason ? <Tooltip content={reason}>{body}</Tooltip> : tip ? <Tooltip content={tip}>{body}</Tooltip> : body
}

function WildCard({
  wild,
  index,
  selected,
  first,
  maxFails,
  anim,
  targeting,
  busy,
  night,
  studyAvailable,
  revealIvs,
  hitters,
  assigning,
  preview,
  manual,
  onSelect,
}: {
  /** A damage token is picked: tapping this card attacks this wild with it (irreversible). */
  assigning: 'assign' | null
  /** This wild as it would be if the picked token attacked it (live HP preview). */
  preview: WildPokemon | null
  /** The wave uses the manual split (shows wasted damage). */
  manual: boolean
  studyAvailable: boolean
  revealIvs: boolean
  hitters: Hitter[]
  wild: WildPokemon
  index: number
  selected: boolean
  first: boolean
  maxFails: number
  anim: Anim | null
  targeting: Charge | null
  busy: boolean
  night: boolean
  onSelect: () => void
}) {
  const { t, i18n } = useTranslation()
  const ctx = useContent()
  const names = useNames()
  const player = usePlayer()
  const sp = ctx.speciesBySlug.get(wild.speciesSlug)!
  const name = names.species(wild.speciesSlug)
  const done = wild.outcome !== 'pending'
  const left = Math.max(0, maxFails - wild.failedThrows)
  const result = anim?.stage === 'result' ? anim.outcome.kind : null
  // A status charge can't target a wild that already has a status or is immune to it (GDD §11.4): say why on the card.
  const blocked = targeting?.kind === 'status' && !done ? chargeBlock(player, targeting, wild, ctx) : null
  const statusTaken = blocked !== null
  const blockedWhy = blocked === 'has_status' ? t('waves.charges.hasStatus') : blocked ? t(`waves.charges.immune.${blocked}`) : ''
  // Poison: share of max HP its next turn removes (a turn = any attack of your team in this wave).
  const poisonNext = !done ? poisonLossNext(wild, ctx.config) : 0
  const poisonPct = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 1 }).format(poisonNext)
  const disabled = (done && !targeting) || Boolean(anim) || (targeting !== null && done) || statusTaken || (busy && (targeting !== null || assigning !== null)) || (assigning !== null && done)
  const hpShown = preview && !done ? preview.hpFraction : wild.hpFraction
  const overkill = manual && !done && wastedDamage(preview ?? wild, ctx.config) > 0.5
  // A species an active event of the session's content features (the pinned context, not the live one).
  const featured = isFeatured(wild.speciesSlug, ctx)
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={[
        t('waves.wildLabel', { name, level: wild.level, pct: fmtPct(wild.hpFraction, i18n.language) }),
        wild.isShiny ? t('pokemon.shiny') : '',
        featured ? t('waves.featured') : '',
        wild.status ? t(`waves.status.${wild.status}`) : '',
        wild.studyBallEligible && studyAvailable ? t('waves.studyEligibleTip') : '',
        t('waves.failsLeft', { count: left }),
        done ? t(wild.outcome === 'caught' ? 'waves.caught' : 'waves.fled') : '',
        blockedWhy,
        poisonNext > 0 ? t('waves.poisonPerTurn', { pct: poisonPct }) : '',
        preview && !done ? t('damage.preview', { pct: fmtPct(preview.hpFraction, i18n.language) }) : '',
        overkill ? t('damage.overkill') : '',
        assigning && !done ? t('damage.assignHere') : '',
      ]
        .filter(Boolean)
        .join('. ')}
      className={cx(
        'group relative flex w-full flex-col items-center text-left outline-offset-4 disabled:cursor-default',
        ((targeting && !done && !statusTaken) || (assigning && !done)) && 'cursor-crosshair',
        statusTaken && 'opacity-60',
      )}
    >
      <div className="relative flex h-52 w-full items-end justify-center">
        <Platform width={128} night={night} className="absolute bottom-0" />
        {!(anim && (anim.stage === 'wobble' || (anim.stage === 'result' && result === 'caught'))) && (
          <Sprite
            kind="showdown"
            slug={wild.speciesSlug}
            shiny={wild.isShiny}
            box={{ height: 196, width: 172 }}
            alt=""
            className={cx(
              'relative mb-3 transition-opacity',
              wild.outcome === 'fled' && 'opacity-0',
              wild.outcome === 'caught' && 'opacity-30 grayscale',
              anim?.stage === 'result' && result !== 'caught' && 'animate-flash',
            )}
          />
        )}
        {anim && (
          <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2">
            <div className={cx(anim.stage === 'throw' && 'animate-throw-in', anim.stage === 'wobble' && 'origin-bottom animate-wobble', anim.stage === 'result' && result !== 'caught' && 'animate-burst')}>
              <BallIcon ball={anim.ball} size={48} />
            </div>
            {anim.stage === 'result' && result === 'caught' && (
              <span className="absolute inset-0 -m-6 animate-burst bg-[radial-gradient(circle,var(--color-volt-300)_0_30%,transparent_31%)]" aria-hidden />
            )}
          </div>
        )}
        {(wild.outcome === 'caught' || (anim?.stage === 'result' && result === 'caught')) && (
          <span className="absolute top-6 animate-stamp bg-leaf-400 px-2 py-1 font-display text-lg text-ink shadow-frame">{t('waves.caught')}</span>
        )}
        {(wild.outcome === 'fled' || (anim?.stage === 'result' && result === 'fled')) && (
          <span className="absolute top-6 animate-stamp bg-dusk-600 px-2 py-1 font-display text-lg text-mist-50 shadow-frame">{t('waves.fled')}</span>
        )}
        {wild.isShiny && !done && (
          <span className="absolute top-1 left-1 bg-shiny-300 px-1.5 py-0.5 font-display text-sm text-ink shadow-frame">★ {t('pokemon.shiny')}</span>
        )}
        {wild.studyBallEligible && studyAvailable && !done && (
          <span title={t('waves.studyEligibleTip')} className="absolute right-0 bottom-0 z-10 inline-flex items-center gap-1 bg-dusk-900/85 py-0.5 pr-1.5 pl-0.5 text-xs text-mist-50 shadow-frame">
            <StudyBallIcon size={24} />
            {t('waves.studyEligible')}
          </span>
        )}
        {featured && !done && (
          <span title={t('waves.featuredTip')} className="absolute bottom-0 left-0 z-10 bg-dusk-900/85 px-1.5 py-0.5 text-xs text-volt-300 shadow-frame">
            {t('waves.featured')}
          </span>
        )}
        {wild.isLegendary && (
          <span className="absolute top-1 right-1 bg-type-psychic px-1.5 py-0.5 font-display text-sm text-ink shadow-frame">{t('waves.legendary')}</span>
        )}
      </div>

      <div
        className={cx(
          'mt-2 w-full bg-mist-50 px-3 pt-2 pb-2.5 text-ink shadow-raised transition-[translate,box-shadow]',
          selected && !done && 'outline-3 outline-volt-400 outline-offset-2',
          done && 'opacity-60',
          !disabled && 'group-hover:-translate-y-0.5',
        )}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 truncate font-display text-lg leading-tight">{name}</span>
          <span className="font-num text-xl leading-none">
            {t('pokemon.levelShort')}
            {wild.level}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {sp.types.map((ty) => (
            <TypeBadge key={ty} type={ty} />
          ))}
          {wild.status && (
            <span
              className={cx('ml-auto inline-flex items-center gap-1 px-1.5 py-0.5 text-xs shadow-frame', wild.status === 'poison' || wild.status === 'toxic' ? 'bg-type-poison text-mist-50' : 'bg-dusk-700 text-mist-50')}
              title={t(`waves.status.${wild.status}`)}
            >
              {wild.status === 'sleep' || wild.status === 'paralysis' ? (
                <ArtIcon name={wild.status === 'sleep' ? 'icon-sleep' : 'icon-paralysis'} size={12} className="text-volt-300" />
              ) : (
                <PixelIcon name="poison" size={10} />
              )}
              {t(`waves.statusShort.${wild.status}`)}
            </span>
          )}
        </div>
        <div className="mt-2" {...(first ? hintAnchor('waves.hp') : {})}>
          <div className="flex items-center gap-2">
            <span className="w-12 font-display text-sm text-dusk-600">{t('waves.hp')}</span>
            <ProgressBar className="flex-1" size="sm" variant="hp" value={hpShown} from={preview && !done ? wild.hpFraction : 1} max={1} label={t('waves.hpLabel', { name })} />
            <span className={cx('w-10 text-right font-num text-lg leading-none', preview && !done && preview.hpFraction !== wild.hpFraction && 'text-exp-600')}>{fmtPct(hpShown, i18n.language)}</span>
          </div>
          {overkill && (
            <p className="mt-1 text-right text-xs text-amber-700" title={t('damage.overkillTip', { pct: fmtPct(ctx.config.capture.minHpFraction, i18n.language) })}>
              {t('damage.overkill')}
            </p>
          )}
          {poisonNext > 0 && (
            <p className="mt-1 text-right font-num text-sm leading-none text-type-poison" title={t('waves.poisonPerTurnTip', { pct: poisonPct, min: fmtPct(ctx.config.capture.minHpFraction, i18n.language) })}>
              {t('waves.poisonPerTurn', { pct: poisonPct })}
            </p>
          )}
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs" {...(first ? hintAnchor('waves.fails') : {})}>
          <span className="w-12 font-display text-sm text-dusk-600">{t('waves.tries')}</span>
          <span className="inline-flex gap-1" role="img" aria-label={t('waves.failsLeft', { count: left })}>
            {Array.from({ length: maxFails }, (_, k) => (
              <span key={k} className={cx('size-2.5 shadow-frame', k < left ? 'bg-cheek-500' : 'bg-dusk-500/30')} />
            ))}
          </span>
        </div>
        <HittersRow hitters={hitters} />
        {revealIvs && (
          <div className="mt-2 flex items-center gap-2" {...(first ? hintAnchor('waves.iv') : {})}>
            <span className="w-12 font-display text-sm text-dusk-600">{t('iv.short')}</span>
            <IvQuality ivs={wild.ivs} tone="ink" />
          </div>
        )}
        {wild.guaranteedBall && !done && (
          <p className="mt-1.5 text-xs text-volt-700">{t('waves.shinyGuarantee', { ball: names.item(wild.guaranteedBall) })}</p>
        )}
        {targeting && !done && (blocked ? <p className="mt-1.5 text-xs text-cheek-600">{blockedWhy}</p> : <p className="mt-1.5 font-display text-sm text-exp-600">{t('waves.charges.applyHere')}</p>)}
        {assigning && !done && <p className="mt-1.5 font-display text-sm text-exp-600">{t('damage.assignHere')}</p>}
      </div>
      <span className="sr-only">{index + 1}</span>
    </button>
  )
}
