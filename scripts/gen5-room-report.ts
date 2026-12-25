// What the run with the real game in Showdown's battle room checks (#247), each as a line of its
// report: passed, missed with what it saw, or left without a verdict with the reason. A check that
// the run wanted and never came to is a miss too. Notes stand beside the checks and decide nothing.
// Pure but for the log it writes to.

/** Each check by its name, with the sentence the report says. */
export const ROOM_CHECKS = {
  menu: 'the game reaches its first menu in the frame, in the same tab, after one press',
  loads: 'the frame loads its page once per battle',
  tapMove: 'a move by taps stands in the server’s log as made',
  tapSwitch: 'a switch by taps stands in the server’s log as made',
  keyMove: 'a move by the keys stands in the server’s log as made',
  turns: 'each turn plays in the game until its next menu',
  parties: 'at each menu the parties in main RAM are those of the request',
  stressMenu: 'at a menu the frame outlasts two window sizes, another room and Showdown’s view',
  stressTurn: 'while a turn plays the frame outlasts the same',
  ownLine: 'the line above the game says that the player picked on Showdown',
  ownReplaced: 'a tap in the game replaces the pick made on Showdown',
  ownStands: 'a pick on Showdown stands, and no pick of the game goes out',
  sound: 'the game’s sound runs and is not silent',
  kept: 'the browser keeps the game file',
  second:
    'a second battle starts at the press and reaches its first menu, with no question for the file',
  end: 'the game says the end',
  close: '"Close the game" closes it, and Showdown’s view stands as before',
  errors: 'neither window throws an error',
  requests: 'no request leaves the servers of the run',
  store: 'nothing stays in the script manager’s store',
} as const

export type RoomCheck = keyof typeof ROOM_CHECKS

/** The checks a run of `turns` menus wants: a scene that the turns leave out asks for nothing. */
export function wantedChecks(turns: number): RoomCheck[] {
  const from: Partial<Record<RoomCheck, number>> = {
    tapSwitch: 2,
    ownLine: 2,
    ownReplaced: 2,
    keyMove: 3,
    ownStands: 4,
  }
  return (Object.keys(ROOM_CHECKS) as RoomCheck[]).filter((name) => turns >= (from[name] ?? 1))
}

type Result = 'passed' | 'missed' | 'open'

interface Entry {
  readonly result: Result
  readonly saw: string
}

const WORDS: Record<Result, string> = { passed: 'PASS', missed: 'MISS', open: 'OPEN' }

export class RoomReport {
  /** The misses the shared steps of the live runs add (`miss` in gen5-live-waits.ts). */
  readonly misses: string[] = []
  private readonly entries = new Map<RoomCheck, Entry>()
  private readonly notes: string[] = []
  private readonly say: (line: string) => void

  constructor(say: (line: string) => void) {
    this.say = say
  }

  /** A check's result. One miss stays, whatever the check sees later. */
  check(name: RoomCheck, ok: boolean, saw: string): void {
    this.enter(name, { result: ok ? 'passed' : 'missed', saw })
  }

  /** No verdict on a check, and why: this machine cannot show it. */
  open(name: RoomCheck, why: string): void {
    this.enter(name, { result: 'open', saw: why })
  }

  /** A figure or an observation that decides nothing. */
  note(text: string): void {
    this.notes.push(text)
    this.say(`NOTE ${text}`)
  }

  /** Says every wanted check, the notes and the misses; the exit code. */
  end(wanted: readonly RoomCheck[]): number {
    let failed = this.misses.length
    this.say('the report:')
    for (const name of wanted) {
      const { result, saw } = this.entries.get(name) ?? {
        result: 'missed',
        saw: 'the run did not come to it',
      }
      if (result === 'missed') failed += 1
      this.say(`${WORDS[result]} ${name}: ${ROOM_CHECKS[name]} (${saw})`)
    }
    for (const miss of this.misses) this.say(`MISS ${miss}`)
    for (const note of this.notes) this.say(`NOTE ${note}`)
    this.say(failed === 0 ? 'the run passed' : `the run failed: ${String(failed)} missed`)
    return failed === 0 ? 0 : 1
  }

  private enter(name: RoomCheck, entry: Entry): void {
    this.say(`${WORDS[entry.result]} ${name}: ${entry.saw}`)
    if (this.entries.get(name)?.result !== 'missed') this.entries.set(name, entry)
  }
}
