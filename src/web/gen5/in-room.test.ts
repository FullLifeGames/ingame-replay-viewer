// The place of Black 2's screens and of the bar in Showdown's battle room (#257, #270).
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GameInRoom } from '../live/room-page.ts'
import type { ViewWord } from '../live/room-port.ts'
import { inRoom } from './in-room.ts'

const held = vi.hoisted(() => ({
  game: undefined as GameInRoom | undefined,
  /** What the room's page hands back beside its own. */
  room: {},
}))

vi.mock('../live/room-page.ts', () => ({
  roomPage: (game: GameInRoom) => {
    held.game = game
    return held.room
  },
}))
vi.mock('./room-input.ts', () => ({ roomInput: () => ({ look: () => undefined }) }))
vi.mock('./room-speed.ts', () => ({ roomSpeed: () => undefined }))

/** An element as far as the page's layout touches it. */
function element() {
  const style: Record<string, string> = {}
  const none = () => undefined
  return { style, hidden: false, after: none, setAttribute: none, querySelector: () => null }
}

/** Black 2's page in a frame's page of `width` by `height`, showing `view`. */
function laid(width: number, height: number, view: ViewWord, { grown = false, ratio = 1 } = {}) {
  const elements = new Map<string, ReturnType<typeof element>>()
  const get = (id: string) => {
    const found = elements.get(id) ?? element()
    elements.set(id, found)
    return found
  }
  const classes = new Set<string>()
  const properties = new Map<string, string>()
  const root = {
    clientWidth: width,
    clientHeight: height,
    classList: {
      toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
    },
    style: { setProperty: (name: string, value: string) => properties.set(name, value) },
  }
  const win = Object.assign(new EventTarget(), {
    gen5: { started: () => false },
    devicePixelRatio: ratio,
  })
  vi.stubGlobal('window', win)
  vi.stubGlobal('HTMLElement', Object)
  vi.stubGlobal('document', {
    documentElement: root,
    getElementById: get,
    createElement: element,
  })
  inRoom({} as Parameters<typeof inRoom>[0])
  held.game?.fit(() => grown)
  held.game?.views?.turned(view, undefined)
  const { style } = get('screen')
  return {
    stage: get('stage').style.width,
    classes: [...classes],
    bar: properties.get('--room-bar'),
    picture: [style.left, style.top, style.width, style.height],
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  held.game = undefined
  held.room = {}
})

describe('Black 2 in the battle room in a narrow window (#270)', () => {
  // The frame over the new client's scene in a window of 640 px, less its border.
  it('shows the top screen at the full width under a bar of two rows', () => {
    expect(laid(356, 355, 'top')).toMatchObject({
      classes: ['bar-narrow'],
      bar: '84px',
      picture: ['0px', '2px', '356px', '267px'],
    })
  })

  it('takes three rows under the narrowest widths, and the screens what is left', () => {
    expect(laid(296, 355, 'top')).toMatchObject({
      classes: ['bar-narrow'],
      bar: '130px',
      picture: ['0px', '1px', '296px', '222px'],
    })
    // Both screens, one above the other: 355 less 130 px of height.
    expect(laid(296, 355, 'both').picture).toEqual(['73px', '0px', '150px', '225px'])
  })

  it('keeps the wider places as they were', () => {
    expect(laid(636, 363, 'top')).toMatchObject({
      classes: ['bar-beside'],
      bar: '44px',
      picture: ['0px', '0px', '484px', '363px'],
    })
    expect(laid(640, 564, 'both')).toMatchObject({
      classes: [],
      bar: '44px',
      picture: ['146px', '0px', '346px', '520px'],
    })
  })
})

describe('Black 2 in the larger frame of the battle room (#268)', () => {
  // The frame that the add-on gives a window of 1600 x 900, less its border.
  it('shows the top screen at three times', () => {
    expect(laid(768, 620, 'top', { grown: true })).toMatchObject({
      bar: '44px',
      picture: ['0px', '0px', '768px', '576px'],
    })
  })

  // 1536 x 729 at 125 %: 614.4 CSS pixels are three of the screen's to each of the game's.
  it('keeps a whole multiple at a pixel ratio of 1.25, unrounded', () => {
    const { classes, stage, picture } = laid(735, 461, 'top', { grown: true, ratio: 1.25 })
    expect([classes, stage]).toEqual([['bar-beside'], '614.4px'])
    expect(picture.map((side) => Number.parseFloat(side ?? ''))).toEqual([
      0,
      0,
      614.4,
      expect.closeTo(460.8, 6),
    ])
  })

  it('keeps today’s place in today’s frame', () => {
    expect(laid(636, 363, 'top', { ratio: 1.25 }).picture).toEqual(['0px', '0px', '484px', '363px'])
    expect(laid(636, 363, 'top', { ratio: 1.25 }).stage).toBe('484px')
  })
})

describe('the sceneries’ pictures in the battle room (#273)', () => {
  it('stand on the room, kept in the row beside the game file', async () => {
    const read = vi.fn(() => Promise.resolve(undefined))
    const write = vi.fn(() => Promise.resolve())
    held.room = { beside: { read, write } }
    laid(636, 363, 'top')
    const room = inRoom({} as Parameters<typeof inRoom>[0])
    held.game?.file?.('kept')
    expect(read).toHaveBeenCalledTimes(1)
    room?.pictures.keep('route_19', new Uint8Array(1))
    room?.pictures.save()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(write).toHaveBeenCalledTimes(1)
    held.game?.file?.('forgotten')
    expect(room?.pictures.picture('route_19')).toBeUndefined()
  })
})
