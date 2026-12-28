// The two live battles of the module run (scripts/wasm-run-choose.ts, #192, D17, D18). `menus` is
// a hand-made live stream that opens each of Emerald's menus: a move with Tera, Bag, Run, the
// list from a turn's menu to a reordered row, a faint and its forced list, a menu the page's
// close word ends, and Revival Blessing's list picked and closed (#231); then END. A test replay's id plays that replay as a live battle: the
// stream grows by the parts of the live build (src/gen3/live.ts), cut after each part of the log
// with stand-in requests (src/gen3/live-testing.ts), and each menu presses the keys of the near
// side's next act in the log. src/gen3/ imports without file extensions and imports JSON, so the
// run loads this module through Vite's module runner.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { beginLive, type LiveStream, nextPart } from '../src/gen3/live.ts'
import { standInRequest } from '../src/gen3/live-testing.ts'
import { type ChooseOperands, NO_GIMMICK } from '../src/gen3/stream/choose.ts'
import { encodeStream } from '../src/gen3/stream/encode.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import { CHOOSE_TURN } from '../src/gen3/stream/testing.ts'
import { NO_BATTLE, receive } from '../src/live/battle.ts'
import { partsOf } from '../src/live/testing.ts'
import { buildBattleScript } from '../src/script/build.ts'
import type { BattleScript } from '../src/script/events.ts'
import { readReplay } from '../src/script/replay.ts'
import { REPO_DIR } from './rom-paths.ts'
import { monOf } from './rom-shot-mon.ts'
import { handMadeStream } from './rom-shot-stream.ts'
import type { ChooseMenu, ChoosePlan } from './wasm-run-choose-driver.ts'
import {
  bagKeys,
  closeKeys,
  type MenuKeys,
  moveKeys,
  reviveKeys,
  runKeys,
  switchKeys,
} from './wasm-run-choose-keys.ts'
import { nearAct, type ActCount, keysOf } from './wasm-run-choose-acts.ts'

/** A plan and what its menus hold, for the run's report. */
export interface NamedPlan extends ChoosePlan {
  readonly count: ActCount
}

const TURN = CHOOSE_TURN as Extract<Instruction, { op: 'choose' }>
const IDENTITY = [0, 1, 2, 3, 4, 5]
const choose = (fields: Partial<ChooseOperands>): Instruction => ({
  ...TURN,
  ...NO_GIMMICK,
  order: IDENTITY,
  ...fields,
})
const near = { side: 'near', hp: 100, status: 'none' } as const

// Each part and the keys of the menu its CHOOSE opens; the last part ends with END.
const MENUS: readonly [readonly Instruction[], MenuKeys | undefined][] = [
  [
    [
      { op: 'intro' },
      { op: 'sendOut', side: 'far', slot: 0, hp: 100, status: 'none' },
      { op: 'sendOut', slot: 0, ...near },
      { op: 'turn', number: 1 },
      choose({ gimmick: 'tera', gimmickValue: TURN.gimmickValue }),
    ],
    moveKeys(1, 'terastallize'),
  ],
  [
    [{ op: 'print', text: 'The move was picked.' }, { op: 'turn', number: 2 }, choose({})],
    bagKeys(),
  ],
  [[{ op: 'print', text: 'The bag stays shut.' }, choose({})], runKeys()],
  [
    [{ op: 'print', text: 'No running here.' }, choose({ order: [0, 2, 1, 3, 4, 5] })],
    switchKeys({ row: 1, slot: 2, fromTurn: true }),
  ],
  [
    [
      { op: 'withdraw', side: 'near' },
      { op: 'switchIn', slot: 2, ...near },
      { op: 'turn', number: 3 },
      { op: 'faint', side: 'near' },
      choose({ menu: 'switch', order: [2, 0, 1, 3, 4, 5] }),
    ],
    switchKeys({ row: 3, slot: 3, fromTurn: false }),
  ],
  [
    [
      { op: 'switchIn', slot: 3, ...near },
      { op: 'turn', number: 4 },
      choose({ order: [3, 0, 1, 2, 4, 5] }),
    ],
    closeKeys(),
  ],
  [
    [
      { op: 'print', text: 'The page closed the menu.' },
      choose({ menu: 'revive', order: [3, 0, 1, 2, 4, 5] }),
    ],
    reviveKeys({ row: 3, slot: 2 }),
  ],
  [
    [
      { op: 'maxHp', side: 'near', slot: 2, maxHp: 100, hp: 50 },
      { op: 'print', text: 'Gengar has HP again.' },
      choose({ menu: 'revive', order: [3, 0, 1, 2, 4, 5] }),
    ],
    closeKeys('list'),
  ],
  [
    [
      { op: 'print', text: 'The page closed the list.' },
      { op: 'end', outcome: 'nearWon' },
    ],
    undefined,
  ],
]

/** Each part's bytes past the ones before it; the first holds the header and the tables. */
function partBytes(stream: Stream, parts: readonly (readonly Instruction[])[]): Uint8Array[] {
  let before: Uint8Array = new Uint8Array()
  let instructions: Instruction[] = []
  return parts.map((part) => {
    instructions = [...instructions, ...part]
    const bytes = encodeStream({ ...stream, live: true, hpNumbers: true, instructions })
    const added = bytes.slice(before.length)
    before = bytes
    return added
  })
}

function menusPlan(): NamedPlan {
  const hand = handMadeStream()
  const stream: Stream = {
    ...hand,
    trainers: { ...hand.trainers, near: { ...hand.trainers.near, teamSize: 4, revealed: 1 } },
    parties: {
      ...hand.parties,
      near: [
        monOf('Skarmory', 'female'),
        monOf('Starmie', 'none'),
        monOf('Gengar', 'male'),
        monOf('Blissey', 'female'),
        null,
        null,
      ],
    },
  }
  const [first = new Uint8Array(), ...rest] = partBytes(
    stream,
    MENUS.map(([part]) => part),
  )
  const menus = MENUS.flatMap(([, keys], at) =>
    keys === undefined ? [] : [{ ...keys, next: rest[at] }],
  )
  return { stream: first, menus, count: { menus: menus.length, unshown: 0, tera: 1, forced: 1 } }
}

/** The CHOOSE a part ends with, if it ends with one. */
const lastChoose = (stream: LiveStream): ChooseOperands | undefined => {
  const last = stream.whole.at(-1)
  return last?.op === 'choose' ? last : undefined
}

interface Growing {
  stream: LiveStream | undefined
  first: Uint8Array
  menus: (MenuKeys & { next?: Uint8Array })[]
  count: ActCount
}

function grow(state: Growing, script: BattleScript, log: string, next: string | undefined): void {
  const request = standInRequest(script, log, next)
  let part: { stream: LiveStream; bytes: Uint8Array } | undefined
  if (state.stream === undefined) {
    const turn = script.events.findLast((event) => event.kind === 'turn')?.number
    if (request.requestType !== 'move' || turn !== 1) return
    const begun = beginLive(script, request).stream
    part = { stream: begun, bytes: begun.bytes }
    state.first = begun.bytes
  } else {
    const grown = nextPart(state.stream, script, request)
    if (grown === undefined) return
    part = { stream: grown.stream, bytes: grown.part }
    // A stand-in wait's part (PART_END) and the part after it both follow the menu before them.
    const open = state.menus.at(-1)
    if (open !== undefined) open.next = new Uint8Array([...(open.next ?? []), ...grown.part])
  }
  state.stream = part.stream
  const chosen = lastChoose(part.stream)
  if (chosen === undefined) return
  const act = nearAct(next ?? '')
  state.menus.push(keysOf({ act, choose: chosen, request, script }, state.count))
}

function replayPlan(id: string): NamedPlan {
  const path = join(REPO_DIR, 'test', 'fixtures', 'replays', `${id}.json`)
  const { log } = readReplay(JSON.parse(readFileSync(path, 'utf8')))
  const parts = partsOf(log)
  const state: Growing = {
    stream: undefined,
    first: new Uint8Array(),
    menus: [],
    count: { menus: 0, unshown: 0, tera: 0, forced: 0 },
  }
  let battle = NO_BATTLE
  parts.forEach((part, at) => {
    battle = receive(battle, part)
    grow(state, buildBattleScript(battle.log, 'p1'), battle.log, parts[at + 1])
  })
  if (state.stream?.ended !== true) throw new Error(`${id}: the live stream never reached its END`)
  const menus: ChooseMenu[] = state.menus.map((menu) => ({ ...menu, next: menu.next }))
  return { stream: state.first, menus, count: { ...state.count, menus: menus.length } }
}

/** The plan of the run `name`: `menus`, or a test replay's id. */
export function choosePlan(name: string): NamedPlan {
  return name === 'menus' ? menusPlan() : replayPlan(name)
}
