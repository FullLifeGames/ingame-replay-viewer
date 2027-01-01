// The pictures of the sceneries as the page and the browser keep them (#273). The bytes are made up:
// a PNG's signature and one more byte, never a frame of a game.
import { describe, expect, it, vi } from 'vitest'

import { PLACES } from '../../gen5/background'
import { PLACE_WORDS, SCENERY_GROUPS } from './scenery-words'
import { indexedBox, keptFile } from '../kept-file'
import { fakeIndexedDb } from '../kept-testing'
import type { PictureShelf } from './picture-shelf'
import { sceneryPictures } from './scenery-pictures'

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const drawn = (colour: number) => new Uint8Array([...PNG, colour])
/** The places in the order of the panel's list, which the walk follows. */
const FIRST = SCENERY_GROUPS.flatMap((group) =>
  PLACES.flatMap(([first]) => (PLACE_WORDS[first].group === group ? [first] : [])),
)
const ROW = 'black2 pictures'
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

/** A store with a kept game file, and a shelf for each page that opens it. */
function browser(full?: (key: string) => boolean) {
  const held = fakeIndexedDb(full)
  held.rows.set('black2', new File(['black two'], 'game.bin'))
  const page = () => {
    const store = keptFile(indexedBox(held.factory), 'black2', () => Promise.resolve(true))
    return { store, shelf: sceneryPictures(() => store.pictures) }
  }
  return { ...held, page }
}

/** The shelf of a page that has taken the kept file, once it read its row. */
async function opened(row: unknown) {
  const store = browser()
  store.rows.set(ROW, row)
  const { shelf } = store.page()
  shelf.file('kept')
  await settled()
  return shelf
}

describe('the shelf of the sceneries’ pictures', () => {
  it('misses every place’s first look, in the order of the panel’s list', () => {
    // As the picture walk takes it.
    const walks: PictureShelf = sceneryPictures(() => undefined)
    expect(walks.missing()).toEqual(FIRST)
  })

  it('takes a picture, as a copy of its own, and tells who listens', () => {
    const shelf = sceneryPictures(() => undefined)
    const heard = vi.fn()
    const deaf = shelf.listen(heard)
    const taken = new Uint8Array([7, ...drawn(1)]).subarray(1)
    shelf.keep('route_19', taken)
    expect(shelf.missing()).toEqual(FIRST.filter((name) => name !== 'route_19'))
    expect(shelf.picture('route_19')).toEqual(drawn(1))
    expect(shelf.picture('route_19')?.buffer.byteLength).toBe(drawn(1).length)
    expect(heard).toHaveBeenCalledTimes(1)
    deaf()
    shelf.keep('route_19', drawn(2))
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('has them again after a reload', async () => {
    const store = browser()
    const before = store.page().shelf
    before.file('new')
    before.keep('route_19', drawn(1))
    before.keep('castelia_city', drawn(2))
    before.save()
    await settled()
    expect(store.rows.get(ROW)).toEqual({
      version: 1,
      pictures: { route_19: drawn(1), castelia_city: drawn(2) },
    })
    const after = store.page().shelf
    const heard = vi.fn()
    after.listen(heard)
    after.file('kept')
    await settled()
    expect(after.picture('castelia_city')).toEqual(drawn(2))
    expect(after.missing()).toHaveLength(FIRST.length - 2)
    expect(heard).toHaveBeenCalled()
  })

  it.each(['new', 'forgotten'] as const)('empties at a %s file and tells it', async (is) => {
    const shelf = await opened({ version: 1, pictures: { route_19: drawn(1) } })
    const heard = vi.fn()
    shelf.listen(heard)
    shelf.file(is)
    expect(shelf.missing()).toEqual(FIRST)
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('drops a row that arrives after "Forget the game file"', async () => {
    const store = browser()
    store.rows.set(ROW, { version: 1, pictures: { route_19: drawn(1) } })
    const { shelf } = store.page()
    shelf.file('kept')
    shelf.file('forgotten')
    await settled()
    expect(shelf.missing()).toEqual(FIRST)
  })

  // Scene: a picture comes before the row is read, and the walk ends at once.
  it('loses neither the row’s pictures nor a newer one while the row is read', async () => {
    const store = browser()
    const old = { route_19: drawn(1), castelia_city: drawn(2) }
    store.rows.set(ROW, { version: 1, pictures: old })
    const { shelf } = store.page()
    shelf.file('kept')
    shelf.keep('route_19', drawn(9))
    shelf.save()
    await settled()
    expect(store.rows.get(ROW)).toEqual({
      version: 1,
      pictures: { route_19: drawn(9), castelia_city: drawn(2) },
    })
  })

  it('leaves no row after "Forget the game file"', async () => {
    const store = browser()
    const { store: file, shelf } = store.page()
    await file.forget()
    shelf.keep('route_19', drawn(1))
    shelf.save()
    await settled()
    expect(store.rows.size).toBe(0)
    expect(shelf.picture('route_19')).toEqual(drawn(1))
  })

  it('writes nothing while it holds no picture', async () => {
    const store = browser()
    store.page().shelf.save()
    await settled()
    expect(store.rows.has(ROW)).toBe(false)
  })

  it.each([
    ['another version', { version: 2, pictures: { route_19: drawn(1) } }],
    ['no record', [drawn(1)]],
    ['nothing', null],
    ['no pictures', { version: 1 }],
    ['bytes that are no PNG', { version: 1, pictures: { route_19: new Uint8Array(12) } }],
    ['no bytes', { version: 1, pictures: { route_19: 'a picture' } }],
    ['a name the set no longer holds', { version: 1, pictures: { route_1: drawn(1) } }],
    ['a look that is not a first one', { version: 1, pictures: { route_19_summer: drawn(1) } }],
  ])('takes nothing from %s', async (_, row) => {
    expect((await opened(row)).missing()).toEqual(FIRST)
  })

  it.each([
    ['full', () => browser((key) => key === ROW).page().shelf],
    ['refused', () => sceneryPictures(() => undefined)],
  ])('holds them for the page where the store is %s', async (_, make) => {
    const shelf = make()
    shelf.keep('route_19', drawn(1))
    shelf.save()
    await settled()
    expect(shelf.picture('route_19')).toEqual(drawn(1))
  })
})
