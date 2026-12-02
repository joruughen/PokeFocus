import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { PokemonView } from '../../../engine'
import { Button, Dialog, HelpDot, InfoTip, PixelIcon, ProgressBar, Segmented, type IconName } from '../../components'
import { cx } from '../../lib/cx'
import { useNames } from '../../lib/names'
import { useContent } from '../../store/content'
import { TechCard } from './TechCard'
import { type MissingReason, type PoolMove, type TechniquePool } from './techniquePool'

type Filter = 'all' | 'known' | 'missing'

export interface TechniquesBodyProps {
  view: PokemonView
  pool: TechniquePool
  /** Reason the Pokémon cannot be changed right now (it is in a session), or null. */
  locked: string | null
  busy: boolean
  /** Free technique slots. */
  free: number
  /** Move waiting for the player to pick the slot it replaces, or null. */
  pending: string | null
  onEquip: (slug: string) => void
  onUnequip: (slug: string) => void
  onReplace: (slot: number) => void
  onCancelPending: () => void
}

/**
 * Everything the species can ever have (`techniquePool`): the ones it has equipped, the other ones it knows and the
 * ones it lacks, each with its reason. The grid follows the dialog's own width (container query), not the screen's,
 * so a card never gets narrower than ~16rem: 1 column on phones, 2 on tablets, 4 on wide screens.
 */
export function TechniquesBody({ view, pool, locked, busy, free, pending, onEquip, onUnequip, onReplace, onCancelPending }: TechniquesBodyProps) {
  const { t, i18n } = useTranslation()
  const names = useNames()
  const [filter, setFilter] = useState<Filter>('all')
  const equipped = pool.moves.filter((m) => m.state === 'equipped')
  const known = pool.moves.filter((m) => m.state === 'known')
  const missing = pool.moves.filter((m) => m.state === 'missing')
  const showKnown = filter !== 'missing'
  const showMissing = filter !== 'known'
  const knows = t('tech.knowsOf', { known: pool.known, count: pool.total })
  const [minExtra, maxExtra] = useContent().config.progression.extraMovesPerIndividual

  const card = (m: PoolMove) => (
    <PoolCard
      key={m.info.slug}
      move={m}
      view={view}
      lng={i18n.language}
      pool={pool}
      locked={Boolean(locked) || busy}
      free={free}
      pending={pending}
      onEquip={onEquip}
      onUnequip={onUnequip}
      onReplace={onReplace}
    />
  )

  return (
    <div className="flex flex-col gap-6">
      {/* The indicator: how many of the possible techniques this one has. */}
      <div className="flex flex-col gap-3 bg-dusk-900 p-4 inset-shadow-well">
        <p className="flex items-center gap-2 text-lg text-mist-50">
          {knows}
          <InfoTip label={t('tech.knowsHelpLabel')} content={t('tech.knowsHelp', { species: names.species(view.pokemon.speciesSlug), min: minExtra, max: maxExtra })} />
        </p>
        <ProgressBar variant="volt" value={pool.known} max={Math.max(1, pool.total)} label={knows} valueText={<span className="font-num text-xl text-mist-100">{pool.known}/{pool.total}</span>} />
        <Segmented<Filter>
          label={t('tech.filterLabel')}
          value={filter}
          onChange={setFilter}
          size="sm"
          options={[
            { value: 'all', label: <FilterLabel text={t('tech.filter.all')} n={pool.total} /> },
            { value: 'known', label: <FilterLabel text={t('tech.filter.known')} n={pool.known} /> },
            { value: 'missing', label: <FilterLabel text={t('tech.filter.missing')} n={pool.missing} /> },
          ]}
        />
      </div>

      {locked && (
        <p className="flex items-center gap-2 bg-dusk-900 p-3 text-sm text-amber-400 inset-shadow-well">
          <PixelIcon name="lock" size={20} />
          {locked}
        </p>
      )}
      {pending && (
        <p className="flex flex-wrap items-center gap-3 bg-dusk-900 p-3 text-sm text-volt-300 outline-2 -outline-offset-2 outline-volt-400/60 outline-dashed" aria-live="polite">
          {t('tech.pickSlot', { move: names.move(pending) })}
          <Button size="sm" variant="ghost" onClick={onCancelPending}>
            {t('common.cancel')}
          </Button>
        </p>
      )}

      {showKnown && equipped.length > 0 && (
        <Group title={t('tech.equippedTitle')} count={`${equipped.length}/${view.slots}`}>
          {equipped.map(card)}
        </Group>
      )}
      {showKnown && known.length > 0 && (
        <Group title={t('tech.alsoKnownTitle')} count={String(known.length)} help="detail.mastery">
          {known.map(card)}
        </Group>
      )}
      {showMissing && (
        <Group title={t('tech.missingTitle')} count={String(missing.length)} info={<InfoTip label={t('tech.whyHelpLabel')} content={<WhyLegend />} />}>
          {missing.length === 0 ? <li className="text-sm text-mist-300 @xl:col-span-2 @5xl:col-span-4">{t('tech.allKnown')}</li> : missing.map(card)}
        </Group>
      )}
    </div>
  )
}

function FilterLabel({ text, n }: { text: string; n: number }) {
  return (
    <>
      {text}
      <span className="font-num text-lg leading-none">{n}</span>
    </>
  )
}

function Group({ title, count, help, info, children }: { title: string; count: string; help?: string; info?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-2 text-lg">
        {title}
        <span className="font-num text-xl leading-none text-mist-300">{count}</span>
        {help && <HelpDot hint={help} />}
        {info}
      </h3>
      <div className="@container">
        <ul className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @5xl:grid-cols-4">{children}</ul>
      </div>
    </section>
  )
}

function PoolCard({
  move,
  view,
  lng,
  pool,
  locked,
  free,
  pending,
  onEquip,
  onUnequip,
  onReplace,
}: {
  move: PoolMove
  view: PokemonView
  lng: string
  pool: TechniquePool
  locked: boolean
  free: number
  pending: string | null
  onEquip: (slug: string) => void
  onUnequip: (slug: string) => void
  onReplace: (slot: number) => void
}) {
  const { t } = useTranslation()
  const slug = move.info.slug
  const dim = move.state === 'missing'
  return (
    <li
      className={cx(
        'flex min-w-0 flex-col gap-3 p-3',
        move.state === 'missing' && 'bg-ink/20 outline-2 -outline-offset-2 outline-dusk-600 outline-dashed',
        move.state === 'known' && 'bg-dusk-900 inset-shadow-well',
        move.state === 'known' && pending === slug && 'outline-3 outline-volt-400',
        move.state === 'equipped' && 'bg-dusk-900 inset-shadow-well',
        move.state === 'equipped' && (pending ? 'outline-2 -outline-offset-2 outline-volt-400 outline-dashed' : 'outline-2 -outline-offset-2 outline-volt-400/70'),
      )}
    >
      <TechCard info={move.info} view={view} lng={lng} dim={dim} compact />
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
        {move.state === 'equipped' && (
          <>
            <span className="inline-flex h-6 shrink-0 items-center bg-volt-400 px-1.5 font-display text-sm whitespace-nowrap text-ink shadow-frame">{t('detail.slot', { n: (move.slot ?? 0) + 1 })}</span>
            {pending ? (
              <Button size="sm" icon="reroll" className="ml-auto" onClick={() => onReplace(move.slot ?? 0)} disabled={locked}>
                {t('tech.replaceHere')}
              </Button>
            ) : (
              <Button size="sm" variant="ghost" icon="minus" className="ml-auto" onClick={() => onUnequip(slug)} disabled={locked}>
                {t('tech.unequip')}
              </Button>
            )}
          </>
        )}
        {move.state === 'known' && (
          <Button size="sm" variant={pending === slug ? 'primary' : 'secondary'} icon="plus" className="ml-auto" onClick={() => onEquip(slug)} disabled={locked} aria-pressed={pending === slug}>
            {free > 0 ? t('tech.equip') : t('tech.swap')}
          </Button>
        )}
        {move.state === 'missing' && move.why && <Why why={move.why} tmFrom={pool.tmFrom} />}
      </div>
    </li>
  )
}

const WHY_ICON: Record<MissingReason['kind'], { icon: IconName; cls: string }> = {
  level: { icon: 'up', cls: 'text-leaf-400' },
  unlock: { icon: 'lock', cls: 'text-amber-400' },
  tm: { icon: 'wrench', cls: 'text-exp-400' },
  notRolled: { icon: 'help', cls: 'text-mist-400' },
}

/** Why it is missing, in plain words: the level, "TM only" or "this one does not have it". */
function Why({ why, tmFrom }: { why: MissingReason; tmFrom: number | null }) {
  const { t } = useTranslation()
  const style = WHY_ICON[why.kind]
  const title = why.kind === 'level' ? t('tech.why.level', { level: why.level }) : why.kind === 'unlock' ? t('tech.why.unlock', { level: why.level }) : why.kind === 'tm' ? t('tech.why.tm') : t('tech.why.notRolled')
  const lines: string[] = []
  if (why.kind === 'unlock') lines.push(t('tech.why.unlockBody'))
  if (why.kind === 'notRolled') lines.push(t('tech.why.notRolledBody'))
  if ((why.kind === 'level' || why.kind === 'unlock') && why.viaTm) lines.push(t('tech.why.viaTm'))
  if (tmFrom !== null && (why.kind === 'tm' || ((why.kind === 'level' || why.kind === 'unlock') && why.viaTm))) lines.push(t('tech.why.tmFrom', { level: tmFrom }))
  return (
    <div className="flex w-full min-w-0 items-start gap-2 bg-dusk-900 p-2 inset-shadow-well">
      <PixelIcon name={style.icon} size={20} className={cx('shrink-0', style.cls)} />
      <div className="min-w-0">
        <p className="font-display text-base leading-tight text-mist-50">{title}</p>
        {lines.map((l) => (
          <p key={l} className="mt-0.5 text-xs leading-snug text-mist-300">
            {l}
          </p>
        ))}
      </div>
    </div>
  )
}

/** What each reason means, once, so the cards can stay short. */
function WhyLegend() {
  const { t } = useTranslation()
  return (
    <span className="flex flex-col gap-1.5">
      <span>{t('tech.whyHelp.level')}</span>
      <span>{t('tech.whyHelp.unlock')}</span>
      <span>{t('tech.whyHelp.tm')}</span>
      <span>{t('tech.whyHelp.notRolled')}</span>
    </span>
  )
}

/** The popup: opened from the techniques panel of the Pokémon sheet. */
export function TechniquesDialog({ open, onOpenChange, ...body }: TechniquesBodyProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation()
  const names = useNames()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} size="xl" title={t('tech.dialogTitle', { name: names.pokemon(body.view.pokemon) })}>
      <TechniquesBody {...body} />
    </Dialog>
  )
}
