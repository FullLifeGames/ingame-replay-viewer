// The row of the sceneries' pictures beside the kept game file (#273): it comes and goes with the
// file's row, in one transaction.
import { describe, expect, it } from 'vitest'

import { indexedBox, keptFile } from './kept-file'
import { picturesRow } from './kept-name'
import { fakeIndexedDb } from './kept-testing'

const file = (text: string) => new File([text], 'game.bin')
const ROW = picturesRow('black2')

/** The kept file of Black 2 over a store of ours, whose check takes a file that begins "black". */
function kept(full?: (key: string) => boolean) {
  const browser = fakeIndexedDb(full)
  const passes = async (found: File) => (await found.text()).startsWith('black')
  const store = keptFile(indexedBox(browser.factory), 'black2', passes)
  return { ...browser, store }
}

/** A store with a game file and its pictures. */
async function filled(full?: (key: string) => boolean) {
  const held = kept(full)
  await held.store.write(file('black two'))
  held.rows.set(ROW, 'pictures')
  return held
}

describe('the pictures’ row beside the kept game file', () => {
  it('is named after the game, beside the file’s row', () => {
    expect(ROW).toBe('black2 pictures')
  })

  it('is written where the file’s row is there, and read back', async () => {
    const { store, rows } = kept()
    await store.write(file('black two'))
    await store.pictures.write({ tile: 1 })
    expect(rows.get(ROW)).toEqual({ tile: 1 })
    expect(await store.pictures.read()).toEqual({ tile: 1 })
  })

  // Scene: "Forget the game file" pressed while a walk runs; the walk ends and saves.
  it('is not written without the file’s row', async () => {
    const { store, rows } = await filled()
    await store.forget()
    await store.pictures.write({ tile: 1 })
    expect(rows.size).toBe(0)
  })

  it('goes with "Forget the game file"', async () => {
    const { store, rows } = await filled()
    expect(await store.forget()).toBe(true)
    expect(rows.size).toBe(0)
  })

  it('goes when another file is picked', async () => {
    const { store, rows } = await filled()
    expect(await store.write(file('black too'))).toBe('kept')
    expect([...rows.keys()]).toEqual(['black2'])
  })

  it('goes with a kept file that fails its check', async () => {
    const { store, rows } = await filled()
    rows.set('black2', file('zeros'))
    expect(await store.read()).toBeUndefined()
    expect(rows.size).toBe(0)
  })

  it('stays with the old file where the store takes no new one', async () => {
    let full = false
    const { store, rows } = await filled((key) => full && key === 'black2')
    full = true
    expect(await store.write(file('black too'))).toBe('failed')
    expect(rows.get(ROW)).toBe('pictures')
  })

  it('stays as it was, and nothing throws, where the store is full', async () => {
    const { store, rows } = await filled((key) => key === ROW)
    await expect(store.pictures.write('more')).resolves.toBeUndefined()
    expect(rows.get(ROW)).toBe('pictures')
  })

  it('is none, and nothing throws, where the browser refuses storage', async () => {
    const refused = () => Promise.reject(new DOMException('no storage here', 'SecurityError'))
    const { pictures } = keptFile(refused, 'black2', () => Promise.resolve(true))
    await expect(pictures.write('x')).resolves.toBeUndefined()
    await expect(pictures.read()).resolves.toBeUndefined()
  })

  it('is each game’s own', async () => {
    const { store, rows } = await filled()
    rows.set('emerald', file('emerald'))
    rows.set(picturesRow('emerald'), 'none of Black 2’s')
    await store.forget()
    expect([...rows.keys()]).toEqual(['emerald', picturesRow('emerald')])
  })
})
