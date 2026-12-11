import { describe, expect, it } from 'vitest'

import { handListOf, moveIdFaults, moveIdNames } from './gen5-bw2-move-ids'

// The invented module of a backend: a set and a record of move IDs, a function that compares with
// one, a const function that does, and declarations whose strings name no move or name a kind of
// the battle script's events, as 'block' and 'transform' do.
const MODULE = `
import { gen5 } from './names.ts'

/** The moves of one handler. */
const TRAPS: ReadonlySet<string> = new Set(['meanlook', 'spiderweb'])
export const LINES = { solarbeam: 'charge', 'skullbash': 'raise' }
let count = 0

export function caller(id: string): boolean {
  return id === 'sleeptalk'
}
const isRoost = (id: string) => id === 'roost'
function kinds(kind: string): boolean {
  return kind === 'block' || kind === 'transform' || kind === 'turn'
}
export const WORDS = ['trapped', 'Mean Look', \`perish\${String(count)}\`]
`

// Scene: a new list of move IDs joins the backend, and the guard finds it by its declaration.
describe('moveIdNames', () => {
  it('names each top-level declaration that holds a Gen 5 move ID, by literal or key', () => {
    expect(moveIdNames(MODULE)).toEqual(['TRAPS', 'LINES', 'caller', 'isRoost'])
  })

  it('finds none in a module without one', () => {
    expect(moveIdNames("const NONE = ['trapped', 'Mean Look']\n")).toEqual([])
  })
})

// Scene: the guard holds each found declaration to a hand list or a reason, and a reason whose
// declaration holds no move ID any more stands stale.
describe('moveIdFaults', () => {
  const found = ['src/gen5/backend/a.ts TRAPS', 'src/gen5/backend/b.ts caller']

  it('finds none where a hand list or a reason names each declaration', () => {
    const reasons = { 'src/gen5/backend/b.ts caller': 'a reason' }
    expect(moveIdFaults(found, ['TRAPS in a.ts'], reasons)).toEqual({ unnamed: [], stale: [] })
  })

  it('names a declaration that stands nowhere, and a reason for one not found', () => {
    const reasons = { 'src/gen5/backend/c.ts GONE': 'a reason' }
    expect(moveIdFaults(found, ['TRAPS in a.ts'], reasons)).toEqual({
      unnamed: ['src/gen5/backend/b.ts caller'],
      stale: ['src/gen5/backend/c.ts GONE'],
    })
  })

  it("gives a declaration's name as the hand lists write it", () => {
    expect(handListOf('src/gen5/backend/swap.ts SWAP_MOVES')).toBe('SWAP_MOVES in swap.ts')
  })
})
