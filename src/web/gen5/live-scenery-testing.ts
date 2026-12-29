// Helpers for the specs of the scenery in live play (#273): the page during the entry, at its first
// menu and past the first pick, with the fixtures of the change. Each spec mocks entryRun and
// scenerySteps itself, and `entered` and `changedTo` read what they were given.
import { vi } from 'vitest'

import type { BackgroundName } from '../../gen5/background'
import { gen5Move } from '../../gen5/backend/names'
import type { Bw2Numbers } from '../../gen5/bw2-numbers'
import { entryRun } from '../../gen5/replay-run'
import { scenerySteps } from '../../gen5/scenery'
import { SCENERY } from '../../gen5/scenery.fixtures'
import { enteringPage, liveNumbers, memoryStore } from './live-testing'
import { sceneryOption } from './scenery-option'

// Invented numbers: sAdapters and the adapter's address in it, the client's actions, and room for
// a command's data that holds the scenery's routine. None comes from the game.
const ADAPTERS = 0x0213a5c0
export const ADDRESSES = { adapters: ADAPTERS, adapter: 0x02180000, actions: 0x02190000 }
const BASE = liveNumbers({
  sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
  sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
})
const DATA = BASE.adapter.fields['sendCmd.data']
export const NUMBERS: Bw2Numbers = {
  ...BASE,
  scenery: SCENERY,
  adapter: {
    ...BASE.adapter,
    fields: { ...BASE.adapter.fields, 'sendCmd.data': { offset: DATA?.offset ?? 0, size: 0x321 } },
  },
}
export const ROOM_ID = 'battle-gen5customgame-1'
/** The fixtures' move action: its kind 11 sits ten bits up. */
export const FIGHT = 11 * 2 ** 10 + gen5Move('Hydro Pump')

export const BEACH: BackgroundName = 'studio_13_1'
export const WINTER: BackgroundName = 'route_19_winter'

export const CHANGE = ['write scenery', 'until scenery-done']
export const AT_MENU = [...CHANGE, 'until pick', 'mark picked']

/** The background that the latest entry was planned on. */
export const entered = () => vi.mocked(entryRun).mock.lastCall?.[0].background
/** The background of the latest change. */
export const changedTo = () => vi.mocked(scenerySteps).mock.lastCall?.[2].background

interface More {
  readonly chosen?: BackgroundName
  readonly elsewhere?: boolean
}

/** A page during the entry, with `chosen` kept in the browser. */
export async function inEntry({ chosen, elsewhere = false }: More = {}) {
  const option = sceneryOption(memoryStore())
  option.set(chosen)
  const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, {
    scenery: option,
    picksElsewhere: () => elsewhere,
  })
  return { ...page, option, choose: page.live.scenery.choose, own: page.live.scenery }
}

/** The page at the battle's first menu. */
export async function atMenu(more: More = {}) {
  const page = await inEntry(more)
  page.end()
  page.atPick()
  return page
}

/** The page with the player's pick made in the game and nothing in hand. */
export async function idle() {
  const page = await atMenu()
  page.pick(FIGHT)
  return page
}
