import { afterEach, describe, expect, it, vi } from 'vitest'

import { droppedRow } from './not-shown-list'
import { notShownList } from './not-shown-parts'
import { showList } from './not-shown-view'

/** An element that holds what the view writes into it. */
class Written {
  hidden = false
  open = false
  children: unknown[] = []
  replaceChildren(...children: unknown[]) {
    this.children = children
  }
  append(...children: unknown[]) {
    this.children.push(...children)
  }
}

function page() {
  const elements = new Map<string, Written>()
  const find = (selector: string) => {
    const found = elements.get(selector) ?? new Written()
    elements.set(selector, found)
    return found
  }
  vi.stubGlobal('HTMLDetailsElement', Written)
  vi.stubGlobal('document', { querySelector: find, createElement: () => new Written() })
  return find
}

const chat = droppedRow({ line: 1, reason: 'chat', text: '|c|a|hi' })
const spacer = droppedRow({ line: 0, reason: 'spacer', text: '|' })

// Scene: a visitor opens the closed part and picks another replay (#229).
describe('showList', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('closes the part at each new list, fills it, and hides it when there is nothing for it', () => {
    const find = page()
    showList(notShownList([spacer, chat]))
    const apart = find('#not-shown-apart')
    expect(apart.hidden).toBe(false)
    expect(find('#not-shown-rows').children).toHaveLength(1)
    expect(find('#not-shown-apart-rows').children).toHaveLength(1)
    apart.open = true
    showList(notShownList([chat]))
    expect([apart.open, apart.hidden]).toEqual([false, true])
  })
})
