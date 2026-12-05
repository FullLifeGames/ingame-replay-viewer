// The dump pick of both Gen 3 pages: the work on the newest file the visitor picked, which Start
// waits for, and whether it is done (#129). A pick that a newer one replaced counts for nothing
// when it settles, even when it fails after the game began (#165): its refusal writes no line over
// the newer pick's or the running game's. Once a game ran, Restart keeps the last pick that
// passed: a refused newer pick takes Start's game away, not the one that ran (#165). Before any
// run, Restart waits for the newest pick, as Start does.
import { newest } from './replay-choice'

export function dumpPicks<T>(work: (dump: Blob) => Promise<T>) {
  const picks = newest<T>(false)
  let ready = false
  let passed: T | undefined
  return {
    /** The pick's result, or `undefined` once a newer pick replaced it; the newest one's refusal. */
    pick: async (dump: Blob): Promise<T | undefined> => {
      ready = false
      const done = await picks.pick(work(dump))
      if (done === undefined) return undefined
      ready = true
      passed = done
      return done
    },
    /** The newest pick's work, for Start, which rejects with its refusal; none before a pick. */
    get: () => picks.get(),
    /** True once the newest pick is done. */
    ready: () => ready,
    /**
     * For Restart: the newest pick's work, and once a game `ran`, the last pick that passed when
     * the newest one is refused.
     */
    forRestart: (ran: boolean) =>
      ran
        ? picks.get()?.catch((error: unknown) => {
            if (passed === undefined) throw error
            return passed
          })
        : picks.get(),
  }
}
