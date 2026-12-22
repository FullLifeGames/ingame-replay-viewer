// Spec helpers for a replay's real HP (#218): a short log whose Pokémon carry it, and the ops of the
// scenes. Alice's Cradily with 291 HP meets Bob's Appletun with 300; the double has Latios and
// Skarmory against Tyranitar and Zapdos.
import { buildBattleScript } from '../../script/build'
import { encodeStream } from '../stream/encode'
import { withoutAvatars } from '../testing'
import { translate } from './index'

export const HEAD = ['|player|p1|Alice|1|', '|player|p2|Bob|2|', '|teamsize|p1|6', '|teamsize|p2|6']

export const CRADILY = '|switch|p1a: Cradily|Cradily, L87, M|291/291'
export const APPLETUN = '|switch|p2a: Appletun|Appletun, L86, F|300/300'
export const TOXAPEX = '|switch|p2a: Toxapex|Toxapex, L78, F|206/206'
export const SINGLE = ['|start', CRADILY, APPLETUN]
export const DOUBLE = [
  '|start',
  '|switch|p1a: Latios|Latios, M|301/301',
  '|switch|p1b: Skarmory|Skarmory, M|271/271',
  '|switch|p2a: Tyranitar|Tyranitar, M|341/341',
  '|switch|p2b: Zapdos|Zapdos|321/321',
]

export const FLUSH = { op: 'flushTextBox' }
export const PAUSE = { op: 'pause', wait: 'short', lead: 0 }

/** The translation of a log of generation `gen` that starts with `leads`; its stream encodes. */
export function battle(gen: number, leads: readonly string[], lines: readonly string[]) {
  const type = leads.some((line) => line.startsWith('|switch|p1b')) ? ['|gametype|doubles'] : []
  const before = [`|gen|${String(gen)}`, ...type, ...HEAD, ...leads]
  const log = `${[...before, ...lines].join('\n')}\n`
  const translation = translate(withoutAvatars(buildBattleScript(log)))
  const instructions = translation.instructions.map(({ instruction }) => instruction)
  encodeStream({ ...translation, instructions })
  const after = translation.instructions.filter(
    ({ line, instruction }) => line >= before.length && instruction.op !== 'end',
  )
  return { ...translation, first: before.length, after }
}

/** The ops after the leads, without what they say. */
export const opsOf = ({ after }: ReturnType<typeof battle>) =>
  after.flatMap(({ instruction }) =>
    instruction.op === 'print' || instruction.op === 'printWait' ? [] : [instruction],
  )

export const single = (...lines: string[]) => opsOf(battle(8, SINGLE, lines))
export const double = (...lines: string[]) => opsOf(battle(5, DOUBLE, lines))

export const maxHp = (side: string, slot: number, max: number, hp: number) => ({
  op: 'maxHp',
  side,
  slot,
  maxHp: max,
  hp,
})
export const hp = (side: string, left: number) => ({ op: 'hp', side, hp: left })
export const switchIn = (side: string, slot: number, left: number) => ({
  op: 'switchIn',
  side,
  slot,
  hp: left,
  status: 'none',
})
export const withdraw = (side: string) => ({ op: 'withdraw', side })

export const DYNAMAX = ['|-start|p1a: Cradily|Dynamax|', '|-heal|p1a: Cradily|582/582|[silent]']
export const DYNAMAXED = [FLUSH, maxHp('near', 0, 582, 582), { op: 'dynamax', side: 'near' }]
