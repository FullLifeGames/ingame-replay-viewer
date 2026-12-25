import { describe, expect, it } from 'vitest'

import { GAME_CODE_OFFSET, HEADER_SIZE } from '../../gen5/nds-header'
import { isBlack2 } from './dump-header'

/** A made-up file with a game code where the header holds it, and nothing else of a game. */
function made(code: string, size = HEADER_SIZE): File {
  const bytes = new Uint8Array(size)
  bytes.set(new TextEncoder().encode(code), GAME_CODE_OFFSET)
  return new File([bytes], 'made-up.bin')
}

describe('the check of a kept file', () => {
  it('passes the header that a picked file passes, and no other', async () => {
    expect(await isBlack2(made('IREO'))).toBe(true)
    expect(await isBlack2(made('IRBO'))).toBe(false)
    expect(await isBlack2(made('IREO', 100))).toBe(false)
  })
})
