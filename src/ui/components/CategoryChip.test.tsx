import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import { CategoryChip } from './CategoryChip'
import { TooltipProvider } from './Tooltip'

const NAMES = { es: { damage: 'Daño', passive: 'Pasiva', activable: 'Activable' }, en: { damage: 'Damage', passive: 'Passive', activable: 'Activable' } }

describe('CategoryChip', () => {
  for (const lng of ['es', 'en'] as const) {
    it(`is a button with the category name and no raw keys (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      for (const kind of ['damage', 'passive', 'activable'] as const) {
        const html = renderToStaticMarkup(
          <TooltipProvider>
            <CategoryChip kind={kind} />
          </TooltipProvider>,
        )
        expect(html).toContain('<button')
        expect(html).toContain(NAMES[lng][kind])
        expect(html).toContain('cursor-help')
        expect(html).not.toMatch(/technique\./)
        // The help text exists in both languages.
        expect(i18n.t(`technique.kindHelp.${kind}`)).not.toMatch(/^technique\./)
      }
    })

    it(`a spread damage move reads «Damage + Activable» (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const html = renderToStaticMarkup(
        <TooltipProvider>
          <CategoryChip kind="damage" spread />
        </TooltipProvider>,
      )
      expect(html).toContain(NAMES[lng].damage)
      expect(html).toContain(`+ ${NAMES[lng].activable}`)
      expect(html).toContain(`aria-label="${lng === 'es' ? 'Daño + Activable' : 'Damage + Activable'}"`)
      // A damage outlook with `spread` says it too; a plain damage chip does not.
      const plain = renderToStaticMarkup(
        <TooltipProvider>
          <CategoryChip kind="damage" />
        </TooltipProvider>,
      )
      expect(plain).not.toContain(NAMES[lng].activable)
    })
  }
})
