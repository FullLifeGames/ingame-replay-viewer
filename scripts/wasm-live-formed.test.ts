// A forme of the battle in the check of a party (#259): the log gives it by `-formechange`, and no
// line takes it back, while the request names the Pokémon's own species all along.
import { describe, expect, it } from 'vitest'

import { speciesOf } from '../src/gen3/tables/lookup'
import { formeScenes } from './wasm-live-formed.ts'
import { compareParty, type Member, type MonRead, partyOf } from './wasm-live-parties.ts'
import { RandomJudge } from './wasm-live-random.ts'

const TEAM = [{ species: 'Aegislash' }, { species: 'Snorlax' }]

const member = (species: string, active: boolean, fainted = false): Member => ({
  speciesForme: species,
  level: 100,
  hp: fainted ? 0 : 300,
  maxhp: fainted ? 0 : 300,
  fainted,
  active,
})

const read = (species: string, hp = 300): MonRead => ({
  species: speciesOf(species).number,
  hp,
  maxHp: 300,
  status: 0,
  level: 100,
})

const IN = '|switch|p1a: Aegislash|Aegislash|300/300'
const BLADE = '|-formechange|p1a: Aegislash|Aegislash-Blade||[from] ability: Stance Change'
const SHIELD = '|-formechange|p1a: Aegislash|Aegislash||[from] ability: Stance Change'
const OUT = '|switch|p1a: Snorlax|Snorlax|300/300'
const FAINT = '|faint|p1a: Aegislash'

/** What differs when the game holds `held` for Aegislash, after `lines`. */
function off(lines: readonly string[], held: string, active = true, fainted = false): string[] {
  const members = [member('Aegislash', active, fainted), member('Snorlax', !active)]
  const request = { side: { pokemon: members } } as never
  const party = partyOf('near', TEAM, request, lines.join('\n'))
  const game = [read(held, fainted ? 0 : 300), read('Snorlax')]
  return [...compareParty('near', game, party).differences]
}

/** Whether the game may hold `held` for the only foe, which the request shows fainted as
 * `species`, after the lines of the player's own side in `log`, taken as the foe's. */
function fitsFoe(log: readonly string[], species: string, held: string): boolean {
  const request = { side: { pokemon: [member(species, true, true)] } } as never
  const lines = log.join('\n').replaceAll('|p1', '|p2')
  const party = partyOf('far', [{ species }], request, lines)
  return compareParty('far', [{ ...read(held, 0), maxHp: 100 }], party).differences.length === 0
}

const OTHER = ['near slot 1 (Aegislash): another species in the game']

describe('a forme of the battle in the check of a party (#259)', () => {
  it('is the one the game must hold while its Pokémon is on the field', () => {
    expect(off([IN, BLADE], 'Aegislash-Blade')).toEqual([])
    expect(off([IN, BLADE], 'Aegislash')).toEqual(OTHER)
  })

  it('is over once the Pokémon left the field', () => {
    expect(off([IN, BLADE, OUT], 'Aegislash-Blade', false)).toEqual(OTHER)
    expect(off([IN, BLADE, OUT], 'Aegislash', false)).toEqual([])
    expect(off([IN, BLADE, OUT, IN], 'Aegislash-Blade')).toEqual(OTHER)
  })

  it('is the last one the log gave', () => {
    expect(off([IN, BLADE, SHIELD], 'Aegislash')).toEqual([])
    expect(off([IN, BLADE, SHIELD], 'Aegislash-Blade')).toEqual(OTHER)
  })

  // The page turns the player's own back by the request (#271).
  it('ends with the faint of one of the player’s', () => {
    expect(off([IN, BLADE, FAINT], 'Aegislash', true, true)).toEqual([])
    expect(off([IN, BLADE, FAINT], 'Aegislash-Blade', true, true)).toEqual(OTHER)
    expect(off([IN, BLADE, FAINT, OUT], 'Aegislash', false, true)).toEqual([])
    expect(off([IN, BLADE, FAINT, OUT, IN], 'Aegislash-Blade')).toEqual(OTHER)
  })

  // Nothing turns a foe back in the game.
  it('stays with a fainted foe', () => {
    expect(fitsFoe([IN, BLADE, FAINT], 'Aegislash', 'Aegislash-Blade')).toBe(true)
    expect(fitsFoe([IN, BLADE, FAINT], 'Aegislash', 'Aegislash')).toBe(false)
  })

  it('gives way to a lasting one', () => {
    const lasting = '|detailschange|p1a: Aegislash|Aegislash, L100'
    expect(off([IN, BLADE, lasting], 'Aegislash')).toEqual([])
  })

  it('goes with its Pokémon to another place', () => {
    const lines = [IN, BLADE, '|swap|p1a: Aegislash|1|[from] move: Ally Switch']
    expect(off(lines, 'Aegislash-Blade')).toEqual([])
    expect(off([...lines, '|switch|p1a: Snorlax|Snorlax|1/1'], 'Aegislash-Blade')).toEqual([])
  })

  // Showdown takes a Terastallized forme back at the faint, with a silent `detailschange` that
  // names no position. The page follows the request for the player's own (#271), and the game keeps
  // a foe's.
  it('ends where the request takes a Terastallized one back at its faint', () => {
    const lines = [
      '|switch|p1a: Morpeko|Morpeko-Hangry, L88, F, tera:Electric|154/245',
      '|faint|p1a: Morpeko',
      '|detailschange|p1: Morpeko|Morpeko, L88, F|[silent]',
    ]
    const held = (game: string) => {
      const request = { side: { pokemon: [member('Morpeko', true, true)] } } as never
      const party = partyOf('near', [{ species: 'Morpeko' }], request, lines.join('\n'))
      return compareParty('near', [read(game, 0)], party).differences
    }
    expect(held('Morpeko')).toEqual([])
    expect(held('Morpeko-Hangry')).toEqual(['near slot 1 (Morpeko): another species in the game'])
    expect(fitsFoe(lines, 'Morpeko', 'Morpeko-Hangry')).toBe(true)
    expect(fitsFoe(lines, 'Morpeko', 'Morpeko')).toBe(false)
  })

  it('counts in a random battle too', () => {
    const members = [member('Aegislash', true)]
    const request = { side: { pokemon: members } } as never
    const judge = new RandomJudge(request)
    const party = judge.party('near', request, [IN, BLADE].join('\n'), [])
    expect(compareParty('near', [read('Aegislash-Blade')], party).differences).toEqual([])
    expect(compareParty('near', [read('Aegislash')], party).differences).toEqual(OTHER)
  })
})

describe('the scenes of a forme that a menu follows (#259)', () => {
  const entry = { op: 'switchIn', side: 'near', slot: 0, hp: 1, status: 'none' } as const
  const change = (species: number, look: 'change' | 'none' = 'change', lasting = false) =>
    ({ op: 'formChange', side: 'near', species, look, lasting }) as const
  const menu = { op: 'choose' } as never
  const out = { op: 'withdraw', side: 'near' } as const
  const faint = { op: 'faint', side: 'near' } as const

  it('counts a turn back before the recall, and a faint in the forme', () => {
    const back = [change(2), change(1, 'none'), out, menu]
    expect(formeScenes(back)).toEqual({ formeBack: 1 })
    expect(formeScenes([change(2), faint, menu])).toEqual({ formeFaint: 1 })
  })

  it('counts nothing that no menu follows', () => {
    expect(formeScenes([menu, change(2), faint])).toEqual({})
  })

  it('takes a second change out of the forme, and an entry as none', () => {
    expect(formeScenes([change(2), change(1), faint, menu])).toEqual({})
    expect(formeScenes([change(2), out, entry, faint, menu])).toEqual({})
  })

  it('leaves out a change that draws nothing and lasts, as at a Terastallization', () => {
    expect(formeScenes([change(2, 'none', true), out, menu])).toEqual({})
  })
})
