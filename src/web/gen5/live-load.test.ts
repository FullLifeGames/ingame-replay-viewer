import { describe, expect, it } from 'vitest'

import { ROUTINE } from '../../gen5/direct-entry.fixtures'
import { type LiveDeps, livePlayer } from './live-hook'
import { liveNumbers, memoryStore } from './live-testing'
import { LIVE_LOADING, LIVE_WAITING, loadFailedLine } from './live-words'
import { sceneryOption } from './scenery-option'

const REFUSED = 'This file is no Black 2 dump.'
const PROBLEM = 'the server lacks the numbers'

type Built = Awaited<ReturnType<LiveDeps['buildFiles']>>

/** A page whose build files arrive when the spec says, with the lines it said. */
function setup() {
  const said: string[] = []
  let arrive: (built: Built) => void = () => undefined
  const built = new Promise<Built>((done) => {
    arrive = done
  })
  const live = livePlayer({
    hook: {
      queueRun: () => undefined,
      runReport: () => ({ status: 'idle', frame: 0, step: 0, marks: [], watch: [], jumps: 0 }),
      onRunEnd: () => undefined,
      onUntil: () => undefined,
      onMark: () => undefined,
    },
    cover: { draw: () => Promise.resolve(), blank: () => undefined, lift: () => undefined },
    picture: () => Promise.resolve(new Uint8Array()),
    read: () => 0,
    mainRam: () => new Uint8Array(),
    say: (text) => {
      said.push(text)
    },
    buildFiles: () => built,
    halt: () => undefined,
    above: () => undefined,
    notShown: () => undefined,
    disc: () => 'shown',
    scenery: sceneryOption(memoryStore()),
  })
  const loading = live.load()
  const files = async (result: Built = { numbers: liveNumbers({}), routine: ROUTINE }) => {
    arrive(result)
    await loading
  }
  const pick = () => {
    live.picked(() => undefined)
  }
  return { live, said, files, pick, line: () => said.at(-1) }
}

describe('livePlayer before the build files arrive', () => {
  // Scene: the player picks a wrong file while the page still loads.
  it('keeps the refusal of a wrong file when the build files arrive', async () => {
    const { live, files, line } = setup()
    live.refused(REFUSED)
    expect(line()).toBe(REFUSED)
    await files()
    expect(line()).toBe(REFUSED)
  })

  // Scene: the player sees the refusal and picks the dump.
  it('drops the refusal for a right file picked afterwards', async () => {
    const { live, files, pick, line } = setup()
    live.refused(REFUSED)
    await files()
    pick()
    expect(line()).toBe(LIVE_WAITING)
  })

  it('says the loading line for a right file picked while the files load', async () => {
    const { live, files, pick, line } = setup()
    live.refused(REFUSED)
    pick()
    expect(line()).toBe(LIVE_LOADING)
    await files()
    expect(line()).toBe(LIVE_WAITING)
  })

  it('says the stop over a refusal when the files fail', async () => {
    const { live, files, line } = setup()
    live.refused(REFUSED)
    await files({ problem: PROBLEM })
    expect(line()).toBe(loadFailedLine(PROBLEM))
  })

  // Scene: the page stopped, and the player still picks files.
  it('leaves the stop its line for a file picked after it', async () => {
    const { live, files, pick, line } = setup()
    await files({ problem: PROBLEM })
    live.refused(REFUSED)
    pick()
    expect(line()).toBe(loadFailedLine(PROBLEM))
  })
})
