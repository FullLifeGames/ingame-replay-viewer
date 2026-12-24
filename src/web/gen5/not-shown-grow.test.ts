import { afterEach, expect, it, vi } from 'vitest'

import { droppedRow } from '../not-shown-list'
import { notShownList } from '../not-shown-parts'
import { growNotShown } from './not-shown-view'

/** An element that holds what the view writes into it. */
class Written {
  hidden = false
  open = false
  textContent = ''
  children: unknown[] = []
  replaceChildren(...children: unknown[]) {
    this.children = children
  }
  append(...children: unknown[]) {
    this.children.push(...children)
  }
}

afterEach(() => vi.unstubAllGlobals())

// Scene: live play in Black 2, the visitor opened the closed part and the list grows (#241).
it('shows the column without the players’ panel, and the closed part stays open', () => {
  const elements = new Map<string, Written>()
  const find = (selector: string) => {
    const found = elements.get(selector) ?? new Written()
    elements.set(selector, found)
    return found
  }
  vi.stubGlobal('document', { querySelector: find, createElement: () => new Written() })
  find('#beside').hidden = true
  const spacer = droppedRow({ line: 0, reason: 'spacer', text: '|' })
  const chat = droppedRow({ line: 1, reason: 'chat', text: '|c|a|hi' })
  growNotShown(notShownList([spacer]))
  expect([find('#beside').hidden, find('#panel').hidden]).toEqual([false, true])
  find('#not-shown-apart').open = true
  growNotShown(notShownList([spacer, chat]))
  expect(find('#not-shown-apart').open).toBe(true)
  expect(find('#not-shown-rows').children).toHaveLength(1)
})
