import type { Page } from '@playwright/test'
import { describe, expect, it } from 'vitest'

import { endLine } from './live-room-game.ts'

/** A page whose #link reads one of `texts` after the other, the last one from then on. */
function reads(...texts: string[]): { page: Pick<Page, 'locator'>; asked: () => number } {
  let at = 0
  const textContent = () => Promise.resolve(texts[Math.min(at++, texts.length - 1)] ?? null)
  const locator = (() => ({ textContent })) as unknown as Page['locator']
  return { page: { locator }, asked: () => at }
}

describe('the line of the end in the battle room', () => {
  it('waits for the result, which the page writes a frame after the game ended', async () => {
    const { page } = reads('', '', 'Red won.')
    expect(await endLine(page)).toBe('Red won.')
  })

  it('gives the line that stands when no result came in time', async () => {
    const { page, asked } = reads('Your Showdown tab chose first.')
    expect(await endLine(page, 0)).toBe('Your Showdown tab chose first.')
    expect(asked()).toBeGreaterThan(0)
  })
})
