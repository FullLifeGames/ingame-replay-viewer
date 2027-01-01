// Live play's face to the Gen 5 page and to its hook (#177): the calls that the add-on's messages,
// the page and the runs make on the player (live-player.ts).
import type { LiveHook } from '../../gen5/hook.ts'
import type { LiveBattle } from '../../live/battle.ts'
import type { PickPlace } from '../../live/own-pick.ts'
import type { LiveDeps } from './live-deps.ts'
import { LivePlayer } from './live-player.ts'
import { progressOf } from './live-progress.ts'
import { type SceneryControl, timeOf } from './live-scenery.ts'

export type { LiveDeps }

/** The page's live play; `load` runs when live play opens, `picked` once the dump is picked. */
export function livePlayer(deps: LiveDeps): LiveHook & {
  load: () => Promise<boolean>
  picked: (launch: () => void) => void
  refused: (sentence: string) => void
  rejoin: (room: string, battle: LiveBattle) => void
  unread: () => void
  own: (request: number | undefined, place?: PickPlace) => void
  undone: (request: number | undefined) => void
  scenery: SceneryControl
} {
  const player = new LivePlayer(deps)
  const walk = {
    start: () => {
      player.takePictures()
    },
    stop: () => {
      player.leavePictures()
    },
    walk: () => player.pictures.walk(),
  }
  return {
    load: () => player.load(),
    picked: (launch: () => void) => {
      player.picked(launch)
    },
    refused: (sentence: string) => {
      player.refused(sentence)
    },
    receive: (room: string, text: string) => {
      player.receive(room, text)
    },
    rejoin: (room: string, battle: LiveBattle) => {
      player.rejoin(room, battle)
    },
    answered: (press: number, refusal?: string) => {
      player.answered(press, refusal)
    },
    unread: () => {
      player.unread()
    },
    own: (request: number | undefined, place?: PickPlace) => {
      player.own(request, place)
    },
    undone: (request: number | undefined) => {
      player.undone(request)
    },
    scenery: {
      choice: () => player.scenery.choice(),
      choose: (name) => {
        player.choose(name)
      },
      takes: () => timeOf(player),
      ...(deps.shelf && { pictures: walk }),
    },
    progress: () => progressOf(player),
    choices: () => [...player.choices],
  }
}
