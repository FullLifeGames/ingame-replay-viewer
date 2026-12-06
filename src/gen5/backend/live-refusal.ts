// Why Black 2 does not play a live battle at all (#177): what the backend finds before the first
// block, by kind, so that the page words it in one place (src/web/gen5/live-words.ts). The error's
// message stays a plain statement for the logs and the specs.

/** A battle Black 2 does not follow live, with what the page needs to say why. */
export type Refusal =
  | { kind: 'level'; name: string; level: number }
  | { kind: 'illusion'; name: string }
  | { kind: 'preview' }
  | { kind: 'gen'; gen: number }
  | { kind: 'double' }
  | { kind: 'turn'; turn: number }

/** The backend's refusal of a live battle before its first block. */
export class LiveRefusalError extends Error {
  readonly refusal: Refusal

  constructor(message: string, refusal: Refusal) {
    super(message)
    this.name = 'LiveRefusalError'
    this.refusal = refusal
  }
}

/** The refusal `run` throws, or undefined when it throws none or another error. For the specs. */
export function refusalOf(run: () => unknown): Refusal | undefined {
  try {
    run()
  } catch (error) {
    if (error instanceof LiveRefusalError) return error.refusal
  }
  return undefined
}
