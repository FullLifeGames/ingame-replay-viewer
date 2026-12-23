// The key script of a module run with a live stream (scripts/wasm-run-choose.ts, #192): for each
// CHOOSE, the keys that make Emerald's own menus give one pick, and the pick the live block must
// show afterwards. The action menu and the move menu keep their cursor between turns and do not
// wrap, so each script first walks to the top left with UP and LEFT. The party list opens on its
// first row; A on a row opens its small menu, whose first entry, SHIFT, sends the member in.
import type { KEY } from '../src/web/wasm/keys.ts'
import type { LiveMirror } from '../src/web/wasm/live-channel.ts'

type KeyName = keyof typeof KEY

/**
 * One entry of a menu's key script, `gap` frames before the next: a key pressed, or the page's
 * close word. `shot` names the frame saved just before it.
 */
export type Press =
  | { readonly key: KeyName; readonly gap: number; readonly shot?: string }
  | { readonly close: true; readonly gap: number; readonly shot?: string }

/** The end of a menu as the live block shows it. */
export interface Pick {
  readonly end: LiveMirror['end']
  readonly slot: number
  readonly tera: boolean
}

/** A menu's keys and the pick they make. */
export interface MenuKeys {
  readonly keys: readonly Press[]
  readonly want: Pick
}

/**
 * Frames: a key is held for HOLD_FRAMES (src/web/live/keys.ts), the next comes `gap` after it, `screen` after a key that opens
 * a screen (the move menu, the list's small menu), and `list` after the key that opens the list,
 * which fades in. #191's module check kept each key with these gaps.
 */
export const KEY_TIMING = { gap: 30, screen: 60, list: 180 } as const

const press = (key: KeyName, gap: number = KEY_TIMING.gap, shot?: string): Press =>
  shot === undefined ? { key, gap } : { key, gap, shot }

const toTopLeft = (shot?: string): Press[] => [press('UP', KEY_TIMING.gap, shot), press('LEFT')]

/** FIGHT, then the move at `place` (0 to 3), with START for Tera. */
export function moveKeys(place: number, tera: boolean): MenuKeys {
  const toPlace = [
    ...(place & 1 ? [press('RIGHT')] : []),
    ...(place & 2 ? [press('DOWN')] : []),
    ...(tera ? [press('START', KEY_TIMING.gap, 'moves')] : []),
  ]
  return {
    keys: [
      ...toTopLeft('action'),
      press('A', KEY_TIMING.screen),
      ...toTopLeft(tera ? undefined : 'moves'),
      ...toPlace,
      press('A', KEY_TIMING.gap, tera ? 'moves-tera' : undefined),
    ],
    want: { end: 'move', slot: place, tera },
  }
}

/** Where a member stands: its row in the list and its party slot. */
export interface MemberAt {
  readonly row: number
  readonly slot: number
}

/** The member a switch sends in. */
export interface SwitchTo extends MemberAt {
  /** A turn's menu opens the list through POKéMON; a switch's CHOOSE opens it at once. */
  readonly fromTurn: boolean
}

/** The list's row `row`, then SHIFT. */
export function switchKeys({ row, slot, fromTurn }: SwitchTo): MenuKeys {
  const open = fromTurn ? [...toTopLeft('action'), press('DOWN'), press('A', KEY_TIMING.list)] : []
  const rows = Array.from({ length: row }, (_, at) =>
    press('DOWN', KEY_TIMING.gap, at === 0 ? 'list' : undefined),
  )
  return {
    keys: [
      ...open,
      ...(row === 0 ? [] : rows),
      press('A', KEY_TIMING.screen, row === 0 ? 'list' : undefined),
      press('A', KEY_TIMING.gap, 'submenu'),
    ],
    want: { end: 'switch', slot, tera: false },
  }
}

/** BAG, top right of the action menu. */
export const bagKeys = (): MenuKeys => ({
  keys: [...toTopLeft('action'), press('RIGHT'), press('A')],
  want: { end: 'bag', slot: 0, tera: false },
})

/** RUN, bottom right of the action menu. */
export const runKeys = (): MenuKeys => ({
  keys: [...toTopLeft('action'), press('RIGHT'), press('DOWN'), press('A')],
  want: { end: 'run', slot: 0, tera: false },
})

/**
 * Revival Blessing's list (#231), which opens on its first row, the mon in battle. The list takes
 * neither B nor A on that able mon; A on the fainted one in `row` picks it with no small menu.
 */
export const reviveKeys = ({ row, slot }: MemberAt): MenuKeys => ({
  keys: [
    press('B', KEY_TIMING.gap, 'list'),
    press('A'),
    ...Array.from({ length: row }, () => press('DOWN')),
    press('A', KEY_TIMING.gap, 'row'),
  ],
  want: { end: 'switch', slot, tera: false },
})

/** No key: the page's close word, as when the other tab answered. `shot` names what is open. */
export const closeKeys = (shot = 'action'): MenuKeys => ({
  keys: [{ close: true, gap: KEY_TIMING.gap, shot }],
  want: { end: 'closed', slot: 0, tera: false },
})

/** Bag, Run and a closed menu carry no slot: only a move's or a switch's is compared. */
export function samePick(got: Pick, want: Pick): boolean {
  if (got.end !== want.end) return false
  if (want.end === 'move') return got.slot === want.slot && got.tera === want.tera
  return want.end !== 'switch' || got.slot === want.slot
}

/** A pick in words, for a failure's message. */
export function sayPick({ end, slot, tera }: Pick): string {
  if (end === 'move') return `the move at place ${String(slot)}${tera ? ' with Tera' : ''}`
  if (end === 'switch') return `a switch to party slot ${String(slot)}`
  return end === 'none' ? 'nothing' : end
}
