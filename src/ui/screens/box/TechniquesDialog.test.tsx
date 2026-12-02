/** The techniques popup of the Pokémon sheet: indicator, groups, reasons, grid breakpoints (server-side render, ES and EN, no raw keys). */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { pokemonView, type PokemonView } from '../../../engine'
import { makeMon, makePlayer, T0 } from '../../../engine/test-helpers'
import i18n from '../../../i18n'
import { moveName } from '../../lib/names'
import { TechniquesBody, type TechniquesBodyProps } from './TechniquesDialog'
import { techniquePool } from './techniquePool'

const RAW_KEY = /\btech\.[a-zA-Z.]+|\{\{/
const esc = (s: string) => s.replace(/'/g, '&#x27;')

function setup(slug = 'bulbasaur', level = 12) {
  const mon = makeMon(slug, level, { uid: 'm' })
  const player = makePlayer([mon])
  const view = pokemonView(player, 'm', T0) as PokemonView
  const pool = techniquePool(view.pokemon, 1)
  const props: TechniquesBodyProps = {
    view,
    pool,
    locked: null,
    busy: false,
    free: view.slots - view.pokemon.equippedMoves.length,
    pending: null,
    onEquip: () => {},
    onUnequip: () => {},
    onReplace: () => {},
    onCancelPending: () => {},
  }
  return { props, view, pool }
}

describe('TechniquesBody', () => {
  for (const lng of ['es', 'en'] as const) {
    it(`says how many of the possible techniques it knows, and groups them (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const { props, pool } = setup()
      const html = renderToStaticMarkup(<TechniquesBody {...props} />)
      expect(html).not.toMatch(RAW_KEY)
      expect(html).toContain(esc(i18n.t('tech.knowsOf', { known: pool.known, count: pool.total })))
      expect(html).toContain(lng === 'es' ? `Conoce ${pool.known} de ${pool.total} técnicas posibles` : `Knows ${pool.known} of ${pool.total} possible techniques`)
      expect(html).toContain(i18n.t('tech.equippedTitle'))
      expect(html).toContain(i18n.t('tech.alsoKnownTitle'))
      expect(html).toContain(i18n.t('tech.missingTitle'))
      // One card per possible technique.
      expect(html.match(/<li class="flex min-w-0 flex-col gap-3 p-3/g)?.length).toBe(pool.total)
      // The meter is a real meter with the counts.
      expect(html).toContain(`aria-valuenow="${pool.known}"`)
    })

    it(`explains why each missing technique is missing (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const { props, pool } = setup('bulbasaur', 5)
      const html = renderToStaticMarkup(<TechniquesBody {...props} />)
      expect(html).not.toMatch(RAW_KEY)
      const level = pool.moves.find((m) => m.why?.kind === 'level')!.why as { level: number }
      expect(html).toContain(esc(i18n.t('tech.why.level', { level: level.level })))
      expect(html).toContain(esc(lng === 'es' ? `Se aprende al nv. ${level.level}` : `Learned at Lv. ${level.level}`))
      expect(html).toContain(esc(i18n.t('tech.why.tm')))
      expect(html).toContain(esc(i18n.t('tech.why.notRolled')))
      // TMs are locked for a new trainer: the card says from which level.
      expect(html).toContain(esc(i18n.t('tech.why.tmFrom', { level: pool.tmFrom })))
    })

    it(`equipped cards show their slot; the others offer Equip or Swap; replace mode asks for the slot (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const { props, pool } = setup('bulbasaur', 12)
      let html = renderToStaticMarkup(<TechniquesBody {...props} />)
      expect(html).toContain(esc(i18n.t('detail.slot', { n: 1 })))
      expect(html).toContain(i18n.t('tech.unequip'))
      expect(html).toContain(i18n.t(props.free > 0 ? 'tech.equip' : 'tech.swap'))
      expect(html).not.toContain(esc(i18n.t('tech.replaceHere')))
      const target = pool.moves.find((m) => m.state === 'known')!.info.slug
      html = renderToStaticMarkup(<TechniquesBody {...props} pending={target} free={0} />)
      expect(html).toContain(esc(i18n.t('tech.replaceHere')))
      expect(html).toContain(esc(i18n.t('tech.pickSlot', { move: moveName(target, lng) })))
      expect(html).not.toContain(i18n.t('tech.unequip'))
    })

    it(`the grid is 1 column, 2 from tablet width and 4 on wide screens, by the dialog's own width (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const html = renderToStaticMarkup(<TechniquesBody {...setup().props} />)
      expect(html).toContain('grid grid-cols-1 gap-3 @xl:grid-cols-2 @5xl:grid-cols-4')
      expect(html).toContain('@container')
    })

    it(`a locked Pokémon (in a session) shows why and disables the actions (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const { props } = setup()
      const html = renderToStaticMarkup(<TechniquesBody {...props} locked="In a session" />)
      expect(html).toContain('In a session')
      expect(html).toMatch(/<button[^>]*disabled[^>]*>(?:(?!<\/button>).)*(?:Quitar|Remove|Equipar|Equip|Cambiar|Swap)/s)
    })
  }
})
