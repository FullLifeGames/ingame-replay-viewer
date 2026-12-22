import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { replayScript } from '../../script/testing.ts'
import type { Player } from '../../script/types.ts'
import { realStart } from './real-hp.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

/** A battle of Alice's `team` against Bob's Tyranitar, both leads sent out, then `lines`. */
const logOf = (team: readonly string[], lead: string, far: string, lines: readonly string[]) =>
  `${[
    '|gen|5',
    '|player|p1|Alice|1|',
    '|player|p2|Bob|2|',
    `|teamsize|p1|${String(team.length)}`,
    '|teamsize|p2|1',
    ...team.map((one) => `|poke|p1|${one}|item`),
    '|poke|p2|Tyranitar, M|item',
    '|teampreview',
    '|start',
    `|switch|p1a: ${lead}`,
    `|switch|p2a: Tyranitar|Tyranitar, M|${far}`,
    '|turn|1',
    ...lines,
  ].join('\n')}\n`

const PAIR = ['Skarmory, M', 'Scizor, M']

/** A log in which Alice holds her own HP as real numbers and Bob's Tyranitar stands at `far`. */
const oneSided = (far: string, near: Player = 'p1') =>
  buildBattleScript(
    logOf(PAIR, 'Skarmory|Skarmory, M|271/271', far, [
      '|move|p2a: Tyranitar|Crunch|p1a: Skarmory',
      '|-damage|p1a: Skarmory|200/271',
      '|turn|2',
    ]),
    near,
  )

const maxima = (replay: ReturnType<typeof buildGen5Replay>) => ({
  player: replay.parties.player.map(({ maxHp }) => maxHp),
  opponent: replay.parties.opponent.map(({ maxHp }) => maxHp),
})

describe('the start of a replay with real HP', () => {
  it('is none for a log in percentages', () => {
    expect(realStart(replayScript('gen5ou-2718717830'))).toBeUndefined()
  })

  it('is none for a log in 48ths, and its parties stay at 100', () => {
    const script = buildBattleScript(
      logOf(PAIR, 'Skarmory|Skarmory, M|48/48', '48/48', ['|-damage|p1a: Skarmory|24/48']),
    )
    expect(realStart(script)).toBeUndefined()
    const replay = buildGen5Replay(script, NUMBERS, 'made')
    expect(maxima(replay)).toEqual({ player: [100, 100], opponent: [100] })
    expect(replay.hpNumbers).toBe('hidden')
  })

  // A log saved from a player's own client: the unseen member keeps 100.
  it('gives a one-sided log real maxima on that side and shows its numbers when it is near', () => {
    const near = buildGen5Replay(oneSided('100/100'), NUMBERS, 'made')
    expect(maxima(near)).toEqual({ player: [271, 100], opponent: [100] })
    expect(near.hpNumbers).toBe('shown')

    const far = buildGen5Replay(oneSided('100/100', 'p2'), NUMBERS, 'made')
    expect(maxima(far)).toEqual({ player: [100], opponent: [271, 100] })
    expect(far.hpNumbers).toBe('hidden')
  })
})

const TEAM = ['Scizor, M', 'Skarmory, M', 'Zoroark, M']
const SCIZOR = 'Scizor|Scizor, M|300/300'
const SKARMORY = '|switch|p1a: Skarmory|Skarmory, M|271/271'
// Zoroark, with 240 HP, stands as Scizor: a hit takes it to 60 of its own 240.
const HIT_AND_REVEALED = [
  '|move|p2a: Tyranitar|Crunch|p1a: Scizor',
  '|-damage|p1a: Scizor|60/240',
  '|replace|p1a: Zoroark|Zoroark, M',
  '|-end|p1a: Zoroark|Illusion',
  '|turn|2',
]

/** The replay of the disguise's log, and the HP the commands leave each mon ID after each block. */
function disguise(lead: string, lines: readonly string[]) {
  const script = buildBattleScript(logOf(TEAM, lead, '100/100', lines))
  const replay = buildGen5Replay(script, NUMBERS, 'made')
  const first = NUMBERS.battle.monIds.firstByClient[NUMBERS.battle.single.clients.player] ?? 0
  const held = new Map(replay.parties.player.map((mon, slot) => [first + slot, mon.maxHp]))
  const seen: number[] = []
  for (const { command, args } of replay.blocks.flatMap((block) => block.commands)) {
    const [id = -1, amount = 0] = args
    const hp = held.get(id)
    if (hp === undefined) continue
    if (command === 'SC_OP_SUBTRACT_HP') held.set(id, hp - amount)
    if (command === 'SC_OP_ADD_HP') held.set(id, hp + amount)
    const after = held.get(id) ?? 0
    if (after !== hp) seen.push(after)
  }
  return { maxima: maxima(replay).player, seen }
}

// The game plays a disguised Zoroark by the Pokémon it copies, whose maximum is another one. It
// takes no command that changes a maximum, so each Pokémon keeps its own.
describe('a disguised Zoroark on real HP', () => {
  it('leaves the copied Pokémon its own maximum when it posed before that one came in', () => {
    const lines = [...HIT_AND_REVEALED, SKARMORY, '|turn|3', `|switch|p1a: ${SCIZOR}`]
    const { maxima, seen } = disguise('Scizor|Scizor, M|240/240', lines)
    // Scizor, Zoroark, Skarmory.
    expect(maxima).toEqual([300, 240, 271])
    // 60 of 240 on Scizor's 300, then Scizor's own full HP.
    expect(seen).toEqual([75, 300])
  })

  it('does so after the copied Pokémon’s own entry too', () => {
    const posing = '|switch|p1a: Scizor|Scizor, M|240/240'
    const lines = ['|turn|2', SKARMORY, '|turn|3', posing, ...HIT_AND_REVEALED]
    const { maxima, seen } = disguise(SCIZOR, lines)
    // Scizor, Skarmory, Zoroark.
    expect(maxima).toEqual([300, 271, 240])
    expect(seen).toEqual([75])
  })
})

// A switch out, or a faint from poison, ends a disguise with no `replace`: nothing in the log says
// that the stay was Zoroark's.
describe('a disguise on real HP that no replace reveals', () => {
  const posing = 'Scizor|Scizor, M|240/240'
  const hurt = '|-damage|p1a: Scizor|150/300'
  const leftUnseen = [SKARMORY, '|turn|2', `|switch|p1a: ${SCIZOR}`, hurt]
  const poisoned = [
    '|-damage|p1a: Scizor|0 fnt|[from] psn',
    '|faint|p1a: Scizor',
    '|turn|2',
    `|switch|p1a: ${SCIZOR}`,
    hurt,
  ]
  const fromBoth = (lines: readonly string[], near: Player) => {
    const script = buildBattleScript(logOf(TEAM, posing, '100/100', lines), near)
    const { player, opponent } = maxima(buildGen5Replay(script, NUMBERS, 'made'))
    return near === 'p1' ? player : opponent
  }

  // Zoroark never shows as itself, so its own slot keeps 100 and stands last.
  it.each(['p1', 'p2'] as const)('gives Scizor its own maximum, %s near', (near) => {
    expect(fromBoth(leftUnseen, near)).toEqual([300, 271, 100])
    // Skarmory never comes in here.
    expect(fromBoth(poisoned, near)).toEqual([300, 100, 100])
  })

  it('runs Scizor’s HP from the log’s number to the log’s number', () => {
    expect(disguise(posing, leftUnseen).seen.at(-1)).toBe(150)
    expect(disguise(posing, poisoned).seen.at(-1)).toBe(150)
  })

  // Zoroark has 240 HP and this Scizor 200: the log shows Zoroark's once as its own.
  it.each(['p1', 'p2'] as const)('passes over Zoroark’s larger maximum, %s near', (near) => {
    const lines = [
      SKARMORY,
      '|turn|2',
      '|switch|p1a: Scizor|Scizor, M|200/200',
      '|turn|3',
      '|switch|p1a: Zoroark|Zoroark, M|240/240',
    ]
    expect(fromBoth(lines, near)).toEqual([200, 271, 240])
  })
})
