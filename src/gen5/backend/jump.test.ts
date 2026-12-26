import { PRNG } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { doublesScriptOf } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { catchUp, jumpTo } from './jump.ts'
import { ClientModel } from './jump-client-testing.ts'
import { turnedOf } from './jump-testing.ts'
import { gen5Ability } from './names.ts'
import type { Gen5Block } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { ILLUSION } from './ruled-set.ts'
import { cmd } from './switch-testing.ts'

// The invented double: Alice's client 3 at positions 1 and 2 with mon IDs 40 and on, Bob's client 2
// at positions 0 and 3 with 10 and on. Each party holds four, and its third has Illusion.
const NEAR = 3
const [LEFT, RIGHT] = [1, 2]
const [LEAD, PARTNER, THIRD, FOURTH] = [40, 41, 42, 43]

const { replay } = turnedOf(doublesScriptOf('|turn|1'))
const four = (party: (typeof replay.parties)['player']) =>
  [...party, ...party].map((mon, at) =>
    at === 2 ? { ...mon, ability: gen5Ability(ILLUSION) } : mon,
  )
const DOUBLE = {
  style: 'double' as const,
  parties: { player: four(replay.parties.player), opponent: four(replay.parties.opponent) },
}

const model = (commands: readonly ServerCommand[]) =>
  new ClientModel(NUMBERS, DOUBLE).follow(commands).state()

/** The catch-up of `commands`, once the client ends the same by both. */
function caught(...commands: ServerCommand[]): ServerCommand[] {
  const kept = catchUp(commands, NUMBERS, DOUBLE)
  expect(model(kept)).toEqual(model(commands))
  return kept
}

/** The displays among `commands`, each as its name and arguments. */
const displays = (commands: readonly ServerCommand[]) =>
  commands
    .filter(({ command }) => !command.startsWith('SC_OP_'))
    .map(({ command, args }) => [command, ...args].join(' '))

/** A send-in to the left place from party slot `slot`, with its line shown. */
const sendIn = (slot: number, index = 0, client = NEAR) => [
  cmd('SC_OP_SETUP_ILLUSION', client),
  cmd('SC_OP_SEND_IN', client, index, slot, 7),
  cmd('SC_SEND_OUT', client, index, slot, 1),
]
const recall = (monId: number, pos = LEFT) => [
  cmd('SC_RECALL', pos, 9),
  cmd('SC_OP_CLEAR_FOR_SWITCH', monId),
]
const faint = (monId: number) => [cmd('SC_OP_ZERO_HP', monId), cmd('SC_FAINT', monId)]
const sent = (slot: number, index = 0) => `SC_SEND_OUT 3 ${String(index)} ${String(slot)} 0`

// Scene: a visitor goes to a turn that begins after switches and faints. Each send-out that a later
// one undoes would cost frames, and SC_FAINT takes a sprite away without asking for one.
describe('the sprites of a catch-up', () => {
  it('sends the last Pokémon out over the first, and none between', () => {
    const commands = [...recall(LEAD), ...sendIn(2), ...recall(THIRD), ...sendIn(3)]
    expect(displays(caught(...commands))).toEqual(['SC_RECALL 1 0', sent(3)])
  })

  it('lets a faint take the sprite that still stands', () => {
    const commands = [...recall(LEAD), ...sendIn(2), ...faint(THIRD), ...sendIn(3)]
    expect(displays(caught(...commands))).toEqual(['SC_FAINT 42', sent(3)])
  })

  it('sends a Pokémon out for its faint where no sprite stands', () => {
    const commands = [...faint(LEAD), ...sendIn(2), ...faint(THIRD), ...sendIn(3)]
    expect(displays(caught(...commands))).toEqual(['SC_FAINT 40', sent(2), 'SC_FAINT 42', sent(3)])
  })

  it('leaves a place empty after a faint and after a recall', () => {
    expect(displays(caught(...faint(PARTNER)))).toEqual(['SC_FAINT 41'])
    expect(displays(caught(...recall(LEAD)))).toEqual(['SC_RECALL 1 0'])
    const between = [...faint(LEAD), ...sendIn(2), ...recall(THIRD)]
    expect(displays(caught(...between))).toEqual(['SC_FAINT 40'])
  })

  it('keeps the doll and the hiding that still stand, and no other', () => {
    const doll = cmd('SC_SUBSTITUTE_CREATE', LEFT)
    const gone = cmd('SC_SUBSTITUTE_DELETE', LEFT)
    const [shows, hides] = [cmd('SC_SET_MON_VISIBLE', LEAD, 0), cmd('SC_SET_MON_VISIBLE', LEAD, 1)]
    expect(displays(caught(doll, gone, hides, shows))).toEqual([])
    expect(displays(caught(doll, gone, doll, hides, shows, hides))).toEqual([
      'SC_SUBSTITUTE_CREATE 1',
      'SC_SET_MON_VISIBLE 40 1',
    ])
    expect(displays(caught(doll, hides, ...recall(LEAD), ...sendIn(2)))).toEqual([
      'SC_RECALL 1 0',
      sent(2),
    ])
  })
})

// Scene: Ally Switch trades the two places of a side, sprites and party with them (#202), and a
// disguise that ends changes the sprite at its place (#199). No test replay holds either before a
// turn, so every order of them with switches and faints stands here.
describe('a catch-up over Ally Switch and the end of a disguise', () => {
  const swap = cmd('SC_SWAP_POS', NEAR, LEFT, RIGHT)

  it('takes a stay along to the other place', () => {
    const commands = [...recall(LEAD), ...sendIn(2), swap, ...recall(PARTNER), ...sendIn(3)]
    expect(displays(caught(...commands))).toEqual([
      ...['SC_RECALL 1 0', sent(2), 'SC_SWAP_POS 3 1 2', 'SC_RECALL 1 0', sent(3)],
    ])
  })

  it('leaves out a stay that is over after the swap', () => {
    const commands = [...recall(LEAD), ...sendIn(2), swap, ...recall(THIRD, RIGHT), ...sendIn(3, 1)]
    expect(displays(caught(...commands))).toEqual([
      'SC_SWAP_POS 3 1 2',
      'SC_RECALL 2 0',
      sent(3, 1),
    ])
  })

  it('sends a Pokémon out for a swap where no sprite stands', () => {
    const commands = [...faint(LEAD), ...sendIn(2), swap, ...recall(THIRD, RIGHT), ...sendIn(3, 1)]
    expect(displays(caught(...commands))).toEqual([
      ...['SC_FAINT 40', sent(2), 'SC_SWAP_POS 3 1 2', 'SC_RECALL 2 0', sent(3, 1)],
    ])
  })

  it('sends a Pokémon out for the end of its disguise where no sprite stands', () => {
    const broken = [...faint(LEAD), ...sendIn(2), cmd('SC_ILLUSION_BREAK', THIRD)]
    expect(displays(caught(...broken))).toEqual(['SC_FAINT 40', sent(2), 'SC_ILLUSION_BREAK 42'])
    expect(displays(caught(...broken, ...recall(THIRD), ...sendIn(3)))).toEqual([
      ...['SC_FAINT 40', sent(2), 'SC_ILLUSION_BREAK 42', 'SC_RECALL 1 0', sent(3)],
    ])
  })

  /** The Transform of `monId` into a drawn Pokémon in place, where neither has transformed. */
  function copies(monId: number, { sprites, mons }: ReturnType<typeof model>, prng: PRNG) {
    const turned = mons.filter(({ transformed }) => transformed).map(({ id }) => id)
    const free = sprites.flatMap((one) => (one && !turned.includes(one.mon) ? [one.mon] : []))
    const others = free.filter((one) => one !== monId)
    if (!free.includes(monId) || others.length === 0) return []
    return [[cmd('SC_TRANSFORM', monId, prng.sample(others))]]
  }

  /** One drawn step that the whole replay's client can take, by where its sprites stand. */
  function step(prng: PRNG, before: readonly ServerCommand[], turn: number): ServerCommand[] {
    const now = model(before)
    const { orders, sprites, mons } = now
    const { client, ids: order } = prng.sample(orders)
    const index = prng.random(0, 2)
    const both = client === NEAR ? [LEFT, RIGHT] : [0, 3]
    const pos = both[index] ?? NaN
    const slot = prng.random(2, 4)
    const [monId = NaN, next = NaN, other] = [order[index], order[slot], order[1 - index]]
    const fell = (id = NaN) => mons.find((mon) => mon.id === id)?.hp === 0
    const send = fell(next) ? [] : sendIn(slot, index, client)
    if (!sprites[pos]) return send
    // Ally Switch meets a place that a faint left empty, and never one between a recall and the
    // send-out after it, whose Pokémon still counts as in place.
    const swaps = sprites[both[1 - index] ?? NaN] !== undefined || fell(other)
    const steps = [
      ...[faint(monId), recall(monId, pos), [...recall(monId, pos), ...send]],
      ...[swaps ? [cmd('SC_SWAP_POS', client, ...both)] : [], [cmd('SC_ILLUSION_BREAK', monId)]],
      ...[[cmd('SC_SUBSTITUTE_CREATE', pos)], [cmd('SC_SUBSTITUTE_DELETE', pos)]],
      ...[[cmd('SC_SET_MON_VISIBLE', monId, turn % 2)], [cmd('SC_SET_GAUGE_STATUS', monId, turn)]],
      [cmd('SC_OP_SUBTRACT_HP', monId, 1), cmd('SC_UPDATE_HP_GAUGE', monId)],
      ...copies(monId, now, prng),
    ]
    return prng.sample(steps)
  }

  it('ends as the whole replay does after any order of them', { timeout: 60_000 }, () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 300; seed += 1) {
      const prng = new PRNG(`${String(seed) as `${number}`},2,3,4`)
      const commands: ServerCommand[] = []
      for (let turn = 1; turn <= 25; turn += 1) commands.push(...step(prng, commands, turn))
      for (const { command } of caught(...commands)) seen.add(command)
    }
    const drawn = ['SC_SWAP_POS', 'SC_ILLUSION_BREAK', 'SC_TRANSFORM']
    expect([...seen]).toEqual(expect.arrayContaining(drawn))
  })
})

// Scene: a Pokémon turned into another one before the turn, by Transform or Imposter (#262). It
// keeps the copy while it stands, and a stay that is over took the copy with it.
describe('a catch-up over a Transform', () => {
  const FOE = 10
  const copy = cmd('SC_TRANSFORM', THIRD, FOE)
  const raise = cmd('SC_OP_RAISE_STAT_STAGE', FOE, 0x51, 2)

  it('sends the copy that still stands', () => {
    expect(displays(caught(raise, ...recall(LEAD), ...sendIn(2), copy))).toEqual([
      ...['SC_RECALL 1 0', sent(2), 'SC_TRANSFORM 42 10'],
    ])
    expect(model([cmd('SC_TRANSFORM', LEAD, FOE)]).sprites[LEFT]).toMatchObject({
      ...{ mon: LEAD, look: FOE },
    })
  })

  it.each([
    ['a recall', recall(THIRD), ['SC_RECALL 1 0', sent(3)]],
    ['a faint', faint(THIRD), ['SC_FAINT 42', sent(3)]],
  ])('leaves nothing of a copy that ended by %s', (_, leaves, left) => {
    const commands = [raise, ...recall(LEAD), ...sendIn(2), copy, ...leaves, ...sendIn(3)]
    expect(displays(caught(...commands))).toEqual(left)
  })

  // Scene: it comes back to its place with its own picture and its own moves.
  it('has the Pokémon come back as itself', () => {
    const back = [...recall(LEAD), ...sendIn(2), copy, ...recall(THIRD), ...sendIn(2)]
    const again = [...back, ...recall(LEAD), ...sendIn(2)]
    const fresh = [...recall(LEAD), ...sendIn(2), ...recall(THIRD), ...sendIn(2)]
    expect(model(again)).toEqual(model([...fresh, ...recall(LEAD), ...sendIn(2)]))
    expect(displays(caught(...again))).toEqual(['SC_RECALL 1 0', sent(2)])
  })

  // Scene: it copied a foe's Swords Dance with the rest, and its Baton Pass takes that along.
  it('keeps a copy that a Baton Pass handed on', () => {
    const { batonPassFlag } = NUMBERS.flow
    const pass = [
      cmd('SC_OP_SET_CONDITION_FLAG', THIRD, batonPassFlag),
      ...[...recall(THIRD), ...sendIn(3), cmd('SC_OP_BATON_PASS', THIRD, FOURTH)],
    ]
    const kept = caught(raise, ...recall(LEAD), ...sendIn(2), copy, ...pass)
    expect(displays(kept)).toContain('SC_TRANSFORM 42 10')
    const fell = caught(raise, ...faint(LEAD), ...sendIn(2), copy, ...pass)
    expect(displays(fell)).toEqual([
      ...['SC_FAINT 40', sent(2), 'SC_TRANSFORM 42 10', 'SC_RECALL 1 0', sent(3)],
    ])
  })
})

// Scene: the turn begins in rain that stopped, with a Pokémon burned and hit earlier. A skip waits
// for a send-out's and a weather's line, and draws no bar, so the catch-up brings both to the end.
describe('the lines, the weather and the boxes of a catch-up', () => {
  it('ends a weather as the start of none', () => {
    const kept = caught(cmd('SC_WEATHER_START', 0x3a, 5), cmd('SC_WEATHER_END', 0x3a))
    expect(kept.at(-1)).toEqual(cmd('SC_WEATHER_START', 0x41, 0))
  })

  it('draws a bar and an icon last, for a Pokémon in place alone', () => {
    const hit = (monId: number) => [
      cmd('SC_OP_SUBTRACT_HP', monId, 9),
      cmd('SC_UPDATE_HP_GAUGE', monId),
      cmd('SC_SET_GAUGE_STATUS', monId, 0x2e),
    ]
    const commands = [...hit(LEAD), ...hit(PARTNER), ...recall(LEAD), ...sendIn(2)]
    expect(caught(...commands).slice(-2)).toEqual(hit(PARTNER).slice(1))
  })

  it('takes an ability on the screen and one without, and the moves of a foe', () => {
    for (const one of [cmd('SC_CHANGE_ABILITY', LEAD, 5), cmd('SC_OP_CHANGE_ABILITY', LEAD, 5)]) {
      expect(caught(one)).toEqual([one])
      expect(model([one])).not.toEqual(model([]))
    }
    const shown = cmd('SC_OP_UPDATE_MOVE', FOURTH, 0, 0, 1, 33)
    expect(caught(shown)).toEqual([shown])
    expect(model([shown])).not.toEqual(model([]))
  })
})

// Scene: the page asks for the jump to a turn of a loaded replay.
describe('jumpTo', () => {
  const block = (name: string, commands: ServerCommand[], print?: string): Gen5Block => ({
    ...{ name, lines: [], commands },
    ...(print !== undefined && { print }),
  })
  const line = cmd('SC_WEATHER_START', 0x3a, 5)
  const jump = (blocks: Gen5Block[], turns: number[], turn: number) =>
    jumpTo({ ...DOUBLE, blocks }, { turns, turn }, NUMBERS)

  it('needs no catch-up to turn 1', () => {
    expect(jump([block('b1', [line])], [1], 1)).toEqual({ blocks: [], from: 0 })
  })

  it('gives the blocks before the turn as j1 and on, and the turn’s first block', () => {
    const blocks = [block('b1', [line]), block('b2', [line]), block('b3', [])]
    expect(jump(blocks, [1, 2, 4], 2)).toEqual({ blocks: [block('j1', [line])], from: 1 })
    expect(jump(blocks, [1, 2, 4], 3)).toEqual({ blocks: [block('j1', [line, line])], from: 2 })
  })

  it('leaves a printed page out whole', () => {
    const blocks = [block('b1', [line], 'Good luck!'), block('b2', [])]
    expect(jump(blocks, [1, 2], 2)).toEqual({ blocks: [], from: 1 })
  })

  it('throws by name past the last turn and on a command without a rule', () => {
    expect(() => jump([block('b1', [line])], [1], 9)).toThrow('the replay has no turn 9')
    const odd = [block('b1', [cmd('SC_ROTATION', 1)]), block('b2', [])]
    expect(() => jump(odd, [1, 2], 2)).toThrow('no rule for SC_ROTATION')
  })

  it('takes a last turn without a block to the end of the blocks', () => {
    const to = { turns: [1], turn: 2, last: 2 }
    const jumped = jumpTo({ ...DOUBLE, blocks: [block('b1', [line])] }, to, NUMBERS)
    expect(jumped).toEqual({ blocks: [block('j1', [line])], from: 1 })
    expect(() => jumpTo({ ...DOUBLE, blocks: [] }, { ...to, turn: 3 }, NUMBERS)).toThrow(
      'the replay has no turn 3',
    )
  })

  it('holds at most 32 displays that wait in one block', () => {
    const roomy = { ...NUMBERS, queueSize: 0x4000, adapter: structuredClone(NUMBERS.adapter) }
    const data = roomy.adapter.fields['sendCmd.data']
    if (data) data.size = 0x4000
    const swaps = Array.from({ length: 70 }, () => cmd('SC_SWAP_POS', NEAR, LEFT, RIGHT))
    const blocks = [block('b1', swaps), block('b2', [])]
    const { blocks: packed } = jumpTo({ ...DOUBLE, blocks }, { turns: [1, 2], turn: 2 }, roomy)
    expect(packed.map(({ name, commands }) => [name, commands.length])).toEqual([
      ...[
        ['j1', 32],
        ['j2', 32],
        ['j3', 6],
      ],
    ])
  })
})
