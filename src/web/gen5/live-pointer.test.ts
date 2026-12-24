// EmulatorJS's own controls in live play (#230): what a pointer on the game's canvas reaches, and
// the page's button that opens the bar. Node has no element tree, so the spec builds a small one.
import { describe, expect, it } from 'vitest'

import { keepBarAway, liveGame } from './live-pointer'

/** An element as far as the events go: a parent, listeners, and a bubbling dispatch. */
class Node {
  private readonly heard = new Map<string, ((event: Event) => void)[]>()
  private readonly up: Node | undefined

  constructor(up?: Node) {
    this.up = up
  }

  addEventListener(type: string, listener: (event: Event) => void): void {
    this.heard.set(type, [...(this.heard.get(type) ?? []), listener])
  }

  dispatch(event: Event): void {
    const stopped: Event[] = []
    event.stopPropagation = () => {
      stopped.push(event)
    }
    for (const node of this.path()) {
      for (const listener of node.heard.get(event.type) ?? []) listener(event)
      if (stopped.length > 0) return
    }
  }

  private path(): Node[] {
    return [this, ...(this.up?.path() ?? [])]
  }
}

const TYPES = ['mousemove', 'click', 'contextmenu', 'mousedown']

/** A canvas in a player, with a listener of each on both, as RetroArch and EmulatorJS add them. */
function player() {
  const parent = new Node()
  const canvas = new Node(parent)
  const heard = { parent: [] as string[], canvas: [] as string[] }
  for (const type of TYPES) {
    parent.addEventListener(type, () => heard.parent.push(type))
    canvas.addEventListener(type, () => heard.canvas.push(type))
  }
  const send = () =>
    TYPES.map((type) => {
      const event = new Event(type, { cancelable: true })
      canvas.dispatch(event)
      return event.defaultPrevented
    })
  return { parent, canvas, heard, send }
}

describe('keepBarAway', () => {
  it('keeps a move, a click and a right click from the player, and leaves it the press', () => {
    const { canvas, heard, send } = player()
    keepBarAway(canvas)
    const prevented = send()
    expect(heard.parent).toEqual(['mousedown'])
    expect(heard.canvas).toEqual(TYPES)
    // The right click alone: the browser's own menu stays away too.
    expect(prevented).toEqual([false, false, true, false])
  })
})

describe('liveGame', () => {
  function emulator() {
    const { canvas, heard, send } = player()
    const acts: string[] = []
    const menu = { open: () => acts.push('open'), close: () => acts.push('close') }
    const elements = { parent: { focus: () => acts.push('focus') } }
    return { game: { canvas, menu, elements }, acts, heard, send }
  }

  it('closes the bar EmulatorJS opens at the start, and keeps the canvas from it', () => {
    const { game, acts, heard, send } = emulator()
    liveGame(game, null)
    send()
    expect(acts).toEqual(['close'])
    expect(heard.parent).toEqual(['mousedown'])
  })

  // The keys stay with the game: EmulatorJS hears them on its player, not on our button.
  it('shows the button, which opens the bar and gives the game the keys again', () => {
    const { game, acts } = emulator()
    const opener = { hidden: true, onclick: null as null | (() => void) }
    liveGame(game, opener)
    expect(opener.hidden).toBe(false)
    acts.length = 0
    opener.onclick?.()
    expect(acts).toEqual(['open', 'focus'])
  })

  // The stand-in core of the browser specs has no canvas and no menu.
  it('does without the parts an emulator lacks', () => {
    const opener = { hidden: true, onclick: null as null | (() => void) }
    expect(() => {
      liveGame({}, opener)
      opener.onclick?.()
      liveGame(undefined, null)
    }).not.toThrow()
  })
})
