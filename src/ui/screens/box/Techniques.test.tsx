/** The techniques panel of the Pokémon sheet: equipped slots + indicator + the button of the popup (server-side render, ES and EN). */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { pokemonView, type PokemonView } from '../../../engine'
import { makeMon, makePlayer, T0 } from '../../../engine/test-helpers'
import i18n from '../../../i18n'
import { useGame } from '../../store/game'
import { Techniques } from './Techniques'
import { techniquePool } from './techniquePool'

const esc = (s: string) => s.replace(/'/g, '&#x27;')

function render(slug: string, level: number, equippedMoves?: string[]) {
  const mon = makeMon(slug, level, { uid: 'm', ...(equippedMoves && { equippedMoves }) })
  const player = makePlayer([mon])
  Object.assign(useGame.getInitialState(), { player })
  const view = pokemonView(player, 'm', T0) as PokemonView
  return { html: renderToStaticMarkup(<Techniques view={view} locked={null} />), view, pool: techniquePool(view.pokemon, player.trainer.level) }
}

describe('Techniques panel', () => {
  for (const lng of ['es', 'en'] as const) {
    it(`keeps the equipped moves inline and moves the rest into the popup, behind a button with the count (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const { html, view, pool } = render('bulbasaur', 12)
      expect(html).not.toMatch(/\btech\.[a-zA-Z.]+|\{\{/)
      expect(html).toContain(esc(i18n.t('tech.seeAll', { known: pool.known, total: pool.total })))
      expect(html).toContain(lng === 'es' ? `Ver técnicas (${pool.known}/${pool.total})` : `See techniques (${pool.known}/${pool.total})`)
      expect(html).toContain(esc(i18n.t('tech.knowsOf', { known: pool.known, count: pool.total })))
      // Every equipped move is still on the sheet; the popup (a portal) and its missing-move reasons are not rendered until opened.
      expect(view.equipped.length).toBeGreaterThan(0)
      expect(html).not.toContain(esc(i18n.t('tech.why.tm')))
      expect(html).not.toContain(i18n.t('tech.missingTitle'))
      // The old inline list of every known move is gone.
      expect(html).not.toContain('Técnicas que conoce')
    })

    it(`offers to equip from a free slot (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const { html } = render('bulbasaur', 25, [])
      expect(html).toContain(esc(i18n.t('tech.slotEmpty')))
      expect(html).toContain(`>${i18n.t('tech.equip')}<`)
    })
  }

  it('hides the indicator for a species with nothing to equip (Ditto)', async () => {
    await i18n.changeLanguage('es')
    const { html } = render('ditto', 20)
    expect(html).not.toContain('Ver técnicas')
  })
})
