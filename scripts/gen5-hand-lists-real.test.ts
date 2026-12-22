// The Gen 5 backend's hand lists on pokebw2's real handler tables (#158), read from the pinned
// checkout. CI fetches the pin before the check, so there a missing file fails the guard; on a
// machine without the checkout the lists skip. CI's log is public: a failure names the list and
// @pkmn's IDs and shows no number of pokebw2.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { readSources } from './gen5-bw2.ts'
import { FLOW_SOURCES, type FlowInput } from './gen5-bw2-flow.ts'
import { listedReader } from './gen5-bw2-source.ts'
import { declaredMoveIds, handlerFaults, type Served } from './gen5-bw2-move-ids.ts'
import { HAND_MOVE_IDS } from './gen5-derived-complete.ts'
import { HAND_LISTS, handListFaults, servedIds } from './gen5-hand-lists.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FETCHED = Object.values(FLOW_SOURCES).every((path) =>
  existsSync(join(GEN5_PATHS.pokebw2, path)),
)

// Scene: CI must never pass with the lists skipped.
it.runIf(Boolean(process.env.CI))("finds pokebw2's handlers under CI", () => {
  expect(FETCHED, "the checkout holds the handlers' files").toBe(true)
})

// The first spec reads the fetched sources, 7 s under load: the limit stands far above its 5 s under
// a full check's load.
const SOURCES_LIMIT = 60_000

// Scene: the backend plays Trick and Switcheroo by one sequence, since HandlerTrick serves both. A
// third move there at a new pin would play as a move without one.
describe.skipIf(!FETCHED)("the backend's hand lists", { timeout: SOURCES_LIMIT }, () => {
  let cached: FlowInput | undefined
  const sources = () => (cached ??= readSources(listedReader(GEN5_PATHS.pokebw2)))

  it.each(HAND_LISTS)('$list names what its handlers serve', (list) => {
    expect(handListFaults(list, sources())).toEqual([])
  })

  // Scene: a reason of HAND_MOVE_IDS names the handlers of a sequence (#226).
  const declared = declaredMoveIds()
  const named = Object.entries(HAND_MOVE_IDS).flatMap(([found, reason]) =>
    typeof reason === 'string' ? [] : [[found, reason] as [string, Served]],
  )
  const served = (handler: string) => servedIds('move', handler)(sources())

  it.each(named)('%s names the handlers of its moves', (found, reason) => {
    expect(handlerFaults(found, declared.get(found) ?? [], reason, served)).toEqual([])
  })
})
