// Why Black 2 does not play a live battle at all (#177), what the backend finds before the first
// block, and why it stops following one it plays where a player can meet it: by kind, so that the
// page words both in one place (src/web/gen5/live-words.ts). The error's message stays a plain
// statement for the logs and the specs.

/** A battle Black 2 does not follow live, with what the page needs to say why. */
export type Refusal =
  | { kind: 'level'; name: string; level: number }
  | { kind: 'illusion'; name: string }
  | { kind: 'preview' }
  | { kind: 'gen'; gen: number }
  | { kind: 'double' }
  | { kind: 'turn'; turn: number }
  | { kind: 'move'; id: string }
  | SpreadRefusal

/** A member whose stats no IVs, EVs and nature give: one `stat` that none reaches alone, else the
 * stats together within the EVs a Pokémon holds, with the Hidden Power the request shows. */
export interface SpreadRefusal {
  kind: 'spread'
  who: string
  stat?: { name: string; value: number; level: number }
  hiddenPower?: string
}

/** The backend's refusal of a live battle before its first block. */
export class LiveRefusalError extends Error {
  readonly refusal: Refusal

  constructor(message: string, refusal: Refusal) {
    super(message)
    this.name = 'LiveRefusalError'
    this.refusal = refusal
  }
}

/** Why Black 2 stops following a battle it plays, where the game and Showdown disagree on the
 * player's side: a move the game's front picked that Showdown's front does not know (as after a
 * Transform the game did not play), and a slot of the party that holds another Pokémon. */
export type PlayStop =
  { kind: 'move'; move: string } | { kind: 'slot'; slot: number; game: string; showdown: string }

/** The backend's stop of a live battle that the game plays. */
export class LiveStopError extends Error {
  readonly stop: PlayStop

  constructor(message: string, stop: PlayStop) {
    super(message)
    this.name = 'LiveStopError'
    this.stop = stop
  }
}

/** The error `run` throws, or undefined when it throws none. */
function thrownBy(run: () => unknown): unknown {
  try {
    run()
  } catch (error) {
    return error
  }
  return undefined
}

/** The refusal `run` throws, or undefined when it throws none or another error. For the specs. */
export function refusalOf(run: () => unknown): Refusal | undefined {
  const error = thrownBy(run)
  return error instanceof LiveRefusalError ? error.refusal : undefined
}

/** The stop `run` throws, or undefined when it throws none or another error. For the specs. */
export function playStopOf(run: () => unknown): PlayStop | undefined {
  const error = thrownBy(run)
  return error instanceof LiveStopError ? error.stop : undefined
}
