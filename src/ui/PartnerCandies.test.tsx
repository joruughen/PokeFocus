import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import i18n from '../i18n'
import type { StudyCandyGrant } from '../engine'
import { PartnerCandies } from './screens/home/PartnerCandies'

const grants: StudyCandyGrant[] = [
  { chainId: '2', speciesSlug: 'pidgey', amount: 1, leader: false, today: 3 },
  { chainId: '4', speciesSlug: 'charmander', amount: 2, leader: true, today: 6 },
  { chainId: '7', speciesSlug: 'squirtle', amount: 1, leader: false, today: 3 },
]
const render = (g: readonly StudyCandyGrant[], done = false) => renderToStaticMarkup(<PartnerCandies grants={g} done={done} minMinutes={25} dailyCap={10} leaderAmount={2} amount={1} />)

describe('PartnerCandies (session results)', () => {
  it('renders nothing when nothing was paid and nothing is pending to explain', () => {
    expect(render([], false)).toBe('')
  })

  for (const lng of ['es', 'en'] as const) {
    it(`lists every line with its amount, the leader first, and the total (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const html = render(grants)
      expect(html).not.toMatch(/results\.[a-zA-Z]/)
      expect(html).toContain(lng === 'es' ? 'Caramelos de compañero' : 'Partner candies')
      expect(html).toContain('+4')
      expect(html.indexOf('Charmander')).toBeGreaterThan(-1)
      expect(html.indexOf('Charmander')).toBeLessThan(html.indexOf('Pidgey'))
      expect(html).toContain('+2')
      expect(html).toContain('25')
    })

    it(`explains that the team is at today's cap (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const html = render([], true)
      expect(html).not.toMatch(/results\.[a-zA-Z]/)
      expect(html).toContain(lng === 'es' ? 'ya llegó al tope' : 'already got')
    })

    it(`shows each line's progress to the daily cap and explains it (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const html = render(grants)
      expect(html).toContain('6/10')
      expect(html).toContain('3/10')
      expect(html).toContain(lng === 'es' ? 'hasta 10 al día por línea' : 'up to 10 a day per line')
    })
  }
})
