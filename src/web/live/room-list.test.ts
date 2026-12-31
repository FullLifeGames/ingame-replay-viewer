// The list's button in Showdown's battle room (#241): it waits for a row of the list, and the rows
// of the closed part, which leave nothing out of the battle, are none (#270).
import { afterEach, describe, expect, it, vi } from 'vitest'

import { roomList } from './room-list'
import type { RoomPanels } from './room-panel'

vi.mock('../practice/elements.ts', () => ({
  element: (_page: string, id: string) => (id === 'beside' ? page.list : page.button),
}))

const page = vi.hoisted(
  (): { button: { hidden: boolean; textContent: string }; list: unknown } => ({
    button: { hidden: false, textContent: '' },
    list: undefined,
  }),
)

afterEach(() => {
  vi.unstubAllGlobals()
})

/** The button over a list that holds `open` rows and `apart` in its closed part. */
function shown(open: number, apart: number) {
  const rows = (selector: string) =>
    selector.split(', ').some((each) => (each.includes('apart') ? apart : open) > 0)
  page.list = {
    querySelector: (selector: string) =>
      selector === '#not-shown'
        ? { textContent: `Not shown in the game (${String(open)})` }
        : rows(selector)
          ? {}
          : null,
  }
  vi.stubGlobal(
    'MutationObserver',
    class {
      observe(): void {
        return undefined
      }
    },
  )
  vi.stubGlobal('HTMLButtonElement', Object)
  vi.stubGlobal('HTMLElement', Object)
  let closed = 0
  const close = () => {
    closed += 1
  }
  roomList({ add: () => close } as unknown as RoomPanels)
  return { ...page.button, closed }
}

describe('the list’s button in the battle room', () => {
  it('stays away for the closed part alone', () => {
    expect(shown(0, 26)).toMatchObject({ hidden: true, closed: 1 })
  })

  it('comes with the first open row, and names the heading', () => {
    expect(shown(1, 26)).toMatchObject({ hidden: false, textContent: 'Not shown in the game (1)' })
  })
})
