// The practice run's chance scenes (#196, R47, R52b): while the game plays, the run watches the
// stored log for a foe's ability pop-up after the first turn and for a foe's faint, and takes a
// burst of frames while the page plays them. A battle may hold neither, so they stay out of the
// scenes the run must show: the summary lists them as met or not.
//   foeAbility: a burst ran for a foe's ability line.
//   foeFaintNoOffer: the next menu after a foe's faint is a turn's menu, and the run pressed nothing
//   in between. Under the Shift style the game would ask whether to switch, and no menu would come.
import { waitFrames } from './gen5-live-controls.ts'
import { livePage, shot } from './gen5-live-page.ts'
import { type OpenMenu, type PracticeCtx, stored } from './gen5-live-practice-steps.ts'
import { log } from './gen5-page.ts'

/** A foe's line the run takes frames of, with the turn it came in. */
export interface FoeLine {
  readonly kind: 'ability' | 'faint'
  readonly turn: number
  readonly line: string
}

/** The chance scenes, in the summary's order. */
export const CHANCE_SCENES = ['foeAbility', 'foeFaintNoOffer'] as const

/** A burst's frames: one every BURST_EVERY frames, BURST_SHOTS at most, up to the next menu. */
const BURST_EVERY = 20
const BURST_SHOTS = 60

/** Whether the line's part `who` (`p2a: Landorus`) names a Pokémon of `side`. */
const onSide = (who: string | undefined, side: string) => who?.startsWith(side) === true

/** The kind of a foe's line of interest in `parts`, a line split at `|`; none for any other. */
function kindOf(parts: readonly string[], foe: string, turn: number): FoeLine['kind'] | undefined {
  const [, type, subject] = parts
  if (type === 'faint') return onSide(subject, foe) ? 'faint' : undefined
  if (turn < 1) return undefined
  if (type === '-ability') return onSide(subject, foe) ? 'ability' : undefined
  if (!parts.some((part) => part.startsWith('[from] ability:'))) return undefined
  const holder = parts.find((part) => part.startsWith('[of] '))?.slice('[of] '.length) ?? subject
  return onSide(holder, foe) ? 'ability' : undefined
}

/** The foe's lines in `log` for the near `player`: an ability shown after `|turn|1`, by
 * `-ability` or by `[from] ability:` with the foe as its holder (`[of]`, else the subject), and
 * each faint. */
export function foeLines(log: string, player: 'p1' | 'p2'): FoeLine[] {
  const foe = player === 'p1' ? 'p2' : 'p1'
  const found: FoeLine[] = []
  let turn = 0
  for (const line of log.split('\n')) {
    const parts = line.split('|')
    if (parts[1] === 'turn') turn = Number(parts[2])
    const kind = kindOf(parts, foe, turn)
    if (kind !== undefined) found.push({ kind, turn, line })
  }
  return found
}

/** The watch `waitMenu` calls: at each look, and at each menu it opens. */
export interface ChanceWatch {
  round(): Promise<void>
  menu(open: OpenMenu): void
}

/** The run's watch of the chance scenes on `ctx`. */
export function chanceWatch(ctx: PracticeCtx): ChanceWatch {
  let handled = 0
  let faint: { turn: number; presses: number } | undefined
  const presses = () => ctx.keys + ctx.taps
  const fresh = (): FoeLine[] => {
    const player = stored(ctx)?.player
    if (ctx.battle === undefined || player === undefined) return []
    const lines = foeLines(ctx.battle.played(), player)
    const found = lines.slice(handled)
    handled = lines.length
    for (const each of found) {
      log(`foe line at turn ${String(each.turn)}: ${each.line}`)
      if (each.kind === 'faint') faint = { turn: each.turn, presses: presses() }
    }
    return found
  }
  return {
    round: async () => {
      const found = fresh()
      if (found.length > 0) await burst(ctx, found, fresh)
    },
    menu: (open) => {
      if (faint === undefined) return
      const none = presses() === faint.presses
      log(
        `${open.name}: the menu after the foe's faint at turn ${String(faint.turn)}; ${none ? 'no press' : 'presses'} in between`,
      )
      if (open.menu === 'turn' && none) ctx.seen.add('foeFaintNoOffer')
      faint = undefined
    },
  }
}

/** Whether a burst ends: the page stands at the menu the stored request opens (it may still
 * stand at the one the run answered), or the battle ended or stopped. */
async function burstEnds(ctx: PracticeCtx): Promise<boolean> {
  const now = await livePage(ctx.p).progress()
  if (now?.phase === 'ended' || now?.phase === 'stopped') return true
  return now?.phase === 'menu' && now.rqid === stored(ctx)?.request?.rqid
}

/** Frames while the page plays `lines`, up to the next menu; lines that come meanwhile join. */
async function burst(ctx: PracticeCtx, lines: FoeLine[], more: () => FoeLine[]): Promise<void> {
  let shots = 0
  for (; shots < BURST_SHOTS && !(await burstEnds(ctx)); shots += 1) {
    await waitFrames(ctx.p, BURST_EVERY)
    lines.push(...more())
    const last = lines.at(-1) as FoeLine
    await shot(ctx.p, ctx.frames, `foe-${last.kind}-t${String(last.turn)}-${String(shots + 1)}`)
  }
  log(`a burst of ${String(shots)} frames for ${String(lines.length)} foe lines`)
  if (shots > 0 && lines.some(({ kind }) => kind === 'ability')) ctx.seen.add('foeAbility')
}

/** The summary's line of the chance scenes. */
export const chanceLine = (seen: ReadonlySet<string>) =>
  `chance scenes: ${CHANCE_SCENES.map((scene) => `${scene} ${seen.has(scene) ? 'met' : 'not met'}`).join(', ')}`
