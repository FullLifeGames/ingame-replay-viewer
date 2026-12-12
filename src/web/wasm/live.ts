// The live block that the interpreter keeps in gReplayLive (rom/gen3/include/replay_live.h): its
// layout read from the header's defines, one reading of it from memory, and the page's one write,
// the close word. DOM-free, as progress.ts.
import { readNumberDefine } from './defines.ts'

interface LiveOffsets {
  menu: number
  close: number
  state: number
  end: number
  slot: number
  tera: number
}

/** The live block's states and ends, by the names of replay_live.h's defines. */
export const STATE_NAMES = ['idle', 'open', 'ended'] as const
export const END_NAMES = ['none', 'move', 'switch', 'bag', 'run', 'closed'] as const

type LiveState = (typeof STATE_NAMES)[number]
type LiveEnd = (typeof END_NAMES)[number]

export interface LiveLayout {
  /** sizeof(struct ReplayLive). */
  size: number
  offsets: LiveOffsets
  states: Record<LiveState, number>
  ends: Record<LiveEnd, number>
}

/** gReplayLive at one moment. */
export interface Live {
  /** The number of the last menu that opened, from 1; 0 before the first. */
  menu: number
  /** The menu number the page asked to close. */
  close: number
  state: LiveState
  end: LiveEnd
  /** A move's place 0 to 3, or the party slot 0 to 5. */
  slot: number
  tera: boolean
}

const define = (headerText: string, name: string) =>
  readNumberDefine(headerText, 'replay_live.h', name)

function readNames<K extends string>(
  headerText: string,
  group: string,
  names: readonly K[],
): Record<K, number> {
  const entries = names.map((name) => [name, define(headerText, `${group}_${name.toUpperCase()}`)])
  return Object.fromEntries(entries) as Record<K, number>
}

export function readLiveLayout(headerText: string): LiveLayout {
  return {
    size: define(headerText, 'REPLAY_LIVE_SIZE'),
    offsets: readNames(headerText, 'REPLAY_LIVE_OFFSET', [
      'menu',
      'close',
      'state',
      'end',
      'slot',
      'tera',
    ] as const),
    states: readNames(headerText, 'REPLAY_LIVE_STATE', STATE_NAMES),
    ends: readNames(headerText, 'REPLAY_LIVE_END', END_NAMES),
  }
}

function nameOf<K extends string>(values: Record<K, number>, value: number, what: string): K {
  const found = (Object.keys(values) as K[]).find((name) => values[name] === value)
  if (found === undefined) throw new Error(`live block: ${what} ${String(value)} is no ${what}`)
  return found
}

/** The live block at byte `at` of `memory`. */
export function readLive(memory: Uint8Array, at: number, layout: LiveLayout): Live {
  const view = new DataView(memory.buffer, memory.byteOffset + at, layout.size)
  const { offsets } = layout
  return {
    menu: view.getUint16(offsets.menu, true),
    close: view.getUint16(offsets.close, true),
    state: nameOf(layout.states, view.getUint8(offsets.state), 'state'),
    end: nameOf(layout.ends, view.getUint8(offsets.end), 'end'),
    slot: view.getUint8(offsets.slot),
    tera: view.getUint8(offsets.tera) !== 0,
  }
}

/** Asks the interpreter to close the menu with this number: writes the close word. */
export function closeMenu(memory: Uint8Array, at: number, layout: LiveLayout, menu: number): void {
  new DataView(memory.buffer, memory.byteOffset + at, layout.size).setUint16(
    layout.offsets.close,
    menu,
    true,
  )
}
