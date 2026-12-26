// The key script of a module run with a live stream (scripts/wasm-run-choose.ts, #192): for each
// CHOOSE, the keys that make Emerald's own menus give one pick, and the pick the live block must
// show afterwards. The action menu and the move menu keep their cursor between turns and do not
// wrap, so each script first walks to the top left with UP and LEFT. The party list opens on its
// first row; A on a row opens its small menu, whose first entry, SHIFT, sends the member in.
import { POSITION } from '../src/gen3/stream/format.ts'
import type { Gimmick } from '../src/live/answer.ts'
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
  /** START was on: Mega Evolution, Ultra Burst, a Z-Move, Dynamax or Terastallization. */
  readonly gimmick: boolean
  /** The position a double's target pick ends on (`POSITION`), where the script walked there. */
  readonly target?: number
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

/** What a double's game shows behind the move menu: the target pick, where `steps` LEFT presses
 * reach `target`, or the Pokémon a move hits, which one more A confirms. A move with neither ends
 * in the move menu, as every move of a single does. */
export type Aim =
  | { readonly kind: 'pick'; readonly steps: number; readonly target: number }
  | { readonly kind: 'show' }

/** The order in which LEFT moves the target cursor over the positions
 * (`HandleInputChooseTarget`, src/battle_controller_player.c): the far left mon stands on the right
 * of the screen. */
const LEFTWARD: readonly number[] = [
  POSITION.far,
  POSITION.farRight,
  POSITION.nearRight,
  POSITION.near,
]

/** The LEFT presses from where the cursor starts to `to`: it starts at the far left foe, or at the
 * other one where that one fell, and passes over the user and each position with nobody standing. */
export function leftPresses(user: number, standing: ReadonlySet<number>, to: number): number {
  const start = standing.has(POSITION.far) ? POSITION.far : POSITION.farRight
  const reached = LEFTWARD.filter((at) => at === start || (at !== user && standing.has(at)))
  const from = reached.indexOf(start)
  const steps = reached.indexOf(to)
  if (steps < 0) throw new Error(`the target cursor never stands on position ${String(to)}`)
  return (steps - from + reached.length) % reached.length
}

/** The keys behind the move menu, after the A that picks the move. */
function aimKeys(aim: Aim): Press[] {
  if (aim.kind === 'show') return [press('A', KEY_TIMING.gap, 'show')]
  const walk = Array.from({ length: aim.steps }, (_, at) =>
    press('LEFT', KEY_TIMING.gap, at === 0 ? 'target' : undefined),
  )
  return [...walk, press('A', KEY_TIMING.gap, 'aimed')]
}

/** From the top left of the move menu to the move at `place` (0 to 3). */
const toMove = (place: number): Press[] => [
  ...(place & 1 ? [press('RIGHT')] : []),
  ...(place & 2 ? [press('DOWN')] : []),
]

/** START at the move at `out` opens its Z view, and B leaves it for the four moves. */
const viewAndBack = (out: number): Press[] => [
  ...toMove(out),
  press('START', KEY_TIMING.gap, 'moves'),
  press('B', KEY_TIMING.gap, 'moves-z-view'),
  ...toTopLeft('moves-z-left'),
]

/** FIGHT, then the move at `place`, with START for a `gimmick`, and what a double asks next. With
 * `out`, START and B at that place come first: the Z view opened and left. A Z-Move's view is what
 * the frame before the A shows. */
export function moveKeys(place: number, gimmick?: Gimmick, aim?: Aim, out?: number): MenuKeys {
  const on = gimmick !== undefined
  const toPlace = [
    ...(out === undefined ? [] : viewAndBack(out)),
    ...toMove(place),
    ...(on ? [press('START', KEY_TIMING.gap, 'moves')] : []),
  ]
  const after = aim === undefined ? KEY_TIMING.gap : KEY_TIMING.screen
  return {
    keys: [
      ...toTopLeft('action'),
      press('A', KEY_TIMING.screen),
      ...toTopLeft(on || out !== undefined ? undefined : 'moves'),
      ...toPlace,
      press('A', after, on ? `moves-${gimmick}` : undefined),
      ...(aim === undefined ? [] : aimKeys(aim)),
    ],
    want: {
      end: 'move',
      slot: place,
      gimmick: on,
      ...(aim?.kind === 'pick' ? { target: aim.target } : {}),
    },
  }
}

/** The gimmick that the keys of a menu switch on, by the name of their last picture; none for a
 * pick without one. */
export const gimmickOf = ({ keys }: MenuKeys): Gimmick | undefined =>
  keys
    .map((each) => /^moves-(mega|ultra|zmove|max|terastallize)$/.exec(each.shot ?? '')?.[1])
    .find((found) => found !== undefined) as Gimmick | undefined

/** B in the right Pokémon's action menu or list goes back to the left one's, and B in the left list
 * leaves that place empty for the right one (#261). */
export const backKeys = (): MenuKeys => ({
  keys: [press('B', KEY_TIMING.gap, 'back')],
  want: { end: 'back', slot: 0, gimmick: false },
})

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
    want: { end: 'switch', slot, gimmick: false },
  }
}

/** BAG, top right of the action menu. */
export const bagKeys = (): MenuKeys => ({
  keys: [...toTopLeft('action'), press('RIGHT'), press('A')],
  want: { end: 'bag', slot: 0, gimmick: false },
})

/** RUN, bottom right of the action menu. */
export const runKeys = (): MenuKeys => ({
  keys: [...toTopLeft('action'), press('RIGHT'), press('DOWN'), press('A')],
  want: { end: 'run', slot: 0, gimmick: false },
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
  want: { end: 'switch', slot, gimmick: false },
})

/** No key: the page's close word, as when the other tab answered. `shot` names what is open. */
export const closeKeys = (shot = 'action'): MenuKeys => ({
  keys: [{ close: true, gap: KEY_TIMING.gap, shot }],
  want: { end: 'closed', slot: 0, gimmick: false },
})

/** Bag, Run and a closed menu carry no slot: only a move's or a switch's is compared. */
export function samePick(got: Pick, want: Pick): boolean {
  if (got.end !== want.end) return false
  if (want.end === 'move') {
    const aimed = want.target === undefined || got.target === want.target
    return got.slot === want.slot && got.gimmick === want.gimmick && aimed
  }
  return want.end !== 'switch' || got.slot === want.slot
}

/** A pick in words, for a failure's message. */
export function sayPick({ end, slot, gimmick, target }: Pick): string {
  if (end === 'move') {
    const at = target === undefined ? '' : ` at position ${String(target)}`
    return `the move at place ${String(slot)}${gimmick ? ' with START' : ''}${at}`
  }
  if (end === 'switch') return `a switch to party slot ${String(slot)}`
  return end === 'none' ? 'nothing' : end
}
