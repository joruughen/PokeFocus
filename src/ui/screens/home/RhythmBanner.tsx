import { PixelIcon } from '../../components'
import { cx } from '../../lib/cx'
import { fmtCountdown } from '../../lib/format'

/**
 * Pomodoro rhythm (GDD §5.4): what is at stake and, when a window is running, the time left. Shown on the break
 * offer, during the break and on Home until the next session.
 */
export function RhythmBanner({ title, body, left, className }: { title: string; body: string; left?: number; className?: string }) {
  return (
    <div className={cx('flex w-full flex-wrap items-center gap-x-3 gap-y-2 bg-dusk-900 p-3 text-left inset-shadow-well', className)} data-testid="rhythm">
      <PixelIcon name="bolt" size={20} className="shrink-0 text-volt-400" />
      <p className="min-w-40 flex-1">
        <span className="block font-display text-base text-volt-400">{title}</span>
        <span className="block text-sm text-mist-300">{body}</span>
      </p>
      {left !== undefined && (
        <span role="timer" aria-live="off" className="ml-auto font-num text-3xl leading-none text-mist-50 tabular">
          {fmtCountdown(Math.max(0, left))}
        </span>
      )}
    </div>
  )
}
