import type { Page } from '@playwright/test'
import { describe, expect, it } from 'vitest'

import { checkBoxes, endLine, shownText } from './live-room-game.ts'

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

interface Box {
  x: number
  y: number
  width: number
  height: number
}

const FRAME: Box = { x: 0, y: 56, width: 640, height: 360 }

/** Showdown's window with our frame and its info box, each where it shows. */
function windowWith(shows: Partial<Record<'#irv-room' | '#tooltipwrapper .tooltip', Box>>) {
  const locator = ((selector: keyof typeof shows) => ({
    isVisible: () => Promise.resolve(shows[selector] !== undefined),
    boundingBox: () => Promise.resolve(shows[selector] ?? null),
  })) as unknown as Page['locator']
  return { locator }
}

// Scene: the player picked by clicks, the mouse rests, and Showdown's box hides the game's menu.
describe('Showdown’s info box over the frame at a menu (#248)', () => {
  const missesOf = async (shows: Parameters<typeof windowWith>[0]) => {
    const misses: string[] = []
    await checkBoxes(windowWith(shows), misses, 'Fight')
    return misses
  }
  const over: Box = { x: 100, y: 200, width: 300, height: 100 }

  it('is a miss where it lies over the frame', async () => {
    const shows = { '#irv-room': FRAME, '#tooltipwrapper .tooltip': over }
    expect(await missesOf(shows)).toEqual(['Showdown’s info box lay over the game at Fight'])
  })

  it.each([
    { name: 'no box', shows: { '#irv-room': FRAME } },
    { name: 'no frame in sight', shows: { '#tooltipwrapper .tooltip': over } },
    {
      name: 'a box under the frame',
      shows: { '#irv-room': FRAME, '#tooltipwrapper .tooltip': { ...over, y: 416 } },
    },
    {
      name: 'a box beside it',
      shows: { '#irv-room': FRAME, '#tooltipwrapper .tooltip': { ...over, x: 640 } },
    },
  ])('is none with $name', async ({ shows }) => {
    expect(await missesOf(shows)).toEqual([])
  })
})

// Scene: the room's style hides a line that the run reads, and the player sees nothing of it (#260).
describe('a line that a run reads', () => {
  const line = (visible: boolean) => {
    const locator = (() => ({
      isVisible: () => Promise.resolve(visible),
      innerText: () => Promise.resolve('Emerald is catching up.'),
      textContent: () => Promise.resolve('Emerald is catching up.'),
    })) as unknown as Page['locator']
    return { locator }
  }

  it('counts where the player sees it, and is empty where it is hidden', async () => {
    expect(await shownText(line(true), '#status')).toBe('Emerald is catching up.')
    expect(await shownText(line(false), '#status')).toBe('')
  })
})
