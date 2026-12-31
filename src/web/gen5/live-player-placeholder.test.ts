// The place that a foe of a live Random Battle is written to (#269): the page checks the game's memory
// for a placeholder first, and stops the play by name before any write where there is none.
import { describe, expect, it } from 'vitest'

import { clientOf, monIdOf } from '../../gen5/backend/slots'
import { monPointerOf } from './live-battle-testing'
import { atRandomMenu, foeAt, joinedBy, partyAt, speciesAt, srcAt } from './live-joins-testing'
import { NUMBERS } from './live-scenery-testing'
import { planNames as names } from './live-testing'

/** The place of the pointer to the foe's Pokémon of start slot 1. */
const POINTER = monPointerOf(
  NUMBERS.battle,
  monIdOf(NUMBERS.battle.monIds, clientOf(NUMBERS.battle.single, 'far'), 1),
)

describe('a place that holds no placeholder', () => {
  it.each([
    ['no Pokémon', POINTER, 0],
    ['another slot’s Pokémon', POINTER, foeAt(2)],
    ['a Pokémon that is no placeholder', speciesAt(1), 1],
    ['a placeholder that points nowhere', srcAt(1), 0],
  ])('stops the play by name with %s, and writes nothing', async (_, address, word) => {
    const page = await atRandomMenu()
    page.ram.set(address, word)
    page.both('move rest', 'switch 2')
    page.end()
    const queued = page.plans.length
    expect(names(page.plans.at(-1))).toContain('write close')
    const { phase, stopped } = page.live.progress()
    expect(phase).toBe('stopped')
    expect(stopped).toMatch(/holds no place for your foe’s Pelipper/)
    expect(stopped?.replaceAll('Black 2', '')).not.toMatch(/\d/)
    page.end()
    expect(page.plans).toHaveLength(queued)
    expect(page.plans.flatMap(joinedBy)).toEqual([])
  })

  it('writes the party’s Pokémon where the placeholder points', async () => {
    const page = await atRandomMenu()
    page.both('move rest', 'switch 2')
    page.end()
    const [step] = page.plans.at(-1)?.steps ?? []
    if (step?.kind !== 'write') throw new Error('the round begins with no write')
    const at = step.writes.flatMap((write) => ('address' in write ? [write.address] : []))
    expect(at).toContain(partyAt(1))
  })
})
