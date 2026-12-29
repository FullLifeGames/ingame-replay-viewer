import { describe, expect, it } from 'vitest'

import {
  type FoeView,
  foeMisses,
  type GameFoe,
  type ServerMember,
  viewOf,
} from './gen5-live-random-foes'

/** Invented forms: none of pokebw2's numbers. */
const FORMS = { 'Rotom-Wash': 7 }

const member = (details: string, condition: string): ServerMember => ({ details, condition })
const game = (species: string, level: number, more: Partial<GameFoe> = {}): GameFoe => ({
  species,
  form: 0,
  level,
  gender: 'N',
  hp: 100,
  maxHp: 100,
  ...more,
})
const GOLEM_MEMBER = member('Golem, L86, M', '250/250')
const ROTOM_MEMBER = member('Rotom-Wash, L82', '120/240')
const PARTY = [GOLEM_MEMBER, ROTOM_MEMBER, member('Zoroark, L80, M', '200/200')]
const LOG = '|switch|p2a: Rotom|Rotom-Wash, L82|100/100\n|switch|p2a: Golem|Golem, L86, M|100/100\n'
const UNOWN = game('Unown', 1)
const ROTOM = game('Rotom', 82, { form: 7, hp: 50 })
const GOLEM = game('Golem', 86, { gender: 'M' })
const view = (log = LOG, party = PARTY): FoeView => viewOf(party, log, FORMS)

describe('the foes at a menu of a live Random Battle against the server’s party (#269)', () => {
  it('finds nothing where each shown foe stands as the server has it', () => {
    expect(foeMisses([GOLEM, ROTOM, UNOWN], view())).toEqual([])
  })

  it('names a placeholder that stands in front', () => {
    expect(foeMisses([UNOWN, ROTOM, GOLEM], view())).toEqual(['the placeholder stands in front'])
  })

  it('names a foe that the log showed and the game lacks', () => {
    expect(foeMisses([GOLEM, UNOWN, UNOWN], view())).toEqual(['the game holds no Rotom'])
  })

  it('names a foe that has not shown yet', () => {
    expect(foeMisses([GOLEM, ROTOM, game('Zoroark', 80, { gender: 'M' })], view())).toEqual([
      'the game holds Zoroark, which has not shown',
    ])
  })

  it.each([
    [{ level: 85 }, 'Rotom: level 85, the server 82'],
    [{ form: 0 }, 'Rotom: form 0, the server 7'],
    [{ gender: 'F' as const }, 'Rotom: sex F, the server N'],
    [{ hp: 100 }, 'Rotom: HP 100 of 100, the server 50 of 100'],
    [{ maxHp: 240 }, 'Rotom: HP 50 of 240, the server 50 of 100'],
  ])('names what differs of one: %j', (other, miss) => {
    expect(foeMisses([GOLEM, { ...ROTOM, ...other }], view())).toEqual([miss])
  })

  it('counts a percent below full where one point is gone', () => {
    const party = [
      member('Golem, L86, M', '999/1000'),
      ROTOM_MEMBER,
      member('Zoroark, L80, M', '200/200'),
    ]
    expect(foeMisses([{ ...GOLEM, hp: 99 }, ROTOM], view(LOG, party))).toEqual([])
  })

  // Scene: the Zoroark stands in front as the Golem, so the game's Golem shows the Zoroark's HP.
  it('takes the disguise’s HP from the Zoroark while it poses', () => {
    const posing = [member('Zoroark, L80, M', '100/200'), ROTOM_MEMBER, GOLEM_MEMBER]
    expect(foeMisses([{ ...GOLEM, hp: 50 }, ROTOM], view(LOG, posing))).toEqual([])
    expect(foeMisses([GOLEM, ROTOM], view(LOG, posing))).toEqual([
      'Golem: HP 100 of 100, the server 50 of 100',
    ])
  })

  // Scene: the trial's Thunderbolt knocks out the posing Zoroark. The game plays the faint as the
  // disguise's (#159), so its Golem is at 0 and its Zoroark, which never came in, is whole.
  it('lets the faint of a disguise alone stand on the disguise', () => {
    const log = `${LOG}|-damage|p2a: Golem|0 fnt\n|replace|p2a: Zoroark|Zoroark, L80, M\n|faint|p2a: Zoroark\n`
    const party = [ROTOM_MEMBER, GOLEM_MEMBER, member('Zoroark, L80, M', '0 fnt')]
    const held = [ROTOM, { ...GOLEM, hp: 0 }, game('Zoroark', 80, { gender: 'M' })]
    expect(foeMisses(held, view(log, party))).toEqual([])
    const wrong = [{ ...ROTOM, hp: 0 }, ...held.slice(1)]
    expect(foeMisses(wrong, view(log, party))).toEqual(['Rotom: HP 0 of 100, the server 50 of 100'])
  })
})
