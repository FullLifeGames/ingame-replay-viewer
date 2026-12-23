import { afterEach, describe, expect, it, vi } from 'vitest'

import { droppedRow } from './not-shown-list'
import { notShownList } from './not-shown-parts'
import { growList, showList } from './not-shown-view'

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

/** What a row's element says, its parts joined. */
const texts = (items: readonly unknown[]): string[] =>
  items.map((item) =>
    (item as Written).children
      .map((part) =>
        typeof part === 'string' ? part : (part as { textContent: string }).textContent,
      )
      .join(''),
  )

const later = droppedRow({ line: 4, reason: 'chat', text: '|c|a|bye' })

// Scene: on the live page the list grows while the battle plays, and the player has the closed part
// open (#231).
describe('growList', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps the rows that stand as they are and the part as the player left it', () => {
    const find = page()
    showList(notShownList([]))
    expect(find('#not-shown-apart').hidden).toBe(true)
    growList(notShownList([spacer, chat]))
    const apart = find('#not-shown-apart')
    expect(apart.hidden).toBe(false)
    const [row] = find('#not-shown-rows').children
    const [apartRow] = find('#not-shown-apart-rows').children
    apart.open = true
    growList(notShownList([spacer, chat, later]))
    expect(apart.open).toBe(true)
    expect(find('#not-shown-rows').children).toHaveLength(2)
    expect(find('#not-shown-rows').children[0]).toBe(row)
    expect(find('#not-shown-apart-rows').children[0]).toBe(apartRow)
    showList(notShownList([]))
    expect([apart.open, apart.hidden]).toEqual([false, true])
    expect(find('#not-shown-rows').children).toEqual([])
  })

  it('replaces a row that changed, told by its line and words', () => {
    const find = page()
    growList(notShownList([chat]))
    const [before] = find('#not-shown-rows').children
    growList(notShownList([{ ...chat, detail: 'more' }]))
    const rows = find('#not-shown-rows').children
    expect(rows).toHaveLength(1)
    expect(rows[0]).not.toBe(before)
    expect(texts(rows)[0]).toContain('; more')
  })

  it('keeps two rows that read the same as two', () => {
    const find = page()
    growList(notShownList([chat, chat]))
    growList(notShownList([chat, chat]))
    expect(new Set(find('#not-shown-rows').children).size).toBe(2)
  })
})
