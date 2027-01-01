// What the spec of the sceneries' panel needs (#273): a stand-in for the picture walk and for the
// time a choice takes, drawn pictures for the shelf, and what of the panel is in sight. The page
// has the panel's own module under a wrapper, which hands out its shelf. Every picture is a plain
// colour of ours.
import { crc32, deflateSync } from 'node:zlib'

import { expect, type Page } from '@playwright/test'

import { BACKGROUNDS, type BackgroundName, PLACES } from '../src/gen5/background.ts'
import { GEN5 } from './live-gen5-tabs.ts'
import type { RoomPage } from './live-room-page.ts'

/** The first look of each place, which its picture is kept under. */
export const FIRST_LOOKS: readonly BackgroundName[] = PLACES.map(([first]) => first)
export { BACKGROUNDS }

/** The layouts of the core's picture: both screens stacked, beside each other, the top alone. */
export const SHAPES = { stacked: [256, 384], side: [512, 192], top: [256, 192] } as const

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length, 0)
  head.write(type, 4, 'latin1')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0)
  return Buffer.concat([head, body, crc])
}

/** A PNG of `shape`: the top screen in a colour by `place`, lighter upwards, with a pale disc low
 * on the right, and the rest grey. */
export function drawn(place: number, shape: keyof typeof SHAPES = 'stacked'): number[] {
  const [width, height] = SHAPES[shape]
  const hue = (place * 47) % 360
  const part = (turn: number) => 90 + 70 * Math.cos(((hue + turn) * Math.PI) / 180)
  const colour = [part(0), part(240), part(120)]
  const raw = Buffer.alloc(height * (1 + width * 3))
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const top = x < 256 && y < 192
      const disc = ((x - 180) / 60) ** 2 + ((y - 150) / 25) ** 2 < 1
      const shade = top ? (disc ? 2 : 1.5 - y / 320) : 0
      const pixel = top ? colour.map((value) => Math.min(255, value * shade)) : [128, 128, 128]
      raw.set(pixel, y * (1 + width * 3) + 1 + x * 3)
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8)
  return [
    ...Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', header),
      chunk('IDAT', deflateSync(raw)),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  ]
}

/** The panel's module with a walk that only counts its presses, and with the time a choice takes
 * as the spec says it. */
const WRAPPER = `
import * as own from '/room-scenery.ts?own'
const stand = globalThis.stand = {
  walk: 'off', takes: undefined, starts: 0, stops: 0, shelf: undefined,
}
const pictures = {
  start: () => { stand.starts += 1 },
  stop: () => { stand.stops += 1 },
  walk: () => stand.walk,
}
export const roomScenery = (parts) => {
  stand.shelf = parts.pictures
  const { control } = parts
  const takes = () => stand.takes ?? control.takes()
  return own.roomScenery({ ...parts, control: { ...control, takes, pictures } })
}
`

interface Stand {
  walk: string
  takes: string | undefined
  starts: number
  stops: number
  shelf: { keep: (name: string, png: Uint8Array) => void }
}

/** Puts the wrapper in the place of the panel's module, for every document of `page`. */
export const standIn = (page: Page) =>
  page.route(
    ({ pathname, search }) => pathname === '/room-scenery.ts' && search === '',
    (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: WRAPPER }),
  )

export function ours({ page }: RoomPage) {
  const frame = page.frames().find((each) => each.url().startsWith(GEN5))
  if (frame === undefined) throw new Error('no frame holds our page')
  return frame
}

/** Says where the walk stands, or when a choice counts, as live play would. */
export const tell = (room: RoomPage, said: { walk?: string; takes?: string }) =>
  ours(room).evaluate((words) => {
    Object.assign((globalThis as unknown as { stand: Stand }).stand, words)
  }, said)

export const presses = (room: RoomPage) =>
  ours(room).evaluate(() => {
    const { starts, stops } = (globalThis as unknown as { stand: Stand }).stand
    return { starts, stops }
  })

/** Fills the shelf with drawn pictures of `names`. */
export async function keep(
  room: RoomPage,
  names: readonly BackgroundName[],
  shape: keyof typeof SHAPES = 'stacked',
): Promise<void> {
  const pictures = names.map((name) => [name, drawn(FIRST_LOOKS.indexOf(name), shape)] as const)
  await ours(room).evaluate((found) => {
    const { stand } = globalThis as unknown as { stand: Stand }
    for (const [name, png] of found) stand.shelf.keep(name, new Uint8Array(png))
  }, pictures)
}

export const opener = ({ game }: RoomPage) =>
  game.getByRole('button', { name: 'Scenery', exact: true })
export const sceneries = ({ game }: RoomPage) => game.locator('#room-sceneries')
export const radio = ({ game }: RoomPage, name: string) =>
  game.locator('#room-sceneries').getByRole('radio', { name, exact: true })
export const look = ({ game }: RoomPage) => game.locator('#room-sceneries').getByLabel('Look')
export const walkButton = ({ game }: RoomPage) =>
  game.locator('#room-sceneries .sceneries-top button')
export const topLine = ({ game }: RoomPage) => game.locator('#room-sceneries .sceneries-top p')
export const spoken = ({ game }: RoomPage) => game.locator('#room-sceneries .sceneries-spoken')
export const list = ({ game }: RoomPage) => game.locator('#room-sceneries .sceneries-list')

/** The picture's part of the tile of `name`. */
export const tile = (room: RoomPage, name: string) =>
  radio(room, name).locator('xpath=..').locator('.sceneries-picture')

/** What the tile of `name` shows. */
export const shown = (room: RoomPage, name: string) =>
  tile(room, name).evaluate((element) => {
    const { getComputedStyle } = globalThis as unknown as {
      getComputedStyle: (of: unknown) => { backgroundImage: string; backgroundSize: string }
    }
    const { backgroundImage, backgroundSize } = getComputedStyle(element)
    return { image: backgroundImage, size: backgroundSize }
  })

/** What of the panel does not stand whole in sight: its walk button and its look in the panel, and
 * the chosen tile in the list, once the list is scrolled to it as the focus does. */
export const hiddenParts = (room: RoomPage) =>
  sceneries(room).evaluate((panel) => {
    interface Box {
      getBoundingClientRect(): { top: number; bottom: number; left: number; right: number }
      querySelector(selector: string): Box
      scrollIntoView(to: { block: 'nearest' }): void
    }
    const { innerWidth, innerHeight } = globalThis as unknown as Record<string, number>
    const within = (part: Box, of: Box) => {
      const inner = part.getBoundingClientRect()
      const outer = of.getBoundingClientRect()
      return (
        inner.top >= outer.top - 0.5 &&
        inner.bottom <= Math.min(outer.bottom, innerHeight ?? 0) + 0.5 &&
        inner.left >= outer.left - 0.5 &&
        inner.right <= Math.min(outer.right, innerWidth ?? 0) + 0.5
      )
    }
    const box = panel as unknown as Box
    const found: string[] = []
    for (const part of ['.sceneries-top button', 'select']) {
      if (!within(box.querySelector(part), box)) found.push(part)
    }
    const among = box.querySelector('.sceneries-list')
    const chosen = box.querySelector('.sceneries-tile:has(input:checked)')
    chosen.scrollIntoView({ block: 'nearest' })
    if (!within(chosen, among)) found.push('the chosen tile')
    return found
  })

interface ListBox {
  scrollTop: number
  getBoundingClientRect(): { top: number; bottom: number }
  querySelector(selector: string): ListBox
}

/** Whether the chosen tile stands whole in the list, as the list is scrolled now. */
export const chosenInSight = (room: RoomPage) =>
  list(room).evaluate((element) => {
    const among = element as unknown as ListBox
    const outer = among.getBoundingClientRect()
    const inner = among.querySelector('label:has(input:checked)').getBoundingClientRect()
    return inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5
  })

/** Scrolls the list so that the tile of `name` ends `below` px under the list's foot. */
export const putAtFoot = (room: RoomPage, name: string, below = 0) =>
  radio(room, name).evaluate((input, off) => {
    const label = (input as unknown as { parentElement: ListBox }).parentElement
    const among = (label as unknown as { closest: (selector: string) => ListBox }).closest(
      '.sceneries-list',
    )
    among.scrollTop +=
      label.getBoundingClientRect().bottom - among.getBoundingClientRect().bottom - off
  }, below)

export const scrolled = (room: RoomPage) =>
  list(room).evaluate((element) => (element as unknown as ListBox).scrollTop)

/** The chosen radio has the keys. */
export const hasKeys = (room: RoomPage, name: string) => expect(radio(room, name)).toBeFocused()
