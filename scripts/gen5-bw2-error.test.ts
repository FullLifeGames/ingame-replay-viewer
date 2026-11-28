import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { bw2Error, WITHHELD } from './gen5-bw2-error'

/** A caller of its own, so the stack can name it. */
function readInventedReader(message: string): Error {
  return bw2Error(message)
}

// Scene: CI's log is public, and a reader of pokebw2 that met a line it cannot read would print it
// with its address. The error says what failed by name and withholds the rest.
describe('bw2Error', () => {
  it.each([
    'no struct BtlSetup in the source',
    'the symbol sBtlvEffect is no bss symbol of ov168',
    'res/text/system/0016.txt is not in POKEBW2_FILES',
    'config/b2_us/arm9/symbols.txt: a symbol line cannot be read',
    "the setup's playerClientId is not the client BTL_SETUP_Single creates as the player's",
    'BtlvGauge.loaded is no bit-field',
    'pokebw2 stands at 0123456789abcdef0123456789abcdef01234567, not the pinned fedcba9876543210fedcba9876543210fedcba98',
  ])('passes a message of names and paths: %s', (message) => {
    expect(bw2Error(message).message).toBe(message)
  })

  it.each([
    ['a double quote', 'cannot read the enum entry "INVENTED = A << B"'],
    ['a backtick', 'cannot read the statement `invented();`'],
    ['a hex', 'invented at 0x2a lies before an earlier member'],
    ['a hex glued to a colon', 'cannot read the line invented kind:function addr:0x2a'],
    ['a hex with no prefix', 'the head stands at 2a0b, not its pin'],
    ['a decimal', 'the setup skips positions 1, 3'],
    ['a decimal that ends the sentence', 'invented ends past the size 12.'],
    ['a decimal with a point', 'the invented scale is 1.5 here'],
    ['a negative', 'the invented offset is -4'],
    ['a number after a hash', 'the invented define is #7'],
  ])('withholds %s', (_kind, message) => {
    expect(bw2Error(message).message).toBe(WITHHELD)
  })

  it('names its caller first in the stack of a withheld error', () => {
    const error = readInventedReader('invented at 0x2a')
    expect(error.stack?.split('\n')[1]).toContain('readInventedReader')
    expect(error.stack).not.toContain('0x2a')
  })
})

/** The generator's modules: gen5-bw2.ts and its readers, without specs and fixtures. */
function generatorModules(): string[] {
  return readdirSync(import.meta.dirname)
    .filter((file) => /^gen5-bw2(?:-[\w-]+)?\.ts$/.test(file))
    .filter((file) => !/\.(?:test|fixtures)\.ts$/.test(file))
}

const BUILT_ERROR = /(?<![\w$.])(?:Range|Type|Syntax|Reference|Eval|URI|Aggregate)?Error\s*\(/

// Scene: a new reader that writes `new Error(...)` by hand would print what bw2Error withholds.
describe('the generator modules', () => {
  it('are found by the scan, the generator with them', () => {
    expect(generatorModules()).toContain('gen5-bw2.ts')
    expect(generatorModules()).toContain('gen5-bw2-c.ts')
  })

  it('build no Error but through gen5-bw2-error.ts', () => {
    const building = generatorModules()
      .filter((file) => file !== 'gen5-bw2-error.ts')
      .flatMap((file) =>
        readFileSync(join(import.meta.dirname, file), 'utf8')
          .split('\n')
          .flatMap((line, index) =>
            BUILT_ERROR.test(line) ? [`${file}:${String(index + 1)}`] : [],
          ),
      )
    expect(building).toEqual([])
  })
})
