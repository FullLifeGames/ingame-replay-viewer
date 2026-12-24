// A picked or dropped file whose bytes the page cannot read: a folder, or a file that was moved or
// deleted since the pick (#242). Both pages say one sentence of ours, never the browser's words.
import { describe, expect, it } from 'vitest'

import { fileSource } from '../replay-source'
import { VISITOR_LINES, visitorLine } from '../visitor'
import { ownReplay } from './own-replay'
import type { ReplayChoice } from './replay-player'

const UNREAD = 'The page could not read this file. Pick or drop one replay file, not a folder.'

/** A file whose reads fail as a dropped folder's do; `front` is what its front gives, if it does. */
function unreadable(front?: string) {
  const gone = () => Promise.reject(new DOMException('A requested file was not found', 'NotFound'))
  return {
    name: 'folder',
    size: 4096,
    text: gone,
    slice: () => ({
      arrayBuffer: () =>
        front === undefined ? gone() : Promise.resolve(new TextEncoder().encode(front).buffer),
    }),
  }
}

function setup() {
  const page = { said: [] as string[], picked: [] as ReplayChoice[], taken: 0 }
  const own = ownReplay({
    fetchJson: () => Promise.reject(new Error('no link here')),
    say: (line) => page.said.push(line),
    pick: (choice) => {
      page.picked.push(choice)
      return Promise.resolve(true)
    },
    taken: () => {
      page.taken += 1
    },
    busy: () => undefined,
    running: () => false,
  })
  return { own, page }
}

// Scene: the visitor drops a folder on the box of the Gen 5 page.
describe('a file the page cannot read', () => {
  it.each([
    ['at its front', unreadable()],
    ['past its front', unreadable('<html>')],
  ])('gets our sentence %s and leaves the replay shown', async (_, file) => {
    const { own, page } = setup()
    await own.file(file)
    expect(page.said.at(-1)).toBe(UNREAD)
    expect([page.picked, page.taken]).toEqual([[], 0])
    await expect(own.settled()).resolves.toBe(true)
  })

  it('gets the same sentence on the Emerald pages, with no report link', async () => {
    const error = await fileSource(unreadable()).catch((thrown: unknown) => thrown)
    expect(visitorLine(error)).toMatchObject({ line: UNREAD, report: false })
    expect(VISITOR_LINES.fileUnread.text).toBe(UNREAD)
  })
})
