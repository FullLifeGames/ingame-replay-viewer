// The keys of the Emerald page (#193): which keyboard key presses which button of the game, and
// how long a press holds its bit. The table is mGBA's default layout (O7) except for L, which is
// the C key here (#194), since mGBA's L sits on A. The page draws its key table from the same list
// that the code reads, so the two never differ. A press holds its bit
// for HOLD_FRAMES game frames at least, so a tap that begins and ends between two frames still
// reaches the game. DOM-free: key-events.ts and main.ts wire it to the window.
import { KEY } from '../wasm/keys.ts'

/** The game frames a press holds its bit at least: the key script's hold of #191's module check. */
export const HOLD_FRAMES = 4

type Button = keyof typeof KEY

/** One key of the keyboard and the button it presses. */
export interface KeyRow {
  /** The key's `KeyboardEvent.code`. */
  readonly code: string
  readonly key: Button
  /** The key as the table names it. */
  readonly shown: string
  /** The game's button as the table names it. */
  readonly button: string
  /** What the button does in a battle's menu. */
  readonly does: string
}

export const KEY_TABLE: readonly KeyRow[] = [
  { code: 'ArrowUp', key: 'UP', shown: 'Arrow up', button: 'Up', does: 'Moves the cursor up.' },
  {
    code: 'ArrowDown',
    key: 'DOWN',
    shown: 'Arrow down',
    button: 'Down',
    does: 'Moves the cursor down.',
  },
  {
    code: 'ArrowLeft',
    key: 'LEFT',
    shown: 'Arrow left',
    button: 'Left',
    does: 'Moves the cursor left.',
  },
  {
    code: 'ArrowRight',
    key: 'RIGHT',
    shown: 'Arrow right',
    button: 'Right',
    does: 'Moves the cursor right.',
  },
  { code: 'KeyX', key: 'A', shown: 'X', button: 'A', does: 'Confirms a pick.' },
  { code: 'KeyZ', key: 'B', shown: 'Z', button: 'B', does: 'Goes back.' },
  {
    code: 'Enter',
    key: 'START',
    shown: 'Enter',
    button: 'Start',
    does: 'In the move menu, switches Mega Evolution, a Z-Move, Dynamax or Terastallization on or off. In a double’s action menu, switches between HP bars and numbers.',
  },
  {
    code: 'KeyC',
    key: 'L',
    shown: 'C',
    button: 'L',
    does: 'In the move menu, shows what a move does.',
  },
  {
    code: 'Backspace',
    key: 'SELECT',
    shown: 'Backspace',
    button: 'Select',
    does: 'Does nothing in a battle.',
  },
]

const BY_CODE = new Map(KEY_TABLE.map((row) => [row.code, row.key]))

/** The keys the player holds, as bits of the game's KEYINPUT (wasm/keys.ts's KEY). */
export function keyHolder() {
  /** The keys that stand down on the keyboard. */
  const down = new Set<Button>()
  /** The frame from which a key that went up no longer counts as held. */
  const until = new Map<Button, number>()
  return {
    /** A key went down at game frame `frame`; false when the page reads no such key. */
    press: (code: string, frame: number): boolean => {
      const key = BY_CODE.get(code)
      if (key === undefined) return false
      down.add(key)
      until.set(key, frame + HOLD_FRAMES)
      return true
    },
    /** Whether the page reads this key at all; presses nothing. */
    knows: (code: string): boolean => BY_CODE.has(code),
    /** A key went up; false when it was not down. */
    lift: (code: string): boolean => {
      const key = BY_CODE.get(code)
      return key !== undefined && down.delete(key)
    },
    /** The bits to write at game frame `frame`: the keys down, and the ones lifted too soon. */
    bits: (frame: number): number => {
      let held = 0
      for (const [key, end] of until) {
        if (down.has(key) || frame < end) held |= KEY[key]
        else until.delete(key)
      }
      return held
    },
    /** Lets every key go at once. */
    reset: (): void => {
      down.clear()
      until.clear()
    },
  }
}

export type KeyHolder = ReturnType<typeof keyHolder>
