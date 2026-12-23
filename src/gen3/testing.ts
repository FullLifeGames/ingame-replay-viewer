// Spec helpers for the Gen 3 game backend: the instruction stream of a short battle log.
import type { BattleScript } from '../script/events'
import {
  DOUBLES_NEXT,
  doublesScriptOf,
  gen7ScriptOf,
  gen8ScriptOf,
  gen9ScriptOf,
  NEXT,
  scriptOf,
} from '../script/testing'
import { buildGen3Stream, type Gen3Stream } from './backend'
import { encodeStream } from './stream/encode'
import type { BattlerPosition } from './stream/format'
import type { Instruction, Terrain, Wait } from './stream/instructions'
import { abilityOf } from './tables/lookup'
import { translate } from './translate/index'

/**
 * `script` with no avatar on its player lines. Alice and Bob carry numbers, which match no picture
 * and would add a row to every scene's fallbacks (#161).
 */
export const withoutAvatars = (script: BattleScript): BattleScript => ({
  ...script,
  events: script.events.map((event) => {
    if (event.kind !== 'player') return event
    const { kind, line, side, name } = event
    return { kind, line, side, name }
  }),
})

/**
 * `placed` without the PAUSE none that `pop-up-tail.ts` writes behind a pop-up (#228): the specs
 * of the scenes read what plays, and `pop-up-tail.test.ts` holds those frames.
 */
export const untailed = <P extends { readonly instruction: Instruction }>(placed: readonly P[]) =>
  placed.filter(({ instruction }) => !(instruction.op === 'pause' && instruction.wait === 'none'))

/**
 * The game backend's output for Alice's Dugtrio against Bob's Tyranitar, then `lines`, with the
 * pop-ups' frames left out of its instructions.
 */
export function streamOfLog(...lines: string[]): Gen3Stream {
  const stream = buildGen3Stream(withoutAvatars(scriptOf(...lines)))
  return { ...stream, instructions: untailed(stream.instructions) }
}

/**
 * The instructions that `lines` give after the intro and the leads, without the END that closes
 * a log with no result.
 */
export function sceneOf(...lines: string[]): Instruction[] {
  return streamOfLog(...lines)
    .instructions.filter(({ line, instruction }) => line >= NEXT && instruction.op !== 'end')
    .map(({ instruction }) => instruction)
}

/** The text of a PRINT, as a spec writes it with plain spaces. */
export const plain = (instruction: Instruction) =>
  instruction.op === 'print' ? instruction.text.replaceAll(' ', ' ') : instruction

/** The ABILITY op that raises (`show`) or lowers the pop-up of `name` on `side`. */
export const popUp = (side: BattlerPosition, name: string, show: boolean) => ({
  op: 'ability',
  side,
  ability: abilityOf(name).number,
  show,
})

/**
 * The PAUSE a battle script makes before a pop-up (#134, `translate/pop-up-wait.ts`), with the
 * commands it runs between them less one as its lead (#172).
 */
export const pause = (wait: Wait, lead: number) => ({ op: 'pause', wait, lead })

/**
 * The PRINT_WAIT before a line whose battle script waits other than B_WAIT_TIME_LONG after it
 * (#146, `translate/line-wait.ts`).
 */
export const printWait = (wait: Wait) => ({ op: 'printWait', wait })

/** The TERRAIN op that sets the terrain whose background the game keeps (#146). */
export const terrain = (to: Terrain) => ({ op: 'terrain', terrain: to })

/** The ANIM that fades the battle background to the terrain's, or back (#146). */
export const restoreBg = (side: BattlerPosition) => ({ op: 'anim', side, anim: 'restoreBg' })

/** What a block by Protect's family plays before its line (#203, `translate/line-pause.ts`). */
export const shield = (side: BattlerPosition) => [
  pause('short', 0),
  { op: 'anim', side, anim: 'protectedItself' },
]

/** The instructions of `script` from `NEXT + 1` on, without the END, with their lines and fallbacks. */
function sceneAfterLeads(script: BattleScript) {
  const translation = translate(script)
  const after = untailed(translation.instructions).filter(
    ({ line, instruction }) => line > NEXT && instruction.op !== 'end',
  )
  return {
    steps: after.map(({ instruction }) => plain(instruction)),
    lines: after.map(({ line }) => line),
    fallbacks: translation.fallbacks.filter(({ line }) => line > NEXT),
  }
}

/**
 * The instructions of a Gen 7 log from `NEXT + 1` on, after a switch-in at `NEXT`, without the END,
 * with their lines and the fallbacks there.
 */
export const gen7SceneOf = (...lines: string[]) => sceneAfterLeads(gen7ScriptOf(...lines))

/** The same for a Gen 8 log, for a Dynamax (#135). */
export const gen8SceneOf = (...lines: string[]) => sceneAfterLeads(gen8ScriptOf(...lines))

/** The same for a Gen 9 log, for the items and abilities only a later generation has. */
export const gen9SceneOf = (...lines: string[]) => sceneAfterLeads(gen9ScriptOf(...lines))

/**
 * The translation of a double, Alice's Dugtrio and Skarmory against Bob's Tyranitar and Zapdos,
 * then `lines`. It encodes the stream too, so each scene keeps the order rules (#160).
 */
export function translatedDouble(...lines: string[]) {
  const translation = translate(withoutAvatars(doublesScriptOf(...lines)))
  const instructions = translation.instructions.map(({ instruction }) => instruction)
  encodeStream({ ...translation, instructions })
  return { ...translation, instructions: untailed(translation.instructions) }
}

/** The instructions that `lines` give in that double after the four leads, without the END. */
export const doublesSceneOf = (...lines: string[]) =>
  translatedDouble(...lines)
    .instructions.filter(
      ({ line, instruction }) => line >= DOUBLES_NEXT && instruction.op !== 'end',
    )
    .map(({ instruction }) => plain(instruction))

/** What a scene says, without what it plays. */
export const textOf = (scene: ReturnType<typeof doublesSceneOf>) =>
  scene.filter((step) => typeof step === 'string')
