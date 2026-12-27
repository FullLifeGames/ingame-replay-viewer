// The move slots of a Pokémon in the model of Black 2's menu (menu-testing.ts), as pokebw2's
// src/battle/btl_pokeparam.c keeps them: the move that the Pokémon owns, and the one in use.

/** A move with its PP, as the menu shows it; the number 0 stands for an empty slot. */
export interface MenuMove {
  readonly move: number
  readonly pp: number
  readonly maxPp: number
}

/** A BattleMoveWork: the move the Pokémon owns, the one in use, and whether PP go to both. */
export interface MoveSlot {
  truth: MenuMove
  surface: MenuMove
  linked: boolean
}

/** The most PP, and most of them, that TransformSet leaves a copied move. */
const COPIED_PP = 5

/** A slot as the game's Transform fills it from `from`, empty where the copied Pokémon has no
 * move there: the surface alone, unlinked. */
const copiedSlot = (own: MoveSlot | undefined, from: MoveSlot | undefined): MoveSlot => {
  const none = { move: 0, pp: 0, maxPp: 0 }
  const { move, maxPp } = from?.surface ?? none
  const most = Math.min(COPIED_PP, maxPp)
  return { truth: own?.truth ?? none, surface: { move, pp: most, maxPp: most }, linked: false }
}

/** The slots `own` after TransformSet from the slots `from`. */
export const copiedSlots = (own: readonly MoveSlot[], from: readonly MoveSlot[]): MoveSlot[] =>
  Array.from({ length: Math.max(own.length, from.length) }, (_, slot) =>
    copiedSlot(own[slot], from[slot]),
  )
