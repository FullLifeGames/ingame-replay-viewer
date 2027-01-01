// The cover's calls to the page (#223, #266): the speed cap and the sound under it, and the meter
// that hears the cap lifted and given back.
import { afterEach, expect, it, vi } from 'vitest'

import { coverView } from './cover-view'

afterEach(() => vi.unstubAllGlobals())

const silent = { hush: () => undefined, restore: () => undefined }

/** An element of the cover, as far as the view uses it. */
function fakeElement() {
  const children: unknown[] = []
  return {
    hidden: true,
    textContent: '',
    parentElement: undefined as unknown,
    children,
    append: () => undefined,
    prepend: (child: { remove?: () => void }) => {
      child.remove = () => children.splice(children.indexOf(child), 1)
      children.unshift(child)
    },
  }
}

/** The page's cover and its words, and the images that the browser still decodes. */
function covered() {
  const [over, said] = [fakeElement(), fakeElement()]
  const decodes: { src: string; done: () => void; fail: () => void }[] = []
  class FakeImage {
    src = ''
    alt = 'none yet'
    decoding = 'auto'
    decode() {
      return new Promise<void>((resolve, reject) => {
        const fail = () => {
          reject(new Error('no image'))
        }
        decodes.push({ src: this.src, done: resolve, fail })
      })
    }
  }
  const revoked: string[] = []
  vi.stubGlobal('Image', FakeImage)
  vi.stubGlobal('URL', {
    createObjectURL: () => `blob:${String(decodes.length)}`,
    revokeObjectURL: (url: string) => revoked.push(url),
  })
  vi.stubGlobal('document', {
    querySelector: (name: string) => ({ '#cover': over, '#cover-words': said })[name] ?? null,
  })
  const view = coverView({
    emulator: () => undefined,
    picture: () => Promise.resolve(new Uint8Array()),
    sound: silent,
    capped: () => true,
    opened: () => undefined,
  })
  return { view, over, said, decodes, revoked }
}

// Scene: a press on "Take the pictures", or on a turn. The cover came up with an address whose
// picture the browser had yet to decode, and the game was black for that time.
it('comes up with an image that the browser has decoded', async () => {
  const { view, over, decodes, revoked } = covered()
  const decoded = view.decode(Uint8Array.of(7))
  expect(over.hidden).toBe(true)
  expect(over.children).toEqual([])
  expect(decodes[0]?.src).toBe('blob:0')
  decodes[0]?.done()
  const image = await decoded
  expect(revoked).toEqual(['blob:0'])
  view.show(image, '')
  expect(over.hidden).toBe(false)
  expect(over.children).toEqual([image])
  expect(image).toMatchObject({ decoding: 'sync', alt: '' })
  view.hide()
  expect(over.hidden).toBe(true)
  expect(over.children).toEqual([])
})

it('takes its image off for a plain cover with words', async () => {
  const { view, over, said, decodes } = covered()
  const decoded = view.decode(Uint8Array.of(7))
  decodes[0]?.done()
  view.show(await decoded, '')
  view.show(undefined, 'Going to turn 12')
  expect(over.children).toEqual([])
  expect(said.textContent).toBe('Going to turn 12')
})

it('refuses bytes that are no image, and frees their address', async () => {
  const { view, decodes, revoked } = covered()
  const decoded = view.decode(Uint8Array.of(7))
  decodes[0]?.fail()
  await expect(decoded).rejects.toThrow('no image')
  expect(revoked).toEqual(['blob:0'])
})

it('tells the meter when it lifts the speed cap and when it gives it back', () => {
  vi.stubGlobal('document', { querySelector: () => null })
  const heard: string[] = []
  const view = coverView({
    emulator: () => undefined,
    picture: () => Promise.resolve(new Uint8Array()),
    sound: { hush: () => heard.push('hush'), restore: () => heard.push('restore') },
    capped: () => true,
    opened: (open) => heard.push(open ? 'open' : 'closed'),
  })
  view.rush()
  expect(heard).toEqual(['hush', 'open'])
  view.calm()
  expect(heard).toEqual(['hush', 'open', 'restore', 'closed'])
})
