// The GBA's keys as the module reads them (include/gba/io_reg.h; scripts/wasm-run.test.ts holds
// these numbers against the pinned tree). The module maps the GBA's addresses one to one into its
// memory (irv_wasm_layout.c) and sets KEYINPUT to KEYS_MASK once; the game's ReadKeys reads it
// each frame. A held key's bit is low. The page's worker (game.ts) and the Node harness
// (scripts/wasm-run.ts) write it here alone. DOM-free.

/** REG_KEYINPUT's address. */
export const KEYINPUT = 0x04000130

/** Every key bit; KEYINPUT reads this with no key held. */
export const KEYS_MASK = 0x03ff

/** Each key's bit. */
export const KEY = {
  A: 0x0001,
  B: 0x0002,
  SELECT: 0x0004,
  START: 0x0008,
  RIGHT: 0x0010,
  LEFT: 0x0020,
  UP: 0x0040,
  DOWN: 0x0080,
  R: 0x0100,
  L: 0x0200,
} as const

/** Writes KEYINPUT for the keys whose bits `held` sets, before the frame that reads them. */
export function writeKeyInput(words: Uint16Array, held: number): void {
  words[KEYINPUT >> 1] = KEYS_MASK & ~held
}
