// The sprites in the catch-up of a jump to a turn (#223). A send-out costs about nine frames of the
// game's skip and a doll about fifty, so the catch-up leaves out each display of a stay that is
// over by the turn. A stay is the time from a Pokémon's send-out at a position to its recall or
// faint, and Ally Switch takes it along to the other position.
// What binds the choice is pokebw2's C: SC_FAINT clears the Pokémon's own state, so each one stays,
// and it takes a sprite away without a check for none (BtlvMcss_Remove), as SC_ILLUSION_BREAK
// changes one. Any sprite does, so an older one stands in for a stay that is over, and a send-out
// comes back where none stands. SC_TRANSFORM changes the Pokémon and its picture (#262). The client
// drops both as the stay ends, so the copy of a stay that is over stays out, but for one that ended
// by a Baton Pass: the next Pokémon took the stat stages that came with it. Pure.
import type { ServerCommand } from '../server-cmd.ts'
import { hideMon } from './hidden.ts'
import type { Places } from './jump-places.ts'

/** A stay: whether it is over, whether a command needs its sprite, and its last displays. */
interface Stay {
  over: boolean
  needed: boolean
  /** The place among the commands of the doll that still stands. */
  doll?: number | undefined
  /** The place of the command that put the Pokémon out of sight, while it is. */
  hidden?: number | undefined
  /** Whether a Baton Pass handed on what its Transform copied. */
  passed?: boolean
}

/** SC_RECALL's effect that takes the sprite at once. */
const AT_ONCE = 0

const recall = (pos: number): ServerCommand => ({ command: 'SC_RECALL', args: [pos, AT_ONCE] })

const [, HIDES] = hideMon(0).args

/** The stay at each position, the stay that each send-out opens and that each Transform changes, by
 * the command's place, and the stay in which each Pokémon transformed last, by its mon ID. */
interface Stays {
  readonly at: Map<number, Stay>
  readonly opened: Map<number, Stay>
  readonly turned: Map<number, Stay>
  readonly copies: Map<number, Stay>
}

type Step = (command: ServerCommand, at: number) => void

const newStay = (): Stay => ({ over: false, needed: false })

/** Swaps the values of two positions. */
function trade<T>(map: Map<number, T>, [, first = NaN, second = NaN]: readonly number[]) {
  const [a, b] = [map.get(first), map.get(second)]
  if (a === undefined || b === undefined) throw new Error('SC_SWAP_POS names no two positions')
  map.set(first, b)
  map.set(second, a)
}

/** What each command of a place does to the stays. */
function stayRules(stays: Stays, places: Places): Readonly<Record<string, Step>> {
  const stay = (pos: number | undefined) => stays.at.get(pos ?? NaN)
  const change = (pos: number | undefined, to: Partial<Stay>) => {
    Object.assign(stay(pos) ?? {}, to)
  }
  return {
    SC_SEND_OUT: ({ args: [client = NaN, index = NaN] }, at) => {
      const opened = newStay()
      stays.opened.set(at, opened)
      stays.copies.delete(places.at(client, index) ?? NaN)
      stays.at.set(places.posAt(client, index), opened)
    },
    SC_RECALL: ({ args: [pos] }) => {
      change(pos, { over: true })
    },
    SC_FAINT: ({ args: [monId] }) => {
      change(places.posOf(monId), { over: true, needed: true })
    },
    SC_ILLUSION_BREAK: ({ args: [monId] }) => {
      change(places.posOf(monId), { needed: true })
    },
    SC_TRANSFORM: ({ args: [monId = NaN] }, at) => {
      const turned = stay(places.posOf(monId))
      if (turned === undefined) return
      stays.turned.set(at, turned)
      stays.copies.set(monId, turned)
    },
    SC_OP_BATON_PASS: ({ args: [from = NaN] }) => {
      Object.assign(stays.copies.get(from) ?? {}, { passed: true, needed: true })
    },
    SC_SWAP_POS: ({ args }) => {
      for (const pos of args.slice(1)) if (stay(pos)?.over === false) change(pos, { needed: true })
      trade(stays.at, args)
    },
    SC_SUBSTITUTE_CREATE: ({ args: [pos] }, at) => {
      change(pos, { doll: at })
    },
    SC_SUBSTITUTE_DELETE: ({ args: [pos] }) => {
      change(pos, { doll: undefined })
    },
    SC_SET_MON_VISIBLE: ({ args: [monId, hides] }, at) => {
      change(places.posOf(monId), { hidden: hides === HIDES ? at : undefined })
    },
  }
}

/** The stays of `commands`, from the places at the replay's start. */
function staysOf(commands: readonly ServerCommand[], places: Places): Stays {
  const stays: Stays = {
    at: new Map(places.standing().map(([pos]) => [pos, newStay()])),
    opened: new Map(),
    turned: new Map(),
    copies: new Map(),
  }
  const rules = stayRules(stays, places)
  commands.forEach((command, at) => {
    places.follow(command)
    rules[command.command]?.(command, at)
  })
  return stays
}

/** The displays of places that the catch-up keeps, for the turn's start to show what the whole
 * replay shows there. */
export interface KeptDisplays {
  /** The commands to send at `at`, the place of the display `command` among the commands. */
  sent(command: ServerCommand, at: number): readonly ServerCommand[]
  /** The recalls after the last command, for the places that stand empty. */
  atEnd(): readonly ServerCommand[]
}

/** The kept displays of `commands`; `start` gives the places at the replay's start anew, and `now`
 * is the caller's own, which follows each command before `sent` sees it. */
export function keptDisplays(
  commands: readonly ServerCommand[],
  start: () => Places,
  now: Places,
): KeptDisplays {
  const stays = staysOf(commands, start())
  const last = [...stays.at.values()].filter(({ over }) => !over)
  const displays = new Set(last.flatMap(({ doll, hidden }) => [doll, hidden]))
  /** Whether a sprite stands at each position of the catch-up. */
  const sprites = new Map(now.standing().map(([pos]) => [pos, true]))
  /** Whether the client still needs the Transform at `at`. */
  const stands = (at: number) => {
    const turned = stays.turned.get(at)
    return turned?.over === false || turned?.passed === true
  }
  const sendOut: KeptDisplays['sent'] = (command, at) => {
    const { over, needed } = stays.opened.get(at) ?? newStay()
    const pos = now.posAt(command.args[0] ?? NaN, command.args[1] ?? NaN)
    const stands = sprites.get(pos) === true
    if (over && (stands || !needed)) return []
    sprites.set(pos, true)
    return stands ? [recall(pos), command] : [command]
  }
  return {
    sent(command, at) {
      const { command: name, args } = command
      if (name === 'SC_SEND_OUT') return sendOut(command, at)
      if (name === 'SC_RECALL') return []
      if (name === 'SC_TRANSFORM') return stands(at) ? [command] : []
      if (name === 'SC_FAINT') sprites.set(now.posOf(args[0]) ?? NaN, false)
      if (name === 'SC_SWAP_POS') trade(sprites, args)
      const always = ['SC_FAINT', 'SC_SWAP_POS', 'SC_ILLUSION_BREAK'].includes(name)
      return always || displays.has(at) ? [command] : []
    },
    atEnd: () =>
      [...stays.at].flatMap(([pos, { over }]) =>
        over && sprites.get(pos) === true ? [recall(pos)] : [],
      ),
  }
}
