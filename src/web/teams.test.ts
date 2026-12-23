import { describe, expect, it } from 'vitest'

import type { SheetMember } from '../script/types'
import type { ReplaySummary } from './replay-choice'
import { sideLine } from './sides'
import { panelText } from './status'
import { teamLists } from './teams'

const PLAIN: ReplaySummary = {
  id: 'gen5ou-2718717830',
  label: 'Gen 5 OU: Alice vs Monai (2718717830)',
  streamBytes: 8346,
  instructions: 461,
  rows: [],
  counts: [],
  players: { near: 'Alice', far: 'Monai' },
  near: 'p1',
  lastTurn: 0,
}

const WITH_PREVIEW: ReplaySummary = {
  ...PLAIN,
  preview: {
    near: [
      { species: 'Landorus-Therian', gender: 'M', level: 100 },
      { species: 'Starmie', level: 100 },
      { species: 'Zoroark', gender: 'F', level: 50 },
    ],
    far: [
      { species: 'Keldeo-Resolute', level: 100 },
      { species: 'Politoed', gender: 'F', level: 100 },
      { species: 'Pikachu', gender: 'M', level: 5 },
    ],
  },
}

// #87: the viewer lists both teams of Team Preview under the game, the far side first, as the
// panel names the sides.
describe('the team list', () => {
  it('lists each side under its heading, the far side first, in the log order', () => {
    expect(teamLists(WITH_PREVIEW)).toEqual([
      {
        heading: 'Far side: Monai',
        members: [
          { text: 'Keldeo-Resolute' },
          { text: 'Politoed\u00a0♀' },
          { text: 'Pikachu\u00a0♂ Lv.\u00a05' },
        ],
      },
      {
        heading: 'Near side: Alice',
        members: [
          { text: 'Landorus-Therian\u00a0♂' },
          { text: 'Starmie' },
          { text: 'Zoroark\u00a0♀ Lv.\u00a050' },
        ],
      },
    ])
  })

  // #129: at 390 px "Ogerpon-Wellspring ♀" broke before the sign, which then stood alone.
  it('joins the gender sign to its species with a no-break space', () => {
    const [, near] = teamLists(WITH_PREVIEW) ?? []
    expect(near?.members[0]?.text).toBe('Landorus-Therian\u00a0♂')
    expect(near?.members.map(({ text }) => text).join('')).not.toMatch(/ [♂♀]/u)
  })

  it("heads each side with the panel's words", () => {
    const [far, near] = teamLists(WITH_PREVIEW) ?? []
    const panel = panelText(WITH_PREVIEW, undefined)
    expect([far?.heading, near?.heading]).toEqual([panel.far, panel.near])
    expect(far?.heading).toBe(sideLine('far', 'Monai'))
    expect(near?.heading).toBe(sideLine('near', 'Alice'))
  })

  it('writes a name with markup as it stands', () => {
    const odd = { ...WITH_PREVIEW, players: { near: '<b>x</b> &amp;', far: 'Monai' } }
    expect(teamLists(odd)?.[1]?.heading).toBe('Near side: <b>x</b> &amp;')
  })

  it('is absent for a replay without Team Preview', () => {
    expect(teamLists(PLAIN)).toBeUndefined()
  })
})

// #168: a side that showed an open team sheet shows each Pokémon's set under its name, in two
// smaller lines: "Item · Ability · Tera Type" and the moves. The sets here are invented.
const LANDORUS: SheetMember = {
  species: 'Landorus-Therian',
  item: 'Choice Scarf',
  ability: 'Intimidate',
  moves: ['U-turn', 'Stomping Tantrum', 'Rock Slide', 'Stone Edge'],
  nature: 'Jolly',
  teraType: 'Flying',
}

const STARMIE: SheetMember = {
  species: 'Starmie',
  ability: 'Natural Cure',
  moves: ['Hydro Pump', 'Psychic', 'Recover', 'Protect'],
  teraType: 'Water',
}

// Champions' sheets give no Tera type.
const ZOROARK: SheetMember = {
  species: 'Zoroark',
  item: 'Focus Sash',
  ability: 'Illusion',
  moves: ['Night Daze', 'Flamethrower', 'Protect', 'Nasty Plot'],
  nature: 'Timid',
}

const NEAR_SHEET = [LANDORUS, STARMIE, ZOROARK]

const WITH_SHEET: ReplaySummary = { ...WITH_PREVIEW, sheets: { near: NEAR_SHEET } }

describe('the sets of an open team sheet', () => {
  it('writes the set line and the moves under each Pokémon of the side that showed one', () => {
    const [, near] = teamLists(WITH_SHEET) ?? []
    expect(near?.members[0]).toEqual({
      text: 'Landorus-Therian\u00a0♂',
      set: [
        'Choice Scarf\u00a0· Intimidate\u00a0· Tera Flying',
        'U-turn, Stomping Tantrum, Rock Slide, Stone Edge',
      ],
    })
  })

  it('keeps each separator on the line of the part before it (tester of #168, 390 px)', () => {
    const [, near] = teamLists(WITH_SHEET) ?? []
    for (const member of near?.members ?? []) expect(member.set?.[0]).not.toMatch(/ ·/)
  })

  it('leaves out an empty field with its separator', () => {
    const [, near] = teamLists(WITH_SHEET) ?? []
    expect(near?.members[1]?.set).toEqual([
      'Natural Cure\u00a0· Tera Water',
      'Hydro Pump, Psychic, Recover, Protect',
    ])
    expect(near?.members[2]?.set).toEqual([
      'Focus Sash\u00a0· Illusion',
      'Night Daze, Flamethrower, Protect, Nasty Plot',
    ])
  })

  it('writes no empty line for a set with nothing but moves', () => {
    const bare = { species: 'Starmie', moves: ['Surf'] }
    const [, near] =
      teamLists({ ...WITH_PREVIEW, sheets: { near: [LANDORUS, bare, ZOROARK] } }) ?? []
    expect(near?.members[1]?.set).toEqual(['Surf'])
  })

  it('shows names alone on the side without a sheet', () => {
    const [far] = teamLists(WITH_SHEET) ?? []
    expect(far?.members.map((member) => Object.keys(member))).toEqual([
      ['text'],
      ['text'],
      ['text'],
    ])
  })

  // A sheet that lists another number of Pokémon than Team Preview cannot pair its sets by order.
  it('shows names alone on a side whose sheet lists another number than Team Preview', () => {
    const [, near] = teamLists({ ...WITH_PREVIEW, sheets: { near: NEAR_SHEET.slice(0, 2) } }) ?? []
    expect(near?.members.map((member) => Object.keys(member))).toEqual([
      ['text'],
      ['text'],
      ['text'],
    ])
  })

  it('writes a set with markup as it stands', () => {
    const odd = { species: 'Starmie', item: '<b>x</b>', moves: ['&amp;'] }
    const sheets = { near: [LANDORUS, odd, ZOROARK] }
    const [, near] = teamLists({ ...WITH_PREVIEW, sheets }) ?? []
    expect(near?.members[1]?.set).toEqual(['<b>x</b>', '&amp;'])
  })
})
