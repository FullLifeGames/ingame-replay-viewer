// The Gen 5 spike page (#72): the visitor picks a Black 2 (USA) dump, the page checks its header
// and starts EmulatorJS's melonDS core on it from the fetched packages under /emulatorjs/. The dump
// stays in the browser as a Blob URL; EmulatorJS's databases are off, so it never lands in
// IndexedDB. The frame in Showdown's battle room alone keeps it there, for the next battle
// (../live/room-kept.ts, #247). The address picks the core build and vsync (src/gen5/pacing.ts);
// vsync is off unless it says `?vsync=1`; over plain HTTP the core is the plain one. The game's clock
// is fixed and runs with the emulated frames, and a macro can play from boot or from a state
// (frame-hook.ts).
// EmulatorJS unpacks the core in the page's own worker, which window.EJS_paths names for its 7z
// unpacker (src/gen5/unpacker.ts, #79). With `?save=<name>` the page fetches that save from its own
// server and loads it before the game starts; the save folder lives in memory alone, never in
// IndexedDB (save-load.ts). `window.gen5` is the hook that the scripts read. The picker above the
// dump offers the Gen 5 test replays and opens on none; a picked replay plays by itself from
// power-on (replay-player.ts, #111). Instead of a test replay the visitor can load one by link, ID
// or saved file (replay-controls.ts, own-replay.ts, #220). From the pick to the end line a panel
// beside the game names both players and the turn, and a list shows what Black 2 does not show of
// it; a button picks the near side, before the start (replay-pick.ts, #220) and, from the state at
// the park, during the run (replay-flip.ts, #223). From there on the visitor can also pick another
// replay, which plays without a reload (#242). A reload opens at the top, at the picker. The
// panel's turn row jumps to a turn while the game is covered (turns-view.ts, #223). At /live/ or
// with `?live=1` the page plays a running battle instead (live-player.ts, #177): the live panel
// joins it to the player's Showdown tab through the add-on (live-panel.ts, #178), and the emulator
// starts once the dump is picked and the battle reached turn 1. In a frame in Showdown's battle room
// the page shows a bar and the game alone (in-room.ts, #247).
import type { Calibration } from '../../gen5/hook.ts'
import { nearClientAt } from '../../gen5/jump-run.ts'
import { MAIN_RAM_SIZE, MAIN_RAM_START, type MainRamFacts } from '../../gen5/main-ram.ts'
import { pageSettings, runnableSettings } from '../../gen5/pacing.ts'
import { saveName, saveQueryProblem } from '../../gen5/save-file.ts'
import { coreSentence } from '../../gen5/unpacker.ts'
import { LIVE_PAGE_PATH } from '../practice/live-names.ts'
import { fetchBuildFiles } from './build-load.ts'
import { wireControls } from './controls.ts'
import { cover } from './cover.ts'
import { coverView } from './cover-view.ts'
import { discOption } from './disc-option.ts'
import { sceneryOption } from './scenery-option.ts'
import { dumpHeader } from './dump-header.ts'
import { emulatorStart } from './emulator-start.ts'
import { fixClock, wrapRuntime } from './core-runtime.ts'
import { frameHook, readWidth } from './frame-hook.ts'
import { heldStart } from './held-start.ts'
import { inRoom } from './in-room.ts'
import { gameSound, sharedSound } from './jump-sound.ts'
import { firstKept } from '../live/first-kept.ts'
import { wordsHere } from '../live/room-words.ts'
import { livePanel } from './live-panel.ts'
import { livePlayer } from './live-hook.ts'
import { notShownList } from '../not-shown-parts.ts'
import { notShownRows } from './not-shown.ts'
import { growNotShown, showEnd, showNotShown, showPanel } from './not-shown-view.ts'
import { type GameManager, pageHook } from './page-hook.ts'
import { panelLines } from './panel.ts'
import { guardPick } from './pick-guard.ts'
import { ramHook, readFacts } from './ram-hook.ts'
import { replayControls } from './replay-controls.ts'
import type { Picked } from './replay-pick.ts'
import { replayPlayer } from './replay-player.ts'
import { failedStart } from './room-watch.ts'
import { fetchSave, wrapGameManager } from './save-load.ts'
import { turnsView } from './turns-view.ts'
import { calibrate, calibrationLine, speedMeter, watchSpeed } from './speed.ts'
import { dumpRefusal } from './wrong-file.ts'

const statusLine = document.querySelector<HTMLElement>('#status')
const input = document.querySelector<HTMLInputElement>('#dump')
const asked = pageSettings(location.search)
const settings = runnableSettings(asked, window.isSecureContext)
// The lines the page writes say other words in Showdown's battle room (#247).
const words = wordsHere(window)
const pacing = { capped: true, vsync: settings.vsync }
let started = false
let calibration: Calibration | undefined
let facts: MainRamFacts | undefined
/** The save the game loads when it starts: queued by the hook, or fetched for the address. */
let save: Uint8Array | undefined

function say(text: string): void {
  if (statusLine) statusLine.textContent = words(text)
}

function show(selector: string, text: string): void {
  const line = document.querySelector<HTMLElement>(selector)
  if (line) line.textContent = text
}

const manager = (): GameManager | undefined => window.EJS_emulator?.gameManager

const ram = ramHook(
  () => manager()?.Module.HEAPU8,
  () => facts,
)
const frames = frameHook(manager, ram.ram)
const speed = speedMeter(() => manager()?.getFrameNum())
wrapRuntime(frames.preMainLoop, speed.loop)
wrapGameManager(
  window,
  () => save,
  () => player.restart(),
)
fixClock(frames.frame)
const disc = discOption(() => localStorage)
const buildFiles = () => fetchBuildFiles((url) => fetch(url))
const isLive =
  location.pathname === LIVE_PAGE_PATH || new URLSearchParams(location.search).get('live') === '1'
let picked: Picked | undefined
const writePanel = () => {
  showPanel(panelLines(picked, player.progress(), isLive))
}
const turns = turnsView(() => player, say)

// The cover and the battle room each silence the game on their own.
const soundFor = sharedSound(gameSound(() => window.EJS_emulator))
const overGame = cover(
  coverView({
    // Before the game runs EmulatorJS has no calls to take.
    emulator: () => (started ? window.EJS_emulator : undefined),
    picture: frames.picture,
    sound: soundFor(),
    capped: () => pacing.capped,
    opened: speed.open,
  }),
)

const player = replayPlayer({
  hook: { ...frames.calls, onRunEnd: frames.onRunEnd, onMark: frames.onMark },
  read32: (address) => ram.ram().read32(address),
  client: (numbers, style) =>
    nearClientAt(ram.ram().read(MAIN_RAM_START, MAIN_RAM_SIZE), numbers, style),
  cover: overGame,
  say,
  buildFiles,
  moved: (progress) => {
    writePanel()
    turns.moved(progress)
  },
  repeat: (tick) => {
    const timer = setInterval(tick, 1000)
    return () => {
      clearInterval(timer)
    }
  },
  ended: showEnd,
  parked: () => {
    controls.open()
  },
  turned: (near, loaded) => {
    controls.turned(near, loaded)
  },
  stranded: () => {
    controls.stranded()
  },
  disc: disc.read,
})
const controls = replayControls({
  buildFiles,
  say,
  inRun: () => player.flip(),
  change: (next) => player.change(next),
  // A link's turn goes from the field under the cover, as at the first start.
  changed: () => {
    turns.changed()
  },
  show: (next) => {
    picked = next
    turns.picked(next)
    showNotShown(next && notShownList(notShownRows(next.loaded.replay, next.loaded.lines)))
    writePanel()
  },
})

function gameStarted(): void {
  started = true
  // Live play's own line stays (#185).
  if (live === undefined) {
    const core = emulator.core()
    if (core) say(coreSentence(core, settings.core))
    // After the start's own line, so that a turn pressed while the game loaded and one past the
    // end are said and stay (#223). The turn in the field and a cover asked for come only now.
    player.started()
    turns.started()
  }
  overGame.started()
  const box = document.querySelector<HTMLInputElement>('#uncapped')
  if (box) box.disabled = false
  watchSpeed(window.gen5.frames, (line) => {
    show('#speed', line)
  })
}
const emulator = emulatorStart(
  settings,
  {
    started: gameStarted,
    watchPauses: speed.watchPauses,
    failed: failedStart(say, () => room),
    fetcher: (url) => fetch(url),
    webgl2: () => document.createElement('canvas').getContext('webgl2') !== null,
    store: () => localStorage,
  },
  isLive,
)
const aboveGame = document.querySelector<HTMLElement>('#above-game')
if (aboveGame) aboveGame.hidden = !isLive
const panel = isLive ? livePanel(words) : undefined
const room = isLive ? inRoom(soundFor()) : undefined
const live =
  panel &&
  livePlayer({
    hook: {
      ...frames.calls,
      onRunEnd: frames.onRunEnd,
      onUntil: frames.onUntil,
      onMark: frames.onMark,
    },
    cover: overGame,
    picture: frames.picture,
    shelf: room?.pictures,
    kept: room && firstKept(() => sessionStorage),
    read: (address, width) => readWidth(ram.ram(), address, width),
    mainRam: () => ram.ram().read(MAIN_RAM_START, MAIN_RAM_SIZE),
    say,
    above: (line) => {
      if (room) room.above(line)
      else show('#above-game p', words(line))
    },
    halt: emulator.halt,
    buildFiles,
    notShown: growNotShown,
    chose: panel.chose,
    disc: disc.read,
    scenery: sceneryOption(() => localStorage),
    asksFile: room !== undefined,
    words,
    picksElsewhere: () => room?.picksElsewhere() === true,
  })

if (live) room?.scenery(live.scenery)

window.gen5 = pageHook({
  manager,
  status: () => statusLine?.textContent ?? '',
  started: () => started,
  settings,
  core: emulator.core,
  pacing,
  calibration: () => calibration,
  seen: speed.seen,
  layout: () => room?.layout() ?? chosenLayout(),
  queueSave: (bytes) => {
    save = bytes
  },
  replay: () => player.progress(),
  live,
  ram: ram.hook,
  frames: frames.calls,
})

/** The layout of a page in a tab of its own, where the emulator's menu chooses it. */
function chosenLayout(): 'top' | 'stacked' | 'side' {
  const chosen = window.EJS_emulator?.getSettingValue?.('melonds_screen_layout')
  if (chosen === 'Top Only') return 'top'
  return chosen === 'Left/Right' ? 'side' : 'stacked'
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
  const { bytes, check } = await dumpHeader(file)
  if (check.ok) return { header: check.header, bytes }
  const refusal = await dumpRefusal(file, check.reason, live !== undefined)
  // Live play keeps it: the build files may arrive after it (#241).
  if (live === undefined) say(refusal)
  else live.refused(refusal)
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
  emulator.start(file)
  return true
}

/** Readies live play with the dump in `file`. In the battle room the kept file comes here too. */
async function joinWith(file: File): Promise<void> {
  const dump = await readDump(file)
  if (dump === undefined) return
  facts = await readFacts(file, dump.header, dump.bytes)
  if (input) input.disabled = true
  room?.picked(file)
  live?.picked(() => {
    emulator.start(file)
  })
}

async function onPick(picker: HTMLInputElement): Promise<void> {
  const file = picker.files?.[0]
  if (!file) return
  if (live !== undefined) {
    await joinWith(file)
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
  void panel.start(live, live.load(), room?.ready)
  room?.takeKept((file) => guardPick(() => joinWith(file), say))
} else {
  controls.show()
}

// The loop holds the page's thread for two seconds, so it runs once, before a dump is picked. In
// Showdown's battle room that can be Showdown's thread too, and nothing there shows the figure.
if (room === undefined) {
  setTimeout(() => {
    calibration = calibrate()
    show('#device', calibrationLine(calibration))
  }, 0)
}
