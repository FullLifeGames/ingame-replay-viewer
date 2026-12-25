import { describe, expect, it } from 'vitest'

import GEN5_PAGE from '../gen5/index.html?raw'
import { SAID, STATE_SAID } from './live-said'

/** The Gen 5 page's steps for live play, as plain text. */
function liveSteps(): string {
  const list = /<ol id="live-steps">([\s\S]*?)<\/ol>/.exec(GEN5_PAGE)?.[1] ?? ''
  return list.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ')
}

describe('the words of live play', () => {
  // Scene: the add-on runs on every page of Showdown (ADR 0011), so the player opens or starts a
  // battle in the Showdown tab and reloads nothing for it.
  it('asks for no reload per battle', () => {
    expect(SAID.noBattle).not.toMatch(/reload/i)
    const steps = liveSteps()
    expect(steps).toMatch(/Join my battle/)
    expect(steps).not.toMatch(/reload that tab/i)
  })

  // Scene: an add-on from before the stall's fix writes the state `reload`; the page asks for the
  // new add-on, as a reload of the Showdown tab changes nothing for it.
  it('asks an old add-on for a reinstall, not a reload', () => {
    expect(STATE_SAID.reload).toBe(SAID.refusals.version)
    expect(STATE_SAID.reload).toMatch(/Install the add-on again/)
    expect(STATE_SAID.reload).not.toMatch(/Reload your Showdown tab/)
    expect('reload' in SAID).toBe(false)
    expect(SAID.refusals.kind).toBe(SAID.refusals.version)
    expect(SAID.refusals.kind).toMatch(/Install the add-on again/)
  })

  // Scene: a double asks one Pokémon after the other, and a pick beside the other one's may have no
  // answer for a reason a single never has.
  it('has a sentence for each reason of one place alone', () => {
    const { none, target, twice } = SAID.reasons
    expect([none, target, twice]).toEqual([
      'That Pokémon still needs a pick.',
      'That move cannot aim there. Pick again.',
      'You already picked that Pokémon for the other place.',
    ])
  })
})
