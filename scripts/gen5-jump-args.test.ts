import { describe, expect, it } from 'vitest'

import { readJumpOptions } from './gen5-jump-args'

const read = (...args: string[]) => readJumpOptions(args, 1000)

// Scene: the run of the jumps takes the replay and the turns to jump to, in the order given.
describe('readJumpOptions', () => {
  it('reads the replay and the turns in their order, with two blocks played after each', () => {
    const options = read('--replay', 'gen5ou-2718717830', '--turns', '12,3,20,1')
    expect(options).toMatchObject({ turns: [12, 3, 20, 1], play: 2 })
    expect(options.team).toMatchObject({ from: 'replay', id: 'gen5ou-2718717830' })
    expect(options.label).toMatch(/gen5ou-2718717830.*-jump$/)
    expect(options.deadlineMs).toBe(1000 + 30 * 60_000)
  })

  it('takes the near player, the blocks to play and the minutes', () => {
    const args = ['--replay', 'x', '--turns', '2', '--near', 'p2', '--play', '3', '--minutes', '5']
    const options = read(...args)
    expect(options.team).toMatchObject({ near: 'p2' })
    expect(options).toMatchObject({ play: 3, deadlineMs: 1000 + 5 * 60_000 })
  })

  it('takes turn 0, the opening again, and the frames of the measurement', () => {
    const options = read('--replay', 'x', '--turns', '8,1,0', '--settle', '90')
    expect(options).toMatchObject({ turns: [8, 1, 0], settle: 90 })
  })

  it.each([
    [['--turns', '2'], 'give it --replay <id>'],
    [['--replay', 'x'], 'give it --turns'],
    [['--replay', 'x', '--turns', '2,-1'], '--turns takes a whole number from 0'],
    [['--replay', 'x', '--turns', '2,'], '--turns takes a whole number from 0, not ""'],
    [['--replay', 'x', '--turns', '2', '--play', 'a'], '--play takes a whole number from 1'],
  ])('refuses %j', (args, message) => {
    expect(() => read(...args)).toThrow(message)
  })
})
