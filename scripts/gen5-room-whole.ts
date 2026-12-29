// One whole Random Battle of the run in Showdown's battle room (#269, `--whole`): the player picks
// in the game, with both screens, by a seed, and Blue answers each of its requests with a command of
// its own window, until the server has a winner. Both parties are read at each menu
// (gen5-room-battle.ts), the game then tells the end, and the player closes it.
import { type OpenMenu, pickIn } from './gen5-live-practice-steps.ts'
import { log } from './gen5-page.ts'
import { checkLoads, menuOrEnd, type RoomBattle, seconds } from './gen5-room-battle.ts'
import { closeAtEnd } from './gen5-room-end.ts'

/** More menus than a battle of two teams of six holds, unless it goes round in circles. */
const MOST_MENUS = 150

/** Plays each menu from `first` until the battle ends; gives how many there were. */
async function playOut(battle: RoomBattle, first: OpenMenu): Promise<number> {
  const { run, ctx } = battle
  const since = Date.now()
  let open: OpenMenu | 'end' = first
  let menus = 0
  while (open !== 'end') {
    menus += 1
    if (menus > MOST_MENUS) throw new Error(`no winner after ${String(MOST_MENUS)} menus`)
    await run.shots.red(`${open.name}-menu`)
    await pickIn(ctx, open, run.module.practicePick(open.request, run.prng))
    log(`menu ${String(menus)} picked, ${seconds(since)} after the first`)
    open = await menuOrEnd(battle, open)
  }
  return menus
}

/** The battle from its first menu to its end, and the close of the game. */
export async function playWhole(battle: RoomBattle, first: OpenMenu): Promise<void> {
  const { run, friend, ctx } = battle
  const menus = await playOut(battle, first)
  const winner = (await friend.log()).find((line) => /^\|(win|tie)\b/.test(line))
  run.report.note(
    `${String(ctx.battle?.turn() ?? 0)} turns, ${String(menus)} menus; ${String(winner)}`,
  )
  run.report.check(
    'turns',
    winner !== undefined,
    `${String(menus)} menus, the log: ${String(winner)}`,
  )
  const { checked, same } = ctx.parties
  const saw = `${String(same)} of ${String(checked)} menus`
  run.report.check('parties', checked > 0 && same === checked, saw)
  checkLoads(battle, 'after the last turn')
  await closeAtEnd(battle)
}
