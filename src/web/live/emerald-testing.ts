// Helpers for the specs of the Emerald live player (#193): a game that holds the stream the page
// writes and shows the live block the spec sets, and a Gen 9 battle of @pkmn/sim that feeds the
// player Alice's messages, as the add-on does. No module, no page.
import { expect } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { decodeStream } from '../../gen3/stream/decode'
import { POSITION, STREAM_OFFSET } from '../../gen3/stream/format'
import type { Instruction } from '../../gen3/stream/instructions'
import { decodeText, encodeText } from '../../gen3/text/charset'
import type { LiveChoice } from '../../live/choice'
import type { NotShownRow } from '../not-shown-list'
import type { LiveMirror } from '../wasm/live-channel'
import type { GameChannel } from './emerald-parts'
import type { EmeraldDeps } from './emerald-page'
import { emeraldPlayer } from './emerald-play'
import type { Words } from './room-words'

const IDLE: LiveMirror = { menu: 0, state: 'idle', end: 'none', slot: 0, gimmick: false, target: 0 }

/** A game that keeps what the page asks of it. */
function fakeGame() {
  let bytes = new Uint8Array()
  let mirror = IDLE
  let held = 0
  let over = false
  let done = 0
  /** The instructions of each part, the stream's start first. */
  const parts: Instruction[][] = []
  /** What the page asked, in order: `start`, `append`, `close 3`. */
  const asked: string[] = []
  const take = (more: Uint8Array) => {
    bytes = new Uint8Array([...bytes, ...more])
    const header = new DataView(bytes.buffer)
    const offset = header.getUint32(STREAM_OFFSET.instructionsOffset, true)
    header.setUint32(STREAM_OFFSET.instructionsLength, bytes.length - offset, true)
    const { instructions } = decodeStream(bytes)
    parts.push(instructions.slice(held))
    held = instructions.length
  }
  /** Whether the game still plays its opening, and how long that is. */
  let hidden = false
  let opening = 0
  const channel: GameChannel = {
    start: (stream, count = 0) => {
      asked.push('start')
      opening = count
      hidden = count > 0
      take(stream)
    },
    opening: () => hidden,
    append: (part) => {
      asked.push('append')
      take(part)
    },
    close: (menu) => {
      asked.push(`close ${String(menu)}`)
    },
    mirror: () => mirror,
    finished: () => over,
    played: () => done,
  }
  return {
    channel,
    parts,
    asked,
    /** The op names of the last part. */
    lastOps: () => parts.at(-1)?.map(({ op }) => op) ?? [],
    /** How many instructions the game plays out of sight. */
    opening: () => opening,
    /** The game stands at the turn it went to. */
    arrives: () => {
      hidden = false
    },
    /** The game has played `count` instructions, by default all it holds. */
    plays: (count = held) => (done = count),
    /** The game played the END. */
    finishes: () => {
      over = true
    },
    opens: (menu: number) => {
      mirror = { ...IDLE, menu, state: 'open' }
    },
    ends: (end: LiveMirror['end'], slot = 0, gimmick = false, target: number = POSITION.near) => {
      mirror = { menu: mirror.menu, state: 'ended', end, slot, gimmick, target }
    },
  }
}

const ALICE = ['Psystrike', 'Splash', 'Gigaton Hammer', 'U-turn']

/** Alice's three Pokémon, Mewtwo in front, and Bob's two. */
export const teams = () => ({
  p1: [setOf('Mewtwo', ALICE), setOf('Snorlax', ALICE), setOf('Blissey', ALICE)],
  p2: [setOf('Snorlax', ['Splash']), setOf('Gengar', ['Splash'], 1)],
})

export const ROOM = 'battle-gen9ou-1'

/** The live player with the battle that feeds it and a game that is not ready yet, with the words of
 * where the page stands, a start or a tab's store of its own, or a room, which names the format. */
export function emeraldPage(
  battle = new Gen9Game(teams(), 'gen9ou'),
  words?: Words,
  own: Pick<EmeraldDeps, 'start' | 'kept'> = {},
  room = ROOM,
) {
  const said: string[] = []
  const chosen: LiveChoice[] = []
  /** Each list the page got, the newest last. */
  const listed: (readonly NotShownRow[])[] = []
  const live = emeraldPlayer({
    say: (line) => {
      said.push(line)
    },
    chose: (choice) => {
      chosen.push(choice)
    },
    notShown: (rows) => {
      listed.push(rows)
    },
    words,
    ...own,
  })
  const game = fakeGame()
  let fed = 0
  /** Passes on the messages that came since the last feed. */
  const feed = () => {
    for (const text of battle.messages.p1.slice(fed)) live.receive(room, text)
    fed = battle.messages.p1.length
  }
  const play = (p1: string, p2?: string) => {
    battle.choose(p1, p2)
    feed()
  }
  /** The game opens menu `menu`, and the page looks. */
  const opens = (menu: number) => {
    game.opens(menu)
    live.tick()
  }
  /** The player's pick ends the open menu, and the page looks. */
  const picks = (...pick: Parameters<typeof game.ends>) => {
    game.ends(...pick)
    live.tick()
  }
  const rqid = () => {
    const id = battle.live.p1.request?.rqid
    if (id === undefined) throw new Error('no request is open')
    return String(id)
  }
  return { live, battle, game, said, chosen, listed, feed, play, opens, picks, rqid }
}

/** The page at its first menu: the leads sent in, the game ready and playing. */
function begun(battle: Gen9Game | undefined, p1: string, p2: string, words?: Words) {
  const page = emeraldPage(battle, words)
  page.live.picked(page.game.channel)
  page.play(p1, p2)
  page.opens(1)
  return page
}

export const atFirstMenu = (battle?: Gen9Game, words?: Words) =>
  begun(battle, 'team 123', 'team 1', words)

/** Alice's four and Bob's four in a double, the first two of each in front. Bob's only splash. */
export const doubleTeams = () => ({
  p1: [
    setOf('Mewtwo', ['Psychic', 'Helping Hand', 'Earthquake', 'Splash']),
    setOf('Smeargle', ['Doodle', 'Tackle', 'Splash', 'Gigaton Hammer']),
    setOf('Snorlax', ['Splash', 'Tackle']),
    setOf('Blissey', ['Splash', 'Tackle']),
  ],
  p2: ['Chansey', 'Umbreon', 'Clefable', 'Gengar'].map((name) => setOf(name, ['Splash'])),
})

/** A double with `teams` in place of those of `doubleTeams`. */
export const doubleGame = (teams: Partial<ReturnType<typeof doubleTeams>> = {}) =>
  new Gen9Game({ ...doubleTeams(), ...teams }, 'gen9doublescustomgame')

/** The page at the left Pokémon's menu of a double's first turn. */
export const atDouble = (battle: Gen9Game = doubleGame()) => begun(battle, 'team 1234', 'team 1234')

/** The part that prints `line` as the game's charset reads it and opens a menu again. */
export const reopened = (line: string) => [
  { op: 'print', text: decodeText(encodeText(line)) },
  expect.objectContaining({ op: 'choose' }) as unknown,
]
