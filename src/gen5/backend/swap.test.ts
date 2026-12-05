import { describe, expect, it } from 'vitest'

import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, effectScript, effectWrites, FAR, NEAR, writtenAt } from './effect-testing.ts'
import { lineId } from './lines.ts'
import { gen5Item } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { revealedSets } from './revealed.ts'
import { SWAP_SEQUENCES } from './swap.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40, against Tyranitar, mon ID 10. Line
// 0 is the first line after `|turn|1`. The scenes take their lines from census replays, with the
// two leads in place of the replays' own Pokémon.
const DUGTRIO = NEAR.firstMonId
const TYRANITAR = FAR.firstMonId
const NONE = NUMBERS.pkm.items.ITEM_NONE ?? Number.NaN
const SCARF = gen5Item('Choice Scarf')
const LEFTOVERS = gen5Item('Leftovers')

const set = (line: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => ({
  command: 'SC_MSG_SET',
  message: lineId(NUMBERS.text, GEN5_EFFECT_LINES[line]),
  args,
})
const writes = (...lines: string[]) => effectWrites(SWAP_SEQUENCES, ...lines)

/** Dugtrio's Trick at Tyranitar, then the swap's two lines. */
const trick = (...swapLines: string[]) => [
  '|move|p1a: Dugtrio|Trick|p2a: Tyranitar',
  '|-activate|p1a: Dugtrio|move: Trick|[of] p2a: Tyranitar',
  ...swapLines,
]

// Scene: Rotom Tricks its Choice Scarf onto the foe's Leftovers (gen5ou-2720451296, lines 248 to
// 251). HandlerTrick sets up the switch with the user, then what the target obtained (its second
// string) and what the user obtained (its third); BattleHandler_SwapItem puts the three lines,
// then ServerControl_ChangeHeldItem for the user and then for the target.
describe('Trick swaps two items', () => {
  const all = writes(
    ...trick(
      '|-item|p2a: Tyranitar|Choice Scarf|[from] move: Trick',
      '|-item|p1a: Dugtrio|Leftovers|[from] move: Trick',
    ),
  )

  it('shows the switch with the user at the activation', () => {
    expect(writtenAt(all, 1)).toEqual([set('trickSwitched', DUGTRIO)])
  })

  it('shows what the target obtained with the target and the user’s item', () => {
    expect(writtenAt(all, 2)).toEqual([set('itemObtained', TYRANITAR, SCARF)])
  })

  it('shows what the user obtained, then sets the user’s item and the target’s', () => {
    expect(writtenAt(all, 3)).toEqual([
      set('itemObtained', DUGTRIO, LEFTOVERS),
      cmd('SC_OP_SET_ITEM', DUGTRIO, LEFTOVERS),
      cmd('SC_OP_SET_ITEM', TYRANITAR, SCARF),
    ])
  })

  // Switcheroo's handler is Trick's (EventAddTrick).
  it('plays Switcheroo the same way', () => {
    const switcheroo = writes(
      '|move|p1a: Dugtrio|Switcheroo|p2a: Tyranitar',
      '|-activate|p1a: Dugtrio|move: Switcheroo|[of] p2a: Tyranitar',
      '|-item|p2a: Tyranitar|Choice Scarf|[from] move: Switcheroo',
      '|-item|p1a: Dugtrio|Leftovers|[from] move: Switcheroo',
    )
    expect([1, 2, 3].map((at) => writtenAt(switcheroo, at))).toEqual(
      [1, 2, 3].map((at) => writtenAt(all, at)),
    )
  })
})

// Scene: Latios Tricks its Choice Scarf onto a Garchomp that holds nothing
// (smogtours-gen5ou-996008, line 136). HandlerTrick sets up no third string, as the target has no
// item, so the user's obtained line is left out; the user's item goes to none.
describe('Trick onto a Pokémon with no item', () => {
  const all = writes(
    ...trick(
      '|-item|p2a: Tyranitar|Choice Scarf|[from] move: Trick',
      '|-enditem|p1a: Dugtrio|Choice Scarf|[silent]|[from] move: Trick',
    ),
  )

  it('leaves out the user’s obtained line and sets both items at the swap’s last line', () => {
    expect(writtenAt(all, 2)).toEqual([set('itemObtained', TYRANITAR, SCARF)])
    expect(writtenAt(all, 3)).toEqual([
      cmd('SC_OP_SET_ITEM', DUGTRIO, NONE),
      cmd('SC_OP_SET_ITEM', TYRANITAR, SCARF),
    ])
  })

  it('keeps both holders’ party items as before the swap', () => {
    const script = effectScript(
      ...trick(
        '|-item|p2a: Tyranitar|Choice Scarf|[from] move: Trick',
        '|-enditem|p1a: Dugtrio|Choice Scarf|[silent]|[from] move: Trick',
      ),
    )
    const { sets } = revealedSets(script)
    expect(sets.near[0]?.item).toBe('Choice Scarf')
    expect(sets.far[0]?.item).toBeUndefined()
  })
})

// Scene: a user with no item Tricks the target's Leftovers away; the simulator ends the target's
// item first. HandlerTrick sets up no second string, as the user has no item.
describe('Trick from a Pokémon with no item', () => {
  it('writes nothing at the target’s silent end, then the user’s line and both items', () => {
    const all = writes(
      ...trick(
        '|-enditem|p2a: Tyranitar|Leftovers|[silent]|[from] move: Trick',
        '|-item|p1a: Dugtrio|Leftovers|[from] move: Trick',
      ),
    )
    expect(writtenAt(all, 2)).toEqual([])
    expect(writtenAt(all, 3)).toEqual([
      set('itemObtained', DUGTRIO, LEFTOVERS),
      cmd('SC_OP_SET_ITEM', DUGTRIO, LEFTOVERS),
      cmd('SC_OP_SET_ITEM', TYRANITAR, NONE),
    ])
  })
})

// Scene: lines that are no swap of Trick's write nothing here.
describe('the lines it leaves', () => {
  it('writes nothing for Bestow, an Air Balloon, a lone obtained line or a bare silent end', () => {
    const all = writes(
      '|-item|p1a: Dugtrio|Air Balloon',
      '|-item|p1a: Dugtrio|Leftovers|[from] move: Bestow|[of] p2a: Tyranitar',
      '|-item|p2a: Tyranitar|Choice Scarf|[from] move: Trick',
      '|-enditem|p2a: Tyranitar|Leftovers|[silent]',
      '|-activate|p1a: Dugtrio|move: Protect',
    )
    expect([0, 1, 2, 3, 4].map((at) => writtenAt(all, at))).toEqual(Array(5).fill(undefined))
  })

  // A swap whose other line is missing, or whose item Gen 5 lacks, cannot set both items.
  it('writes no items for a swap it cannot finish', () => {
    const lone = writes(...trick('|-item|p2a: Tyranitar|Choice Scarf|[from] move: Trick'))
    const unknown = writes(
      ...trick(
        '|-item|p2a: Tyranitar|Assault Vest|[from] move: Trick',
        '|-item|p1a: Dugtrio|Leftovers|[from] move: Trick',
      ),
    )
    expect([writtenAt(lone, 2), writtenAt(unknown, 2), writtenAt(unknown, 3)]).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })
})

// Scene: Skarmory's Thief takes a Choice Band (smogtours-gen3ou-994086). HandlerThief's swap has one
// line, with the thief, its target and the item; the thief's item is set first. A Gen 2 log has the
// thief's line alone (gen2ou-2718267553).
describe('Thief takes an item', () => {
  const BAND = gen5Item('Choice Band')
  const HIT = ['|move|p1a: Dugtrio|Thief|p2a: Tyranitar', '|-damage|p2a: Tyranitar|95/100']
  const LOST = '|-enditem|p2a: Tyranitar|Choice Band|[silent]|[from] move: Thief|[of] p1a: Dugtrio'
  const GOT = '|-item|p1a: Dugtrio|Choice Band|[from] move: Thief|[of] p2a: Tyranitar'
  const line = set('stolen', DUGTRIO, TYRANITAR, BAND)
  const items = [cmd('SC_OP_SET_ITEM', DUGTRIO, BAND), cmd('SC_OP_SET_ITEM', TYRANITAR, NONE)]

  it('says so at the item lost, then sets both items', () => {
    const all = writes(...HIT, LOST, GOT)
    expect([2, 3].map((at) => writtenAt(all, at))).toEqual([[line], items])
  })

  it("says so and sets both items at a Gen 2 log's one line", () => {
    expect(writtenAt(writes(...HIT, GOT), 2)).toEqual([line, ...items])
  })

  it('has no sequence for an item Gen 5 lacks', () => {
    const lines = [LOST, GOT].map((one) => one.replace('Choice Band', 'Miracle Berry'))
    const all = writes(...HIT, ...lines)
    expect([2, 3].map((at) => writtenAt(all, at))).toEqual([undefined, undefined])
  })
})
