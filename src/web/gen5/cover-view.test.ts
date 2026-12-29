// The cover's calls to the page (#223, #266): the speed cap and the sound under it, and the meter
// that hears the cap lifted and given back.
import { afterEach, expect, it, vi } from 'vitest'

import { coverView } from './cover-view'

afterEach(() => vi.unstubAllGlobals())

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
