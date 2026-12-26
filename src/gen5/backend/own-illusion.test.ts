import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { trueLog } from '../../live/true-log'
import { truthOf, truthOver } from '../../live/truth'
import { buildBattleScript } from '../../script/build'
import { disguiseDetail, disguiseOverDetail, ownDisguiseDetail } from '../../script/details'
import type { Player, Side } from '../../script/types'
import { GEN5_EFFECT_LINES } from './effect-lines'
import { lineId } from './lines'
import { buildLiveReplay, liveStart, ownDisguises } from './live-replay'
import { setOf, startedBattle } from './live-testing'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures'
import { clientOf, monIdOf } from './slots'

// Every number of the game is invented (replay.fixtures.ts). The battles run in @pkmn/sim, with no
// emulator; p1 is the near side.

const ZOROARK = setOf('Zoroark', ['Splash'], { ability: 'Illusion', gender: 'M' })
const splash = (species: string) => setOf(species, ['Splash'], { ability: 'Pressure' })
const HITTER = setOf('Tyranitar', ['Tackle', 'Splash'], { ability: 'Sand Stream' })

/** The battle of `near` and `far` through `turns`, each both players' choices, as the page builds
 * it: the log's lines, the replay's blocks and its fallbacks for the lines on who stands there. */
function played(near: PokemonSet[], far: PokemonSet[], ...turns: readonly [string, string][]) {
  const { game, live, request } = startedBattle({ p1: near, p2: far })
  const from = game.seen.p1.length
  for (const [p1, p2] of turns) {
    const picks: [Player, string][] = [
      ['p1', p1],
      ['p2', p2],
    ]
    for (const [player, choice] of picks) expect(game.battle.choose(player, choice)).toBe(true)
    game.battle.sendUpdates()
  }
  const truth = truthOver(truthOf(live), game.seen.p1.slice(from))
  const scriptOf = (log: string) => buildBattleScript(trueLog(truth, log).log, 'p1')
  const { log } = game.live.p1
  const start = liveStart(scriptOf(live.log), request, NUMBERS, 'battle-gen5customgame-1')
  const replay = buildLiveReplay(scriptOf(log), NUMBERS, start, trueLog(truth, log).poses)
  const lines = log.split('\n')
  const rows = replay.fallbacks
    .filter((row) => 'event' in row)
    .map(({ line, kind, detail }) => ({ text: lines[line], kind, detail }))
    .filter(({ text }) => /^\|(?:switch|replace|-end)\|/.test(text ?? ''))
  const commands = replay.blocks.flatMap((block) => block.commands)
  const disguises = ownDisguises(scriptOf(log), start, trueLog(truth, log).poses)
  return { lines, rows, commands, replay, disguises }
}

/** The mon ID of the Pokémon in start slot `slot` of `side`. */
const monId = (side: Side, slot: number) =>
  monIdOf(NUMBERS.battle.monIds, clientOf(NUMBERS.battle.single, side), slot)

const OVER = lineId(NUMBERS.text, GEN5_EFFECT_LINES.illusionOver)

/** The places among `commands` of the disguise's break and of its line. */
const breaks = ({ commands }: ReturnType<typeof played>) =>
  commands.flatMap(({ command, message, args }) =>
    command === 'SC_ILLUSION_BREAK' || message === OVER ? [`${command} ${args.join()}`] : [],
  )

// Scene: the player's Zoroark leads as Dragonite, and the foe's Tackle ends the disguise.
describe('the end of the disguise of the player’s Zoroark', () => {
  const battle = played(
    [ZOROARK, splash('Skarmory'), splash('Dragonite')],
    [HITTER],
    ['move 1', 'move 1'],
  )

  it('plays the game’s break and its line after the damage', () => {
    const zoroark = String(monId('near', 0))
    expect(breaks(battle)).toEqual([`SC_ILLUSION_BREAK ${zoroark}`, `SC_MSG_SET ${zoroark}`])
    const names = battle.commands.map(({ command }) => command)
    expect(names.indexOf('SC_ILLUSION_BREAK')).toBeGreaterThan(names.indexOf('SC_OP_SUBTRACT_HP'))
  })

  // Scene: the run counts the disguise scenes by what the game shows, so the backend names them.
  it('names the lead’s send-in and both lines of the end as shown by the game', () => {
    const at = (text: RegExp) => battle.lines.findIndex((line) => text.test(line))
    expect(battle.disguises.shown).toEqual([at(/^\|switch\|p1a: Dragonite\|/)])
    expect(battle.disguises.ended).toEqual([
      at(/^\|replace\|p1a: Zoroark/),
      at(/^\|-end\|p1a: Zoroark/),
    ])
  })

  it('leaves nothing for the list of what the game does not show', () => {
    expect(battle.lines.some((line) => line.startsWith('|replace|p1a'))).toBe(true)
    expect(battle.rows).toEqual([])
  })
})

// Scene: Zoroark is the party's last able member. Showdown swaps first and shows it as the Pokémon
// it came in for; Black 2 looks for the last able member before the swap, which is Zoroark.
describe('a Zoroark of the player’s that Black 2 shows undisguised', () => {
  const battle = played(
    [splash('Starmie'), splash('Skarmory'), ZOROARK],
    [HITTER],
    ['switch 3', 'move 2'],
    ['move 1', 'move 1'],
  )

  it('has a row at its send-in and at both lines of the end', () => {
    const over = { kind: 'disguise', detail: disguiseOverDetail('Zoroark') }
    expect(battle.rows).toEqual([
      {
        text: expect.stringMatching(/^\|switch\|p1a: Starmie\|/) as string,
        kind: 'disguise',
        detail: ownDisguiseDetail('Zoroark', undefined, 'Starmie'),
      },
      { text: '|replace|p1a: Zoroark|Zoroark, M', ...over },
      { text: '|-end|p1a: Zoroark|Illusion', ...over },
    ])
  })

  it('breaks no disguise the game does not hold', () => {
    expect(breaks(battle)).toEqual([])
  })

  it('counts no disguise of the game’s, at the send-in or at the end', () => {
    expect(battle.disguises).toEqual({ shown: [], ended: [] })
  })

  // Scene: the members behind it have fainted, so the last able one is Zoroark again.
  it('is the last able member too where the ones behind it fainted', () => {
    const memento = setOf('Dragonite', ['Memento'], { ability: 'Pressure' })
    const { rows } = played(
      [memento, ZOROARK, splash('Skarmory'), setOf('Mew', ['Memento'], { ability: 'Pressure' })],
      [HITTER],
      ['switch 4', 'move 2'],
      ['move 1', 'move 2'],
    )
    expect(rows.filter(({ kind }) => kind === 'disguise')).toEqual([])
  })
})

// Scene (#261): the player's Zoroark has the name of the member it copies, so the log names no one
// else at its send-in, and only the species on that line tells that it poses.
describe.each([
  {
    scene: 'that leads in disguise',
    copied: 'Dragonite',
    party: (zoroark: PokemonSet) => [zoroark, splash('Skarmory'), splash('Dragonite')],
    turns: [['move 1', 'move 1']] as [string, string][],
  },
  {
    scene: 'that Black 2 shows undisguised',
    copied: 'Starmie',
    party: (zoroark: PokemonSet) => [splash('Starmie'), splash('Skarmory'), zoroark],
    turns: [
      ['switch 3', 'move 2'],
      ['move 1', 'move 1'],
    ] as [string, string][],
  },
])('a Zoroark named like the member it copies, $scene', ({ copied, party, turns }) => {
  const own = played(party(ZOROARK), [HITTER], ...turns)
  const named = played(party({ ...ZOROARK, name: copied }), [HITTER], ...turns)
  const told = ({ rows }: ReturnType<typeof played>) => rows.map(({ kind }) => kind)
  const ordered = ({ commands }: ReturnType<typeof played>) =>
    commands.map(({ command, args }) => `${command} ${args.join()}`)

  it('has the rows and the order of pictures of one with its own name', () => {
    expect(told(named)).toEqual(told(own))
    expect(ordered(named)).toEqual(ordered(own))
    expect(named.disguises).toEqual(own.disguises)
  })
})

// Scene: the row of the send-in names Zoroark by the name it shares with Starmie.
it('says which Pokémon Showdown shows where Zoroark has its name', () => {
  const zoroark = { ...ZOROARK, name: 'Starmie' }
  const { rows } = played(
    [splash('Starmie'), splash('Skarmory'), zoroark],
    [HITTER],
    ['switch 3', 'move 2'],
  )
  expect(rows.map(({ detail }) => detail)).toEqual([
    'the game shows Starmie undisguised, where Showdown shows the Pokémon of that name',
  ])
})

// Scene: it comes back after the break, and the game's command before the send-in disguises it
// again.
it('disguises the player’s Zoroark again at its next send-in', () => {
  const battle = played(
    [ZOROARK, splash('Skarmory'), splash('Dragonite')],
    [HITTER],
    ['move 1', 'move 1'],
    ['switch 2', 'move 2'],
    ['switch 2', 'move 2'],
    ['move 1', 'move 1'],
  )
  expect(breaks(battle)).toHaveLength(4)
  expect(battle.rows).toEqual([])
})

// Scene: the foe's Zoroark loses its disguise; the game holds the Pokémon it posed as.
it('keeps the far side’s row at the end of a disguise', () => {
  const battle = played(
    [HITTER],
    [ZOROARK, splash('Skarmory'), splash('Dragonite')],
    ['move 1', 'move 1'],
  )
  expect(breaks(battle)).toEqual([])
  expect(battle.rows).toContainEqual({
    text: '|replace|p2a: Zoroark|Zoroark, M',
    kind: 'line',
    detail: disguiseDetail(),
  })
})
