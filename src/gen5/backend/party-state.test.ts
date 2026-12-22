import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { logLine } from '../../script/lines.ts'
import { DOUBLES_NEXT, doublesScriptOf, refIn } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { partyState } from './party-state.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS } from './replay.fixtures.ts'
import { partyOrder } from './slots.ts'

/** The line of the send-in after `|turn|1` in a short double. */
const NEXT_D = DOUBLES_NEXT + 1

// Scene: Bob's Zoroark comes in as Terrakion at 1/100 and Stealth Rock faints it, so no
// `|replace|` line ends the disguise; the real Terrakion comes in later at full HP
// (smogtours-gen5ou-996395). The game holds Terrakion in place and takes its HP to 0.
describe('a faint under a disguise that the log never ends', () => {
  const FAINT = [
    '|drag|p2a: Terrakion|Terrakion|1/100',
    '|-damage|p2a: Terrakion|0 fnt|[from] Stealth Rock',
    '|faint|p2a: Terrakion',
    '|',
    '|upkeep',
  ]
  const TYRANITAR = '|switch|p2a: Tyranitar|Tyranitar, M|100/100'
  const TERRAKION = '|switch|p2a: Terrakion|Terrakion|100/100'

  /** Bob's team of `bench` behind Tyranitar, and the commands by log line after `|turn|1`. */
  const writtenWith = (bench: readonly string[], ...lines: string[]) => {
    const head = [
      '|gen|5',
      '|player|p1|Alice|1|',
      '|player|p2|Bob|2|',
      '|teamsize|p1|1',
      `|teamsize|p2|${String(bench.length + 1)}`,
      '|poke|p1|Dugtrio, M|item',
      ...['Tyranitar, M', ...bench].map((one) => `|poke|p2|${one}|item`),
      '|teampreview',
      '|start',
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
      TYRANITAR,
      '|turn|1',
    ]
    const script = buildBattleScript(`${[...head, ...lines].join('\n')}\n`)
    const writes = writeScript(script, REPLAY_NUMBERS).actions.flat()
    return lines.map((_, at) =>
      writes.filter(({ line }) => line === head.length + at).flatMap(({ commands }) => commands),
    )
  }
  const fails = (species: string) => new RegExp(`the log sends in ${species}, which fainted$`)

  it('sends in the Pokémon it posed as, at the log’s HP', () => {
    const lines = [...FAINT, TYRANITAR, '|turn|2', TERRAKION]
    const commands = writtenWith(['Terrakion', 'Zoroark, M'], ...lines).at(-1) ?? []
    const names = commands.map(({ command }) => command)
    expect(names.slice(-4)).toEqual([
      'SC_OP_ADD_HP',
      'SC_OP_SETUP_ILLUSION',
      'SC_OP_SEND_IN',
      'SC_SEND_OUT',
    ])
  })

  // The game's Pokémon in place is the one that comes in, so the send-in names the front's slot.
  it('sends it in where it stands when it comes in next', () => {
    const commands = writtenWith(['Terrakion', 'Zoroark, M'], ...FAINT, TERRAKION).at(-1)
    expect(commands?.slice(-4)).toEqual([
      { command: 'SC_OP_ADD_HP', args: [11, 100] },
      { command: 'SC_OP_SETUP_ILLUSION', args: [2] },
      { command: 'SC_OP_SEND_IN', args: [2, 0, 0, 1] },
      { command: 'SC_SEND_OUT', args: [2, 0, 0, 1] },
    ])
  })

  it('refuses the Zoroark by name once the faint is its own', () => {
    const lines = [...FAINT, TYRANITAR, '|turn|2', TERRAKION, '|turn|3']
    const zoroark = '|switch|p2a: Zoroark|Zoroark, M|1/100'
    expect(() => writtenWith(['Terrakion', 'Zoroark, M'], ...lines, zoroark)).toThrow(
      fails('Zoroark'),
    )
  })

  it('refuses it by name once it fainted itself, as the disguise explains one faint', () => {
    const twice = [...FAINT, TYRANITAR, '|turn|2', TERRAKION, ...FAINT.slice(1), TYRANITAR]
    const bench = ['Terrakion', 'Zoroark, M']
    expect(() => writtenWith(bench, ...twice, '|turn|3', TERRAKION)).toThrow(fails('Terrakion'))
  })

  it.each([
    ['no Pokémon', ['Terrakion', 'Gengar, M']],
    ['two Pokémon', ['Terrakion', 'Zoroark, M', 'Zorua, M']],
  ])('refuses it by name where %s of the side can have Illusion', (_, bench) => {
    const lines = [...FAINT, TYRANITAR, '|turn|2', TERRAKION]
    expect(() => writtenWith(bench, ...lines)).toThrow(fails('Terrakion'))
  })
})

// Scene: in a double the log sends Gengar into Alice's right and names Dugtrio, the left one, as
// the Pokémon sent back; the game holds Skarmory at the right (#167).
describe('a send-in of a double that names the other position’s Pokémon', () => {
  it('refuses it by line and species', () => {
    const script = doublesScriptOf('|turn|1', '|switch|p1b: Gengar|Gengar, M|100/100')
    const right = script.events.find((event) => event.kind === 'switchIn' && event.line === NEXT_D)
    if (right?.kind !== 'switchIn') throw new Error('no send-in')
    const dugtrio = { ...refIn(script, 'near', 'Dugtrio'), position: 'left' } as const
    const party = partyState(script, partyOrder(script), 2)
    expect(() => party.sendIn({ ...right, replaces: dugtrio })).toThrow(
      new Error(`${logLine(NEXT_D)}: the log sends back Dugtrio; the game holds Skarmory in place`),
    )
  })
})

/** The log's line of Dugtrio's Ally Switch at the left, after `|turn|1`. */
const SWAP = {
  kind: 'swap',
  line: NEXT_D,
  who: { side: 'near', index: 0, position: 'left' },
  ally: { side: 'near', index: 1, position: 'right' },
} as const

// Scene: Showdown fails Ally Switch with the ally fainted, so a swap over a fainted Pokémon is no
// log of its making, and the party could not follow it.
describe('a swap that names a fainted Pokémon', () => {
  const script = doublesScriptOf('|turn|1')

  it.each(['Dugtrio', 'Skarmory'])('stops by name: %s', (name) => {
    const party = partyState(script, partyOrder(script), 2)
    party.faint(refIn(script, 'near', name))
    expect(() => {
      party.swap(SWAP)
    }).toThrow(new Error(`${logLine(NEXT_D)}: the log swaps ${name}, which fainted`))
  })
})

// Scene: Dugtrio's Ally Switch puts Dugtrio at the right and Skarmory at the left (#202). The log
// then names each by its new place: Gengar replaces Dugtrio at the right, and the refusals of a
// send-in that the game cannot follow hold by the places after the swap.
describe('the places after Ally Switch', () => {
  const script = doublesScriptOf('|turn|1', '|switch|p1b: Gengar|Gengar, M|100/100')
  const sent = script.events.find((event) => event.kind === 'switchIn' && event.line === NEXT_D)
  const swapped = () => {
    const party = partyState(script, partyOrder(script), 2)
    party.swap(SWAP)
    return party
  }
  if (sent?.kind !== 'switchIn') throw new Error('no send-in')
  const dugtrio = refIn(script, 'near', 'Dugtrio')

  it('holds each Pokémon at the other place', () => {
    const party = swapped()
    expect([party.placed(dugtrio), party.placed(refIn(script, 'near', 'Skarmory'))]).toEqual([1, 0])
    expect(party.order('far')).toEqual(partyState(script, partyOrder(script), 2).order('far'))
  })

  it('sends back the Pokémon that stands at the place now', () => {
    const replaces = { ...dugtrio, position: 'right' } as const
    expect(swapped().sendIn({ ...sent, replaces }).index).toBe(1)
  })

  it('refuses the Pokémon that stands at the other place by line and species', () => {
    const who = { ...dugtrio, position: 'left' } as const
    expect(() => swapped().sendIn({ ...sent, who })).toThrow(
      new Error(
        `${logLine(NEXT_D)}: the log sends in Dugtrio, which the game holds in place beside it`,
      ),
    )
  })
})

// Scene: Zoroark stands at Alice's right disguised as Pelipper, and the log sends the real
// Pelipper into her left (a Gen 5 Doubles OU log); the game would take Pelipper from the right
// (#167).
describe('a send-in of a double whose Pokémon the game holds at the other place', () => {
  it('refuses it by line and species', () => {
    const script = doublesScriptOf('|turn|1', '|switch|p1b: Gengar|Gengar, M|100/100')
    const right = script.events.find((event) => event.kind === 'switchIn' && event.line === NEXT_D)
    if (right?.kind !== 'switchIn') throw new Error('no send-in')
    const dugtrio = { ...refIn(script, 'near', 'Dugtrio'), position: 'right' } as const
    const party = partyState(script, partyOrder(script), 2)
    expect(() => party.sendIn({ ...right, who: dugtrio })).toThrow(
      new Error(
        `${logLine(NEXT_D)}: the log sends in Dugtrio, which the game holds in place beside it`,
      ),
    )
  })
})

// Scene: Dugtrio's U-turn brings in a Skarmory while Skarmory stands at the right, as a disguised
// Zoroark beside its copy logs it. The script holds both lines to one team member, and the game has
// that one in place (#225).
describe('a U-turn that brings in the Pokémon at the other place', () => {
  it('refuses it by line and species', () => {
    const script = doublesScriptOf(
      '|turn|1',
      '|move|p1a: Dugtrio|U-turn|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|90/100',
      '|switch|p1a: Skarmory|Skarmory, M|100/100|[from] U-turn',
    )
    expect(() => buildGen5Replay(script, REPLAY_NUMBERS, 'alike')).toThrow(
      new Error(
        `${logLine(NEXT_D + 2)}: the log sends in Skarmory, which the game holds in place beside it`,
      ),
    )
  })
})

// Scene: a log with no Team Preview, of whose six Pokémon Alice's team shows two. Stealth Rock
// faints Dugtrio, Skarmory comes in, and the log sends Dugtrio in again: a Zoroark the log never
// shows may have fainted as Dugtrio, and no member that the log shows can have posed as it
// (#195, D8). The script reads a fainted Pokémon sent in again as a new member, so the line is
// hand-cast.
describe('a fainted Pokémon sent in again where the log shows part of the team', () => {
  it('refuses it in words that name the members the log never shows', () => {
    const lines = [
      '|gen|5',
      '|player|p1|Alice|1|',
      '|player|p2|Bob|2|',
      '|teamsize|p1|6',
      '|teamsize|p2|6',
      '|start',
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
      '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
      '|turn|1',
      '|-damage|p1a: Dugtrio|0 fnt|[from] Stealth Rock',
      '|faint|p1a: Dugtrio',
      '|switch|p1a: Skarmory|Skarmory, M|100/100',
      '|turn|2',
      '|switch|p1a: Gengar|Gengar, M|100/100',
    ]
    const script = buildBattleScript(`${lines.join('\n')}\n`)
    const back = lines.length - 1
    const dugtrio = refIn(script, 'near', 'Dugtrio')
    const events = script.events.map((event) =>
      event.kind === 'switchIn' && event.line === back ? { ...event, who: dugtrio } : event,
    )
    const shown = {
      ...script,
      events,
      teams: { ...script.teams, near: script.teams.near.slice(0, 2) },
    }
    expect(() => writeScript(shown, REPLAY_NUMBERS)).toThrow(
      new Error(
        `${logLine(back)}: the log sends in Dugtrio, which fainted; the log shows 2 of the team’s 6 Pokémon, so a Zoroark it never shows may have fainted as Dugtrio`,
      ),
    )
  })
})
