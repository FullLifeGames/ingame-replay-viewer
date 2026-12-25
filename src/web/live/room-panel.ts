// The panels that open from the bar in Showdown's battle room (#247): the list of what the game does
// not show (room-list.ts) and the game file's panel (room-bar.ts). One is open at a time. Its button
// or Escape closes it. An open panel holds the focus, so its arrows scroll it and no key reaches the
// game beneath; the game runs on, and gets the keys back once the panel closes.

/** A panel's button, as far as the rule touches it. */
interface PanelButton {
  addEventListener(type: 'click', listener: () => void): void
  setAttribute(name: string, value: string): void
}

interface PanelBox {
  tabIndex: number
  readonly classList: { toggle(name: string, on: boolean): void }
  focus(): void
}

/** Where the Escape key arrives. */
export interface Keys {
  addEventListener(type: 'keydown', listener: (event: KeyboardEvent) => void, capture: true): void
}

interface Panel {
  readonly button: PanelButton
  readonly box: PanelBox
}

export interface RoomPanels {
  /** Gives the keys to the open panel, else to the game. */
  readonly keys: () => void
  /** Whether a panel is open, so that no key is the game's, wherever the focus went. */
  readonly open: () => boolean
  /** Wires `button` to `box`, and returns the word that closes it. */
  readonly add: (button: PanelButton, box: PanelBox) => () => void
}

export function roomPanels(focusGame: () => void, on: Keys = window): RoomPanels {
  let open: Panel | undefined
  const set = (panel: Panel, next: boolean) => {
    panel.box.classList.toggle('room-open', next)
    panel.button.setAttribute('aria-expanded', String(next))
    open = next ? panel : undefined
  }
  const keys = () => {
    if (open) open.box.focus()
    else focusGame()
  }
  on.addEventListener(
    'keydown',
    (event) => {
      if (!open || event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      set(open, false)
      focusGame()
    },
    true,
  )
  return {
    keys,
    open: () => open !== undefined,
    add: (button, box) => {
      const panel = { button, box }
      box.tabIndex = -1
      button.addEventListener('click', () => {
        const next = open !== panel
        if (open) set(open, false)
        if (next) set(panel, true)
        keys()
      })
      return () => {
        if (open === panel) set(panel, false)
      }
    },
  }
}
