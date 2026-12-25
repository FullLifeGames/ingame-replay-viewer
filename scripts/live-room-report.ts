// The report of a run with a real game in Showdown's battle room (#247, #248): each check as a
// line, passed, missed with what it saw, or left without a verdict with the reason. A check that the
// run wanted and never came to is a miss too, and so is a check that missed though the run did not
// want it. Notes stand beside the checks and decide nothing. Each game's run brings its checks. Pure
// but for the log it writes to.

type Result = 'passed' | 'missed' | 'open'

interface Entry {
  readonly result: Result
  readonly saw: string
}

const WORDS: Record<Result, string> = { passed: 'PASS', missed: 'MISS', open: 'OPEN' }

export class ReportOf<Check extends string> {
  /** The misses the shared steps of the live runs add (`miss` in gen5-live-waits.ts). */
  readonly misses: string[] = []
  private readonly entries = new Map<Check, Entry>()
  private readonly notes: string[] = []
  private readonly checks: Record<Check, string>
  private readonly say: (line: string) => void

  constructor(checks: Record<Check, string>, say: (line: string) => void) {
    this.checks = checks
    this.say = say
  }

  /** A check's result. One miss stays, whatever the check sees later. */
  check(name: Check, ok: boolean, saw: string): void {
    this.enter(name, { result: ok ? 'passed' : 'missed', saw })
  }

  /** No verdict on a check, and why: this machine cannot show it. */
  open(name: Check, why: string): void {
    this.enter(name, { result: 'open', saw: why })
  }

  /** A figure or an observation that decides nothing. */
  note(text: string): void {
    this.notes.push(text)
    this.say(`NOTE ${text}`)
  }

  /** Says every wanted check, each other one that missed, the notes and the misses; the exit code. */
  end(wanted: readonly Check[]): number {
    let failed = this.misses.length
    const missed = [...this.entries].flatMap(([name, { result }]) =>
      result === 'missed' ? [name] : [],
    )
    this.say('the report:')
    for (const name of new Set([...wanted, ...missed])) {
      const { result, saw } = this.entries.get(name) ?? {
        result: 'missed',
        saw: 'the run did not come to it',
      }
      if (result === 'missed') failed += 1
      this.say(`${WORDS[result]} ${name}: ${this.checks[name]} (${saw})`)
    }
    for (const miss of this.misses) this.say(`MISS ${miss}`)
    for (const note of this.notes) this.say(`NOTE ${note}`)
    this.say(failed === 0 ? 'the run passed' : `the run failed: ${String(failed)} missed`)
    return failed === 0 ? 0 : 1
  }

  private enter(name: Check, entry: Entry): void {
    this.say(`${WORDS[entry.result]} ${name}: ${entry.saw}`)
    if (this.entries.get(name)?.result !== 'missed') this.entries.set(name, entry)
  }
}
