// Real HP in Black 2 (#221): each test replay of Gen 1 to 5 whose log carries it, built from both
// sides and walked block by block. The HP the commands leave each Pokémon is held to the HP lines
// of the log itself, read here from its text.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { REPLAYS, replayScript } from '../../script/testing.ts'
import type { Player, Side } from '../../script/types.ts'
import { realStart } from './real-hp.ts'
import { buildGen5Replay, type Gen5Replay, PLAYED_GENS } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { PARK_SIDES, partyOrder } from './slots.ts'

const RANDOM = 'gen5randombattle-2732505880'
const EXACT = ['gen3randombattle-2717609379', RANDOM, 'smogtours-gen4ou-690421']
const NEAR: readonly Player[] = ['p1', 'p2']

/** A line of the log that gives an HP: its player, its name and the HP, as the log writes them. */
const HP_LINE =
  /^\|(?:(?:switch|drag)\|(p[12])[a-c]: ([^|]+)\|[^|]*|(?:-damage|-heal|-sethp)\|(p[12])[a-c]: ([^|]+))\|(\d+)/

interface LogHp {
  readonly line: number
  readonly player: string
  readonly name: string
  readonly hp: number
}

const logOf = (id: string): string => {
  const found = REPLAYS.find((replay) => replay.id === id)
  if (found === undefined) throw new Error(`no test replay ${id}`)
  return found.log
}

const hpLines = (log: string): LogHp[] =>
  log.split('\n').flatMap((text, line) => {
    const found = HP_LINE.exec(text)
    if (!found) return []
    const [, one, first, other, second, hp] = found
    return [{ line, player: one ?? other ?? '', name: first ?? second ?? '', hp: Number(hp) }]
  })

function built(id: string, near: Player) {
  const script = buildBattleScript(logOf(id), near)
  const replay = buildGen5Replay(script, NUMBERS, id)
  const order = partyOrder(script)
  const { clients } = NUMBERS.battle.single
  /** The mon ID and the party slot of the Pokémon the log calls `name`. */
  const monOf = (player: string, name: string) => {
    const side: Side = player === near ? 'near' : 'far'
    const index = script.teams[side].findIndex((member) => member.name === name)
    const slot = order[side].indexOf(index)
    const client = side === 'near' ? clients.player : clients.opponent
    const first = NUMBERS.battle.monIds.firstByClient[client] ?? 0
    return { id: first + slot, mon: replay.parties[PARK_SIDES[side]][slot] }
  }
  return { replay, monOf }
}

/** The HP each mon ID holds after each block, by the commands alone, from the party's maxima. */
function walk({ blocks }: Gen5Replay, held: Map<number, number>) {
  // A block may show a line that an earlier one passed, so the walk stands at the furthest one.
  let last = 0
  return blocks.map((block) => {
    last = Math.max(last, ...block.lines)
    for (const { command, args } of block.commands) {
      const [id = -1, amount = 0] = args
      if (command === 'SC_OP_SUBTRACT_HP') held.set(id, (held.get(id) ?? 0) - amount)
      if (command === 'SC_OP_ADD_HP') held.set(id, (held.get(id) ?? 0) + amount)
      if (command === 'SC_OP_ZERO_HP') held.set(id, 0)
    }
    return { name: block.name, last, held: new Map(held) }
  })
}

/** Each block's HP that differs from the last HP line up to that block, and the count compared. */
function compared(id: string, near: Player) {
  const { replay, monOf } = built(id, near)
  const lines = hpLines(logOf(id))
  const full = new Map(
    lines.map(({ player, name }) => {
      const { id: monId, mon } = monOf(player, name)
      return [monId, mon?.maxHp ?? 0]
    }),
  )
  let checks = 0
  const off = walk(replay, full).flatMap((block) => {
    const last = new Map(
      lines
        .filter(({ line }) => line <= block.last)
        .map(({ player, name, hp }) => [monOf(player, name).id, hp]),
    )
    checks += last.size
    return [...last].flatMap(([monId, hp]) => {
      const game = block.held.get(monId)
      return game === hp
        ? []
        : [`${block.name}: mon ${String(monId)} ${String(game)}/${String(hp)}`]
    })
  })
  return { checks, off }
}

describe('the test replays of Gen 1 to 5 with real HP', () => {
  it('are these alone among those Black 2 plays', () => {
    const real = REPLAYS.map(({ id }) => id).filter((id) => {
      const script = replayScript(id)
      return PLAYED_GENS.includes(script.gen) && realStart(script) !== undefined
    })
    expect(real).toEqual(EXACT)
  })

  it.each(EXACT.flatMap((id) => NEAR.map((near) => [id, near] as const)))(
    'hold in %s from %s the HP of the log after every block',
    { timeout: 30_000 },
    (id, near) => {
      const { checks, off } = compared(id, near)
      expect(off.slice(0, 5)).toEqual([])
      expect(checks).toBeGreaterThan(500)
      expect(built(id, near).replay.hpNumbers).toBe('shown')
    },
  )
})

// Scene: player 1's Hydreigon of 272 HP against player 2's six, whose Froslass hangs on by its
// Focus Sash and whose Zapdos of 265 puts up a Substitute.
describe(`the party and the hits of ${RANDOM}`, () => {
  const { replay, monOf } = built(RANDOM, 'p1')
  const full = new Map(
    hpLines(logOf(RANDOM)).map(({ player, name }) => {
      const { id, mon } = monOf(player, name)
      return [id, mon?.maxHp ?? 0]
    }),
  )

  it('gives each Pokémon the maximum HP of the log', () => {
    expect(replay.parties.player.map(({ maxHp }) => maxHp)).toEqual([272, 263, 243, 254, 333])
    expect(replay.parties.opponent.map(({ maxHp }) => maxHp)).toEqual([
      240, 268, 312, 265, 249, 243,
    ])
    expect(replay.parties.player.every(({ hp, maxHp }) => hp === maxHp)).toBe(true)
  })

  it('leaves the Focus Sash’s holder 1 HP', () => {
    const froslass = monOf('p2', 'Froslass').id
    const held = walk(replay, new Map(full)).map((block) => block.held.get(froslass))
    expect(held).toContain(1)
  })

  it('gives each doll a quarter of its maker’s maximum', () => {
    const dolls = replay.blocks
      .flatMap((block) => block.commands)
      .filter(({ command }) => command === 'SC_OP_CREATE_SUBSTITUTE')
      .map(({ args: [id = -1, cost] }) => [cost, Math.floor((full.get(id) ?? 0) / 4)])
    expect(dolls).toEqual([
      [66, 66],
      [66, 66],
    ])
  })
})
