// The order of the catch-up's ops, which the ROM needs and no comparison of states can see (#217):
// `npm run wasm:jump` plays them in the module.
import { describe, expect, it } from 'vitest'

import { END, faint, intro, sendOut, switchIn } from '../stream/order-builders'
import type { Instruction } from '../stream/instructions'
import { encodeStream } from '../stream/encode'
import { DOUBLE_LEADS, doubleOf, LEADS, streamOf } from '../stream/testing'
import { moveOf } from '../tables/lookup'
import { openAt, streamFromTurn, turnsOf } from './index'

const TURN: Instruction = { op: 'turn', number: 1 }

type Ops = readonly Instruction[]

/** The wait for the last cry, which every catch-up has before its last line. */
const WAIT: Ops = Array.from({ length: 2 }, () => ({ op: 'pause', wait: 'long', lead: 0 }))

const withoutWait = (ops: Ops): Ops => ops.filter(({ op }) => op !== 'pause')

/**
 * The catch-up to turn 1 after a single's leads and `before`, with `after` still to play, and
 * without its wait.
 */
function catchUpOf(before: Ops, after: Ops = []): Ops {
  const { stream, opening } = openAt(streamOf([...LEADS, ...before, TURN, ...after, END]), 1)
  return withoutWait(stream.instructions.slice(0, opening))
}

function catchUpInDouble(before: Ops): Ops {
  const { stream, opening } = openAt(doubleOf([...DOUBLE_LEADS, ...before, TURN, END]), 1)
  return withoutWait(stream.instructions.slice(0, opening))
}

const still = (user: 'near' | 'far', target: 'near' | 'far', name: string): Instruction => ({
  op: 'move',
  user,
  target,
  move: moveOf(name).number,
  animTurn: 0,
})
const leads = [intro, sendOut('far'), sendOut('near')]
const withdraw: Instruction = { op: 'withdraw', side: 'near' }
const mega: Instruction = { op: 'megaEvolve', side: 'near', species: 906 }
const tera: Instruction = { op: 'tera', side: 'near', teraType: 11 }
const substitute: Instruction = {
  op: 'volatile',
  side: 'near',
  volatile: 'substitute',
  on: true,
}
const form = (species: number, look: 'change' | 'disguise' | 'none' | 'primal', lasting = false) =>
  ({ op: 'formChange', side: 'near', species, look, lasting }) as const
const enters = (slot: number, hp = 100): Instruction => ({
  op: 'switchIn',
  side: 'near',
  slot,
  hp,
  status: 'none',
})

describe('the entries of a catch-up', () => {
  it('are the leads alone where nothing has happened', () => {
    expect(catchUpOf([])).toEqual(leads)
  })

  it("bring every position's Pokémon out before the first faint", () => {
    const ops = catchUpInDouble([
      { op: 'hp', side: 'far', hp: 5 },
      faint('far'),
      { op: 'withdraw', side: 'nearRight' },
      faint('near'),
    ])
    expect(ops).toEqual([
      intro,
      ...[sendOut('farRight', 1), sendOut('far'), sendOut('nearRight', 1), sendOut('near')],
      ...[faint('far'), faint('near'), { op: 'withdraw', side: 'nearRight' }],
    ])
  })

  it('leave out a benched Mega that never enters again, and play one that does', () => {
    const before = [{ op: 'hp', side: 'near', hp: 40 } as const, mega, withdraw, switchIn('near')]
    expect(catchUpOf(before)).toEqual([intro, sendOut('far'), sendOut('near', 1)])
    expect(catchUpOf(before, [withdraw, enters(0)])).toEqual([
      intro,
      sendOut('far'),
      { ...sendOut('near'), hp: 40 },
      ...[mega, withdraw, enters(1)],
    ])
  })

  // Scene: the player's own Zoroark came in as the member of slot 2, in a live battle (#260).
  it('dress a Zoroark that stands in its disguise, and no Pokémon after it', () => {
    const disguise: Instruction = { op: 'disguise', side: 'near', slot: 2 }
    const before = [withdraw, disguise, enters(1)]
    expect(catchUpOf(before)).toEqual([intro, sendOut('far'), disguise, sendOut('near', 1)])
    expect(catchUpOf([...before, withdraw, enters(0)])).toEqual(leads)
  })

  it("spread a side's benched marks over both its positions", () => {
    const right = { ...tera, side: 'nearRight' } as const
    const back = (side: 'near' | 'nearRight', slot: number): Ops => [
      { op: 'withdraw', side },
      { op: 'switchIn', side, slot, hp: 100, status: 'none' },
    ]
    const party = Array.from({ length: 6 }, () => streamOf([]).parties.near[0] ?? null)
    const double = doubleOf([
      ...[...DOUBLE_LEADS, tera, right, ...back('near', 2), ...back('nearRight', 3), TURN],
      ...[...back('near', 0), ...back('nearRight', 1), END],
    ])
    const { stream, opening } = openAt({ ...double, parties: { near: party, far: party } }, 1)
    expect(withoutWait(stream.instructions.slice(0, opening))).toEqual([
      ...[intro, sendOut('farRight', 1), sendOut('far'), sendOut('nearRight'), sendOut('near', 1)],
      ...[right, ...back('nearRight', 3), tera, ...back('near', 2)],
    ])
  })
})

describe('the state of a party slot', () => {
  it('has its item before the entries and its status on the bench after them', () => {
    const item: Instruction = { op: 'item', side: 'near', slot: 0, item: 5 }
    const status: Instruction = { op: 'status', side: 'near', slot: 1, status: 'slp' }
    expect(catchUpOf([item, status])).toEqual([
      ...[intro, item, sendOut('far'), sendOut('near')],
      status,
    ])
  })

  it('has the look of a Primal Reversion, which loads its mark, and the quick look else', () => {
    expect(catchUpOf([form(1051, 'primal', true)]).slice(3)).toEqual([form(1051, 'primal', true)])
    expect(catchUpOf([form(1051, 'change', true)]).slice(3)).toEqual([form(1051, 'disguise', true)])
    expect(catchUpOf([form(1051, 'change')]).slice(3)).toEqual([form(1051, 'disguise')])
  })

  // Rule of the ROM: an entry shows the HP of the party slot, which the second entry has written.
  it("states each Pokémon's own HP where a disguise shares the slot of its model", () => {
    const ops = catchUpInDouble([
      { op: 'hp', side: 'nearRight', hp: 30 },
      { op: 'withdraw', side: 'near' },
      { op: 'switchIn', side: 'near', slot: 1, hp: 80, status: 'par' },
    ])
    expect(ops.slice(5)).toEqual([
      { op: 'status', side: 'nearRight', slot: 1, status: 'none' },
      { op: 'hp', side: 'nearRight', hp: 30 },
      { op: 'status', side: 'near', slot: 1, status: 'par' },
      { op: 'hp', side: 'near', hp: 80 },
    ])
  })
})

describe('the looks of a Pokémon on the field', () => {
  it('play the Tera before the doll that was there first, and Fly last', () => {
    const doll = still('near', 'near', 'Substitute')
    const fly = still('near', 'far', 'Fly')
    expect(catchUpOf([doll, substitute, fly, tera]).slice(3)).toEqual([tera, doll, substitute, fly])
  })

  it('copy a target that stands there', () => {
    const transform = still('near', 'far', 'Transform')
    expect(catchUpOf([transform]).slice(3)).toEqual([transform])
  })

  it('copy the user itself in the copied species once the target has left', () => {
    const left: Ops = [{ op: 'withdraw', side: 'far' }, switchIn('far')]
    expect(catchUpOf([still('near', 'far', 'Transform'), ...left]).slice(3)).toEqual([
      form(227, 'none'),
      still('near', 'near', 'Transform'),
      form(51, 'none'),
    ])
  })

  it('have the sum of the stages with no arrows, and the ability with no pop-up', () => {
    const attack = (stages: number, arrows: 'one' | 'none') =>
      ({ op: 'stat', side: 'near', stat: 'atk', stages, arrows }) as const
    const traced = (show: boolean) => ({ op: 'ability', side: 'near', ability: 22, show }) as const
    const speed = { ...attack(1, 'one'), stat: 'spe' } as const
    const before = [attack(2, 'one'), attack(-1, 'one'), speed, { ...speed, stages: -1 }]
    expect(catchUpOf([...before, traced(true), traced(false)]).slice(3)).toEqual([
      traced(false),
      attack(1, 'none'),
    ])
  })
})

describe('the end of a catch-up', () => {
  it('waits for the last cry, then prints the last line', () => {
    const line: Instruction = { op: 'print', text: 'Go!' }
    const { stream, opening } = openAt(streamOf([...LEADS, line, TURN, END]), 1)
    const end: Ops = [...WAIT, { op: 'printWait', wait: 'none' }, line]
    expect(stream.instructions.slice(0, opening)).toEqual([...leads, ...end])
  })
})

describe('the field of a catch-up', () => {
  it.each(['heavyRain', 'harshSun', 'strongWinds'] as const)(
    'has the primal weather %s as the replay set it (#227)',
    (primal) => {
      const weather: Instruction = { op: 'weather', weather: primal }
      expect(catchUpOf([weather])).toEqual([intro, weather, sendOut('far'), sendOut('near')])
    },
  )

  it('has the weather, the terrain with its background, and the last line with no wait', () => {
    const weather: Instruction = { op: 'weather', weather: 'rain' }
    const terrain: Instruction = { op: 'terrain', terrain: 'grassy' }
    const line: Instruction = { op: 'print', text: 'Go!' }
    expect(catchUpOf([weather, terrain, line])).toEqual([
      ...[intro, weather, sendOut('far'), sendOut('near'), terrain],
      { op: 'anim', side: 'near', anim: 'restoreBg' },
      { op: 'printWait', wait: 'none' },
      line,
    ])
  })
})

describe('a turn the stream lacks', () => {
  const bytes = encodeStream(streamOf([...LEADS, TURN, { ...TURN, number: 2 }, END]))

  it('is refused with the last turn', () => {
    expect(turnsOf(bytes)).toBe(2)
    for (const turn of [0, 3, -1, 1.5, Number.NaN]) {
      expect(() => streamFromTurn(bytes, turn)).toThrow(
        `the stream has no turn ${String(turn)}; its last turn is 2`,
      )
    }
  })

  it('is any turn of a battle that ends before its first', () => {
    const none = encodeStream(streamOf([...LEADS, END]))
    expect(turnsOf(none)).toBe(0)
    expect(() => streamFromTurn(none, 1)).toThrow('its last turn is 0')
  })
})
