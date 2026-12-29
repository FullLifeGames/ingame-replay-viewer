// The one line of figures that the Gen 5 page's "Copy figures" button and, in Showdown's battle
// room, "Copy the speed" copy (#72, #266), so the user's runs can be set beside the build
// machine's. The line goes into a chat: it holds numbers and words of the page's own and the
// browser's name, and no room, player, team, replay or file name.
import { GAP_MS, type Measured } from './frame-meter.ts'
import type { Calibration } from './hook.ts'
import { DS_FRAME_RATE } from './pace.ts'
import type { RunningCore } from './unpacker.ts'

interface Size {
  width: number
  height: number
}

export interface Figures {
  /** The core that runs, and whether we built it or EmulatorJS did (#266); undefined until the
   * page has it. */
  core: RunningCore | undefined
  /** False while the page runs without the speed cap. */
  capped: boolean
  vsync: boolean
  /** The place of the two screens. */
  layout: 'top' | 'stacked' | 'side'
  speed: Measured
  /** The canvas's own pixels, and its size on the page. */
  canvas: Size | undefined
  shown: Size | undefined
  window: Size
  pixelRatio: number
  graphics: 'card' | 'software' | 'unknown'
  /** navigator.hardwareConcurrency. */
  cores: number
  /** The loop the page times at its load, where it did (not in the battle room). */
  calibration: Calibration | undefined
  frames: number
  userAgent: string
}

const NOT_YET = 'not measured yet'

/** Whether WebGL draws on a graphics card, from the renderer's name; the name itself stays here. */
export function graphicsKind(renderer: string | undefined): Figures['graphics'] {
  if (renderer === undefined) return 'unknown'
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer) ? 'software' : 'card'
}

const onOff = (on: boolean) => (on ? 'on' : 'off')
const sizeText = ({ width, height }: Size) => `${width.toFixed(0)}x${height.toFixed(0)}`
const percent = (share: number) => `${(share * 100).toFixed(0)}%`

function rates({ fpsShort, fpsLong, longSeconds }: Measured): string {
  if (fpsShort === undefined || fpsLong === undefined) return `Black 2 speed: ${NOT_YET}`
  const span = Math.min(60, Math.round(longSeconds))
  const ds = DS_FRAME_RATE.toFixed(1)
  return `Black 2 speed: ${fpsShort.toFixed(1)} frames a second over 10 s, ${fpsLong.toFixed(1)} over ${String(span)} s (a DS draws ${ds})`
}

function times({ coreMs, hookMs }: Measured): string {
  if (coreMs === undefined || hookMs === undefined) return `ms a frame: ${NOT_YET}`
  return `ms a frame: ${coreMs.toFixed(1)} in the core, ${hookMs.toFixed(1)} in the page’s hook`
}

function pauses({ gaps, longestGapMs, idleShare }: Measured): string[] {
  const longest = longestGapMs === undefined ? '' : `, the longest ${longestGapMs.toFixed(0)} ms`
  const idle = idleShare === undefined ? [] : [`passes without a frame: ${percent(idleShare)}`]
  return [`gaps over ${String(GAP_MS)} ms: ${String(gaps)}${longest}`, ...idle]
}

function soundAndStart({ soundLost, startFps }: Measured): string[] {
  const lost = soundLost === undefined ? NOT_YET : percent(soundLost)
  const start = startFps === undefined ? NOT_YET : `${startFps.toFixed(1)} frames a second`
  return [`sound lost: ${lost}`, `under the first cover without the speed cap: ${start}`]
}

function picture({ layout, canvas, shown, window, pixelRatio, graphics }: Figures): string[] {
  const drawn =
    canvas && shown
      ? `canvas ${sizeText(canvas)} shown at ${sizeText(shown)}`
      : 'canvas not there yet'
  return [
    `layout ${layout}`,
    drawn,
    `window ${sizeText(window)}, pixel ratio ${String(pixelRatio)}`,
    graphics === 'card' ? 'graphics card' : `${graphics} graphics`,
  ]
}

function machine({ cores, calibration }: Figures): string[] {
  const counted = `${String(cores)} logical cores`
  if (!calibration) return [counted]
  const millions = (calibration.loopTurns / 1e6).toFixed(1)
  return [counted, `${millions} million loop turns in ${String(calibration.loopMs / 1000)} s`]
}

/** The line's words on the core, which the runs in the battle room read back (#266). */
export function coreWords(core: RunningCore | undefined): string {
  if (core === undefined) return 'no core yet'
  return `${core.kind} core, ${core.builder === 'own' ? 'our own' : 'EmulatorJS'} build`
}

export function figuresLine(figures: Figures): string {
  const { speed } = figures
  return [
    rates(speed),
    times(speed),
    ...pauses(speed),
    ...soundAndStart(speed),
    coreWords(figures.core),
    `speed cap ${onOff(figures.capped)}`,
    `vsync ${onOff(figures.vsync)}`,
    ...picture(figures),
    ...machine(figures),
    `${speed.hiddenSeconds.toFixed(0)} s out of sight`,
    `${String(figures.frames)} frames`,
    figures.userAgent.replace(/\s+/g, ' '),
  ].join('; ')
}
