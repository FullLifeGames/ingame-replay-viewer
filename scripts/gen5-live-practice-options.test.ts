import { describe, expect, it } from 'vitest'

import { backgroundOf } from '../src/gen5/background'
import { practiceOptions, roomOf } from './gen5-live-practice-options'

// Scene: the builder asks the practice run for a battle room by its number, so the run lands on a
// known background.
describe('roomOf', () => {
  it('takes a room by its number, with the background its format and ID give', () => {
    expect(roomOf('12', 'gen5ou')).toEqual({
      n: 12,
      id: 'battle-gen5ou-12',
      background: backgroundOf({ format: '[Gen 5] OU' }, 'battle-gen5ou-12'),
    })
    expect(roomOf('12', 'gen5doublesou').background).toBe(
      backgroundOf({ format: '[Gen 5] Doubles OU' }, 'battle-gen5doublesou-12'),
    )
  })

  it('follows the format it gets', () => {
    expect(roomOf('3', 'gen9ou').id).toBe('battle-gen9ou-3')
  })

  it('refuses a room that is no whole number from 1, by name', () => {
    for (const value of ['x', 'film', '0', '-2', '1.5', ''])
      expect(() => roomOf(value, 'gen5ou')).toThrow(/gen5-live-practice: --room takes a whole/)
  })
})

// Scene: the builder starts the run from the command line; the options keep their defaults, and
// `--room` and `--hide-disc` come through.
describe('practiceOptions', () => {
  it('keeps the defaults with no option', () => {
    const options = practiceOptions([])
    expect(options).toMatchObject({
      ...{ seed: 7, minutes: 120, client: 'stand-in', hideDisc: false },
      format: 'gen5ou',
    })
    expect(options.room).toBeUndefined()
    expect(options.frames).toMatch(/live-practice$/)
  })

  it('reads the room, the disc box and the others', () => {
    const args = ['--client', 'old', '--room', '7', '--hide-disc', '--seed', '8']
    const options = practiceOptions([...args, '--minutes', '90', '--frames', '/f'])
    expect(options).toEqual({
      frames: '/f',
      seed: 8,
      minutes: 90,
      client: 'old',
      format: 'gen5ou',
      room: roomOf('7', 'gen5ou'),
      hideDisc: true,
    })
  })

  // Scene: the builder starts the practice run in Black 2's double (#199).
  it('plays the double with --format, and its room in that format', () => {
    expect(practiceOptions(['--format', 'gen5doublesou']).format).toBe('gen5doublesou')
    const options = practiceOptions(['--format', 'gen5doublesou', '--room', '4'])
    expect(options.room?.id).toBe('battle-gen5doublesou-4')
  })

  it('refuses a format Black 2 does not play', () => {
    for (const format of ['gen9ou', 'gen5ubers', ''])
      expect(() => practiceOptions(['--format', format])).toThrow(/--format takes gen5ou or gen5d/)
  })

  it('refuses a client or a room it does not know', () => {
    expect(() => practiceOptions(['--client', 'other'])).toThrow(/--client takes/)
    expect(() => practiceOptions(['--room', 'none'])).toThrow(/--room takes/)
  })
})
