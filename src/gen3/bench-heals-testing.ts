// What Showdown heals on the bench with no line in the log (#261), so that the game holds the
// Pokémon's old values until it comes in again. The judges of live play excuse this and nothing
// else: the specs' random battles (live-random-testing.ts) and the module's run
// (scripts/wasm-live-parties.ts). Regenerator adds a third of the maximum HP at most, so a benched
// member of it that the game holds lower by less, for another cause, still passes: no line tells the
// two apart.

/** A Pokémon's values, as the game holds them or as Showdown's request gives them. */
export interface Health {
  readonly hp: number
  readonly maxHp: number
  /** The status's ID, `none` for none. */
  readonly status: string
}

/** Whether a heal on the bench by `ability` explains how `game` differs from `showdown`. `scaled`
 * says that the HP stand on the foe's scale of 100, where a third rounds up. */
export function benchHealed(
  ability: string,
  game: Health,
  showdown: Health,
  scaled: boolean,
): boolean {
  if (game.maxHp !== showdown.maxHp) return false
  if (ability === 'regenerator') {
    const third = showdown.maxHp / 3
    const missing = showdown.hp - game.hp
    const most = scaled ? Math.ceil(third) : Math.floor(third)
    return game.status === showdown.status && missing > 0 && missing <= most
  }
  if (ability !== 'naturalcure') return false
  return game.hp === showdown.hp && game.status !== 'none' && showdown.status === 'none'
}
