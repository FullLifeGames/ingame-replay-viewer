// The jump to a turn in a replay with its own HP numbers (#218): MAX_HP in the state, after the
// rule of Replay_OpMaxHp, Replay_OpHp and FAINT, and in the catch-up.
import { describe, expect, it } from 'vitest'

import type { BattlerPosition } from '../stream/format'
import type { Instruction, Party, Status, Stream, StreamMon } from '../stream/instructions'
import { DUGTRIO, streamOf } from '../stream/testing'
import { openAt } from './index'
import { readState } from './state'
import { compareAt, turnsIn } from './testing'

const mon = (maxHp: number): StreamMon => ({ ...DUGTRIO, maxHp })

/** Cradily's 291, Latios's 301 and Zoroark's 261 near, Zygarde's 418 and another far. */
const NEAR: Party = [mon(291), mon(301), mon(261), null, null, null]
const FAR: Party = [mon(418), mon(100), null, null, null, null]

const sendOut = (side: BattlerPosition, slot: number, hp: number): Instruction => ({
  op: 'sendOut',
  side,
  slot,
  hp,
  status: 'none',
})
const switchIn = (side: BattlerPosition, slot: number, hp: number): Instruction[] => [
  { op: 'withdraw', side },
  { op: 'switchIn', side, slot, hp, status: 'none' },
]
const maxHp = (side: BattlerPosition, slot: number, max: number, hp: number): Instruction => ({
  op: 'maxHp',
  side,
  slot,
  maxHp: max,
  hp,
})
const hp = (side: BattlerPosition, now: number): Instruction => ({ op: 'hp', side, hp: now })
const status = (side: BattlerPosition, slot: number, now: Status): Instruction => ({
  op: 'status',
  side,
  slot,
  status: now,
})
const faint = (side: BattlerPosition): Instruction => ({ op: 'faint', side })
const dynamax: Instruction = { op: 'dynamax', side: 'near' }
const dynamaxEnd: Instruction = { op: 'dynamaxEnd', side: 'near' }

/** The turns' instructions between TURN ops, the first of them turn 1's. */
const turned = (turns: readonly (readonly Instruction[])[]): Instruction[] =>
  turns.flatMap((ops, at) => [{ op: 'turn', number: at + 1 } as const, ...ops])

const END: Instruction = { op: 'end', outcome: 'tie' }

/** A single with Cradily and Zygarde out. */
const single = (...turns: Instruction[][]): Stream => ({
  ...streamOf([
    { op: 'intro' },
    sendOut('far', 0, 418),
    sendOut('near', 0, 291),
    ...turned([[], ...turns]),
    END,
  ]),
  parties: { near: NEAR, far: FAR },
})

/**
 * A double whose near side has Latios at the left and, from turn 2 on, a Zoroark disguised as it
 * at the right: both play by Latios's party slot, the Zoroark with 219.
 */
const disguised = (...turns: Instruction[][]): Stream => ({
  ...single(),
  battleType: 'double',
  instructions: [
    { op: 'intro' },
    sendOut('farRight', 1, 100),
    sendOut('far', 0, 418),
    sendOut('nearRight', 0, 291),
    sendOut('near', 1, 301),
    ...turned([
      [
        { op: 'withdraw', side: 'nearRight' },
        maxHp('nearRight', 1, 219, 219),
        { op: 'switchIn', side: 'nearRight', slot: 1, hp: 219, status: 'none' },
      ],
      ...turns,
    ]),
    END,
  ],
})

const stateAt = (stream: Stream, turn: number) =>
  readState(
    stream,
    stream.instructions.findIndex((one) => one.op === 'turn' && one.number === turn),
  )

/** The state once a jump to `turn` has played its catch-up. */
function jumpedTo(stream: Stream, turn: number) {
  const { stream: jump, opening } = openAt(stream, turn)
  return readState(jump, opening + 1)
}

/** Every turn of `stream` opens as it is in the whole replay. */
function expectEveryTurn(stream: Stream): void {
  for (const turn of turnsIn(stream)) {
    const { whole, jump, goesOn, shared } = compareAt(stream, turn)
    expect(jump, `turn ${String(turn)}`).toEqual(whole)
    expect(shared, `turn ${String(turn)}`).toEqual([])
    expect(goesOn).toBe(true)
  }
}

const catchUpTo = (stream: Stream, turn: number) => {
  const { stream: jump, opening } = openAt(stream, turn)
  return jump.instructions.slice(0, opening)
}

describe("MAX_HP in the state, by the ROM's rule", () => {
  const near = (stream: Stream, turn = 2) => {
    const { places, parties } = stateAt(stream, turn)
    return { place: places.near, slots: parties.near }
  }

  it('is the maximum of the slot and of the position it stands on', () => {
    const { place, slots } = near(single([maxHp('near', 0, 582, 400)], []), 3)
    expect(place).toMatchObject({ hp: 400, maxHp: 582 })
    expect(slots[0]).toMatchObject({ hp: 400, maxHp: 582 })
  })

  it('leaves the position alone where the slot does not stand there', () => {
    const { place, slots } = near(single([maxHp('near', 1, 582, 400)], []), 3)
    expect(place).toMatchObject({ hp: 291, maxHp: 291 })
    expect(slots[1]).toMatchObject({ hp: 400, maxHp: 582 })
  })

  it('keeps the HP at the maximum', () => {
    const { place } = near(single([maxHp('near', 0, 145, 200)], []), 3)
    expect(place).toMatchObject({ hp: 145, maxHp: 145 })
  })

  it('leaves 0 HP at a position whose Pokémon fainted', () => {
    const fallen = single([hp('near', 0), faint('near'), maxHp('near', 0, 291, 145)], [])
    const { place, slots } = near(fallen, 3)
    expect(place).toMatchObject({ left: 'faint', hp: 0 })
    expect(slots[0]).toMatchObject({ hp: 145, maxHp: 291 })
  })

  it('comes to the position with the entry', () => {
    const bench = single([maxHp('near', 1, 582, 582), ...switchIn('near', 1, 400)], [])
    expect(near(bench, 3).place).toMatchObject({ slot: 1, hp: 400, maxHp: 582 })
  })

  it("writes an HP's two numbers back to a shared slot", () => {
    const { places, parties } = stateAt(disguised([hp('near', 290)], []), 3)
    expect(places.nearRight).toMatchObject({ hp: 219, maxHp: 219 })
    expect(parties.near[1]).toMatchObject({ hp: 290, maxHp: 301 })
  })

  it("gives a shared slot the partner's maximum at a faint", () => {
    const { parties } = stateAt(disguised([hp('nearRight', 0), faint('nearRight')], []), 3)
    expect(parties.near[1]).toMatchObject({ hp: 301, maxHp: 301 })
  })

  // IsBattlerAlive: a partner with 0 HP gives the slot nothing.
  it('leaves a shared slot alone where the partner has 0 HP', () => {
    const both = disguised([hp('nearRight', 0), hp('near', 0), faint('near')], [])
    expect(stateAt(both, 3).parties.near[1]).toMatchObject({ hp: 0, maxHp: 301 })
  })
})

describe('a jump under MAX_HP', () => {
  it('opens into a running Dynamax with 400 of 582', () => {
    const stream = single([maxHp('near', 0, 582, 400), dynamax], [])
    expectEveryTurn(stream)
    expect(jumpedTo(stream, 3).places.near).toMatchObject({ hp: 400, maxHp: 582 })
  })

  it('opens after the end of a Dynamax with the old maximum', () => {
    const stream = single(
      [maxHp('near', 0, 582, 400), dynamax],
      [maxHp('near', 0, 291, 200), dynamaxEnd],
      [],
    )
    expectEveryTurn(stream)
    expect(jumpedTo(stream, 4).places.near).toMatchObject({ hp: 200, maxHp: 291 })
    expect(catchUpTo(stream, 4).map(({ op }) => op)).not.toContain('maxHp')
  })

  it('brings back a benched Zygarde-Complete with its maximum', () => {
    const complete: Instruction = {
      op: 'formChange',
      side: 'far',
      species: 1051,
      look: 'change',
      lasting: true,
    }
    const stream = single(
      [maxHp('far', 0, 700, 650), complete, hp('far', 600), ...switchIn('far', 1, 100)],
      [...switchIn('far', 0, 600)],
      [],
    )
    expectEveryTurn(stream)
    expect(catchUpTo(stream, 3)).toContainEqual(maxHp('far', 0, 700, 600))
    expect(jumpedTo(stream, 4).places.far).toMatchObject({ hp: 600, maxHp: 700 })
  })

  it('knocks out a Pokémon under Dynamax with the maximum from before', () => {
    const stream = single(
      [maxHp('near', 0, 582, 400), dynamax],
      [hp('near', 0), maxHp('near', 0, 291, 0), dynamaxEnd, faint('near')],
      [],
    )
    expectEveryTurn(stream)
    expect(jumpedTo(stream, 4).parties.near[0]).toMatchObject({ hp: 0, maxHp: 291 })
  })

  it('knocks out a Pokémon whose maximum is not the table’s', () => {
    const stream = single([maxHp('near', 0, 350, 100), hp('near', 0), faint('near')], [])
    expectEveryTurn(stream)
    expect(jumpedTo(stream, 3).parties.near[0]).toMatchObject({ hp: 0, maxHp: 350 })
  })

  it('brings back a revived Pokémon whose slot got its MAX_HP on the bench', () => {
    const stream = single(
      [hp('near', 0), faint('near'), ...switchIn('near', 1, 301).slice(1)],
      [maxHp('near', 0, 582, 291)],
      [...switchIn('near', 0, 291)],
      [],
    )
    expectEveryTurn(stream)
    expect(catchUpTo(stream, 4)).toContainEqual(maxHp('near', 0, 582, 291))
    expect(jumpedTo(stream, 5).places.near).toMatchObject({ hp: 291, maxHp: 582 })
  })
})

describe('a jump with two Pokémon on one party slot', () => {
  const places = (stream: Stream, turn: number) => {
    const { near, nearRight } = jumpedTo(stream, turn).places
    return [near, nearRight].map((place) => [place?.hp, place?.maxHp, place?.status])
  }

  it.each([
    ['the left one', [hp('nearRight', 100), hp('near', 290)]],
    ['the right one', [hp('near', 290), hp('nearRight', 100)]],
  ])('gives each its own maximum where %s wrote the slot last', (_, hps) => {
    const stream = disguised(hps, [])
    expectEveryTurn(stream)
    expect(places(stream, 3)).toEqual([
      [290, 301, 'none'],
      [100, 219, 'none'],
    ])
  })

  it.each([
    ['the right one', 'nearRight', 'near'],
    ['the left one', 'near', 'nearRight'],
  ] as const)("keeps the slot's status of %s beside the other's maximum", (_, burnt, hit) => {
    const stream = disguised([status(burnt, 1, 'brn'), hp(hit, 100)], [])
    expectEveryTurn(stream)
    expect(jumpedTo(stream, 3).parties.near[1]?.status).toBe('brn')
  })

  it('keeps the maximum of the one that stays where the other was withdrawn', () => {
    const stream = disguised([...switchIn('nearRight', 0, 291)], [])
    expectEveryTurn(stream)
    expect(places(stream, 3)[0]).toEqual([301, 301, 'none'])
    expect(jumpedTo(stream, 3).parties.near[1]?.maxHp).toBe(219)
  })

  it('keeps the maximum of the one that stays where the disguise ended', () => {
    const stream = disguised([{ op: 'illusionOff', side: 'nearRight', slot: 2 }], [])
    expectEveryTurn(stream)
    expect(places(stream, 3)).toEqual([
      [301, 301, 'none'],
      [219, 261, 'none'],
    ])
    expect(jumpedTo(stream, 3).parties.near[1]?.maxHp).toBe(219)
  })

  it('gives the stayer the slot where the other fainted', () => {
    const stream = disguised([hp('nearRight', 0), faint('nearRight')], [])
    expectEveryTurn(stream)
    expect(jumpedTo(stream, 3).parties.near[1]).toMatchObject({ maxHp: 301 })
  })
})
