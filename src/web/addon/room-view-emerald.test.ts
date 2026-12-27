import { describe, expect, it } from 'vitest'

import { battle, EMERALD_ROOM, SCENE, tab } from './room-view-testing'
import { ROOM } from './testing'

describe('the button of Emerald', () => {
  const emerald = battle(0, { room: EMERALD_ROOM })
  const offered = (has?: Parameters<typeof tab>[2]) => {
    const showdown = tab(undefined, undefined, has)
    showdown.follow(emerald)
    showdown.see(EMERALD_ROOM)
    return showdown
  }

  it('opens Emerald’s frame, which ends 7 px under the scene', () => {
    const { page, press, frames, look } = offered()
    expect(page.button?.text).toBe('Play in Emerald')
    press()
    look()
    expect(frames.map((frame) => frame.game)).toEqual(['Emerald'])
    expect(frames[0]?.place?.frame.height).toBe(SCENE.height + 7)
  })

  it('is missing where the server names no page of Emerald', () => {
    const { page } = offered({ suspends: true, paths: ['/live/'] })
    expect(page.button).toBeUndefined()
  })

  it('is a sentence that cannot be pressed in a browser without suspension', () => {
    const { page, frames } = offered({ suspends: false, paths: ['/live/', '/live/emerald/'] })
    expect(page.button).toMatchObject({
      text: 'Emerald needs Firefox 153 or Chrome 137, or a later version.',
      left: 110,
      top: 112,
    })
    expect(page.button?.press).toBeUndefined()
    expect(frames).toEqual([])
  })

  it('asks nothing about suspension for Black 2', () => {
    const showdown = tab(undefined, undefined, { suspends: false, paths: ['/live/'] })
    showdown.follow(battle())
    showdown.see(ROOM)
    expect(showdown.page.button?.text).toBe('Play in Black 2')
    showdown.press()
    expect(showdown.frames).toHaveLength(1)
  })
})
