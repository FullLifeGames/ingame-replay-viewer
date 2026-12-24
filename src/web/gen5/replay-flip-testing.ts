// What the specs of a change during a run share, "Watch from the other side" (#223) and another
// replay (#242): the pick and the player as main.ts joins them, and the page at its moments.
import JSON_OF from '../../../test/fixtures/replays/gen5ou-2718717830.json'
import { ROUTINE } from '../../gen5/direct-entry.fixtures'
import { PARK } from '../../gen5/direct-takeover'
import type { RunPlan } from '../../gen5/hook'
import { AT_TURN } from '../../gen5/jump-run'
import { HP_BEFORE } from '../../gen5/replay-plan'
import { againRun, entryRun } from '../../gen5/replay-run'
import type { Player } from '../../script/types'
import { loadReplay } from './replay-load'
import { type Picked, replayPick } from './replay-pick'
import type { PlayerDeps } from './replay-player'
import { CHOICE, LOADED, MARKS, NUMBERS, setup } from './replay-player-testing'

export const OTHER = loadReplay(JSON_OF, NUMBERS, 'p2')
export const LAST = LOADED.lastTurn

/** The entry's part after the park, as the side of `loaded` plays it. */
export const again = (loaded = OTHER, disc: 'hidden' | 'shown' = 'shown') =>
  againRun(entryRun(loaded.replay, NUMBERS, ROUTINE, { disc }).plan)

/** The name of the first block that a jump's run plays once its turn stands. */
export const arrives = (plan: RunPlan | undefined) => {
  const steps = plan?.steps ?? []
  const at = steps.findIndex((step) => step.kind === 'mark' && step.name === AT_TURN)
  const step = steps.slice(at).find((next) => next.kind === 'write')
  return at < 0 || step?.kind !== 'write' ? undefined : step.name
}
export const blockOf = (turn: number) => LOADED.replay.blocks[LOADED.turns.indexOf(turn)]?.name

/** The builds of the page's promises and of the cover's picture. */
export const settle = () => new Promise<void>((done) => setTimeout(done))

/** The page after the pick of a replay and of the dump, its entry running. */
export async function started(choice = CHOICE, more: Partial<PlayerDeps> = {}) {
  const shown: (Picked | undefined)[] = []
  const kept = { near: 'p1' as Player, button: false }
  const page = setup({
    turned: (near, loaded) => {
      pick.turned(near, loaded)
    },
    parked: () => {
      pick.open()
    },
    ...more,
  })
  const pick = replayPick({
    buildFiles: () => Promise.resolve({ numbers: NUMBERS }),
    near: {
      read: () => kept.near,
      set: (near) => {
        kept.near = near
      },
    },
    say: (line) => page.said.push(line),
    show: (picked) => shown.push(picked),
    flippable: (on) => {
      kept.button = on
    },
    busy: () => undefined,
    inRun: () => page.player.flip(),
    change: (picked) => page.player.change(picked),
    // As turns-view.ts takes a link's turn out of its field.
    changed: () => {
      const turn = pick.choice()?.turn ?? 0
      if (turn > 0) page.player.go(turn)
    },
  })
  await pick.pick(choice)
  pick.lock()
  await page.player.start(choice, '', pick.near())
  const flip = async () => {
    await pick.flip()
    await settle()
  }
  const entered = () => {
    page.report.marks.push(...MARKS)
    page.end('done')
  }
  return { ...page, pick, shown, kept, flip, entered }
}

/** The page whose state at turn 1 is kept, the play running. */
export async function standing(choice = CHOICE, more: Partial<PlayerDeps> = {}) {
  const page = await started(choice, more)
  page.reach(PARK)
  page.entered()
  page.report.status = 'running'
  page.reach(HP_BEFORE)
  return page
}

/** A page that arrived at `turn` by a jump. */
export async function at(turn: number) {
  const page = await standing()
  page.player.go(turn)
  await settle()
  page.reach(AT_TURN)
  return page
}

/** The flip's entry and opening end, and the jump to the turn is queued. */
export async function stands(page: Awaited<ReturnType<typeof started>>) {
  page.entered()
  page.reach(HP_BEFORE)
  await settle()
}
