// The effects that send a target to `BattleScript_ItDoesntAffectScrTarget` by the move's own
// condition hold against the pinned tree (#228): every move of the tree with such an effect is in
// `OWN_CONDITION` of `translate/unhit.ts`, and no other. A one-hit KO takes it by level, which the
// log marks `[ohko]`. The files are read in place; the block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { toID } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { OWN_CONDITION } from '../src/gen3/translate/unhit.ts'
import { movesWithEffect } from './gen3-move-effects.ts'
import { readerTree } from './rom-paths.ts'

const FILES = ['battle_move_resolution.c', 'battle_stat_change.c'].map((file) =>
  join(readerTree(), 'src', file),
)
const MOVES_FILE = join(readerTree(), 'src', 'data', 'moves_info.h')

const CASE = /^\s*case (EFFECT_\w+):$/
const SENDS = 'BattleScript_ItDoesntAffectScrTarget'

/** The effects of the `case EFFECT_*` arms that hold `SENDS`. */
function effectsSending(source: string): string[] {
  let effect: string | undefined
  return source.split('\n').flatMap((line) => {
    // A function's end and `default:` close the arm in hand.
    effect = /^(?:}|\s*default:)/.test(line) ? undefined : (CASE.exec(line)?.[1] ?? effect)
    return line.includes(SENDS) && effect !== undefined ? [effect] : []
  })
}

describe('the effects read from a source', () => {
  it('names the effect of each arm that sends a target down the script', () => {
    const source = ['case EFFECT_A:', `  Call(${SENDS});`, 'case EFFECT_B:', 'break;'].join('\n')
    expect(effectsSending(source)).toEqual(['EFFECT_A'])
  })
})

describe.skipIf(!existsSync(MOVES_FILE))("a move's own condition (pinned tree)", () => {
  it('lists every move whose effect sends a target there', () => {
    const effects = new Set(FILES.flatMap((file) => effectsSending(readFileSync(file, 'utf8'))))
    const moves = movesWithEffect(readFileSync(MOVES_FILE, 'utf8'), effects)
    expect(new Set(moves.map(toID))).toEqual(OWN_CONDITION)
  })
})
