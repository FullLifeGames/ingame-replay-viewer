// The run of a jump to a turn in Black 2 (#223), from the state kept at turn 1's start: the check
// that the client runs its normal main procedure, then the catch-up (backend/jump.ts) under the
// game's own skip, which the first block's write switches on. The handoff block, the hiding of the
// message window, goes out with the normal procedure, the skip's target and the muted sounds
// written back in the same write: the client runs it as a normal block and falls into its normal
// wait. Then the replay's own blocks from the turn on, and its end. Pure: no Node, no DOM.
import type { Player } from '../script/types.ts'
import { adapterWrites } from './adapter.ts'
import { type Jump, jumpTo } from './backend/jump.ts'
import type { Gen5Block, Gen5Replay } from './backend/replay.ts'
import { clientOf } from './backend/slots.ts'
import { findServers, offsetOf } from './battle-mons.ts'
import { battleRefs } from './battle-check.ts'
import { bitsWrite } from './bits-write.ts'
import type { BattleNumbers, Bw2Numbers, EntryFunction, FieldLayout } from './bw2-numbers.ts'
import type { SkipNumbers } from './bw2-skip-numbers.ts'
import type { RunPlan } from './hook.ts'
import { type MacroStep, mark, wait } from './macro.ts'
import { inMainRam, MAIN_RAM_START } from './main-ram.ts'
import type { RamCheck } from './ram-check.ts'
import { littleEndian, type MemoryWrite } from './ram-write.ts'
import {
  BLOCK_LIMIT,
  type BlockSetup,
  blockSteps,
  checkReplay,
  endSteps,
  HP_BEFORE,
  keptName,
} from './replay-plan.ts'
import { packCommands } from './server-cmd.ts'

/** The mark at which the turn's start stands. */
export const AT_TURN = 'at-turn'

/** Frames that the game runs before the turn stands. A frame after a load the picture still shows
 * the scene from before it, then a black one; on the build machine the loaded scene stood 3 to 5
 * frames after the load, so this is twice that. */
export const PICTURE_SETTLE = 10

const HANDOFF = 'handoff'
/** A pointer's width. */
const WORD = 4

/** Where a jump writes: the player's adapter, the near client, the skip's numbers and the
 * argument of the hiding of the message window. */
export interface JumpSetup extends BlockSetup {
  skip: SkipNumbers
  client: number
  hideWindow: number
  markEvery?: number
  /** PICTURE_SETTLE when not given; a measuring run asks for more. */
  settle?: number | undefined
}

function memberAt(setup: JumpSetup, name: string): { address: number; field: FieldLayout } {
  const field = setup.skip.layouts.BtlClient.fields[name]
  if (field === undefined) throw new Error(`bw2.json names no BtlClient.${name}`)
  return { address: setup.client + field.offset, field }
}

/** The client's main procedure and skip counts as a check. */
function guard(setup: JumpSetup): MacroStep {
  const of = (name: string, value: number): RamCheck => {
    const { address, field } = memberAt(setup, name)
    return { name, address, width: field.size === WORD ? WORD : 2, oneOf: [value] }
  }
  const normal = memberAt(setup, 'mainProc').address
  const checks: RamCheck[] = [
    { name: 'mainProc', address: normal, width: WORD, oneOf: [setup.skip.procs.normal.call] },
    of('recPlayer.skipTarget', 0),
    of('recPlayer.skipCount', 0),
  ]
  return { kind: 'until', name: 'guard', checks, holdFor: 1, limit: 1 }
}

function valueWrite(field: string, address: number, size: number, value: number): MemoryWrite {
  return { kind: 'bytes', field, address, bytes: littleEndian(value, size, field) }
}

/** The skip's target and the client's procedure: any target but the count, which stands at 0, and
 * the skip's procedure to switch on; 0 and the normal one to switch back. */
function switchWrites(setup: JumpSetup, target: number, proc: EntryFunction, name: string) {
  const at = memberAt(setup, 'recPlayer.skipTarget')
  return [
    valueWrite('skipTarget', at.address, at.field.size, target),
    valueWrite(`mainProc (${name})`, memberAt(setup, 'mainProc').address, WORD, proc.call),
  ]
}

const skipOn = (setup: JumpSetup) => switchWrites(setup, 1, setup.skip.procs.skip, 'skip')

/** The skip off, and the battle's sound effects no longer muted: the skip mutes them. */
function skipOff(setup: JumpSetup): MemoryWrite[] {
  const { effect, layouts } = setup.skip
  const field = layouts.BtlvEffect.fields.muteSE
  if (field === undefined) throw new Error('bw2.json names no BtlvEffect.muteSE')
  const chain = { address: effect.address, hops: [field.offset] }
  return [
    ...switchWrites(setup, 0, setup.skip.procs.normal, 'normal'),
    bitsWrite('muteSE', chain, field, 0),
  ]
}

/** The steps of `block` with `writes` ahead of those of its command, in the same write. */
function blockWith(setup: JumpSetup, block: Gen5Block, writes: readonly MemoryWrite[]) {
  const packed = packCommands(setup.table, block.commands)
  const command = adapterWrites(setup.adapterNumbers, setup.adapter, packed)
  const [, ...wait] = blockSteps({ ...setup, markEvery: setup.markEvery ?? BLOCK_LIMIT }, block)
  const write: MacroStep = { kind: 'write', name: block.name, writes: [...writes, ...command] }
  return [write, ...wait]
}

/** The catch-up under the skip and the handoff block. A catch-up can be empty past turn 1: then
 * the skip never goes on, and the handoff block alone plays. */
function catchUpSteps(setup: JumpSetup, { blocks }: Jump): MacroStep[] {
  const handoff: Gen5Block = {
    name: HANDOFF,
    lines: [],
    commands: [{ command: 'SC_HIDE_MSG_WINDOW', args: [setup.hideWindow] }],
  }
  const skipping = blocks.length > 0
  return [
    ...blocks.flatMap((block, i) => blockWith(setup, block, i === 0 ? skipOn(setup) : [])),
    ...blockWith(setup, handoff, skipping ? skipOff(setup) : []),
  ]
}

/** The steps from the state at turn 1's start: the guard, the catch-up to the turn (none for turn
 * 1), PICTURE_SETTLE frames, the mark `at-turn`, then the replay's blocks from there and its end.
 * At the mark the picture shows the turn. */
export function jumpSteps(
  replay: Pick<Gen5Replay, 'blocks' | 'textBox'>,
  jump: Jump,
  setup: JumpSetup,
): MacroStep[] {
  const every = { ...setup, markEvery: setup.markEvery ?? BLOCK_LIMIT }
  const rest = replay.blocks.slice(jump.from)
  return [
    guard(setup),
    ...(jump.from === 0 ? [] : catchUpSteps(setup, jump)),
    wait(setup.settle ?? PICTURE_SETTLE),
    mark(AT_TURN),
    ...rest.flatMap((block) => blockSteps(every, block, replay.textBox)),
    ...endSteps(),
  ]
}

/** What the run of a jump starts from: the player's adapter, the near client and, when asked, a
 * frame every `every` frames while a block waits. */
export interface JumpStart {
  adapter: number
  client: number
  every?: number | undefined
  settle?: number | undefined
  /** The near side, whose state the run starts from. */
  side?: Player | undefined
}

/** The turn a jump goes to, with the turn of each of the replay's blocks. */
export interface JumpTo {
  turns: readonly number[]
  turn: number
}

/** The run to the start of a turn of `replay` from the state kept at hp-before. Throws by name on
 * a turn past the last one and on a replay of another pin. */
export function jumpRun(
  replay: Gen5Replay,
  { turns, turn }: JumpTo,
  numbers: Bw2Numbers,
  start: JumpStart,
): { plan: RunPlan; jump: Jump } {
  checkReplay(replay, numbers.pokebw2.commit)
  const jump = jumpTo(replay, turns, turn, numbers)
  const steps = jumpSteps(replay, jump, {
    adapterNumbers: numbers,
    table: numbers,
    adapter: start.adapter,
    client: start.client,
    skip: numbers.skip,
    hideWindow: numbers.effects.hideWindow,
    markEvery: start.every ?? BLOCK_LIMIT,
    settle: start.settle,
  })
  const watch = battleRefs(numbers).watch
  return {
    plan: { steps, from: keptName(HP_BEFORE, start.side), startFrame: 0, watch, stateMarks: [] },
    jump,
  }
}

/** The near client of a battle of `style`: from the server its main module, from that the client
 * of the near side, which must point back at the module. */
export function nearClient(
  numbers: { battle: BattleNumbers; skip: SkipNumbers },
  style: Gen5Replay['style'],
  server: number,
  read32: (address: number) => number,
): number {
  const { battle, skip } = numbers
  const module = read32(server + offsetOf(battle.server, 'mainModule', 'BtlServer'))
  const clients = offsetOf(skip.layouts.BtlMainModule, 'clients', 'BtlMainModule')
  const id = clientOf(battle[style], 'near')
  const client = inMainRam(module) ? read32(module + clients + WORD * id) : 0
  const back = offsetOf(skip.layouts.BtlClient, 'mainModule', 'BtlClient')
  if (!inMainRam(client) || read32(client + back) !== module) {
    throw new Error('the client does not point back to its main module')
  }
  return client
}

/** The near client of the battle that stands at the action menu in `ram`, all of main RAM: the
 * one server that waits for the actions is found, and from it the client. */
export function nearClientAt(
  ram: Uint8Array,
  numbers: Bw2Numbers,
  style: Gen5Replay['style'],
): number {
  const proc = numbers.symbols.BattleServer_ProcSelectAction?.address ?? 0
  const servers = findServers(ram, MAIN_RAM_START, proc, numbers.battle)
  const [server] = servers
  if (servers.length !== 1 || server === undefined) {
    throw new Error('main RAM does not hold exactly one server waiting for the actions')
  }
  const view = new DataView(ram.buffer, ram.byteOffset, ram.byteLength)
  const read32 = (address: number) => view.getUint32(address - MAIN_RAM_START, true)
  return nearClient(numbers, style, server, read32)
}
