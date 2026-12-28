// The page's parts of the cover (#223): the element over the game, EmulatorJS's sound and speed,
// its own pause, and the browser's clock and frames. cover.ts holds the rules; no Node spec has a
// DOM to run this in.
import type { CoverPage } from './cover.ts'
import type { GameSound } from './jump-sound.ts'
import { setSpeed } from './jump-speed.ts'
import type { Emulator } from './page-hook.ts'

export interface CoverViewParts {
  emulator: () => Emulator | undefined
  picture: () => Promise<Uint8Array>
  sound: GameSound
  /** Whether the box "Run without the speed cap" leaves the cap on. */
  capped: () => boolean
  /** Hears the cap lifted under the cover and given back, for the speed's figures (#266). */
  opened: (open: boolean) => void
}

export function coverView(parts: CoverViewParts): CoverPage {
  const { emulator, picture, sound, capped, opened } = parts
  const over = document.querySelector<HTMLElement>('#cover')
  const said = document.querySelector<HTMLElement>('#cover-words')
  const game = document.querySelector<HTMLElement>('#game')
  let url: string | undefined
  const clear = () => {
    if (url !== undefined) URL.revokeObjectURL(url)
    url = undefined
    if (over) over.style.backgroundImage = ''
  }
  return {
    runs: () => emulator() !== undefined,
    picture,
    show: (png, words) => {
      if (!over) return
      // In the game's element, which EmulatorJS asks full screen for, so the cover stays over the
      // game there. EmulatorJS empties the element once, at its start, and no cover is drawn before.
      if (game && over.parentElement !== game) game.append(over)
      clear()
      if (png !== undefined) {
        url = URL.createObjectURL(new Blob([new Uint8Array(png)], { type: 'image/png' }))
        over.style.backgroundImage = `url("${url}")`
      }
      if (said) said.textContent = words
      over.hidden = false
    },
    say: (words) => {
      if (said) said.textContent = words
    },
    hide: () => {
      if (over) over.hidden = true
      clear()
    },
    rush: () => {
      sound.hush()
      setSpeed(emulator(), true)
      opened(true)
    },
    calm: () => {
      sound.restore()
      setSpeed(emulator(), !capped())
      opened(false)
    },
    resume: () => {
      const game = emulator()
      if (game?.paused) game.play?.()
    },
    repeat: (tick, ms) => {
      const timer = setInterval(tick, ms)
      return () => {
        clearInterval(timer)
      }
    },
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    drawn: (then) => {
      requestAnimationFrame(then)
    },
  }
}
