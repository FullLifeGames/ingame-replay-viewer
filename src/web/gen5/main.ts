// The Gen 5 spike page (#72): the visitor picks a Black 2 (USA) dump, the page checks its header
// and starts EmulatorJS's melonDS core on it from the fetched packages under /emulatorjs/. The dump
// stays in the browser as a Blob URL; EmulatorJS's databases are off, so it never lands in
// IndexedDB. The address picks the core build and vsync (src/gen5/pacing.ts); vsync is off unless
// it says `?vsync=1`; over plain HTTP the core is the plain one. The game's clock is fixed and runs with the emulated frames, and a macro can
// play from boot or from a state (frame-hook.ts). EmulatorJS unpacks the core in the page's own
// worker, which window.EJS_paths names for its 7z unpacker (src/gen5/unpacker.ts, #79). With
// `?save=<name>` the page fetches that save from its own server and loads it before the game
// starts; the save folder lives in memory alone, never in IndexedDB (save-load.ts). `window.gen5`
// is the hook that the scripts read. The picker above the dump offers the Gen 5 test replays and
// opens on none; a picked replay plays by itself from power-on (replay-player.ts, #111). Instead of
// a test replay the visitor can load one by link, ID or saved file (replay-controls.ts,
// own-replay.ts, #220). From the pick to the end line a panel beside the game names both players and
// the turn, and a list shows what Black 2 does not show of it; a button picks the near side until
// the game starts (replay-pick.ts, #220). A reload opens at the top, at the picker. At
// /live/ or with `?live=1` the page plays a running battle instead (live-player.ts, #177): the live
// panel joins it to the player's Showdown tab through the add-on (live-panel.ts, #178), and the
// emulator starts once the dump is picked and the battle reached turn 1.
import { figuresLine } from '../../gen5/figures.ts'
import type { Calibration, Gen5Hook, SaveReport } from '../../gen5/hook.ts'
import type { MainRamFacts } from '../../gen5/main-ram.ts'
import { checkBlack2, HEADER_SIZE } from '../../gen5/nds-header.ts'
import { emulatorOptions, pageSettings, runnableSettings } from '../../gen5/pacing.ts'
import { CONTENT_NAME, saveName, saveQueryProblem } from '../../gen5/save-file.ts'
import { emulatorPaths } from '../../gen5/unpacker.ts'
import { LIVE_PAGE_PATH } from '../practice/live-names.ts'
import { fetchBuildFiles } from './build-load.ts'
import { wireControls } from './controls.ts'
import { discOption } from './disc-option.ts'
import { fromBase64, sha256, toBase64 } from './codec.ts'
import { fixClock, wrapRuntime } from './core-runtime.ts'
import { frameHook, readWidth } from './frame-hook.ts'
import { heldStart } from './held-start.ts'
import { livePanel } from './live-panel.ts'
import { livePlayer } from './live-player.ts'
import { notShownList, notShownRows } from './not-shown.ts'
import { showEnd, showNotShown, showPanel } from './not-shown-view.ts'
import { panelLines } from './panel.ts'
import { guardPick } from './pick-guard.ts'
import { ramHook, readFacts } from './ram-hook.ts'
import { replayControls } from './replay-controls.ts'
import type { Picked } from './replay-pick.ts'
import { replayPlayer } from './replay-player.ts'
import {
  fetchSave,
  lockSaveButtons,
  type SaveManager,
  takeSave,
  wrapGameManager,
} from './save-load.ts'
import { calibrate, calibrationLine, type Rates, watchSpeed } from './speed.ts'
import { dumpRefusal } from './wrong-file.ts'

const DATA_PATH = '/emulatorjs/data/'

interface GameManager extends SaveManager {
  getFrameNum(): number
  screenshot(): Promise<Uint8Array>
  getCoreOptions(): string
  simulateInput(player: number, button: number, value: number): void
  setFastForwardRatio(ratio: number): void
  toggleFastForward(active: number): void
  setVSync(enabled: number): void
  getState(): Uint8Array
  loadState(state: Uint8Array): void
  Module: { HEAPU8: Uint8Array }
}

interface Emulator {
  gameManager?: GameManager
  on(event: string, handler: () => void): void
}

declare global {
  interface Window {
    gen5: Gen5Hook
    EJS_emulator?: Emulator
    [name: `EJS_${string}`]: unknown
  }
}

const statusLine = document.querySelector<HTMLElement>('#status')
const input = document.querySelector<HTMLInputElement>('#dump')
const asked = pageSettings(location.search)
const settings = runnableSettings(asked, window.isSecureContext)
const pacing = { capped: true, vsync: settings.vsync }
let rates: Rates = { fps5: undefined, fps60: undefined }
let started = false
let calibration: Calibration | undefined
let facts: MainRamFacts | undefined
/** The save the game loads when it starts: queued by the hook, or fetched for the address. */
let save: Uint8Array | undefined

function say(text: string): void {
  if (statusLine) statusLine.textContent = text
}

function show(selector: string, text: string): void {
  const line = document.querySelector<HTMLElement>(selector)
  if (line) line.textContent = text
}

const manager = () => window.EJS_emulator?.gameManager

const ram = ramHook(
  () => manager()?.Module.HEAPU8,
  () => facts,
)
const frames = frameHook(manager, ram.ram)
wrapRuntime(frames.preMainLoop)
wrapGameManager(window, () => save)
fixClock(frames.frame)
const disc = discOption(() => localStorage)
const buildFiles = () => fetchBuildFiles((url) => fetch(url))
const isLive =
  location.pathname === LIVE_PAGE_PATH || new URLSearchParams(location.search).get('live') === '1'
let picked: Picked | undefined
const writePanel = () => {
  showPanel(panelLines(picked, player.progress(), isLive))
}

const player = replayPlayer({
  hook: { ...frames.calls, onRunEnd: frames.onRunEnd },
  read32: (address) => ram.ram().read32(address),
  say,
  buildFiles,
  moved: writePanel,
  repeat: (tick) => {
    const timer = setInterval(tick, 1000)
    return () => {
      clearInterval(timer)
    }
  },
  ended: showEnd,
  disc: disc.read,
})
const controls = replayControls({
  buildFiles,
  say,
  show: (next) => {
    picked = next
    showNotShown(next && notShownList(notShownRows(next.loaded.replay, next.loaded.lines)))
    writePanel()
  },
})

const panel = isLive ? livePanel() : undefined
const live =
  panel &&
  livePlayer({
    hook: { ...frames.calls, onRunEnd: frames.onRunEnd, onUntil: frames.onUntil },
    read: (address, width) => readWidth(ram.ram(), address, width),
    say,
    buildFiles,
    chose: panel.chose,
    disc: disc.read,
  })

async function saveReport(game: GameManager): Promise<SaveReport> {
  const { path, mount, bytes } = takeSave(game)
  if (bytes === undefined) return { path, mount }
  return {
    path,
    mount,
    file: { base64: toBase64(bytes), sha256: (await sha256(bytes)) ?? '', bytes: bytes.length },
  }
}

window.gen5 = {
  status: () => statusLine?.textContent ?? '',
  started: () => started,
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
  core: () => (settings.threads ? 'thread' : 'plain'),
  calibration: () => calibration,
  uncapped: (on) => {
    manager()?.setFastForwardRatio(0)
    manager()?.toggleFastForward(on ? 1 : 0)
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
      core: window.gen5.core(),
      ...pacing,
      calibration,
      ...rates,
      frames: window.gen5.frames(),
      userAgent: navigator.userAgent,
    }),
  queueSave: (base64) => {
    save = fromBase64(base64)
  },
  takeSave: async () => {
    const game = manager()
    return game ? saveReport(game) : undefined
  },
  replay: () => player.progress(),
  ...(live && { live }),
  ...ram.hook,
  ...frames.calls,
}

function startEmulator(file: File): void {
  window.EJS_player = '#game'
  window.EJS_core = 'melonds'
  window.EJS_pathtodata = DATA_PATH
  window.EJS_paths = emulatorPaths()
  window.EJS_gameUrl = URL.createObjectURL(file)
  window.EJS_gameName = CONTENT_NAME
  window.EJS_startOnLoaded = true
  window.EJS_disableDatabases = true
  lockSaveButtons(window)
  window.EJS_threads = settings.threads
  window.EJS_defaultOptions = emulatorOptions(settings)
  window.EJS_onGameStart = () => {
    started = true
    say(`Black 2 is running on the ${window.gen5.core()} core.`)
    const box = document.querySelector<HTMLInputElement>('#uncapped')
    if (box) box.disabled = false
    watchSpeed(window.gen5.frames, (latest, line) => {
      rates = latest
      show('#speed', line)
    })
  }
  const loader = document.createElement('script')
  loader.src = `${DATA_PATH}loader.js`
  document.body.append(loader)
}

/** Fetches the save the address names, if any; false, with the sentence said, when there is none
 * to load, so the emulator does not start. */
async function fetchAddressSave(): Promise<boolean> {
  const bad = saveQueryProblem(location.search)
  if (bad !== undefined) {
    say(bad)
    return false
  }
  const name = saveName(location.search)
  if (name === undefined) return true
  const fetched = await fetchSave(name, (url) => fetch(url))
  if ('problem' in fetched) {
    say(fetched.problem)
    return false
  }
  save = fetched.bytes
  return true
}

/** The picked file's header, or undefined, with the refusal said, for any other file. */
async function readDump(file: File) {
  const bytes = new Uint8Array(await file.slice(0, HEADER_SIZE).arrayBuffer())
  const check = checkBlack2(bytes)
  if (check.ok) return { header: check.header, bytes }
  say(await dumpRefusal(file, check.reason, live !== undefined))
  return undefined
}

type Dump = NonNullable<Awaited<ReturnType<typeof readDump>>>

/** Starts Black 2 on the dump with the replay in hand; false when the game does not start. */
async function startReplay(file: File, { header, bytes }: Dump): Promise<boolean> {
  const replay = controls.choice()
  if (replay && !(await player.start(replay, location.search, controls.near()))) return false
  if (!(await fetchAddressSave())) return false
  facts = await readFacts(file, header, bytes)
  say(`Found ${header.title} (${header.gameCode}). Starting the emulator.`)
  startEmulator(file)
  return true
}

async function onPick(picker: HTMLInputElement): Promise<void> {
  const file = picker.files?.[0]
  if (!file) return
  if (live !== undefined) {
    const dump = await readDump(file)
    if (dump === undefined) return
    facts = await readFacts(file, dump.header, dump.bytes)
    picker.disabled = true
    live.picked(() => {
      startEmulator(file)
    })
    return
  }
  let dump: Dump | undefined
  await heldStart(
    controls,
    picker,
    async () => (dump = await readDump(file)) !== undefined,
    async () => dump !== undefined && startReplay(file, dump),
  )
}

input?.addEventListener('change', () => void guardPick(() => onPick(input), say))
wireControls(asked, window.gen5, disc)
// The page scrolls to the game at the start, and a browser would restore that on a reload, where
// the box is empty and the picker is out of sight (#220).
history.scrollRestoration = 'manual'

if (live !== undefined && panel !== undefined) {
  controls.hide()
  void panel.start(live, live.load())
} else {
  controls.show()
}

// The loop holds the page's thread for two seconds, so it runs once, before a dump is picked.
setTimeout(() => {
  calibration = calibrate()
  show('#device', calibrationLine(calibration))
}, 0)
