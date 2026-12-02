import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PokemonView } from '../../../engine'
import { Button, Panel, PixelIcon, toast } from '../../components'
import { hintAnchor } from '../../hints'
import { cx } from '../../lib/cx'
import { errorText } from '../../lib/errors'
import { useNames } from '../../lib/names'
import { sfx } from '../../lib/sound'
import { useGame } from '../../store/game'
import { usePlayer, useBusy } from '../../store/selectors'
import { useContent } from '../../store/content'
import { TechCard } from './TechCard'
import { TechniquesDialog } from './TechniquesDialog'
import { techniquePool } from './techniquePool'

/**
 * Technique slots (1–4 by level, GDD §7): the equipped moves at a glance, with their numbers and Mastery stars.
 * Everything else (the other moves it knows, the ones it lacks and why) lives in the popup «Ver técnicas»
 * (`TechniquesDialog`), where moves are equipped too. Equipping when the slots are full enters a "replace"
 * mode: pick which slot (in the popup or here, whichever is in view).
 */
export function Techniques({ view, locked }: { view: PokemonView; locked: string | null }) {
  const cfg = useContent().config
  const SLOT_LEVELS = cfg.progression.techniqueSlots
  const { t, i18n } = useTranslation()
  const names = useNames()
  const equip = useGame((s) => s.equip)
  const busy = useBusy()
  const trainerLevel = usePlayer().trainer.level
  const [pending, setPending] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const p = view.pokemon
  const equipped = p.equippedMoves
  const free = view.slots - equipped.length
  const hasMore = view.equippable.some((m) => !equipped.includes(m.slug))
  const name = names.pokemon(p)
  const pool = useMemo(() => techniquePool(p, trainerLevel), [p, trainerLevel])

  const save = async (moves: string[], msg: string) => {
    if (busy) return
    const err = await equip(p.uid, moves)
    if (err) {
      toast.add({ title: errorText(err, 'box'), type: 'danger' })
      return
    }
    sfx(moves.length > equipped.length ? 'newMove' : 'uiClose', { volume: 0.7 })
    toast.add({ title: msg, type: 'success' })
    setPending(null)
  }
  const onEquip = (slug: string) => {
    if (free > 0) save([...equipped, slug], t('tech.equipped', { move: names.move(slug), name }))
    else setPending(pending === slug ? null : slug)
  }
  const onReplace = (index: number) => {
    if (!pending) return
    const next = [...equipped]
    const old = next[index]!
    next[index] = pending
    save(next, t('tech.replaced', { move: names.move(pending), old: names.move(old) }))
  }

  return (
    <Panel title={t('tech.title')} help="detail.techniques" {...hintAnchor('detail.slots')}>
      <p className="-mt-2 mb-4 max-w-[62ch] text-sm text-mist-300">{t('tech.intro')}</p>
      {locked && <p className="mb-4 flex items-center gap-2 bg-dusk-900 p-3 text-sm text-amber-400 inset-shadow-well"><PixelIcon name="lock" size={20} />{locked}</p>}

      <ol className="grid grid-cols-1 gap-3 lg:grid-cols-2" aria-label={t('tech.slotsLabel', { count: view.slots })}>
        {SLOT_LEVELS.map((s, i) => {
          if (i >= view.slots) {
            return (
              <li key={i} className="flex min-h-24 items-center gap-3 bg-ink/20 px-4 py-3 text-mist-400 outline-2 -outline-offset-2 outline-dusk-600 outline-dashed">
                <PixelIcon name="lock" size={20} className="shrink-0" />
                <span className="text-sm">{t('tech.slotLocked', { level: s.level })}</span>
              </li>
            )
          }
          const slug = equipped[i]
          const info = slug ? view.equipped.find((m) => m.slug === slug) : undefined
          if (!slug || !info) {
            return (
              <li key={i} className="flex min-h-24 flex-col items-start justify-center gap-3 bg-ink/20 px-4 py-3 outline-2 -outline-offset-2 outline-volt-400/60 outline-dashed">
                <span className="flex items-center gap-3 text-sm text-mist-100">
                  <PixelIcon name="plus" size={20} className="shrink-0 text-volt-400" />
                  {hasMore ? t('tech.slotEmpty') : t('tech.slotNone')}
                </span>
                {hasMore && (
                  <Button size="sm" variant="secondary" icon="plus" disabled={Boolean(locked) || busy} onClick={() => setOpen(true)}>
                    {t('tech.equip')}
                  </Button>
                )}
              </li>
            )
          }
          return (
            <li key={i} className={cx('bg-dusk-900 p-3 inset-shadow-well', pending && 'outline-2 outline-volt-400 outline-dashed')}>
              <TechCard info={info} view={view} lng={i18n.language} />
              <div className="mt-3 flex justify-end gap-2">
                {pending ? (
                  <Button size="sm" icon="reroll" onClick={() => onReplace(i)} disabled={Boolean(locked) || busy}>
                    {t('tech.replaceHere')}
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" icon="minus" disabled={Boolean(locked) || busy} onClick={() => save(equipped.filter((m) => m !== slug), t('tech.unequipped', { move: names.move(slug) }))}>
                    {t('tech.unequip')}
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {pending && (
        <p className="mt-3 flex flex-wrap items-center gap-3 text-sm text-volt-300" aria-live="polite">
          {t('tech.pickSlot', { move: names.move(pending) })}
          <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
            {t('common.cancel')}
          </Button>
        </p>
      )}

      {pool.total > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 bg-dusk-900 p-3 inset-shadow-well">
          <p className="min-w-0 text-mist-100">{t('tech.knowsOf', { known: pool.known, count: pool.total })}</p>
          <Button size="sm" icon="search" onClick={() => setOpen(true)}>
            {t('tech.seeAll', { known: pool.known, total: pool.total })}
          </Button>
        </div>
      )}
      <TechniquesDialog
        open={open}
        onOpenChange={setOpen}
        view={view}
        pool={pool}
        locked={locked}
        busy={busy}
        free={free}
        pending={pending}
        onEquip={onEquip}
        onUnequip={(slug) => save(equipped.filter((m) => m !== slug), t('tech.unequipped', { move: names.move(slug) }))}
        onReplace={onReplace}
        onCancelPending={() => setPending(null)}
      />
    </Panel>
  )
}
