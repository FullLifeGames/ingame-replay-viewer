// The Gen 5 spike page's `window.gen5` (#72), which scripts/gen5-*.ts and the specs read, built from
// the parts main.ts holds; and the parts of EmulatorJS it calls.
import { type Figures, figuresLine } from '../../gen5/figures.ts'
import type { Calibration, Gen5Hook, SaveReport } from '../../gen5/hook.ts'
import type { PageSettings } from '../../gen5/pacing.ts'
import { type CoreBuilder, coresFor } from '../../gen5/unpacker.ts'
import { fromBase64, sha256, toBase64 } from './codec.ts'
import { setSpeed, type SpeedGame } from './jump-speed.ts'
import type { LiveEmulator } from './live-pointer.ts'
import { type SaveManager, takeSave } from './save-load.ts'
import type { SpeedMeter } from './speed.ts'
import type { StateGame } from './state-load.ts'

export interface GameManager extends SaveManager {
  FS: SaveManager['FS'] & StateGame['FS']
  functions: StateGame['functions']
  getFrameNum(): number
  screenshot(): Promise<Uint8Array>
  getCoreOptions(): string
  setVariable(option: string, value: string): void
  simulateInput(player: number, button: number, value: number): void
  setFastForwardRatio(ratio: number): void
  toggleFastForward(active: number): void
  setVSync(enabled: number): void
  getState(): Uint8Array
  Module: {
    HEAPU8: Uint8Array
    AL?: { currentCtx?: { sources?: object; audioCtx?: AudioContext } }
  }
}

export interface Emulator extends LiveEmulator, SpeedGame {
  gameManager?: GameManager
  /** EmulatorJS's reader of the gamepads, which it asks on a timer (room-input.ts). */
  gamepad?: { getGamepads(): ArrayLike<unknown> }
  /** EmulatorJS's own pause and mute. */
  paused?: boolean
  play?: () => void
  muted?: boolean
  /** EmulatorJS gave up on the game's start and says so on its own box alone. */
  failedToStart?: boolean
  /** EmulatorJS reads it at each of its own focusings (emulator-start.ts). */
  config?: { noAutoFocus?: boolean }
  /** `dontUpdate` leaves the Play and Pause buttons as they are. */
  pause(dontUpdate?: boolean): void
  on(event: string, handler: () => void): void
}

declare global {
  interface Window {
    gen5: Gen5Hook
    EJS_emulator?: Emulator
    [name: `EJS_${string}`]: unknown
  }
}

/** What the hook reads of the page. */
export interface PageParts {
  manager: () => GameManager | undefined
  status: () => string
  started: () => boolean
  settings: PageSettings
  /** Whose build of the core runs; undefined until the page has it. */
  builder: () => CoreBuilder | undefined
  pacing: { capped: boolean; vsync: boolean }
  calibration: () => Calibration | undefined
  seen: SpeedMeter['seen']
  layout: () => Figures['layout']
  queueSave: (bytes: Uint8Array) => void
  replay: Gen5Hook['replay']
  live: Gen5Hook['live']
  ram: Pick<Gen5Hook, 'findMainRam' | 'readWord' | 'writeWord' | 'readBytes' | 'quietWord'>
  frames: Pick<Gen5Hook, 'queueRun' | 'runReport' | 'takeMark'>
}

async function saveReport(game: GameManager): Promise<SaveReport> {
  const { path, mount, bytes } = takeSave(game)
  if (bytes === undefined) return { path, mount }
  return {
    path,
    mount,
    file: { base64: toBase64(bytes), sha256: (await sha256(bytes)) ?? '', bytes: bytes.length },
  }
}

export function pageHook(page: PageParts): Gen5Hook {
  const { manager, settings, pacing } = page
  const core = (): Figures['core'] => (settings.threads ? 'thread' : 'plain')
  return {
    status: () => page.status(),
    started: page.started,
    frames: () => manager()?.getFrameNum() ?? 0,
    coreOptions: () => manager()?.getCoreOptions() ?? '',
    screenshot: async () => {
      const game = manager()
      return game ? toBase64(await game.screenshot()) : ''
    },
    press: (button, ms) => {
      manager()?.simulateInput(0, button, 1)
      setTimeout(() => manager()?.simulateInput(0, button, 0), ms)
    },
    core,
    calibration: page.calibration,
    uncapped: (on) => {
      setSpeed(window.EJS_emulator, on)
      pacing.capped = !on
      const box = document.querySelector<HTMLInputElement>('#uncapped')
      if (box) box.checked = on
    },
    fastForward: (ratio) => {
      if (ratio !== undefined) manager()?.setFastForwardRatio(ratio)
      manager()?.toggleFastForward(ratio === undefined ? 0 : 1)
    },
    vsync: (on) => {
      manager()?.setVSync(on ? 1 : 0)
      pacing.vsync = on
    },
    figures: () =>
      figuresLine({
        core: core(),
        build:
          (page.builder() ?? coresFor(settings).tries[0]?.builder) === 'own'
            ? 'our own'
            : 'EmulatorJS',
        ...pacing,
        layout: page.layout(),
        ...page.seen(),
        calibration: page.calibration(),
        frames: manager()?.getFrameNum() ?? 0,
        userAgent: navigator.userAgent,
      }),
    queueSave: (base64) => {
      page.queueSave(fromBase64(base64))
    },
    takeSave: async () => {
      const game = manager()
      return game ? saveReport(game) : undefined
    },
    replay: page.replay,
    ...(page.live && { live: page.live }),
    ...page.ram,
    ...page.frames,
  }
}
