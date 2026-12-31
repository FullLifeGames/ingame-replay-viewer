// The larger frame, on the rooms that both of Showdown's clients gave at their pin (#268), and what
// the games' pages draw in it.
import { describe, expect, it } from 'vitest'

import { barFor } from '../live/room-narrow'
import { fitGrown, fittings } from './room-fit'
import { BLACK2, EMERALD } from './room-game'
import { CHAT, type Ground, largeFrame } from './room-large'
import { type Box, type Layout, placeRoom, type Screens } from './room-place'
import { reachOf } from './room-stand'

const TOP: Screens = { ...BLACK2.screens, count: 1 }
const SCENE: Box = { left: 0, top: 56, width: 640, height: 360 }

/** The room's width in each client, by the window's size. */
const ROOMS = {
  '1280x720': { old: 958, new: 956 },
  '1600x900': { old: 1118, new: 1180 },
  '1920x1080': { old: 1180, new: 1256 },
  '2560x1440': { old: 1180, new: 1743 },
  '1536x729': { old: 1086, new: 1180 },
  '1440x780': { old: 1038, new: 1084 },
  '1536x700': { old: 1086, new: 1180 },
  '1600x780': { old: 1118, new: 1180 },
  '1616x748': { old: 1126, new: 1180 },
} as const

type WindowSize = keyof typeof ROOMS
type Client = 'old' | 'new'
type Change = Partial<Omit<Ground, 'today'>>

/** The room of `client` in a window of `size`, with Black 2's top screen in it. */
function ground(size: WindowSize, client: Client, change: Change = {}): Ground {
  const [width = 0, height = 0] = size.split('x').map(Number)
  const room = { left: -1, top: 56, width: ROOMS[size][client] + 1, height: height - 56 }
  const at = {
    scene: SCENE,
    room,
    window: { width, height },
    flush: false,
    ratio: size === '1536x729' ? 1.25 : 1,
    game: BLACK2,
    screens: TOP,
    stand: 'over' as const,
    begun: true,
    ...change,
  }
  const under = reachOf(at.screens, at, at.stand)
  const today = placeRoom({ ...at, bar: 44, under }, at.stand)?.frame
  if (today === undefined) throw new Error('the frame is hidden')
  return { ...at, today }
}

/** The layout of two screens that the page asks for. */
const askedOf = ({ stand }: Ground): Layout => (stand === 'beside' ? 'side' : 'stacked')

/** What the page draws in a frame, and the page's size. */
function pageIn({ width, height }: Box, at: Ground) {
  const { screens, ratio } = at
  const area = { width: width - 4, height: height - 4 }
  const asked = askedOf(at)
  return { area, ...fitGrown(area, screens, { bar: barFor(area.width), ratio, asked }) }
}

/** The picture's size there, and the bar's place. */
function drawn(frame: Box, at: Ground) {
  const { bar, picture } = pageIn(frame, at)
  return [Math.round(picture.width * 10) / 10, Math.round(picture.height * 10) / 10, bar]
}

function large(at: Ground) {
  const got = largeFrame(at)
  if (got === undefined) return undefined
  const { width, height } = got.frame
  return { frame: [width, height], picture: drawn(got.frame, at), buttons: got.buttons }
}

const BOTH_CLIENTS = ['old', 'new'] as const

describe('Black 2’s top screen in the larger frame', () => {
  it.each([
    ['1280x720', [640, 432], [512, 384, 'above']],
    ['1600x900', [772, 624], [768, 576, 'above']],
    ['1920x1080', [772, 624], [768, 576, 'above']],
    ['1536x729', [739, 465], [614.4, 460.8, 'beside']],
  ] as const)('in a window of %s, in both clients', (size, frame, picture) => {
    for (const client of BOTH_CLIENTS) {
      const got = large(ground(size, client))
      expect(got).toEqual({ frame, picture, buttons: frame[1] + 3 })
    }
  })

  it('goes by the wide room of the new client in a window of 2560x1440', () => {
    expect(large(ground('2560x1440', 'old'))?.picture).toEqual([768, 576, 'above'])
    expect(large(ground('2560x1440', 'new'))).toEqual({
      frame: [1284, 1008],
      picture: [1280, 960, 'above'],
      buttons: 1011,
    })
  })

  it('stands in the scene’s corner', () => {
    expect(largeFrame(ground('1600x900', 'old'))?.frame).toMatchObject({ left: 0, top: 56 })
  })
})

describe('Emerald’s picture in the larger frame', () => {
  const emerald = { game: EMERALD, screens: EMERALD.screens }

  it.each([
    ['1600x900', [724, 528], [720, 480, 'above']],
    ['1920x1080', [724, 528], [720, 480, 'above']],
    ['1536x729', [640, 432], [576, 384, 'above']],
  ] as const)('in a window of %s, in both clients', (size, frame, picture) => {
    for (const client of BOTH_CLIENTS) {
      expect(large(ground(size, client, emerald))).toMatchObject({ frame, picture })
    }
  })

  it('goes by the wide room of the new client in a window of 2560x1440', () => {
    expect(large(ground('2560x1440', 'old', emerald))?.picture).toEqual([720, 480, 'above'])
    expect(large(ground('2560x1440', 'new', emerald))?.picture).toEqual([1200, 800, 'above'])
  })

  // Two times fits there as today, and three times does not.
  it('stays as it is in a window of 1280x720', () => {
    for (const client of BOTH_CLIENTS) {
      expect(large(ground('1280x720', client, emerald))).toBeUndefined()
    }
  })
})

// The windows of review 3's F1: the height that a double's second request needs under the buttons'
// top goes from the frame.
describe('the larger frame in a window 780 px high', () => {
  const emerald = { game: EMERALD, screens: EMERALD.screens }

  it.each([
    ['Black 2, new client', ground('1600x780', 'new'), [819, 525], [694.7, 521, 'beside']],
    ['Black 2, old client', ground('1600x780', 'old'), [640, 432], [512, 384, 'above']],
    ['Emerald, new client', ground('1440x780', 'new', emerald), [669, 491], [664.5, 443, 'above']],
    ['Emerald, old client', ground('1440x780', 'old', emerald), [669, 491], [664.5, 443, 'above']],
  ] as const)('is for %s', (_, at, frame, picture) => {
    expect(large(at)).toEqual({ frame, picture, buttons: frame[1] + 3 })
  })
})

// Where the largest fit takes the bar beside and no whole number does, the frame's height and width
// are whole pixels. The page fits again into what they leave (review 3, F2).
describe('the bar beside a picture that is no whole multiple', () => {
  // `controls` of 205 and 170 give the frame's height that these windows were found at.
  const emerald = { game: { ...EMERALD, controls: 205 }, screens: EMERALD.screens }
  const black2 = { game: { ...BLACK2, controls: 170 } }

  it.each([
    ['Emerald', ground('1536x700', 'old', emerald), [770, 435], [646, 430.7, 'beside']],
    ['Emerald', ground('1536x700', 'new', emerald), [772, 436], [648, 432, 'beside']],
    ['Black 2', ground('1616x748', 'old', black2), [810, 519], [686, 514.5, 'beside']],
    ['Black 2', ground('1616x748', 'new', black2), [811, 519], [686.7, 515, 'beside']],
  ] as const)('stays beside for %s', (_, at, frame, picture) => {
    expect(large(at)).toMatchObject({ frame, picture })
  })
})

describe('both screens in the larger frame', () => {
  const beside = { screens: BLACK2.screens, stand: 'beside' } as const
  const stacked = { screens: BLACK2.screens, stand: 'over' } as const

  it('stand beside each other as large as they fit where no whole number does', () => {
    expect(large(ground('1600x900', 'old', beside))).toMatchObject({
      frame: [802, 360],
      buttons: 363,
    })
    expect(large(ground('1600x900', 'old', beside))?.picture[0]).toBeCloseTo(798, 0)
    expect(large(ground('1600x900', 'new', beside))?.picture[0]).toBeCloseTo(860, 0)
  })

  it('take a whole number beside each other from three quarters of the largest fit on', () => {
    expect(large(ground('1536x729', 'new', beside))?.picture).toEqual([819.2, 307.2, 'above'])
    // Two times would be 1024 px wide there, and 1423 px fit.
    expect(large(ground('2560x1440', 'new', beside))?.picture[0]).toBeCloseTo(1423, 0)
  })

  it('reach the room’s foot when stacked, over the buttons, which keep their place', () => {
    expect(large(ground('2560x1440', 'old', stacked))).toEqual({
      frame: [772, 1384],
      picture: [768, 1152, 'above'],
      buttons: undefined,
    })
  })

  // The room's height limits them there already.
  it('stay as they are when stacked in lower windows', () => {
    for (const size of ['1280x720', '1600x900', '1920x1080', '1536x729'] as const) {
      expect(large(ground(size, 'new', stacked))).toBeUndefined()
    }
  })

  it('stay on the scene when stacked before the battle began', () => {
    expect(large(ground('2560x1440', 'old', { ...stacked, begun: false }))).toBeUndefined()
  })
})

// Review 4, F1: the add-on takes the largest picture here, with the bar beside it. In the frame made
// for that one, the page finds the whole multiple with the bar above, which is narrower than today's.
describe('a window whose larger frame would draw a smaller picture', () => {
  it.each([
    ['old', '1292x652', 964, 1.1],
    ['new', '1280x656', 956, 1.125],
  ] as const)('keeps today’s frame: %s client, %s', (client, size, roomWidth, ratio) => {
    const [width = 0, height = 0] = size.split('x').map(Number)
    const room = { left: -1, top: 56, width: roomWidth + 1, height: height - 56 }
    const at = ground('1600x900', client, { room, window: { width, height }, ratio })
    expect(largeFrame(at)).toBeUndefined()
  })
})

// Review 4, S6: the browser gives 90 % as a float a little under 0.9, so 720 of the screen's pixels
// come a little over 800 CSS pixels, which must not round up to 801.
it('leaves the chat its width at a zoom of 90 %', () => {
  const room = { left: -1, top: 56, width: 1121, height: 816 }
  const window = { width: 1604, height: 872 }
  const emerald = { game: EMERALD, screens: EMERALD.screens }
  const at = ground('1600x900', 'old', { ...emerald, room, window, ratio: Math.fround(0.9) })
  const width = largeFrame(at)?.frame.width ?? Number.NaN
  expect(room.left + room.width - width).toBeGreaterThanOrEqual(CHAT)
})

describe('a frame that cannot grow', () => {
  const at = (change: Change) => largeFrame(ground('1600x900', 'new', change))
  const room: Box = { left: -1, top: 56, width: 1181, height: 844 }

  it('is one whose chat begins right under the scene', () => {
    expect(at({ flush: true })).toBeUndefined()
  })

  it('is one over a scene that the client scaled', () => {
    expect(at({ scene: { ...SCENE, width: 480, height: 270 } })).toBeUndefined()
  })

  it('is one whose scene left the room’s corner', () => {
    expect(at({ scene: { ...SCENE, top: 16 } })).toBeUndefined()
    expect(at({ scene: { ...SCENE, left: 270 } })).toBeUndefined()
  })

  it('is one that would leave the chat too little', () => {
    expect(at({ room: { ...room, width: 640 + CHAT } })).toBeUndefined()
    expect(at({ room: { ...room, width: 641 + CHAT } })).toBeDefined()
  })

  // The top screen could be 505 px wide there, and it has 485 today.
  it('is one that would gain less than a twentieth', () => {
    expect(at({ room: { ...room, height: 582 } })).toBeUndefined()
    expect(at({ room: { ...room, height: 596 } })).toBeDefined()
  })
})

// The window's size and the monitor's scale can be anything.
describe('at every size of the window', () => {
  const games = [
    { game: BLACK2, screens: TOP, stand: 'over' },
    { game: BLACK2, screens: BLACK2.screens, stand: 'beside' },
    { game: BLACK2, screens: BLACK2.screens, stand: 'over' },
    { game: EMERALD, screens: EMERALD.screens, stand: 'over' },
  ] as const
  const grounds = [1, 1.1, 1.25, 1.5, 2].flatMap((ratio) =>
    [900, 957, 1033, 1180, 1431, 1743].flatMap((width) =>
      [560, 664, 701, 844, 919, 1024, 1384].flatMap((height) =>
        games.map((shown) => {
          const room = { left: -1, top: 56, width: width + 1, height }
          const window = { width: width + 400, height: height + 56 }
          return ground('1600x900', 'new', { ...shown, ratio, room, window })
        }),
      ),
    ),
  )
  const grown = grounds.flatMap((at) => {
    const got = largeFrame(at)
    return got === undefined ? [] : [{ at, ...got }]
  })

  it('leaves the chat its width and Showdown’s buttons their height', () => {
    expect(grown.length).toBeGreaterThan(300)
    for (const { at, frame, buttons } of grown) {
      const { room, game } = at
      expect(room.left + room.width - frame.left - frame.width).toBeGreaterThanOrEqual(CHAT)
      // A frame held at the scene's height leaves the buttons where they stand today.
      const foot = buttons === undefined ? frame.height : buttons + game.controls
      if (frame.height > SCENE.height) expect(foot).toBeLessThanOrEqual(room.height)
      expect(frame.width).toBeGreaterThanOrEqual(640)
    }
  })

  it('gets the largest picture that it takes from the page', () => {
    for (const { at, frame } of grown) {
      const { area, picture } = pageIn(frame, at)
      const around = { bar: barFor(area.width), asked: askedOf(at) }
      const most = fittings(area, at.screens, around).map(({ unit, scale }) => unit.width * scale)
      // A whole multiple stands as the add-on chose it. Any other picture is the largest there is,
      // but for the parts of a pixel that the frame's whole numbers leave.
      const times = (picture.width / at.screens.width) * at.ratio
      if (Math.abs(times - Math.round(times)) < 0.001) continue
      expect(picture.width).toBeGreaterThan(Math.max(...most) - 3)
    }
  })

  // The client's box of the scene is 360 px high, and up to two more with its border.
  it('is never lower than the scene, with the buttons under the frame', () => {
    for (const { frame, buttons } of grown) {
      expect(frame.height).toBeGreaterThanOrEqual(360)
      expect(buttons ?? frame.height + 3).toBe(frame.height + 3)
    }
    const high = { ...SCENE, height: 361 }
    const at = ground('1600x900', 'old', { screens: BLACK2.screens, stand: 'beside', scene: high })
    expect(largeFrame(at)).toMatchObject({ frame: { height: 361 }, buttons: 364 })
  })

  // Scene: a frame as wide as the scene and no higher than it has room to spare round a small
  // picture, which must stay the whole multiple that the add-on chose.
  it('keeps a whole multiple whole in a frame held at the scene’s size', () => {
    const at = ground('1600x900', 'old', {
      game: EMERALD,
      screens: EMERALD.screens,
      ratio: 1.5,
      room: { left: -1, top: 56, width: 957, height: 558 },
      window: { width: 1276, height: 614 },
    })
    expect(large(at)).toMatchObject({ frame: [640, 360], picture: [480, 320, 'beside'] })
  })

  it('hugs the picture that the page draws in it', () => {
    for (const { at, frame } of grown) {
      const { area, bar, picture } = pageIn(frame, at)
      const [free, above] = [area.width - picture.width, bar === 'above' ? 44 : 0]
      expect(picture.width).toBeLessThanOrEqual(area.width + 0.001)
      expect(picture.height).toBeLessThanOrEqual(area.height - above + 0.001)
      // The frame is no higher than it needs to be, or no wider where it reaches the room's foot.
      const rest = area.height - above - picture.height
      const held = frame.height === SCENE.height
      if (!held) expect(Math.min(rest, bar === 'above' ? free : rest)).toBeLessThan(1.5)
    }
  })
})
