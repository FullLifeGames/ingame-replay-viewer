// The buttons of the bar above the game in Showdown's battle room (#247): the way back to
// Showdown's view, which reads "Close the game" once the game is over (room-note.ts), the game's
// sound and full screen, and the game's name with its panel on the kept game file (room-kept.ts).
// room-page.ts wires them; the list's button is room-list.ts's.
import { SHOWDOWNS_VIEW, sayWord } from './room-port.ts'
import type { Port } from '../addon/port-store.ts'
import { element } from '../practice/elements.ts'
import type { KeptPanel } from './room-kept.ts'
import type { RoomPanels } from './room-panel.ts'
import type { RoomSilence, Sound } from './room-silence.ts'

const PAGE = 'the bar in the battle room'
const button = (id: string) => element(PAGE, id, HTMLButtonElement)

const CLOSE = 'Close the game'

/** The button's name and its tooltip, for one that shows an icon. */
function name(target: HTMLButtonElement, text: string): void {
  if (target.title === text) return
  target.title = text
  target.setAttribute('aria-label', text)
}

/** The way back, or the close once the game is over; `over` says which the next press is. */
export function wayBack(giveKeys: () => void) {
  const back = button('room-back')
  let ended = false
  back.textContent = SHOWDOWNS_VIEW
  return {
    over: (now: boolean) => {
      ended = now
      const text = now ? CLOSE : SHOWDOWNS_VIEW
      if (back.textContent !== text) back.textContent = text
    },
    /** The port is there: the button works from now on. */
    connect: (port: Pick<Port, 'postMessage'>) => {
      back.disabled = false
      back.addEventListener('click', () => {
        if (document.fullscreenElement !== null) void document.exitFullscreen()
        giveKeys()
        sayWord(port, ended ? 'close' : 'back')
      })
    },
  }
}

/** The game's own sound, off and on. A game without sound has no use for the button: `look` then
 * turns it off for good, with the reason as its name. */
export function wireSound(
  silence: RoomSilence,
  silent: Sound['silent'],
  giveKeys: () => void,
): { look: () => void } {
  const sound = button('room-sound')
  sound.addEventListener('click', () => {
    const off = silence.toggle()
    sound.classList.toggle('off', off)
    name(sound, off ? 'Turn the sound on' : 'Turn the sound off')
    giveKeys()
  })
  return {
    look: () => {
      const reason = silent?.()
      if (reason === undefined) return
      sound.disabled = true
      sound.classList.toggle('off', true)
      name(sound, reason)
    },
  }
}

/** Full screen for the frame's page alone. Escape leaves it too. */
export function wireFullScreen(giveKeys: () => void): void {
  const full = button('room-full')
  full.hidden = !document.fullscreenEnabled
  full.addEventListener('click', () => {
    if (document.fullscreenElement !== null) void document.exitFullscreen()
    // A browser that refuses leaves the game where it is.
    else document.documentElement.requestFullscreen().catch(() => undefined)
    giveKeys()
  })
  document.addEventListener('fullscreenchange', () => {
    name(full, document.fullscreenElement === null ? 'Full screen' : 'Leave full screen')
  })
}

/** The panel under the game's name. The name is a button once there is something to say, and
 * `forget` answers "Forget the game file". */
export function wireKept(panels: RoomPanels, forget: () => void): KeptPanel {
  const opener = button('room-name')
  const box = element(PAGE, 'room-kept', HTMLElement)
  const line = element(PAGE, 'room-kept-line', HTMLElement)
  const press = button('room-forget')
  const stage = element(PAGE, 'room-reading', HTMLElement)
  const stageLine = element(PAGE, 'room-reading-line', HTMLElement)
  panels.add(opener, box)
  press.addEventListener('click', () => {
    forget()
    panels.keys()
  })
  return {
    reading: (sentence) => {
      stageLine.textContent = sentence ?? ''
      stage.hidden = sentence === undefined
    },
    show: (sentence, forgettable) => {
      line.textContent = sentence
      press.hidden = !forgettable
      opener.disabled = false
    },
  }
}
