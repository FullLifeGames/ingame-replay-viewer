// The hand-made battle of the menu spike (#175): seven turns in which the player picks each time in
// Black 2's own menu, and the log's lines after a pick are what it leads to. In turn 5 the script
// refuses the first pick and prints why, in turn 6 it closes the menu from outside. The whole log becomes
// one Gen 5 replay, and its blocks fall to the choice whose lines they show. The near party holds
// what a player's own has, as the party list shows its level and HP in numbers. Pure:
// scripts/gen5-menu.ts loads this module through Vite's module runner, as src/script/ needs it, and
// plays it. Thrown away with the script, or kept by #177's word.
import { gen5, gen5Move, moveEntry } from '../src/gen5/backend/names.ts'
import { buildGen5Replay, type Gen5Replay, type ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { clientOf, monIdOf } from '../src/gen5/backend/slots.ts'
import type { Button } from '../src/gen5/macro.ts'
import type { PrintNumbers } from '../src/gen5/backend/printed.ts'
import { type Menu, refusalBlocks, setPp } from '../src/gen5/menu.ts'
import type { ServerCommand } from '../src/gen5/server-cmd.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { HP_SCALE } from '../src/script/hp-scale.ts'
import { type Tap, tapsOf } from './gen5-menu-touch.ts'

/** The near party in party order, with the four moves of each. */
const NEAR = [
  ['Starmie', ['Surf', 'Ice Beam', 'Psychic', 'Thunderbolt']],
  ['Flygon', ['Earthquake', 'U-turn', 'Dragon Claw', 'Roost']],
  ['Politoed', ['Scald', 'Ice Beam', 'Protect', 'Hypnosis']],
  ['Ferrothorn', ['Power Whip', 'Gyro Ball', 'Leech Seed', 'Spikes']],
] as const

type NearName = (typeof NEAR)[number][0]

/** The log up to the first choice. */
const START = [
  '|gametype|singles',
  '|player|p1|Ann||',
  '|player|p2|Bo||',
  '|gen|5',
  '|tier|[Gen 5] Custom Game',
  '|clearpoke',
  '|poke|p1|Starmie|item',
  '|poke|p1|Flygon, M|item',
  '|poke|p1|Politoed, M|item',
  '|poke|p1|Ferrothorn, M|item',
  '|poke|p2|Snorlax, L20, M|item',
  '|poke|p2|Lapras, L20, F|item',
  '|poke|p2|Swampert, L20, M|item',
  '|teampreview',
  '|teamsize|p1|4',
  '|teamsize|p2|3',
  '|start',
  '|switch|p1a: Starmie|Starmie|100/100',
  '|switch|p2a: Snorlax|Snorlax, L20, M|100/100',
  '|turn|1',
]

/** A move by its name, or a switch with its party slot in the order of now. */
type Pick = { readonly move: string } | { readonly switch: NearName; readonly slot: number }

/** A menu, who stands in front as it opens, the pick, and the log's lines it leads to; a move the
 * script refuses first with its reason, or a menu it closes from outside, the game picking. */
interface Choice {
  readonly menu: Menu
  readonly front: NearName
  readonly pick: Pick
  readonly lines: readonly string[]
  readonly refused?: { readonly move: string; readonly reason: string }
  readonly closed?: true
}

/** Ferrothorn's move and Snorlax's, to the next turn. */
const exchange = (move: string, far: number, near: number, turn: number) => [
  '|',
  `|move|p1a: Ferrothorn|${move}|p2a: Snorlax`,
  `|-damage|p2a: Snorlax|${String(far)}/100`,
  '|move|p2a: Snorlax|Body Slam|p1a: Ferrothorn',
  '|-resisted|p1a: Ferrothorn',
  `|-damage|p1a: Ferrothorn|${String(near)}/100`,
  '|',
  '|upkeep',
  `|turn|${String(turn)}`,
]

export const MENU_CHOICES: readonly Choice[] = [
  {
    menu: 'turn',
    front: 'Starmie',
    pick: { move: 'Surf' },
    lines: [
      '|',
      '|move|p1a: Starmie|Surf|p2a: Snorlax',
      '|-damage|p2a: Snorlax|80/100',
      '|move|p2a: Snorlax|Body Slam|p1a: Starmie',
      '|-damage|p1a: Starmie|0 fnt',
      '|faint|p1a: Starmie',
      '|',
      '|upkeep',
    ],
  },
  {
    menu: 'fainted',
    front: 'Starmie',
    pick: { switch: 'Flygon', slot: 1 },
    lines: ['|', '|switch|p1a: Flygon|Flygon, M|100/100', '|turn|2'],
  },
  {
    menu: 'turn',
    front: 'Flygon',
    pick: { move: 'U-turn' },
    lines: ['|', '|move|p1a: Flygon|U-turn|p2a: Snorlax', '|-damage|p2a: Snorlax|70/100'],
  },
  {
    menu: 'midTurn',
    front: 'Flygon',
    pick: { switch: 'Politoed', slot: 2 },
    lines: [
      '|',
      '|switch|p1a: Politoed|Politoed, M|100/100|[from] U-turn',
      '|move|p2a: Snorlax|Body Slam|p1a: Politoed',
      '|-damage|p1a: Politoed|60/100',
      '|',
      '|upkeep',
      '|turn|3',
    ],
  },
  {
    menu: 'turn',
    front: 'Politoed',
    pick: { switch: 'Ferrothorn', slot: 3 },
    lines: [
      '|',
      '|switch|p1a: Ferrothorn|Ferrothorn, M|100/100',
      '|move|p2a: Snorlax|Body Slam|p1a: Ferrothorn',
      '|-resisted|p1a: Ferrothorn',
      '|-damage|p1a: Ferrothorn|90/100',
      '|',
      '|upkeep',
      '|turn|4',
    ],
  },
  {
    menu: 'turn',
    front: 'Ferrothorn',
    pick: { move: 'Power Whip' },
    lines: exchange('Power Whip', 45, 80, 5),
  },
  {
    menu: 'turn',
    front: 'Ferrothorn',
    pick: { move: 'Gyro Ball' },
    refused: {
      move: 'Leech Seed',
      reason: "Ferrothorn can't use Leech Seed now. Pick another move.",
    },
    lines: exchange('Gyro Ball', 25, 70, 6),
  },
  {
    menu: 'turn',
    front: 'Ferrothorn',
    pick: { move: 'Power Whip' },
    closed: true,
    lines: exchange('Power Whip', 15, 60, 7),
  },
  {
    menu: 'turn',
    front: 'Ferrothorn',
    pick: { move: 'Gyro Ball' },
    lines: exchange('Gyro Ball', 5, 50, 8),
  },
]

const slotOf = (name: NearName) => NEAR.findIndex(([species]) => species === name)
const movesOf = (name: NearName): readonly string[] => NEAR[slotOf(name)]?.[1] ?? []

/** The keys from place 0 of a grid of two columns, as the moves and the party stand. */
const gridKeys = (place: number): Button[] => [
  ...Array.from({ length: Math.floor(place / 2) }, () => 'Down' as const),
  ...(place % 2 === 1 ? (['Right'] as const) : []),
]

/** The pick's kind and its place: the move's among the front's four, or the party slot. */
const placeOf = ({ front, pick }: Omit<Choice, 'lines'>) =>
  'move' in pick
    ? { kind: 'move' as const, place: movesOf(front).indexOf(pick.move) }
    : { kind: 'switch' as const, place: pick.slot }

/** The keys that lead to the choice's pick, one at a time: X wakes the cursor and does nothing
 * else, Up and Left lead to a screen's first button, and a party Pokémon's own page stands on
 * the switch. */
function keysOf(choice: Omit<Choice, 'lines'>): Button[] {
  const { kind, place } = placeOf(choice)
  if (kind === 'move') return ['X', 'Up', 'A', 'X', 'Up', 'Left', ...gridKeys(place), 'A']
  const list: Button[] = [...gridKeys(place), 'A', 'A']
  return choice.menu === 'turn' ? ['X', 'Up', 'Right', 'A', ...list] : list
}

/** The commands that set the front's PP before choice `at`, each move's as the log's uses leave
 * it. The first menu is open before a block can play. */
function ppOf(at: number, { monIds, single }: ReplayNumbers['battle']): ServerCommand[] {
  const choice = MENU_CHOICES[at]
  if (at === 0 || choice?.menu !== 'turn') return []
  const { front } = choice
  const monId = monIdOf(monIds, clientOf(single, 'near'), slotOf(front))
  const past = MENU_CHOICES.slice(0, at)
  return movesOf(front).flatMap((name, move) => {
    const { pp: maxpp } = moveEntry(name)
    const used = past.filter((one) => one.front === front && 'move' in one.pick)
    const uses = used.filter(({ pick }) => 'move' in pick && pick.move === name).length
    return setPp({ monId, move }, { pp: maxpp - uses, maxpp })
  })
}

/** A menu to open, what the player picks there and how, and the blocks that play then. */
export interface Update {
  readonly menu: Menu
  /** `move Surf`, `switch Flygon`. */
  readonly pick: string
  readonly keys: readonly Button[]
  readonly taps: readonly Tap[]
  readonly pp: readonly ServerCommand[]
  readonly blocks: Gen5Replay['blocks']
  /** The pick refused first, the keys to it and the printed blocks of its reason. */
  readonly refused?:
    { pick: string; keys: readonly Button[]; blocks: Refusal['blocks'] } | undefined
  readonly closed?: true | undefined
}

type Refusal = ReturnType<typeof refusalBlocks>

/** The refused pick of a choice, by name, its keys and the blocks that print its reason. */
function refusalOf(choice: Choice, numbers: PrintNumbers): Update['refused'] {
  if (choice.refused === undefined) return undefined
  const { move, reason } = choice.refused
  const { blocks, fallbacks } = refusalBlocks(numbers, reason)
  if (fallbacks.length > 0) throw new Error(`the font lacks a character of: ${reason}`)
  return { pick: `move ${move}`, keys: keysOf({ ...choice, pick: { move } }), blocks }
}

/** More experience than any species needs for level 100. The game computes a party Pokémon's
 * level from it as the party list opens, and the backend writes none. */
const FULL_EXP = 2_000_000

/** The near party as a player's own: four moves each, the experience of level 100 and the max HP
 * that the party list computes. */
function ownParty(replay: Gen5Replay): Gen5Replay['parties']['player'] {
  return replay.parties.player.map((mon, slot) => {
    const [species, names] = NEAR[slot] ?? ['', []]
    const base = gen5.species.get(species)?.baseStats.hp ?? 0
    const maxHp = gen5.stats.calc('hp', base, mon.ivs?.hp, 0, mon.level)
    const moves = names.map((name) => ({
      move: gen5Move(name),
      pp: moveEntry(name).pp,
      ppUps: 0,
    }))
    return { ...mon, moves, exp: FULL_EXP, hp: maxHp, maxHp }
  })
}

const HP_COMMANDS: ReadonlySet<string> = new Set(['SC_OP_SUBTRACT_HP', 'SC_OP_ADD_HP'])

/** The replay with the near party as a player's own, and its HP commands on each one's max HP. */
function withOwnParty(replay: Gen5Replay, { monIds, single }: ReplayNumbers['battle']): Gen5Replay {
  const player = ownParty(replay)
  const client = clientOf(single, 'near')
  const maxHps = new Map(player.map(({ maxHp }, slot) => [monIdOf(monIds, client, slot), maxHp]))
  const scaled = (command: ServerCommand): ServerCommand => {
    const [monId = 0, amount = 0] = command.args
    const maxHp = maxHps.get(monId)
    if (maxHp === undefined || !HP_COMMANDS.has(command.command)) return command
    return { ...command, args: [monId, Math.round((amount * maxHp) / HP_SCALE)] }
  }
  const blocks = replay.blocks.map((one) => ({ ...one, commands: one.commands.map(scaled) }))
  return { ...replay, blocks, parties: { ...replay.parties, player } }
}

/** The battle as one replay, and an update per choice with the blocks that show its lines. */
export function menuBattle(numbers: ReplayNumbers & PrintNumbers): {
  replay: Gen5Replay
  updates: Update[]
} {
  const log = [...START, ...MENU_CHOICES.flatMap(({ lines }) => lines)]
  const script = buildBattleScript(`${log.join('\n')}\n`)
  const replay = withOwnParty(buildGen5Replay(script, numbers, 'menu-spike'), numbers.battle)
  let start = START.length
  const updates = MENU_CHOICES.map((choice, at) => {
    const from = start
    start += choice.lines.length
    const { pick, menu, closed } = choice
    return {
      menu,
      pick: 'move' in pick ? `move ${pick.move}` : `switch ${pick.switch}`,
      keys: keysOf(choice),
      taps: tapsOf(menu, placeOf(choice)),
      pp: ppOf(at, numbers.battle),
      refused: refusalOf(choice, numbers),
      closed,
      blocks: replay.blocks.filter(({ lines }) =>
        lines.every((line) => line >= from && line < start),
      ),
    }
  })
  return { replay, updates }
}
