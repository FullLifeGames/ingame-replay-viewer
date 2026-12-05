import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { decodeStream } from '../stream/decode'
import { moveOf } from '../tables/lookup'
import { plain, streamOfLog } from '../testing'

const tail = (...lines: string[]) =>
  streamOfLog(...lines)
    .instructions.filter(({ line }) => line >= NEXT)
    .map(({ line, instruction }) => ({ line, instruction: plain(instruction) }))

describe('the end of the battle (X13)', () => {
  it('says who won and ends the stream with that side as the winner', () => {
    expect(tail('|win|Alice')).toEqual([
      { line: NEXT, instruction: 'Alice won the battle!' },
      { line: NEXT, instruction: { op: 'end', outcome: 'nearWon' } },
    ])
    expect(tail('|win|Bob').at(-1)?.instruction).toEqual({ op: 'end', outcome: 'farWon' })
  })

  it('names a winner who is neither player and ends with an unknown outcome', () => {
    expect(tail('|win|Carol').map(({ instruction }) => instruction)).toEqual([
      'Carol won the battle!',
      { op: 'end', outcome: 'unknown' },
    ])
  })

  it('ends a tie as one, and the bytes end with that END', () => {
    const result = streamOfLog('|tie', '|c|Bob|gg')
    expect(result.instructions.slice(-2).map(({ instruction }) => instruction)).toEqual([
      { op: 'print', text: 'The battle ended in a tie!' },
      { op: 'end', outcome: 'tie' },
    ])
    expect(decodeStream(result.bytes).instructions.at(-1)).toEqual({ op: 'end', outcome: 'tie' })
  })

  it("prints the simulator's own line, such as a forfeit, as it reads", () => {
    expect(tail('|-message|Bob forfeited.', '|win|Alice').slice(0, 1)).toEqual([
      { line: NEXT, instruction: 'Bob forfeited.' },
    ])
  })

  it("prints the server's own message, as `|-message|` does", () => {
    expect(tail("|message|Time's up! Going to tiebreaker...").slice(0, 1)).toEqual([
      { line: NEXT, instruction: "Time's up! Going to tiebreaker..." },
    ])
  })
})

/** The steps of `lines` from NEXT on, END included, as a spec writes them. */
const steps = (...lines: string[]) => tail(...lines).map(({ instruction }) => instruction)

const DOUBLE_KICK = '|move|p1a: Dugtrio|Double Kick|p2a: Tyranitar'
const doubleKick = {
  op: 'move',
  user: 'near',
  target: 'far',
  move: moveOf('Double Kick').number,
  animTurn: 0,
}

describe('the result and its END come last (#163)', () => {
  it('counts the hits that the log gives after a win before the result line', () => {
    const scene = steps(
      DOUBLE_KICK,
      '|-damage|p2a: Tyranitar|60/100',
      '|-damage|p2a: Tyranitar|20/100',
      '|win|Alice',
      '|-hitcount|p2a: Tyranitar|2',
    )
    expect(scene.slice(-3)).toEqual([
      'The Pokémon was hit 2 times!',
      'Alice won the battle!',
      { op: 'end', outcome: 'nearWon' },
    ])
  })

  it('counts the hits that the log gives after a tie before the result line', () => {
    const scene = steps(
      DOUBLE_KICK,
      '|-damage|p2a: Tyranitar|60/100',
      '|-damage|p2a: Tyranitar|20/100',
      '|tie',
      '|-hitcount|p2a: Tyranitar|2',
    )
    expect(scene.slice(-3)).toEqual([
      'The Pokémon was hit 2 times!',
      'The battle ended in a tie!',
      { op: 'end', outcome: 'tie' },
    ])
  })

  it("prints the simulator's line after a win before the result line", () => {
    expect(steps('|win|Alice', '|-message|Bob forfeited.')).toEqual([
      'Bob forfeited.',
      'Alice won the battle!',
      { op: 'end', outcome: 'nearWon' },
    ])
  })

  // smogtours-gen8ou-996646: Double Iron Bash's user faints to Iron Barbs on the second hit, and
  // Showdown logs the win before the count.
  it('plays the second hit of a move whose user faints to its last hit, then the count', () => {
    const helmet = (hp: string) =>
      `|-damage|p1a: Dugtrio|${hp}|[from] item: Rocky Helmet|[of] p2a: Tyranitar`
    const scene = steps(
      DOUBLE_KICK,
      '|-supereffective|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|60/100',
      helmet('10/100'),
      '|-supereffective|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|20/100',
      helmet('0 fnt'),
      '|faint|p1a: Dugtrio',
      '|',
      '|win|Bob',
      '|-hitcount|p2a: Tyranitar|2',
    )
    expect(scene.filter((step) => typeof step !== 'string' && step.op === 'move')).toEqual([
      doubleKick,
      doubleKick,
    ])
    expect(
      scene.filter((step) => typeof step !== 'string' && step.op === 'flushTextBox'),
    ).toHaveLength(1)
    expect(scene.filter((step) => step === "It's super effective!")).toHaveLength(1)
    expect(scene.slice(-4)).toEqual([
      "It's super effective!",
      'The Pokémon was hit 2 times!',
      'Bob won the battle!',
      { op: 'end', outcome: 'farWon' },
    ])
  })
})
