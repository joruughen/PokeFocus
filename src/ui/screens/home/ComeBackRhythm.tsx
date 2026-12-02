import { useTranslation } from 'react-i18next'
import { returnDeadline, rhythmBonus } from '../../../engine'
import { fmtPct } from '../../lib/format'
import { useNow } from '../../store/clock'
import { useContent } from '../../store/content'
import { usePlayer } from '../../store/selectors'
import { RhythmBanner } from './RhythmBanner'

/** Next to Start: the window after a full break, while it is still open (GDD §5.4). */
export function ComeBackRhythm({ minutes }: { minutes: number }) {
  const { t, i18n } = useTranslation()
  const cfg = useContent().config
  const player = usePlayer()
  const now = useNow()
  const until = returnDeadline(player)
  const cycle = player.rhythm?.cycle ?? 0
  if (until === null || now > until) return null
  const pct = fmtPct(rhythmBonus(cycle), i18n.language)
  const min = cfg.rhythm.minMinutes
  return <RhythmBanner title={t('rhythm.title', { n: cycle })} body={minutes < min ? t('rhythm.tooShort', { min, pct }) : t('rhythm.comeBack', { pct })} left={until - now} />
}
