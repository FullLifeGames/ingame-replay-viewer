// The pick of a menu that the player ends with START pressed (#252): the gimmick it takes is the one
// that the menu's CHOOSE offers, in Showdown's word.
import { describe, expect, it } from 'vitest'

import { gameOf, held, requestIn } from '../../gen3/live-gimmick-testing'
import { NO_GIMMICK } from '../../gen3/stream/choose'
import type { LiveMirror } from '../wasm/live-channel'
import { type Menu, stepAfter } from './emerald-menus'

const SNORLAX = held('Snorlax', 'Normalium Z', ['Body Slam', 'Splash'])
const CHARIZARD = held('Charizard', 'Charizardite X', ['Dragon Claw', 'Splash'])

/** What a single's menu with `gimmick` on offer answers after START and A at its first move. */
function answered(
  gimmick: Menu['choose']['gimmick'],
  [mon, format]: [typeof SNORLAX, string],
  on = true,
) {
  const request = requestIn(gameOf([mon, CHARIZARD], format))
  const choose = { ...NO_GIMMICK, gimmick, position: 'near', order: [0, 1, 2, 3, 4, 5] }
  const menu = { choose, round: { request, log: '', picks: [] }, spent: false } as unknown as Menu
  const mirror = { end: 'move', slot: 0, gimmick: on, target: 0 } as LiveMirror
  const team = { near: [{ species: mon.species }, { species: CHARIZARD.species }], brought: [0, 1] }
  const step = stepAfter(menu, mirror, team as unknown as Parameters<typeof stepAfter>[2])
  return 'choice' in step ? step.choice.split('|')[0] : step
}

describe('a pick with the gimmick on', () => {
  it.each<[Menu['choose']['gimmick'], string, [typeof SNORLAX, string]]>([
    ['mega', 'move 1 mega', [CHARIZARD, 'gen9nationaldex']],
    ['zMove', 'move 1 zmove', [SNORLAX, 'gen9nationaldex']],
    [
      'ultraBurst',
      'move 1 ultra',
      [held('Necrozma-Dusk-Mane', 'Ultranecrozium Z', ['Photon Geyser']), 'gen9nationaldex'],
    ],
    ['dynamax', 'move 1 max', [held('Snorlax', '', ['Body Slam']), 'gen8customgame']],
    ['tera', 'move 1 terastallize', [held('Snorlax', '', ['Body Slam']), 'gen9customgame']],
  ])('of a CHOOSE with %s answers `%s`', (gimmick, choice, scene) => {
    expect(answered(gimmick, scene)).toBe(choice)
  })

  it('takes no gimmick without START, and none where the menu offered none', () => {
    expect(answered('mega', [CHARIZARD, 'gen9nationaldex'], false)).toBe('move 1')
    expect(answered('none', [CHARIZARD, 'gen9nationaldex'])).toBe('move 1')
  })
})
