// The pictures of the places in the running Black 2 (#273), for scripts/gen5-backgrounds.ts with
// --change --pose: a battle, entered once, whose scenery changes without its fade and holds a pose
// while the picture is taken. `places` walks through the first look of every place at the open menu
// and in the middle of the game's own idle camera, and poses in a change with its fade, at the move
// list, with an idle client, after played blocks and at a later menu. `turns` and `hand` pose after
// each of the first turns of a replay or of gen5-scenery-turns.ts: rain, a Substitute, a Pokémon in
// the air. Around each walk both parties, the client's words and what the pose takes from the view
// must stay the same, and the last menu must give a move. Each mark's frame goes to
// build/gen5/frames/scenery-<replay>-<scene>-<n>-<place>.png (gitignored, ADR 0002).
import type { Page } from '@playwright/test'

import { PLACES } from '../src/gen5/background.ts'
import { mark, type MacroStep, press, wait } from '../src/gen5/macro.ts'
import { POSE_FRAMES, scenerySteps } from '../src/gen5/scenery.ts'
import type { BackgroundsOptions } from './gen5-backgrounds-plan.ts'
import { SCENERY_SOURCES } from './gen5-bw2-scenery.ts'
import { listedReader } from './gen5-bw2-source.ts'
import { checkedLayout } from './gen5-bw2-struct.ts'
import { log } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import {
  closeMenu,
  lastMenu,
  lastPick,
  menuStep,
  planOf,
  playBlocks,
  reading,
  run,
  type Standing,
  standing,
  wakeToMoves,
} from './gen5-scenery-battle.ts'
import {
  changeProblems,
  LIST_FRAMES,
  PART_BLOCKS,
  posedSteps,
  type SceneryReading,
  walkRun,
} from './gen5-scenery-plan.ts'

/** The first look of every place: what the walk takes pictures of. */
const FIRST_LOOKS = PLACES.map(([look]) => look)

/** Places that look unlike each other, for the scenes after the walk. */
const FEW = FIRST_LOOKS.filter((_, i) => i % 8 === 3)

/** The turns that `turns` and `hand` pose after. */
const POSED_TURNS = [1, 2, 3] as const

/** Frames the game may take to start its idle camera, and frames into it at which a walk starts. */
const IDLE_LIMIT = 3000
const INTO_IDLE = 45

/** Frames into the opening of a menu, which moves the camera, at which a walk starts. */
const INTO_MENU = [1, 8, 16, 24] as const

/** Frames after which the camera rests, and stands long before the game's idle camera starts. */
const REST = 120

/** The poses of a battle, each checked and logged. */
function poser(at: Standing) {
  let count = 0
  let failed = 0
  const { numbers, build, adapter, client, options, replay } = at
  const change = { adapter, client, style: replay.style, disc: options.disc }
  /** Runs `steps` and compares the battle after them with `from`, or with the battle before. */
  const same = async (name: string, steps: readonly MacroStep[], from?: SceneryReading) => {
    count += 1
    const before = from ?? (await reading(at))
    const marks = await run(at, name, planOf([...steps]))
    const problems = changeProblems(before, await reading(at))
    if (problems.length > 0) failed += 1
    const frames = (marks.at(-1)?.frame ?? 0) - (marks[0]?.frame ?? 0)
    const verdict = problems.join('; ') || 'parties, client and view the same'
    log(`pose ${name}: ${String(marks.length)} marks in ${String(frames)} frames; ${verdict}`)
  }
  const walk = (name: string, places: readonly string[]) =>
    walkRun(numbers, build, change, { name, places, back: replay.background }).steps
  /** One change with its fade and a pose, and the battle's own scenery back the same way. */
  const faded = (name: string, background: string) =>
    [background, replay.background].flatMap((each, i) =>
      posedSteps(
        scenerySteps(numbers, build, { ...change, background: each, pose: POSE_FRAMES }),
        `${name}-${String(i + 1)}-${each}`,
      ),
    )
  return { same, walk, faded, counts: () => ({ count, failed }) }
}

/** The wait for the battle view's own effect to run: its idle camera, which never ends by itself. */
function untilIdleCamera({ numbers }: Standing): MacroStep {
  const source = listedReader(GEN5_PATHS.pokebw2)
  const roles = ['effectC', 'setupH', 'heapH'] as const
  const text = roles.map((role) => source(SCENERY_SOURCES[role])).join('\n')
  const { executing } = checkedLayout(text, 'BtlvEffect', ['executing']).fields
  const check = {
    name: 'executing',
    address: numbers.scenery.effect.address,
    hops: [executing?.offset ?? 0],
    width: 4 as const,
    oneOf: [1],
  }
  return { kind: 'until', name: 'idle-camera', checks: [check], holdFor: 1, limit: IDLE_LIMIT }
}

type Poser = ReturnType<typeof poser>

/** The reading without the camera, for a moment in which the game moves it. */
const cameraAside = ({ view: { planes = '', sprites = '' }, ...rest }: SceneryReading) => ({
  ...rest,
  view: { planes, sprites },
})

/** A walk that starts while a menu still opens: afterwards the camera must stand where an opened
 * menu puts it, not where the walk met it. */
async function poseOpening(at: Standing, { same, walk }: Poser): Promise<void> {
  await lastMenu(at)
  await run(at, 'the rest', planOf([wait(REST), mark('menu-rest')]))
  const rest = await reading(at)
  await closeMenu(at)
  for (const into of INTO_MENU) {
    const name = `opening${String(into)}`
    const steps = [menuStep(at), wait(into), ...walk(name, FEW), wait(REST), mark(`${name}-rest`)]
    await same(name, steps, rest)
    await closeMenu(at)
  }
}

async function posePlaces(at: Standing, poses: Poser): Promise<void> {
  const { same, walk, faded } = poses
  await same('walk', walk('walk', FIRST_LOOKS))
  await same('faded', faded('faded', 'studio_5_1'))
  await run(at, 'the move list', wakeToMoves)
  await same('moves', walk('moves', FEW))
  await run(at, 'back to the menu', planOf([press('B'), wait(LIST_FRAMES), mark('back')]))
  // The idle camera goes on through the move list, so this comes after it; the close ends it.
  const still = cameraAside(await reading(at))
  const camera = [untilIdleCamera(at), wait(INTO_IDLE), ...walk('camera', FIRST_LOOKS)]
  await same('camera', camera, still)
  await closeMenu(at)
  await same('closed', walk('closed', FEW))
  await playBlocks(at, 'part 1', at.replay.blocks.slice(0, PART_BLOCKS))
  await same('played', walk('played', FEW))
  await poseOpening(at, poses)
}

async function poseTurns(at: Standing, { same, walk }: Poser): Promise<void> {
  await closeMenu(at)
  for (const turn of POSED_TURNS) {
    const blocks = at.replay.blocks.filter((_, i) => at.turns[i] === turn)
    await playBlocks(at, `turn ${String(turn)}`, blocks)
    const name = `turn${String(turn)}`
    await same(name, walk(name, FEW))
  }
}

/** The whole battle with its poses, then a pick that the last menu must take. */
export async function playPoses(page: Page, dump: string, options: BackgroundsOptions) {
  const at = await standing(page, dump, options)
  const poses = poser(at)
  await (options.pose === 'places' ? posePlaces : poseTurns)(at, poses)
  await lastMenu(at)
  await poses.same('last', poses.walk('last', FEW))
  const picked = await lastPick(at)
  log(`the last pick: ${picked.join('; ') || 'a move'}`)
  const { count, failed } = poses.counts()
  log(`poses: ${String(count - failed)} of ${String(count)} left the battle as it was`)
  return failed > 0 || picked.length > 0 ? 1 : 0
}
