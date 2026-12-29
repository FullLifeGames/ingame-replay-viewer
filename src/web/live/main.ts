// The Emerald live page (#193): Emerald plays the player's Showdown battle as it goes. The add-on
// hands in the Showdown tab's messages (join.ts), the player (emerald-play.ts) turns them into
// parts of the instruction stream, and the run (run-channel.ts) plays them. The
// keyboard is the game's pad (keys.ts). The dump stays in this tab. In a frame in Showdown's battle
// room the page shows a bar and the game alone, keeps the dump in the browser and joins by itself
// (emerald-room.ts, #248).
import { environmentProblem, startsModuleWorkers } from '../environment'
import { whenAddon } from '../practice/addon-link'
import { SAID } from '../practice/live-said'
import { battleLine, environmentLine } from '../visitor'
import { AudioOpener, type Sound } from '../wasm/audio-opener'
import { wayHere } from '../wasm/module-way'
import { type Built, buildModule, hookStatus, openAudioContext } from '../wasm/run'
import { wireDump } from './emerald-dump'
import { drawLoop } from './emerald-loop'
import { wireKeys } from './emerald-keys'
import { type EmeraldRoom, emeraldRoom } from './emerald-room'
import { emeraldRoomWords } from './emerald-room-words'
import { runChannel } from './run-channel'
import { newSession, type Session } from './emerald-session'
import { type EmeraldView, findEmeraldView } from './emerald-view'
import { EMERALD } from './emerald-words'
import { firstKept } from './first-kept'
import { joinGame, type JoinedGame } from './join'
import { keyHolder } from './keys'
import { type OverLine, overLine } from './over-line'
import { wordsHere } from './room-words'

/** The sound before the player's first press: the page opens its audio inside that press. */
const NO_SOUND: Sound = {
  reason: 'the page opens its sound when you press Join my battle',
  words: '',
}

/** What the page holds between events: the newest session, the sound and the dump's build. */
interface Held {
  sound: Sound
  built: Built | undefined
  joined: JoinedGame | undefined
}
interface State extends Held {
  session: Session
}

/** The page's elements, the words of where it stands, and the battle room around it, if any. */
interface Page {
  readonly view: EmeraldView
  readonly words: ReturnType<typeof wordsHere>
  readonly room: EmeraldRoom | undefined
}

function newState(page: Page): State {
  const held: Held = { sound: NO_SOUND, built: undefined, joined: undefined }
  // `held` becomes the state itself, so the session's closures read what the page sets later.
  return Object.assign(held, { session: begin(page, held) })
}

function begin({ view, words, room }: Page, state: Held): Session {
  return newSession({
    words,
    kept: room && firstKept(() => sessionStorage),
    say: view.status,
    chose: (choice) => state.joined?.chose(choice),
    notShown: view.notShown,
    open: (built, failed) => runChannel({ built, sound: () => state.sound, failed }),
    failed: (failure) => {
      view.failure(failure)
      room?.failed(battleLine(failure).line)
    },
  })
}

/** The page plays with `built`: the session's game starts once its battle is at turn 1. */
function attach({ view }: Page, state: State, built: Built): void {
  state.built = built
  // A battle in play keeps its own line.
  if (!state.session.active()) view.status(EMERALD.built)
  state.session.attach(built)
}

/** The dump, picked or kept. In the battle room the start gives the sound its moment. */
function takeDumps(page: Page, state: State): void {
  const { view, room } = page
  if (room === undefined) {
    const built = (done: Built) => {
      attach(page, state, done)
    }
    wireDump({ view, build: buildModule, built, room })
    return
  }
  const built = (done: Built) => {
    void room.sound().then((sound) => {
      state.sound = sound
      room.built()
      attach(page, state, done)
    })
  }
  const failed = (error: unknown) => {
    room.failed(battleLine(error).line)
  }
  wireDump({ view, build: buildModule, built, room: { ...room, failed } })
}

/** The add-on: Join my battle, and the line for the Showdown tab. */
function wireJoin(page: Page, state: State, release: () => void, result: OverLine): void {
  const { view, room } = page
  const audio = new AudioOpener(openAudioContext)
  const live = {
    receive: (room: string, text: string) => {
      state.session.player.receive(room, text)
    },
    rejoin: (...args: Parameters<Session['player']['rejoin']>) => {
      state.session.player.rejoin(...args)
    },
    answered: (press: number, refusal?: string) => {
      state.session.player.answered(press, refusal)
    },
    own: (...args: Parameters<Session['player']['own']>) => {
      state.session.player.own(...args)
    },
    undone: (request: number | undefined) => {
      state.session.player.undone(request)
    },
    unread: () => {
      state.session.player.unread()
    },
  }
  view.join.addEventListener('click', () => {
    // The press opens the sound, as the viewer's Start does: the resume runs inside the click.
    void audio.open().then((opened) => {
      state.sound = opened
      if (state.session.active()) return
      // A player holds one battle: the press after an end or a stop takes a new one.
      state.session.stop()
      result.drop()
      release()
      view.clearNotShown()
      state.session = begin(page, state)
      if (state.built !== undefined) state.session.attach(state.built)
      state.joined?.join()
    })
  })
  void whenAddon(window).then((found) => {
    if ('install' in found) {
      view.say(SAID.noAddon)
      view.offerAddon()
      return
    }
    state.joined = joinGame({
      addon: found.addon,
      live,
      say: view.say,
      over: (line) => {
        result.over(line)
      },
      wait: (ms, then) => window.setTimeout(then, ms),
    })
    view.join.disabled = false
    // In the battle room the press on Showdown's page was the join's.
    void room?.ready.then(() => state.joined?.join())
  })
}

function start(page: Page): State {
  const { view, room } = page
  const state = newState(page)
  const holder = keyHolder()
  const release = wireKeys(holder, () => state.session.run(), room?.takesKey)
  // The result waits for the game to play the last turn.
  const result = overLine(view.say, () => state.session.active())
  drawLoop({
    canvas: view.canvas,
    current: () => state.session.run(),
    holder,
    keepsOn: room !== undefined,
    tick: () => {
      state.session.player.tick()
      result.tick()
      // A battle in play holds the button; the add-on's absence does too.
      if (state.joined !== undefined) view.join.disabled = state.session.active()
    },
  })
  takeDumps(page, state)
  wireJoin(page, state, release, result)
  // The battle room's prompt says it there.
  if (room === undefined) view.status(EMERALD.ready)
  // The browser runs read where the player stands, what it handed out, the run's status, the
  // game's own outcome and both parties at its last menu.
  Object.assign(window, {
    irvEmeraldLive: {
      progress: () => state.session.player.progress(),
      choices: () => state.session.player.choices(),
      status: () => {
        const run = state.session.run()
        return run === undefined ? undefined : hookStatus(run)
      },
      outcome: () => state.session.outcome(),
      parties: () => state.session.parties(),
    },
  })
  return state
}

const words = wordsHere(window, emeraldRoomWords)
const view = findEmeraldView(words)
// The probe's URL loads nothing: the browser reads the options first (web.dev's check).
const moduleWorkers = startsModuleWorkers(
  typeof Worker === 'undefined' ? undefined : (options) => new Worker('blob://', options),
)
// In a frame of another page the module may run without shared memory (#248); a tab needs it.
const way = window.parent === window ? undefined : wayHere()
const problem = environmentProblem(
  { isSecureContext, crossOriginIsolated, moduleWorkers, way },
  'the game',
)
let playing: State | undefined
// The room comes first: it takes the add-on's port, whatever the page finds next.
const room = emeraldRoom({
  canvas: view.canvas,
  audio: new AudioOpener(openAudioContext),
  session: () => playing?.session,
})
if (problem === undefined) playing = start({ view, words, room })
else {
  const shown = environmentLine(problem, location)
  if (room === undefined) view.showOnly(shown)
  else room.failed(shown.line)
}
