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

const member = (details: string, condition: string, baseAbility = 'pressure'): ServerMember => ({
  details,
  condition,
  baseAbility,
})
const zoroark = (condition: string) => member('Zoroark, L80, M', condition, 'illusion')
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
const PARTY = [GOLEM_MEMBER, ROTOM_MEMBER, zoroark('200/200')]
const LOG = [
  '|teamsize|p2|3',
  '|switch|p2a: Rotom|Rotom-Wash, L82|100/100',
  '|switch|p2a: Golem|Golem, L86, M|100/100',
  '',
].join('\n')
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

  // Scene: the game missed the last switch and keeps the Pokémon before it in front.
  it('names another foe in front than the server’s', () => {
    expect(foeMisses([ROTOM, GOLEM, UNOWN], view())).toEqual([
      'the game holds Rotom in front, the server Golem',
    ])
  })

  it('names a foe that the game holds twice', () => {
    const miss = 'the game holds Golem 2 times'
    expect(foeMisses([GOLEM, ROTOM, GOLEM], view())).toContain(miss)
  })

  it('counts the game’s slots, placeholders and all, against the team’s size', () => {
    expect(foeMisses([GOLEM, ROTOM], view())).toEqual(['the game holds 2 slots, the team has 3'])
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
    expect(foeMisses([GOLEM, { ...ROTOM, ...other }, UNOWN], view())).toEqual([miss])
  })

  it('counts a percent below full where one point is gone', () => {
    const party = [member('Golem, L86, M', '999/1000'), ROTOM_MEMBER, zoroark('200/200')]
    expect(foeMisses([{ ...GOLEM, hp: 99 }, ROTOM, UNOWN], view(LOG, party))).toEqual([])
  })

  // Scene: the Zoroark stands in front as the Golem, so the game's Golem shows the Zoroark's HP.
  it('takes the disguise’s HP from the Zoroark while it poses', () => {
    const posing = [zoroark('100/200'), ROTOM_MEMBER, GOLEM_MEMBER]
    expect(foeMisses([{ ...GOLEM, hp: 50 }, ROTOM, UNOWN], view(LOG, posing))).toEqual([])
    expect(foeMisses([GOLEM, ROTOM, UNOWN], view(LOG, posing))).toEqual([
      'Golem: HP 100 of 100, the server 50 of 100',
    ])
  })

  // Scene: the request lags a switch behind the log, and the Pokémon in its front has no Illusion.
  it('takes no disguise where the Pokémon in front of the request cannot pose', () => {
    const party = [member('Rotom-Wash, L82', '120/240'), GOLEM_MEMBER, zoroark('200/200')]
    const held = [{ ...ROTOM, hp: 50 }, { ...GOLEM, hp: 50 }, UNOWN]
    expect(foeMisses(held, view(LOG, party))).toEqual([
      'Golem: HP 50 of 100, the server 100 of 100',
    ])
  })

  // Scene: the trial's Thunderbolt knocks out the posing Zoroark. The game plays the faint as the
  // disguise's (#159), so its Golem is at 0 and its Zoroark, which never came in, is whole.
  const faint = `|teamsize|p2|3
|switch|p2a: Golem|Golem, L86, M|100/100
|-damage|p2a: Golem|0 fnt
|replace|p2a: Zoroark|Zoroark, L80, M
|faint|p2a: Zoroark
|switch|p2a: Rotom|Rotom-Wash, L82|50/100
`
  const after = [ROTOM_MEMBER, zoroark('0 fnt'), member('Golem, L86, M', '250/250')]
  const down = { ...GOLEM, hp: 0 }
  const poser = game('Zoroark', 80, { gender: 'M' })

  it('lets the faint of a disguise alone stand on the disguise', () => {
    expect(foeMisses([ROTOM, poser, down], view(faint, after))).toEqual([])
    const wrong = [{ ...ROTOM, hp: 0 }, poser, down]
    expect(foeMisses(wrong, view(faint, after))).toEqual([
      'Rotom: HP 0 of 100, the server 50 of 100',
    ])
  })

  it.each([
    ['never played', poser, GOLEM, ['Golem: HP 100 of 100, the server 0 of 100']],
    ['played on both', { ...poser, hp: 0 }, down, ['Zoroark: HP 0 of 100, the server 100 of 100']],
  ])('takes one pair for a disguise’s faint: %s', (_, zoro, golem, misses) => {
    expect(foeMisses([ROTOM, zoro, golem], view(faint, after))).toEqual(misses)
  })

  // Scene: the real Golem comes in later. Its HP is the server's from then on. The Zoroark never
  // came in, so the game still holds it whole (#159).
  it('ends the disguise’s exception once the real member is sent in', () => {
    const log = `${faint}|switch|p2a: Golem|Golem, L86, M|100/100\n`
    const party = [member('Golem, L86, M', '250/250'), ROTOM_MEMBER, zoroark('0 fnt')]
    expect(foeMisses([GOLEM, ROTOM, poser], view(log, party))).toEqual([])
    expect(foeMisses([down, ROTOM, poser], view(log, party))).toEqual([
      'Golem: HP 0 of 100, the server 100 of 100',
    ])
  })
})
