// The jump to a turn in Black 2 (#223): the catch-up, the server commands that bring the near client
// from the state at turn 1's start to the start of a later turn. The game's own skip plays them, the
// procedure with which a recorded battle goes to a chapter, so each kept command changes the client
// as it does in the whole replay (jump-commands.ts). The displays that a later one undoes stay out
// (jump-stays.ts), and each HP box takes its bar and icon last. The replay's own blocks go on from
// the turn. Pure: every number of the game comes in from build/gen5/bw2.json.
import { blockRoom } from '../adapter.ts'
import { packCommands, type ServerCommand } from '../server-cmd.ts'
import { battleConstant } from './effect-scene.ts'
import { jumpRule } from './jump-commands.ts'
import { type Places, placesOf, type StartedReplay } from './jump-places.ts'
import { keptDisplays } from './jump-stays.ts'
import type { Gen5Block, Gen5Replay, ReplayNumbers } from './replay.ts'
import { NO_LINE } from './switch-out.ts'

/** A jump to the start of a turn: the catch-up's blocks, `j1`, `j2` and on, and the place of the
 * turn's first block among the replay's own. */
export interface Jump {
  readonly blocks: readonly Gen5Block[]
  readonly from: number
}

/** The turn a jump goes to, with the turn of each of the replay's blocks and the battle's last
 * turn, which has no block where the log ends right at its line (block-turns.ts). */
export interface JumpTo {
  turns: readonly number[]
  turn: number
  last?: number
}

/** The place of the first block of `turn`, the end of the blocks for a last turn without one. */
function firstBlockOf({ turns, turn, last = 0 }: JumpTo, blocks: number): number {
  const from = turns.findIndex((one) => one >= turn)
  if (from !== -1) return from
  if (turn > last) throw new Error(`the replay has no turn ${String(turn)}`)
  return blocks
}

/** The commands of the catch-up that may take frames, and how many of them one block holds: a
 * block that stands still names its place, and none runs into the limit of a block. */
const WAITING_PER_BLOCK = 32
const waits = ({ command }: ServerCommand) => jumpRule(command) === 'place'

/** The command as a skip takes it: a send-out without its line and a weather's end as the start of
 * no weather, since a skip waits for both lines. BtlField_ClearWeather sets the turns to 0. */
function skipped(command: ServerCommand, numbers: Pick<ReplayNumbers, 'battle'>): ServerCommand {
  const { command: name, args } = command
  if (name === 'SC_SEND_OUT') return { command: name, args: [...args.slice(0, -1), NO_LINE] }
  if (name !== 'SC_WEATHER_END') return command
  const none = battleConstant({ numbers }, 'BTL_WEATHER_NONE')
  return { command: 'SC_WEATHER_START', args: [none, 0] }
}

const HP_OPS: ReadonlySet<string> = new Set(['SC_OP_SUBTRACT_HP', 'SC_OP_ADD_HP', 'SC_OP_ZERO_HP'])

/** What each HP box shows beyond the Pokémon as the box came up: a bar that moved since, and the
 * last icon. The game draws a box anew at a send-out, a swap of places and the end of a disguise. */
function boxes(places: Places) {
  const bars = new Set<number>()
  const icons = new Map<number, ServerCommand>()
  const anew = (monId: number | undefined) => {
    bars.delete(monId ?? NaN)
    icons.delete(monId ?? NaN)
  }
  return {
    follow(command: ServerCommand) {
      const { command: name, args } = command
      const [first = NaN, index] = args
      if (HP_OPS.has(name)) bars.add(first)
      if (name === 'SC_SET_GAUGE_STATUS') icons.set(first, command)
      if (name === 'SC_SEND_OUT') anew(places.at(first, index))
      if (name === 'SC_ILLUSION_BREAK' || name === 'SC_FAINT') anew(first)
      if (name !== 'SC_SWAP_POS') return
      for (const [pos, monId] of places.standing()) if (args.slice(1).includes(pos)) anew(monId)
    },
    /** The bar and the icon of each Pokémon in place that need one. */
    atEnd: (): ServerCommand[] =>
      places.standing().flatMap(([, monId]) => {
        const icon = icons.get(monId)
        const bar = { command: 'SC_UPDATE_HP_GAUGE', args: [monId] }
        return [...(bars.has(monId) ? [bar] : []), ...(icon ? [icon] : [])]
      }),
  }
}

/** The commands that bring the client from the replay's start to where `commands` leave it. */
export function catchUp(
  commands: readonly ServerCommand[],
  numbers: Pick<ReplayNumbers, 'battle'>,
  replay: StartedReplay,
): ServerCommand[] {
  const start = () => placesOf(numbers, replay)
  const places = start()
  const displays = keptDisplays(commands, start, places)
  const box = boxes(places)
  const kept = commands.flatMap((command, at) => {
    const rule = jumpRule(command.command)
    places.follow(command)
    box.follow(command)
    if (rule === 'keep') return [command]
    return rule === 'place' ? displays.sent(command, at) : []
  })
  return [...kept, ...displays.atEnd(), ...box.atEnd()].map((command) => skipped(command, numbers))
}

/** `commands` in blocks that each fit the adapter and the client's queue. */
function packed(commands: readonly ServerCommand[], numbers: ReplayNumbers): Gen5Block[] {
  const room = blockRoom(numbers)
  const blocks: ServerCommand[][] = []
  let bytes = Infinity
  let waiting = 0
  for (const command of commands) {
    const size = packCommands(numbers, [command]).length
    const wait = waits(command) ? 1 : 0
    if (bytes + size > room || waiting + wait > WAITING_PER_BLOCK) {
      blocks.push([])
      bytes = 0
      waiting = 0
    }
    blocks.at(-1)?.push(command)
    bytes += size
    waiting += wait
  }
  return blocks.map((list, i) => ({ name: `j${String(i + 1)}`, lines: [], commands: list }))
}

/**
 * The jump from the state at turn 1's start to the start of a turn of `replay`. Turn 1 has no
 * catch-up. A printed page falls away whole: a skip formats no line, so the page would never come
 * up. Throws by name on a turn past the last one and on a command with no rule.
 */
export function jumpTo(
  replay: Pick<Gen5Replay, 'blocks'> & StartedReplay,
  to: JumpTo,
  numbers: ReplayNumbers,
): Jump {
  if (to.turn <= 1) return { blocks: [], from: 0 }
  const from = firstBlockOf(to, replay.blocks.length)
  const before = replay.blocks.slice(0, from).filter(({ print }) => print === undefined)
  const commands = before.flatMap((block) => block.commands)
  return { blocks: packed(catchUp(commands, numbers, replay), numbers), from }
}
