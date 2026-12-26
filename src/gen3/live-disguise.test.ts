// The player's own Zoroark in Emerald's live play (#258): it plays by its own party slot, and
// DISGUISE before its entry gives it the look and the name of the member Showdown shows. The
// battles run in @pkmn/sim; the near slots are the rows of the first request.
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { actsOf, followed, textsOf, zoroark } from './live-disguise-testing'
import { setOf } from './live-sim-testing'

const MOVES = ['Splash', 'U-turn', 'Memento', 'Substitute']
const foes = (): PokemonSet[] => [
  setOf('Mewtwo', ['Splash', 'Seismic Toss', 'Will-O-Wisp', 'Roar']),
  setOf('Snorlax', ['Splash']),
]

/** Zoroark leads; Scizor, the last of the party, is the one it copies. */
const leading = () => [
  zoroark(MOVES),
  setOf('Blissey', MOVES, 84),
  { ...setOf('Scizor', MOVES, 70), name: 'Shears' },
]

const [ZOROARK, BLISSEY, SCIZOR] = [0, 1, 2]

// Scene: Zoroark leads as Shears the Scizor, Mewtwo burns it, then hits it, which ends the disguise.
describe('a lead Zoroark that shows as the last member', () => {
  const { game, first, play } = followed({ p1: leading(), p2: foes() })
  const maxHp = game.live.p1.request?.side?.pokemon[ZOROARK]?.maxhp ?? 0

  it('enters by its own slot and HP, right behind the DISGUISE that names the copied one', () => {
    const at = first.findIndex(({ op }) => op === 'disguise')
    expect(first.slice(at, at + 2)).toEqual([
      { op: 'disguise', side: 'near', slot: SCIZOR },
      { op: 'sendOut', side: 'near', slot: ZOROARK, hp: maxHp, status: 'none' },
    ])
    expect(textsOf(first).at(-1)).toBe('Go! Shears!')
  })

  it('takes its status in its own slot, under the copied name', () => {
    const turn = play('move 1', 'move 3')
    expect(turn).toContainEqual({ op: 'status', side: 'near', slot: ZOROARK, status: 'brn' })
    expect(textsOf(turn)).toContain('Shears was burned!')
    expect(textsOf(turn).join()).not.toContain('Zoroark')
  })

  it('ends the disguise at a hit, and goes by its own name from there', () => {
    const turn = play('move 1', 'move 2')
    const off = turn.findIndex(({ op }) => op === 'illusionOff')
    expect(turn[off]).toEqual({ op: 'illusionOff', side: 'near', slot: ZOROARK })
    expect(textsOf(turn.slice(0, off))).toEqual(['The opposing Mewtwo used Seismic Toss!'])
    const after = textsOf(turn.slice(off))
    expect(after[0]).toBe("Zoroark's illusion wore off!")
    expect(after).toContain('Zoroark used Splash!')
    expect(after).toContain('Zoroark was hurt by its burn!')
    expect(after.join()).not.toContain('Shears')
    expect(actsOf(turn).filter(({ op }) => op === 'disguise')).toEqual([])
  })
})

// Scene: Zoroark goes back under its disguise and comes in again once Scizor has fainted, when
// Blissey is the last one able.
it('gives each entry a DISGUISE of its own, by the member it copies then', () => {
  const { play } = followed({ p1: leading(), p2: foes() })
  const back = play('switch 3', 'move 1')
  expect(textsOf(back)).toEqual([
    'Shears, come back!',
    'Go! Shears!',
    'The opposing Mewtwo used Splash!',
    'But nothing happened!',
  ])
  expect(actsOf(back).filter(({ op }) => op === 'disguise' || op === 'switchIn')).toMatchObject([
    { op: 'switchIn', side: 'near', slot: SCIZOR },
  ])

  play('move 3', 'move 1')
  // Zoroark comes for the fainted Scizor, and only Blissey stands behind it.
  const again = play('switch 3')
  expect(actsOf(again).slice(0, 2)).toMatchObject([
    { op: 'disguise', side: 'near', slot: BLISSEY },
    { op: 'switchIn', side: 'near', slot: ZOROARK },
  ])
  expect(textsOf(again)).toEqual(['Go! Blissey!'])
})

// Scene: Memento takes Zoroark down under its disguise.
it('faints under the disguise with no op of its own, by the copied name', () => {
  const { play, game, order } = followed({ p1: leading(), p2: foes() })
  const turn = play('move 3', 'move 1')
  expect(turn).toContainEqual({ op: 'faint', side: 'near' })
  expect(textsOf(turn)).toContain('Shears fainted!')
  expect(turn.map(({ op }) => op)).not.toContain('illusionOff')
  expect(order()?.slice(0, 3)).toEqual([ZOROARK, BLISSEY, SCIZOR])
  expect(game.live.p1.request?.side?.pokemon[0]?.speciesForme).toBe('Zoroark')

  const next = play('switch 3')
  expect(textsOf(next)).toEqual(['Go! Shears!'])
  expect(next.map(({ op }) => op)).not.toContain('disguise')
})

// Scene: a drag brings Zoroark in, whose line comes after it.
it('disguises a Zoroark that Roar drags out', () => {
  const [fox, , scizor] = leading() as [PokemonSet, PokemonSet, PokemonSet]
  const two = followed({ p1: [setOf('Blissey', MOVES), fox, scizor], p2: foes() })
  const turns = Array.from({ length: 6 }, () => two.play('move 1', 'move 4'))
  const drags = turns.flatMap((turn) => {
    const at = turn.findIndex(({ op }) => op === 'disguise')
    return at === -1 ? [] : [turn.slice(at)]
  })
  expect(drags.length).toBeGreaterThan(0)
  for (const drag of drags) {
    expect(drag[1]).toMatchObject({ op: 'switchIn', side: 'near', slot: 1 })
    expect(textsOf(drag)[0]).toMatch(/was dragged out!$/)
    expect(textsOf(drag)[0]).not.toContain('Zoroark')
  }
})

// Scene: a double with a party of two. Zoroark leads at the left and copies Shears beside it.
describe('a Zoroark beside the member it copies', () => {
  const spread = () => [setOf('Mewtwo', ['Splash', 'Seismic Toss']), setOf('Snorlax', ['Splash'])]
  const start = () =>
    followed(
      {
        p1: [zoroark(MOVES), { ...setOf('Scizor', [...MOVES, 'Ally Switch'], 70), name: 'Shears' }],
        p2: spread(),
      },
      'gen9randomdoublesbattle',
    )

  it('sends out two by one name, each by its own slot', () => {
    const { first } = start()
    expect(textsOf(first).at(-1)).toBe('Go! Shears and Shears!')
    expect(actsOf(first).slice(-3)).toMatchObject([
      { op: 'sendOut', side: 'nearRight', slot: 1 },
      { op: 'disguise', side: 'near', slot: 1 },
      { op: 'sendOut', side: 'near', slot: 0 },
    ])
  })

  it('gives each hit to the one it hits', () => {
    const { play, game } = start()
    const right = play('move 1, move 1', 'move 2 2, move 1')
    expect(right.map(({ op }) => op)).not.toContain('illusionOff')
    expect(right).toContainEqual(expect.objectContaining({ op: 'hp', side: 'nearRight' }))
    const left = play('move 1, move 1', 'move 2 1, move 1')
    expect(left).toContainEqual({ op: 'illusionOff', side: 'near', slot: 0 })
    expect(left).toContainEqual(expect.objectContaining({ op: 'hp', side: 'near' }))
    expect(textsOf(left)).toContain("Zoroark's illusion wore off!")
    const [fox, shears] = game.live.p1.request?.side?.pokemon ?? []
    expect([fox?.hp, shears?.hp]).toEqual([(fox?.maxhp ?? 0) - 100, (shears?.maxhp ?? 0) - 100])
  })

  // Scene: Shears changes places with the disguised Zoroark, which then stands at the right.
  it('keeps the disguise through an Ally Switch', () => {
    const { play } = start()
    const swap = play('move 1, move 5', 'move 1, move 1')
    expect(textsOf(swap)).toContain('Shears and Shears switched places!')
    const hit = play('move 1, move 1', 'move 2 2, move 1')
    expect(hit).toContainEqual({ op: 'illusionOff', side: 'nearRight', slot: 0 })
  })
})

// Scene: Gen 9 OU shows Alice's six at Team Preview; she leads with Zoroark and leaves Shears last.
it('disguises a Zoroark in a battle with Team Preview, by the slots of the team', () => {
  const six = ['Blissey', 'Gengar', 'Lucario', 'Garchomp'].map((name) => setOf(name, MOVES))
  const team = [{ ...setOf('Scizor', MOVES), name: 'Shears' }, ...six, zoroark(MOVES)]
  const { first, play, start } = followed({ p1: team, p2: foes() }, 'gen9ou', 'team 623451')
  expect(start()?.brought).toEqual([0, 1, 2, 3, 4, 5])
  const at = first.findIndex(({ op }) => op === 'disguise')
  expect(first.slice(at, at + 2)).toMatchObject([
    { op: 'disguise', side: 'near', slot: 0 },
    { op: 'sendOut', side: 'near', slot: 5 },
  ])
  expect(textsOf(first).at(-1)).toBe('Go! Shears!')
  const turn = play('move 1', 'move 2')
  expect(turn).toContainEqual({ op: 'illusionOff', side: 'near', slot: 5 })
})

// Scene: Intimidate sets off an Eject Pack before turn 1, so a lead leaves before the first request
// for a move, which lists the party after it.
describe('a lead that leaves before turn 1', () => {
  const pack = (set: PokemonSet) => ({ ...set, item: 'Eject Pack' })
  const scary = () => [{ ...setOf('Incineroar', MOVES), ability: 'Intimidate' }, ...foes()]
  const entries = (p1: PokemonSet[], choice: string) => {
    const { game, play } = followed({ p1, p2: scary() })
    const ops = play(choice)
    const slots = game.live.p1.request?.side?.pokemon.map(({ speciesForme }) => speciesForme)
    return ops.flatMap((one) => {
      if (one.op === 'disguise') return [`as ${slots?.[one.slot] ?? ''}`]
      const enters = one.op === 'sendOut' || one.op === 'switchIn'
      return enters && one.side === 'near' ? [slots?.[one.slot]] : []
    })
  }

  it('was Zoroark under its disguise', () => {
    const [fox, blissey, shears] = leading() as [PokemonSet, PokemonSet, PokemonSet]
    expect(entries([pack(fox), blissey, shears], 'switch 2')).toEqual([
      'as Scizor',
      'Zoroark',
      'Blissey',
    ])
  })

  it('was another, and Zoroark came for it', () => {
    const [fox, blissey, shears] = leading() as [PokemonSet, PokemonSet, PokemonSet]
    expect(entries([pack(blissey), fox, shears], 'switch 2')).toEqual([
      'Blissey',
      'as Scizor',
      'Zoroark',
    ])
  })
})

// Scene (#261): Zoroark is nicknamed "Mew" and copies Mew, at its own level or at another.
it.each([80, 50])('disguises a Zoroark named like the copied one of level %i', (level) => {
  const named = { ...zoroark(MOVES), name: 'Mew' }
  const p1 = [named, setOf('Blissey', MOVES), setOf('Mew', MOVES, level)]
  const { first } = followed({ p1, p2: foes() }, 'gen9customgame', 'team 123')
  const at = first.findIndex((one) => one.op === 'sendOut' && one.side === 'near')

  expect(first.slice(at - 1, at + 1)).toMatchObject([
    { op: 'disguise', side: 'near', slot: 2 },
    { op: 'sendOut', side: 'near', slot: 0 },
  ])
  expect(textsOf(first).at(-1)).toBe('Go! Mew!')
})
