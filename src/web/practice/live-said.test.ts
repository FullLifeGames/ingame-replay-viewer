import { describe, expect, it } from 'vitest'

import GEN5_PAGE from '../gen5/index.html?raw'
import { SAID } from './live-said'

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
})
