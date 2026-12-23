import { describe, expect, it } from 'vitest'

import { JUMP_RULES, jumpRule } from './jump-commands.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// Scene: a later step teaches the backend a new server command. The jump to a turn must say what it
// does with it, or a jump would lose a state in silence (#223).
describe('the rules of the jump to a turn', () => {
  it('name every server command of the backend, and no other', () => {
    expect([...JUMP_RULES.keys()].toSorted()).toEqual(
      Object.keys(NUMBERS.serverCommands).toSorted(),
    )
  })

  it('throw by name on a command without a rule', () => {
    expect(() => jumpRule('SC_ROTATION')).toThrow('the jump to a turn has no rule for SC_ROTATION')
  })

  it('keep every command that writes the client’s data alone', () => {
    const silent = [...JUMP_RULES].filter(([name]) => name.startsWith('SC_OP_'))
    expect(silent.filter(([, rule]) => rule !== 'keep')).toEqual([])
  })
})
