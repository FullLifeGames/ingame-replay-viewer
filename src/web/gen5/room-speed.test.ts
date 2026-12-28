// The speed in the panel under "Black 2" in Showdown's battle room (#266), on a stubbed page.
import { afterEach, describe, expect, it, vi } from 'vitest'

import { COPIED, COPY_BY_HAND, roomSpeed } from './room-speed'

class Fake {
  id = ''
  type = ''
  textContent = ''
  children: Fake[] = []
  open = false
  classList = { contains: () => this.open }
  private readonly heard = new Map<string, () => void>()
  append(...children: Fake[]) {
    this.children.push(...children)
  }
  addEventListener(type: string, heard: () => void) {
    this.heard.set(type, heard)
  }
  contains(node: unknown): boolean {
    return node === this || this.children.some((child) => child.contains(node))
  }
  press() {
    this.heard.get('click')?.()
  }
}

interface Browser {
  /** The browser refuses `navigator.clipboard`. */
  refuses?: boolean
  /** It refuses the older copy of a selection too. */
  refusesBoth?: boolean
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function page({ refuses = false, refusesBoth = false }: Browser = {}) {
  vi.useFakeTimers()
  const copied: string[] = []
  let selected: Fake | undefined
  vi.stubGlobal('navigator', {
    clipboard: {
      writeText: (text: string) => {
        if (refuses) return Promise.reject(new Error('refused'))
        copied.push(text)
        return Promise.resolve()
      },
    },
  })
  vi.stubGlobal('document', {
    createElement: () => new Fake(),
    execCommand: (command: string) => {
      if (refusesBoth || command !== 'copy' || selected === undefined) return false
      copied.push(selected.textContent)
      return true
    },
  })
  vi.stubGlobal('window', {
    getSelection: () => ({
      get anchorNode() {
        return selected ?? null
      },
      get isCollapsed() {
        return selected === undefined
      },
      selectAllChildren: (node: Fake) => {
        selected = node
      },
      removeAllRanges: () => {
        selected = undefined
      },
    }),
    setInterval,
  })
  const [panel, opener] = [new Fake(), new Fake()]
  let count = 0
  roomSpeed(
    panel as unknown as HTMLElement,
    opener as unknown as HTMLElement,
    () => `speed ${String((count += 1))}`,
  )
  const [line, button, said] = panel.children as [Fake, Fake, Fake]
  const press = async () => {
    button.press()
    await vi.advanceTimersByTimeAsync(0)
  }
  return { panel, opener, line, button, said, copied, press, selected: () => selected }
}

describe('roomSpeed', () => {
  it('adds the line and a button to the panel', () => {
    const { button, line } = page()
    expect(button.textContent).toBe('Copy the speed')
    expect(line.id).toBe('room-speed')
  })

  it('writes the line as the panel opens and each second while it is open', async () => {
    const { panel, opener, line } = page()
    await vi.advanceTimersByTimeAsync(3000)
    expect(line.textContent).toBe('')
    panel.open = true
    opener.press()
    expect(line.textContent).toBe('speed 1')
    await vi.advanceTimersByTimeAsync(1000)
    expect(line.textContent).toBe('speed 2')
  })

  it('copies the line as it stands at the press', async () => {
    const { press, copied, line, said } = page()
    await press()
    expect(copied).toEqual(['speed 1'])
    expect(line.textContent).toBe('speed 1')
    expect(said.textContent).toBe(COPIED)
  })

  // Scene: a line left selected would look unfinished, and it would stop following the game.
  it('copies a selection where the clipboard is refused, and lets the line go again', async () => {
    const { panel, press, copied, line, said, selected } = page({ refuses: true })
    panel.open = true
    await press()
    expect(copied).toEqual(['speed 1'])
    expect(said.textContent).toBe(COPIED)
    expect(selected()).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1000)
    expect(line.textContent).toBe('speed 2')
  })

  it('says what to do where both are refused, and leaves the selected line alone', async () => {
    const { panel, press, line, said, selected } = page({ refuses: true, refusesBoth: true })
    panel.open = true
    await press()
    expect(said.textContent).toBe(COPY_BY_HAND)
    expect(selected()).toBe(line)
    await vi.advanceTimersByTimeAsync(3000)
    expect(line.textContent).toBe('speed 1')
  })
})
