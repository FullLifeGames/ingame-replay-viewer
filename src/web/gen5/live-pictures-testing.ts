// Helpers for the specs of the picture walk in live play (#273): a page with a shelf that lacks
// some places, a core whose pictures come when the spec says, and the story of what the page did.
// Each spec mocks scenerySteps itself, and `story` reads the changes from it.
import { vi } from 'vitest'

import { type BackgroundName, PLACES } from '../../gen5/background'
import { setOf } from '../../gen5/backend/live-testing'
import type { RunPlan } from '../../gen5/hook'
import { scenerySteps } from '../../gen5/scenery'
import { MENU_FRAMES } from './live-pictures'
import { ADDRESSES, NUMBERS, ROOM_ID } from './live-scenery-testing'
import { enteringPage, memoryStore, planNames } from './live-testing'
import { sceneryOption } from './scenery-option'

/** The first looks of the first places, which the shelf of a spec lacks. */
export const LOOKS: readonly BackgroundName[] = PLACES.slice(0, 6).map(([first]) => first)
export const [ONE, TWO, THREE] = PLACES.slice(0, 3).map(([first]) => first) as [
  BackgroundName,
  BackgroundName,
  BackgroundName,
]

type Teams = NonNullable<Parameters<typeof enteringPage>[3]>['teams']

interface More {
  readonly missing?: readonly BackgroundName[]
  readonly chosen?: BackgroundName
  readonly elsewhere?: boolean
  readonly teams?: Teams
  readonly above?: (line: string) => void
}

/** What a run does, in the words of `story`. */
function runWord(plan: RunPlan): string {
  const names = planNames(plan)
  if (names.includes('write close')) return 'close'
  const { calls, results } = vi.mocked(scenerySteps).mock
  const change = calls.find((_, i) => {
    const steps: unknown = results[i]?.value
    return Array.isArray(steps) && steps[0] === plan.steps[0]
  })?.[2]
  if (change === undefined) return names.includes('write menu-turn') ? 'menu' : 'round'
  const way = change.pose ? 'posed' : 'bare'
  return `${change.quick ? way : 'faded'} ${change.background}`
}

/** A shelf that lacks `names` and writes down what it gets. */
function fakeShelf(names: readonly BackgroundName[]) {
  const kept = new Map<BackgroundName, number | undefined>()
  let saves = 0
  const shelf = {
    missing: () => names.filter((name) => !kept.has(name)),
    keep: (name: BackgroundName, png: Uint8Array) => void kept.set(name, png[0]),
    save: () => {
      saves += 1
    },
  }
  return { shelf, kept: () => [...kept], saves: () => saves }
}

/** A core whose pictures come when the spec says. */
function fakeCore() {
  const asks: { resolve: (png: Uint8Array) => void; reject: (why: Error) => void }[] = []
  return {
    picture: () =>
      new Promise<Uint8Array>((resolve, reject) => {
        asks.push({ resolve, reject })
      }),
    asks: () => asks.length,
    /** The picture of the ask `at`, the latest one by default, comes with `byte` in it. */
    come: async (byte = asks.length, at = asks.length) => {
      asks[at - 1]?.resolve(new Uint8Array([byte]))
      await vi.advanceTimersByTimeAsync(0)
    },
    refuse: async () => {
      asks.at(-1)?.reject(new Error('no picture'))
      await vi.advanceTimersByTimeAsync(0)
    },
  }
}

/** The cover's coming and going, told between the page's runs. */
function storyBook() {
  const events: { readonly at: number; readonly what: string }[] = []
  let runs: readonly RunPlan[] = []
  const event = (what: string) => {
    events.push({ at: runs.length, what })
  }
  const cover = {
    draw: () => {
      event('cover')
      return Promise.resolve()
    },
    blank: () => undefined,
    lift: () => {
      event('lift')
    },
  }
  const of = (plans: readonly RunPlan[]) => {
    runs = plans
    let [fromRun, fromEvent] = [0, 0]
    /** The story starts anew from here. */
    const forget = () => {
      ;[fromRun, fromEvent] = [plans.length, events.length]
    }
    /** What the page did since: each run, and the cover's coming and going between them. */
    const story = (): string[] => {
      const since = events.slice(fromEvent)
      const before = (at: number) => since.filter((one) => one.at === at).map(({ what }) => what)
      const told = plans
        .slice(fromRun)
        .flatMap((plan, i) => [...before(fromRun + i), runWord(plan)])
      return [...told, ...before(plans.length)]
    }
    return { story, forget }
  }
  return { cover, of }
}

/** A page during the entry, in a room with a shelf. */
export async function walkPage({ missing, chosen, elsewhere = false, ...more }: More = {}) {
  const { teams, above } = more
  const { shelf, ...shelved } = fakeShelf(missing ?? [ONE, TWO, THREE])
  const core = fakeCore()
  const option = sceneryOption(memoryStore())
  option.set(chosen)
  const told = storyBook()
  const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, {
    scenery: option,
    picksElsewhere: () => elsewhere,
    picture: core.picture,
    shelf,
    cover: told.cover,
    ...(teams && { teams }),
    ...(above && { above }),
  })
  const { story, forget } = told.of(page.plans)
  const walk = () => {
    const { pictures } = page.live.scenery
    if (pictures === undefined) throw new Error('the page offers no picture walk')
    return pictures
  }
  /** The menu opened a while ago. */
  const stood = () => {
    page.atPick()
    page.frames(MENU_FRAMES)
  }
  /** "Take the pictures", and the cover with the game's picture is over the game. */
  const begin = async () => {
    forget()
    walk().start()
    await core.come()
  }
  /** The posed place at the menu: its picture is asked, and the menu is back. */
  const pose = () => {
    page.until('scenery-done')
    page.atPick()
  }
  /** The same with the client idle. */
  const poseIdle = () => {
    page.until('scenery-done')
    page.end()
  }
  const shown = { walk, forget, story, stood, begin, pose, poseIdle }
  return { ...page, ...core, ...shelved, ...shown, option }
}

/** The page at the battle's first menu, which has stood for a while. */
export async function walkAtMenu(more: More = {}) {
  const page = await walkPage(more)
  page.end()
  if (more.elsewhere) page.end()
  page.stood()
  return page
}

const own = (species: string, ...moves: string[]) => setOf(species, moves, { ability: 'Pressure' })

/** Teams whose first Pokémon leaves its place to a pick from the party list, by `move`. */
export const listTeams = (move: string): NonNullable<Teams> => ({
  p1: [own('Dragonite', move), own('Togekiss', 'Splash'), own('Skarmory', 'Roost')],
  p2: [own('Gengar', 'Splash'), own('Blissey', 'Splash')],
})

/** Teams whose first turn has the other player pick the next Pokémon. */
export const WAIT_TEAMS: NonNullable<Teams> = {
  p1: [own('Dragonite', 'Dragon Claw')],
  p2: [setOf('Magikarp', ['Splash'], { ability: 'Pressure', level: 1 }), own('Snorlax', 'Splash')],
}
