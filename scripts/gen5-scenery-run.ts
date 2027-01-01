// The change of the scenery in the running Black 2 (#273), for scripts/gen5-backgrounds.ts with
// --change: one test replay's battle, entered once, walks through the backgrounds at its open menu,
// at the open move list, with the menu closed, after played blocks and at a menu opened after them.
// Around each change it reads both parties and the client's words, which must stay the same, and at
// the end the last menu must answer with a move. The move list and the B press that leads back have
// frames alone. Each
// mark's frame goes to build/gen5/frames/scenery-<replay>-<n>-<place>-<background>.png (gitignored,
// ADR 0002). Exit 1 on a change that does not end or a battle that differs after one.
import type { Page } from '@playwright/test'

import { mark, press, wait } from '../src/gen5/macro.ts'
import type { BackgroundsOptions } from './gen5-backgrounds-plan.ts'
import { log } from './gen5-page.ts'
import {
  closeMenu,
  lastMenu,
  lastPick,
  planOf,
  playBlocks,
  reading,
  run,
  type Standing,
  standing,
  wakeToMoves,
} from './gen5-scenery-battle.ts'
import {
  changeFrames,
  changeProblems,
  changeRun,
  changeScenes,
  LIST_FRAMES,
  PART_BLOCKS,
  partsOf,
} from './gen5-scenery-plan.ts'

/** The changes of a battle, in their order: each numbered, checked and logged. */
function changer(at: Standing) {
  let count = 0
  let failed = 0
  const change = async (place: string, background: string) => {
    count += 1
    const name = `${String(count).padStart(3, '0')}-${place}`
    const { adapter, client, options } = at
    const { style } = at.replay
    const before = await reading(at)
    const plan = changeRun(
      at.numbers,
      at.build,
      { adapter, client, style, background, disc: options.disc },
      name,
    )
    const frames = changeFrames(await run(at, `${name} to ${background}`, plan))
    const problems = changeProblems(before, await reading(at))
    if (problems.length > 0) failed += 1
    const verdict = problems.length > 0 ? problems.join('; ') : 'both parties the same'
    log(`change ${name} to ${background}: ${String(frames)} frames; ${verdict}`)
  }
  return { change, counts: () => ({ count, failed }) }
}

/** The whole battle: every place of the change, then a pick that the last menu must take. */
export async function playChanges(page: Page, dump: string, options: BackgroundsOptions) {
  const at = await standing(page, dump, options)
  const { replay } = at
  const scenes = changeScenes(options.backgrounds, partsOf(replay.style))
  const { change, counts } = changer(at)
  for (const background of scenes.first) await change('menu', background)
  await run(at, 'the move list', wakeToMoves)
  await change('moves', scenes.moves)
  await run(at, 'back to the menu', planOf([press('B'), wait(LIST_FRAMES), mark('back')]))
  await closeMenu(at)
  await change('idle', scenes.idle)
  for (const [part, background] of scenes.after.entries()) {
    const blocks = replay.blocks.slice(part * PART_BLOCKS, (part + 1) * PART_BLOCKS)
    await playBlocks(at, `part ${String(part + 1)}`, blocks)
    await change('played', background)
  }
  await lastMenu(at)
  await change('menu', scenes.last)
  const picked = await lastPick(at)
  log(`the last pick: ${picked.join('; ') || 'a move'}`)
  const { count, failed } = counts()
  log(`changes: ${String(count - failed)} of ${String(count)} left the battle as it was`)
  return failed > 0 || picked.length > 0 ? 1 : 0
}
