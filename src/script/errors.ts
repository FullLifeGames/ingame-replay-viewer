import { lineNumber } from './lines'

/**
 * A battle log the battle script cannot follow: a game type other than singles and doubles, a
 * Pokémon the log never brought in, an HP string that does not parse. The message starts with the
 * line's number, counted from 1 (lineNumber).
 */
export class ScriptError extends Error {
  override name = 'ScriptError'
  /** 0-based index of the battle log line that failed. */
  readonly line: number

  constructor(line: number, reason: string, options?: ErrorOptions) {
    super(`line ${String(lineNumber(line))}: ${reason}`, options)
    this.line = line
  }
}

/**
 * A battle log whose game type is neither singles nor doubles; carries the game type from its
 * `|gametype|` line.
 */
export class GameTypeRefusal extends ScriptError {
  override name = 'GameTypeRefusal'
  readonly gameType: string

  constructor(line: number, gameType: string) {
    super(line, `the game type "${gameType}" is not singles or doubles`)
    this.gameType = gameType
  }
}

/**
 * A team with two Pokémon alike in Team Preview that the log names the same way, by name and
 * details, so the battle script cannot tell which of the two a line means.
 */
export class AlikeRefusal extends ScriptError {
  override name = 'AlikeRefusal'

  constructor(line: number, options?: ErrorOptions) {
    super(
      line,
      'two Pokémon of one team show the same name and details, so the viewer cannot tell them apart',
      options,
    )
  }
}
