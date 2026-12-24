// The state of a battle at one place in the stream (#217): one scene per piece the ROM keeps, with
// what clears it. The C behind each stands in `effects.ts`.
import { describe, expect, it } from 'vitest'

import type { BattlerPosition } from '../stream/format'
import type { Instruction } from '../stream/instructions'
import { DOUBLE_LEADS, doubleOf, streamWithLeads } from '../stream/testing'
import { moveOf } from '../tables/lookup'
import type { BattleState } from './battle-state'
import { readState } from './state'

/** The state after both leads, Dugtrio near and Skarmory far, and `instructions`. */
function after(...instructions: Instruction[]): BattleState {
  const stream = streamWithLeads(instructions)
  return readState(stream, stream.instructions.length)
}

/** The state of a double after its four leads and `instructions`. */
function afterInDouble(...instructions: Instruction[]): BattleState {
  const stream = doubleOf([...DOUBLE_LEADS, ...instructions])
  return readState(stream, stream.instructions.length)
}

const DUGTRIO = 51
const MAGNETON = 82
const SKARMORY = 227

const move = (
  name: string,
  user: BattlerPosition = 'near',
  target: BattlerPosition = 'far',
  animTurn = 0,
): Instruction => ({ op: 'move', user, target, move: moveOf(name).number, animTurn })
const switchTo = (side: BattlerPosition, slot: number, hp = 100): Instruction[] => [
  { op: 'withdraw', side },
  { op: 'switchIn', side, slot, hp, status: 'none' },
]
const form = (
  species: number,
  look: 'change' | 'none' | 'primal',
  lasting = false,
): Instruction => ({ op: 'formChange', side: 'near', species, look, lasting })
const substitute = (on: boolean, side: BattlerPosition = 'near'): Instruction => ({
  op: 'volatile',
  side,
  volatile: 'substitute',
  on,
})
const attack = (stages: number): Instruction => ({
  op: 'stat',
  side: 'near',
  stat: 'atk',
  stages,
  arrows: 'one',
})

describe('who stands where', () => {
  it('is the slot, the HP and the status of the entry', () => {
    const { places } = after(
      { op: 'withdraw', side: 'near' },
      {
        op: 'switchIn',
        side: 'near',
        slot: 1,
        hp: 40,
        status: 'brn',
      },
    )
    expect(places.near).toMatchObject({ slot: 1, hp: 40, status: 'brn', species: MAGNETON })
    expect(places.near?.left).toBeUndefined()
    expect(places.far).toMatchObject({ slot: 0, species: SKARMORY })
  })

  it("cuts an entry's HP at the maximum, as Replay_PutMonOnField does", () => {
    expect(after(...switchTo('near', 1, 300)).places.near?.hp).toBe(100)
  })

  it('tells an empty place by the way its Pokémon left', () => {
    expect(after({ op: 'withdraw', side: 'near' }).places.near?.left).toBe('withdraw')
    const fainted = after({ op: 'faint', side: 'far' })
    expect(fainted.places.far?.left).toBe('faint')
    expect(fainted.parties.far[0]?.hp).toBe(0)
  })
})

describe('the HP, the status and the item', () => {
  it('stay with the party slot of a Pokémon that leaves', () => {
    const { parties } = after({ op: 'hp', side: 'near', hp: 30 }, ...switchTo('near', 1))
    expect(parties.near[0]?.hp).toBe(30)
  })

  it('change at the position too while the Pokémon is out, and on the bench alone else', () => {
    const own = after({ op: 'status', side: 'near', slot: 0, status: 'par' })
    expect([own.parties.near[0]?.status, own.places.near?.status]).toEqual(['par', 'par'])
    const bench = after({ op: 'status', side: 'near', slot: 1, status: 'par' })
    expect([bench.parties.near[1]?.status, bench.places.near?.status]).toEqual(['par', 'none'])
  })

  it('keep an item by its slot until it goes', () => {
    const berry: Instruction = { op: 'item', side: 'far', slot: 2, item: 5 }
    expect(after(berry).parties.far[2]?.item).toBe(5)
    expect(after(berry, { ...berry, item: 0 }).parties.far[2]?.item).toBe(0)
  })

  // A disguised Zoroark beside the Pokémon it copies: the two share a party slot (#160).
  it("give a shared slot the HP of the Pokémon that stays after the other's faint", () => {
    const { parties } = afterInDouble(
      ...switchTo('nearRight', 0, 60),
      { op: 'hp', side: 'near', hp: 25 },
      { op: 'faint', side: 'nearRight' },
    )
    expect(parties.near[0]?.hp).toBe(25)
  })
})

describe('the stat stages', () => {
  it('add up and stop at six', () => {
    expect(after(attack(2), attack(1)).places.near?.stages).toEqual({ atk: 3 })
    expect(after(attack(6), attack(2), attack(-1)).places.near?.stages).toEqual({ atk: 5 })
  })

  it('go with a switch', () => {
    expect(after(attack(2), ...switchTo('near', 1)).places.near?.stages).toEqual({})
  })

  it("stay through the switch of a Baton Pass's user, and of no other", () => {
    const passed = after(attack(2), move('Baton Pass'), ...switchTo('near', 1))
    expect(passed.places.near?.stages).toEqual({ atk: 2 })
    const other = after(attack(2), move('Baton Pass', 'far', 'near'), ...switchTo('near', 1))
    expect(other.places.near?.stages).toEqual({})
  })

  it('go with a switch in the turn after a Baton Pass, and with the second one after it', () => {
    const later = after(
      attack(2),
      move('Baton Pass'),
      { op: 'turn', number: 2 },
      ...switchTo('near', 1),
    )
    expect(later.places.near?.stages).toEqual({})
    const twice = after(
      attack(2),
      move('Baton Pass'),
      ...switchTo('near', 1),
      ...switchTo('near', 0),
    )
    expect(twice.places.near?.stages).toEqual({})
  })
})

describe('the substitute', () => {
  it('is the volatile and the doll, and goes with both', () => {
    const up = [move('Substitute', 'near', 'near'), substitute(true)]
    expect(after(...up).places.near).toMatchObject({ substitute: true, doll: true })
    expect(after(...up, substitute(false)).places.near).toMatchObject({
      substitute: false,
      doll: false,
    })
    expect(after(...up, ...switchTo('near', 1)).places.near).toMatchObject({
      substitute: false,
      doll: false,
    })
  })

  it('keeps its doll through a Baton Pass', () => {
    const passed = after(
      move('Substitute', 'near', 'near'),
      substitute(true),
      move('Baton Pass', 'near', 'near'),
      ...switchTo('near', 1),
    )
    expect(passed.places.near).toMatchObject({ slot: 1, substitute: true, doll: true })
  })

  it("passes to Shed Tail's newcomer, without the stages", () => {
    const raised = { op: 'stat', side: 'near', stat: 'atk', stages: 2, arrows: 'none' } as const
    const up = [raised, move('Shed Tail', 'near', 'near'), substitute(true)]
    expect(after(...up).places.near).toMatchObject({ substitute: true, doll: true })
    const next = after(...up, ...switchTo('near', 1)).places.near
    expect(next).toMatchObject({ slot: 1, substitute: true, doll: true })
    expect(next?.stages).toEqual({})
  })

  it('has no doll without its MOVE', () => {
    expect(after(substitute(true)).places.near).toMatchObject({ substitute: true, doll: false })
  })
})

describe('a form', () => {
  it('goes when its Pokémon leaves the field', () => {
    const changed = after(form(1051, 'change'))
    expect(changed.places.near).toMatchObject({ species: 1051, look: 'change' })
    const back = after(form(1051, 'change'), ...switchTo('near', 1), ...switchTo('near', 0))
    expect(back.places.near?.species).toBe(DUGTRIO)
    expect(back.places.near?.look).toBeUndefined()
  })

  it('stays with the slot when it lasts', () => {
    const back = after(form(1051, 'primal', true), ...switchTo('near', 1), ...switchTo('near', 0))
    expect(back.places.near?.species).toBe(1051)
    expect(back.parties.near[0]?.lasting).toEqual({ species: 1051, look: 'primal' })
  })

  it('of a Mega stays with the slot, with its mark', () => {
    const mega: Instruction = { op: 'megaEvolve', side: 'near', species: 906 }
    const back = after(mega, ...switchTo('near', 1), ...switchTo('near', 0))
    expect(back.places.near?.species).toBe(906)
    expect(back.parties.near[0]).toMatchObject({ species: 906, gimmick: 'mega' })
  })
})

describe('a gimmick', () => {
  it('is the Tera type of a slot, on the bench too', () => {
    const { parties } = after({ op: 'tera', side: 'near', teraType: 11 }, ...switchTo('near', 1))
    expect(parties.near[0]).toMatchObject({ gimmick: 'tera', teraType: 11 })
  })

  it('is a Dynamax until it ends', () => {
    const start: Instruction = { op: 'dynamax', side: 'far' }
    expect(after(start).parties.far[0]?.gimmick).toBe('dynamax')
    expect(after(start, { op: 'dynamaxEnd', side: 'far' }).parties.far[0]?.gimmick).toBeUndefined()
  })
})

describe('a copy', () => {
  const transform = move('Transform')

  it("is the species the target's party slot has at the MOVE", () => {
    const { places } = after(transform, ...switchTo('far', 1))
    expect(places.near).toMatchObject({
      species: DUGTRIO,
      copy: { species: SKARMORY, side: 'far', slot: 0 },
    })
  })

  it('goes with a switch and with a form change that draws', () => {
    expect(after(transform, ...switchTo('near', 1)).places.near?.copy).toBeUndefined()
    expect(after(transform, form(1051, 'change')).places.near?.copy).toBeUndefined()
    expect(after(transform, form(1051, 'none')).places.near?.copy).toBeDefined()
  })
})

describe('a Pokémon that a charge hides', () => {
  const fly = move('Fly')
  const hiding = { user: 'near', target: 'far', move: moveOf('Fly').number }

  it('stays hidden until the hit, the show or its switch', () => {
    expect(after(fly).places.near?.hidden).toEqual(hiding)
    expect(after(fly, move('Tackle', 'far', 'near')).places.near?.hidden).toEqual(hiding)
    expect(after(fly, move('Fly', 'near', 'far', 1)).places.near?.hidden).toBeUndefined()
    expect(after(fly, { op: 'showMon', side: 'near' }).places.near?.hidden).toBeUndefined()
    expect(after(fly, ...switchTo('near', 1)).places.near?.hidden).toBeUndefined()
  })

  it('takes its target along with Sky Drop alone', () => {
    expect(after(fly).places.far?.hidden).toBeUndefined()
    const lifted = after(move('Sky Drop'))
    expect(lifted.places.far?.hidden).toEqual(lifted.places.near?.hidden)
    expect(lifted.places.far?.hidden).toBeDefined()
    const dropped = after(move('Sky Drop'), move('Sky Drop', 'near', 'far', 1))
    expect(dropped.places.far?.hidden).toBeUndefined()
  })

  it('is none of a charge that leaves its user in sight', () => {
    expect(after(move('Solar Beam')).places.near?.hidden).toBeUndefined()
  })
})

describe('the end of a disguise', () => {
  it("puts the real Pokémon there with the disguise's HP, status, stages and substitute", () => {
    const { places, parties } = after(
      { op: 'hp', side: 'near', hp: 35 },
      { op: 'status', side: 'near', slot: 0, status: 'psn' },
      { op: 'ability', side: 'near', ability: 5, show: false },
      attack(1),
      move('Substitute', 'near', 'near'),
      substitute(true),
      { op: 'illusionOff', side: 'near', slot: 1 },
    )
    expect(places.near).toEqual({
      slot: 1,
      hp: 35,
      maxHp: 100,
      status: 'psn',
      species: MAGNETON,
      stages: { atk: 1 },
      popUp: false,
      substitute: true,
      doll: true,
    })
    expect(parties.near[1]).toMatchObject({ hp: 35, status: 'psn' })
  })
})

describe('the ability', () => {
  it('stays after its pop-up has gone, and goes with a switch', () => {
    const shown: Instruction = { op: 'ability', side: 'near', ability: 22, show: true }
    expect(after(shown).places.near).toMatchObject({ ability: 22, popUp: true })
    const hidden = after(shown, { ...shown, show: false })
    expect(hidden.places.near).toMatchObject({ ability: 22, popUp: false })
    expect(after(shown, ...switchTo('near', 1)).places.near?.ability).toBeUndefined()
  })
})

describe('the field and the text box', () => {
  it('hold the weather and the terrain until the stream ends them', () => {
    const set: Instruction[] = [
      { op: 'weather', weather: 'sun' },
      { op: 'terrain', terrain: 'misty' },
    ]
    expect(after(...set)).toMatchObject({ weather: 'sun', terrain: 'misty' })
    const ended = after(
      ...set,
      { op: 'weather', weather: 'none' },
      { op: 'terrain', terrain: 'none' },
    )
    expect(ended).toMatchObject({ weather: 'none', terrain: 'none' })
  })

  it('hold the last line until a flush or the pop-up of an item that flushes first', () => {
    const line: Instruction = { op: 'print', text: 'Go!' }
    expect(after(line).text).toBe('Go!')
    expect(after(line, { op: 'flushTextBox' }).text).toBe('')
    expect(after(line, { op: 'itemPopUp', side: 'near', item: 5, flush: true }).text).toBe('')
    // The Gem's opens over the line, which stands on (BattleScript_ItemPopUp_AttackerNoFlush).
    expect(after(line, { op: 'itemPopUp', side: 'near', item: 5, flush: false }).text).toBe('Go!')
  })
})

describe('the place in the stream', () => {
  it('counts the instructions before it alone', () => {
    const stream = streamWithLeads([
      { op: 'hp', side: 'near', hp: 30 },
      { op: 'faint', side: 'near' },
    ])
    expect(readState(stream, 4).places.near).toMatchObject({ hp: 30 })
    expect(readState(stream, 3).places.near?.hp).toBe(100)
    expect(readState(stream, 0).places).toEqual({})
  })
})
