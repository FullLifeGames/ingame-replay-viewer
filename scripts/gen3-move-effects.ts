// The moves of the pinned expansion by their effect, read from `src/data/moves_info.h` for the
// specs that hold a list of moves to it. Nothing here reads a ROM.

const NAME = /\.name = COMPOUND_STRING\("([^"]+)"\)/
const EFFECT = /\.effect = (EFFECT_\w+)/

/** The names of the moves in `source` whose effect is one of `effects`. */
export function movesWithEffect(source: string, effects: ReadonlySet<string>): string[] {
  return source.split(/^\s*\[MOVE_\w+\] =$/m).flatMap((entry) => {
    const name = NAME.exec(entry)?.[1]
    const effect = EFFECT.exec(entry)?.[1]
    return name !== undefined && effect !== undefined && effects.has(effect) ? [name] : []
  })
}
