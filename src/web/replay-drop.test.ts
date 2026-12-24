// The box that takes a dropped file shows that one hangs over it (#242). Node has no DOM, so the
// box and the document are event targets of our own.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { wireDrop } from './replay-drop'

const OVER = 'file-over'

/** A box with one child, and whether it takes a file. */
function setup() {
  const state = { open: true, taken: [] as unknown[] }
  const child = new EventTarget()
  const classes = new Set<string>()
  const box = Object.assign(new EventTarget(), {
    classList: {
      toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
      remove: (name: string) => classes.delete(name),
    },
    contains: (node: unknown) => node === box || node === child,
  })
  wireDrop(
    box as unknown as HTMLElement,
    () => state.open,
    (file) => state.taken.push(file),
  )
  const drag = (type: string, to: EventTarget | null = null, types = ['Files']) => {
    const dataTransfer = { types, files: ['a file'], dropEffect: 'none' }
    const event = new Event(type, { cancelable: true })
    Object.defineProperties(event, {
      dataTransfer: { value: dataTransfer },
      relatedTarget: { value: to },
    })
    box.dispatchEvent(event)
  }
  return { state, child, drag, over: () => classes.has(OVER) }
}

beforeEach(() => vi.stubGlobal('document', new EventTarget()))
afterEach(() => vi.unstubAllGlobals())

// Scene: the visitor drags a file from a folder window over the box.
describe('wireDrop', () => {
  it('marks the box from the enter on, over a child too, and unmarks it at the leave', () => {
    const { child, drag, over } = setup()
    drag('dragenter')
    expect(over()).toBe(true)
    drag('dragleave', child)
    drag('dragover')
    expect(over()).toBe(true)
    drag('dragleave')
    expect(over()).toBe(false)
  })

  it('unmarks the box at the drop and at the end of a drag', () => {
    const { state, drag, over } = setup()
    drag('dragenter')
    drag('drop')
    expect([over(), state.taken]).toEqual([false, ['a file']])
    drag('dragenter')
    drag('dragend')
    expect(over()).toBe(false)
  })

  it('never marks a box that takes no file, and drops the mark when it closes', () => {
    const { state, drag, over } = setup()
    drag('dragenter')
    state.open = false
    drag('dragover')
    expect(over()).toBe(false)
    drag('dragenter')
    drag('drop')
    expect([over(), state.taken]).toEqual([false, []])
  })

  it('leaves a drag of text alone', () => {
    const { drag, over } = setup()
    drag('dragenter', null, ['text/plain'])
    expect(over()).toBe(false)
  })
})
