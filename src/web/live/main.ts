// The Emerald live page (#193): Emerald plays the player's Showdown battle as it goes. The add-on
// hands in the Showdown tab's messages (join.ts), the player (emerald-play.ts) turns them into
// parts of the instruction stream, and the run (run-channel.ts) plays them. The
// keyboard is the game's pad (keys.ts). The dump stays in this tab.
import { dumpPicks } from '../dump-pick'
import { environmentProblem, startsModuleWorkers } from '../environment'
import { whenAddon } from '../practice/addon-link'
import { SAID } from '../practice/live-said'
import { BUILDING_LINE } from '../status'
import { environmentLine } from '../visitor'
import { AudioOpener, type Sound } from '../wasm/audio-opener'
import { wayHere } from '../wasm/module-way'
import { type Built, buildModule, hookStatus, openAudioContext } from '../wasm/run'
import { drawLoop } from './emerald-loop'
import { wireKeys } from './emerald-keys'
import { runChannel } from './run-channel'
import { newSession, type Session } from './emerald-session'
import { type EmeraldView, findEmeraldView } from './emerald-view'
import { EMERALD } from './emerald-words'
import { joinGame, type JoinedGame } from './join'
import { keyHolder } from './keys'
import { type OverLine, overLine } from './over-line'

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

function newState(view: EmeraldView): State {
  const held: Held = { sound: NO_SOUND, built: undefined, joined: undefined }
  // `held` becomes the state itself, so the session's closures read what the page sets later.
  return Object.assign(held, { session: begin(view, held) })
}

function begin(view: EmeraldView, state: Held): Session {
  return newSession({
    say: view.status,
    chose: (choice) => state.joined?.chose(choice),
    notShown: view.notShown,
    open: (built, failed) => runChannel({ built, sound: () => state.sound, failed }),
    failed: view.failure,
  })
}

/** The dump's pick: the build starts at the pick, and the session's game once it passed. */
function wireDump(view: EmeraldView, state: State): void {
  const dumps = dumpPicks(buildModule)
  view.dump.addEventListener('change', () => {
    const file = view.dump.files?.[0]
    if (file === undefined) return
    view.status(BUILDING_LINE)
    dumps.pick(file).then((done) => {
      if (done === undefined) return
      state.built = done
      // The pick leaves the field's focus to the game's keys.
      view.dump.blur()
      // A battle in play keeps its own line.
      if (!state.session.active()) view.status(EMERALD.built)
      state.session.attach(done)
    }, view.failure)
  })
}

/** The add-on: Join my battle, and the line for the Showdown tab. */
function wireJoin(view: EmeraldView, state: State, release: () => void, result: OverLine): void {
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
    own: (request: number | undefined) => {
      state.session.player.own(request)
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
      state.session = begin(view, state)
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
  })
}

function start(view: EmeraldView): void {
  const state = newState(view)
  const holder = keyHolder()
  const release = wireKeys(holder, () => state.session.run())
  // The result waits for the game to play the last turn.
  const result = overLine(view.say, () => state.session.active())
  drawLoop({
    canvas: view.canvas,
    current: () => state.session.run(),
    holder,
    tick: () => {
      state.session.player.tick()
      result.tick()
      // A battle in play holds the button; the add-on's absence does too.
      if (state.joined !== undefined) view.join.disabled = state.session.active()
    },
  })
  wireDump(view, state)
  wireJoin(view, state, release, result)
  view.status(EMERALD.ready)
  // The browser runs read where the player stands, what it handed out, the run's status and the
  // game's own outcome.
  Object.assign(window, {
    irvEmeraldLive: {
      progress: () => state.session.player.progress(),
      choices: () => state.session.player.choices(),
      status: () => {
        const run = state.session.run()
        return run === undefined ? undefined : hookStatus(run)
      },
      outcome: () => state.session.outcome(),
    },
  })
}

const view = findEmeraldView()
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
if (problem === undefined) start(view)
else view.showOnly(environmentLine(problem, location))
