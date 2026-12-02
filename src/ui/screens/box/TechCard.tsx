import { useTranslation } from 'react-i18next'
import { activationChance, techniqueOutlook, type PokemonView, type TechniqueInfo } from '../../../engine'
import { CategoryChip, Stars, Tooltip, TypeBadge } from '../../components'
import { cx } from '../../lib/cx'
import { fmtHours, fmtNum, fmtPct } from '../../lib/format'
import { useNames } from '../../lib/names'
import { useContent } from '../../store/content'

/**
 * One technique: name, category, type, its numbers, Mastery and what it does. `dim`: one it does not have yet
 * (muted, and no outlook: its numbers would be for a move it cannot use). `compact`: for long lists, a damage
 * technique does not repeat the sentence every damage technique shares (the type and the power say it).
 */
export function TechCard({ info, view, lng, dim, compact }: { info: TechniqueInfo; view: PokemonView; lng: string; dim?: boolean; compact?: boolean }) {
  const cfg = useContent().config
  const { t } = useTranslation()
  const names = useNames()
  const m = view.mastery[info.slug]
  const def = info.def
  const desc = info.kind === 'damage' ? t('tech.damageDesc', { type: names.type(info.type), power: info.power }) : names.technique(info.slug)
  const nextTier = m ? cfg.progression.mastery[m.stars] : undefined
  const eff = def?.baseChance && m ? activationChance(def.baseChance, view.stats.specialDefense, m.minutes, 1, cfg) : null
  return (
    <div className={cx('min-w-0', dim && 'opacity-80')}>
      {/* Same layout in every card: name on the left, Mastery stars at the top right, chips on their own row. */}
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0 font-display text-lg leading-tight text-mist-50">{names.move(info.slug)}</span>
        {m && (
          <Tooltip
            variant="help"
            content={
              <span className="flex flex-col gap-1">
                <span className="font-display text-base">{t('tech.masteryTitle', { stars: m.stars })}</span>
                <span>{t('tech.masteryBody', { hours: fmtHours(m.minutes), mult: fmtNum(m.mult) })}</span>
                {nextTier && <span className="text-xs text-dusk-500">{t('tech.masteryNext', { hours: nextTier.hours, stars: m.stars + 1 })}</span>}
              </span>
            }
          >
            <button type="button" className="mt-0.5 inline-flex shrink-0 items-center" aria-label={t('tech.masteryAria', { stars: m.stars })}>
              <Stars value={m.stars} max={5} label="" />
            </button>
          </Tooltip>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <CategoryChip kind={info.kind} spread={info.spread} outlook={dim ? null : techniqueOutlook(view.pokemon, info.slug)} pokemonName={names.pokemon(view.pokemon)} />
        <TypeBadge type={info.type} />
        {!dim && view.pokemon.tmMoves?.includes(info.slug) && <span className="bg-dusk-600 px-1.5 font-display text-sm leading-5 text-mist-50 shadow-frame">{t('training.tm.tag')}</span>}
      </div>
      {!(compact && info.kind === 'damage') && <p className="mt-1 text-sm leading-snug text-mist-300">{desc}</p>}
      <p className={cx('mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5', compact && info.kind === 'damage' ? 'text-sm text-mist-100' : 'text-xs text-mist-400')}>
        {info.kind === 'damage' && <span>{t('tech.power', { power: info.power })}</span>}
        {def?.baseChance !== undefined && (
          <span>
            {t('tech.baseChance', { pct: fmtPct(def.baseChance, lng) })}
            {eff !== null && <span className="text-volt-300"> {t('tech.effChance', { pct: fmtPct(eff, lng) })}</span>}
          </span>
        )}
        {def?.limitPerSession !== undefined && <span>{t('tech.limit', { count: def.limitPerSession })}</span>}
        {def?.limitPerWeek !== undefined && <span>{t('tech.limitWeek', { count: def.limitPerWeek })}</span>}
      </p>
    </div>
  )
}
