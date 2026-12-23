// The game's own skip to a chapter of a recorded battle (#223), from pokebw2 at its pin: the
// client, one of BtlMainModule.clients (btl_main.h), keeps its main procedure as a function
// pointer (BtlClient.mainProc, btl_client.c), and while it
// is BattleClient_MainProcRecPlay each display returns at once. A jump to a turn writes that
// pointer and `recPlayer.skipTarget`, and writes the normal procedure back with the block of the
// turn's start. Both procedures count their steps in one byte, so two pairs of steps must be
// equal: the wait of the normal one and the skip's start, and the skip's wait and the step in
// which the normal one runs a command. A skip mutes the battle's sound effects by one bit of the
// effect work (BtlvEffect.muteSE, btlv_effect.c), whose setup holds the BtlFieldEnv of
// btl_setup.h. Part of build/gen5/bw2.json; the errors name places and show no number of pokebw2.
import type { EntryFunction } from '../src/gen5/bw2-numbers.ts'
import type { SkipNumbers } from '../src/gen5/bw2-skip-numbers.ts'
import { inMainRam } from '../src/gen5/main-ram.ts'
import { WORD } from '../src/gen5/setup-chain.ts'
import { enumAround, parseSymbols, pickSymbols } from './gen5-bw2-c.ts'
import { ACTION_SOURCES } from './gen5-bw2-action.ts'
import { BATTLE_OVERLAY, callAddress, ENTRY_SOURCES } from './gen5-bw2-entry.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { commentOffset, effectSymbol, GAUGE_SOURCES } from './gen5-bw2-gauge.ts'
import { checkedLayout } from './gen5-bw2-struct.ts'

/** The files of the skip, by role; `symbols` is the battle overlay's list and `mainH` the main
 * module's header, which the generator reads for itself. */
export const SKIP_SOURCES = {
  effectSymbols: GAUGE_SOURCES.effectSymbols,
  effectC: GAUGE_SOURCES.effectC,
  setupH: ENTRY_SOURCES.setupH,
  clientC: ACTION_SOURCES.clientC,
}

/** The texts of SKIP_SOURCES by role, the battle overlay's symbols and btl_main.h. */
export type SkipInput = Record<keyof typeof SKIP_SOURCES | 'symbols' | 'mainH', string>

const NORMAL = 'BattleClient_MainProcNormal'
const SKIP = 'BattleClient_MainProcRecPlay'
const REC_PLAYER = ['recPlayer.skipTarget', 'recPlayer.skipCount']

/** The steps that must agree, the normal procedure's first: at the switch to the skip and at the
 * switch back. */
const EQUAL_STEPS = [
  ['CLIENT_MAIN_SEQ_RECV_CMD', 'CLIENT_SKIP_SEQ_INIT'],
  ['CLIENT_MAIN_SEQ_RUN_CMD', 'CLIENT_SKIP_SEQ_RECV_CMD'],
] as const

/** Throws by both names on a pair of steps that differ. */
function checkSteps(clientC: string): void {
  for (const [normal, skip] of EQUAL_STEPS) {
    if (enumAround(clientC, normal)[normal] !== enumAround(clientC, skip)[skip]) {
      throw bw2Error(`${normal} and ${skip} are two steps`)
    }
  }
}

/** The procedures' addresses to write, which must differ: the pointer tells a skip apart. */
function procsOf(symbols: string): SkipNumbers['procs'] {
  const picked = pickSymbols(parseSymbols(symbols, BATTLE_OVERLAY), [NORMAL, SKIP])
  const of = (name: string): EntryFunction => {
    const symbol = picked[name]
    if (symbol === undefined) throw bw2Error(`the symbol ${name} is missing`)
    return { call: callAddress(symbol), thumb: symbol.mode === 'thumb' }
  }
  const procs = { normal: of(NORMAL), skip: of(SKIP) }
  if (procs.normal.call === procs.skip.call) throw bw2Error(`${NORMAL} and ${SKIP} are one`)
  return procs
}

/** The skip's places by name; throws by name on a struct, member, symbol or step it lacks. */
export function skipNumbers(input: SkipInput): SkipNumbers {
  checkSteps(input.clientC)
  const effectSource = [input.setupH, input.effectC].join('\n')
  const BtlvEffect = checkedLayout(effectSource, 'BtlvEffect', ['muteSE'], 'muteSE')
  if (BtlvEffect.fields.muteSE?.bits !== 1) throw bw2Error('BtlvEffect.muteSE is no single bit')
  return {
    procs: procsOf(input.symbols),
    effect: effectSymbol(input.effectSymbols),
    layouts: {
      BtlMainModule: checkedLayout(input.mainH, 'BtlMainModule', ['clients'], 'clients'),
      BtlClient: checkedLayout(input.clientC, 'BtlClient', REC_PLAYER, 'mainProc'),
      BtlvEffect,
    },
  }
}

/** The bit in the `// bit n` comment on the one line that declares the bit-field `member`. */
function commentBit(source: string, member: string): number | undefined {
  const line = new RegExp(`^\\s*\\w+\\s+${member}\\s*:\\s*1\\s*;\\s*//\\s*bit\\s+(\\d+)\\b`, 'gm')
  const found = [...source.matchAll(line)]
  return found.length === 1 ? Number(found[0]?.[1]) : undefined
}

/** The relations the skip's numbers must hold, by name: the source's own comments give the place
 * of a member before muteSE, of the word after it and of its bit, and the reader takes none of
 * them. */
function relations({ procs, effect, layouts }: SkipNumbers, { effectC }: { effectC: string }) {
  const { executing, muteSE } = layouts.BtlvEffect.fields
  const heapId = commentOffset(effectC, 'heapId')
  return {
    "BtlvEffect.executing at its comment's offset":
      executing?.offset === commentOffset(effectC, 'executing'),
    "muteSE in the word before heapId's comment":
      heapId !== undefined && muteSE?.offset === heapId - WORD,
    "muteSE at its comment's bit": muteSE?.bit === commentBit(effectC, 'muteSE'),
    'sBtlvEffect in main RAM': inMainRam(effect.address, WORD),
    'both procedures in main RAM': [procs.normal, procs.skip].every(({ call }) => inMainRam(call)),
  }
}

/** The names of the relations the numbers break; the real spec holds the generated ones to none.
 * A name shows no number, as CI's log is public. */
export const skipRelations = (skip: SkipNumbers, sources: Pick<SkipInput, 'effectC'>): string[] =>
  Object.entries(relations(skip, sources))
    .filter(([, holds]) => !holds)
    .map(([name]) => name)
