import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  parseSchedstat,
  parseStat,
  readThreads,
  startAccount,
  type Thread,
  workerAccount,
} from './web-sched.ts'

// Kernel texts with invented numbers: a process's stat line and a thread's schedstat line.
const STAT = '4242 (chrome-headless) S 4100 4242 4100 0 -1 4194560 812 0 0 0 31 7 0 0 20 0 9 0'
const ODD_STAT = '77 (a) b (c)) R 12 77 12 0 -1 0 0 0 0 0 0 0 0 0 20 0 1 0'
const SCHEDSTAT = '2004113217 9081734 4127\n'

describe('parseStat (#166)', () => {
  it('reads the name and the parent of a process', () => {
    expect(parseStat(STAT)).toEqual({ name: 'chrome-headless', parent: 4100 })
  })

  it('reads a name that holds spaces and parentheses up to the last one', () => {
    expect(parseStat(ODD_STAT)).toEqual({ name: 'a) b (c)', parent: 12 })
  })

  it('refuses a text that is no stat line', () => {
    expect(parseStat('')).toBeUndefined()
    expect(parseStat('4242 chrome S 4100')).toBeUndefined()
  })
})

describe('parseSchedstat (#166)', () => {
  it('reads the time on a core and the wait on a run queue in milliseconds', () => {
    expect(parseSchedstat(SCHEDSTAT)).toEqual({ onCore: 2004.113217, wait: 9.081734 })
  })

  it('refuses a text that is no schedstat line', () => {
    expect(parseSchedstat('')).toBeUndefined()
    expect(parseSchedstat('12 x 3')).toBeUndefined()
  })
})

const thread = (key: string, name: string, onCore: number, wait: number): Thread => ({
  key,
  name,
  onCore,
  wait,
})

describe('workerAccount (#166)', () => {
  const before = [
    thread('20/21', 'DedicatedWorker', 900, 40),
    thread('20/22', 'DedicatedWorker', 50, 1),
    thread('20/20', 'chrome-headless', 5000, 300),
  ]
  const after = [
    thread('20/21', 'DedicatedWorker', 910, 41),
    thread('20/22', 'DedicatedWorker', 1450, 31),
    thread('20/20', 'chrome-headless', 8000, 900),
  ]

  it('takes the dedicated worker that ran most in the window', () => {
    expect(workerAccount(before, after, 5000)).toEqual({
      thread: 'DedicatedWorker',
      window: 5000,
      onCore: 1400,
      wait: 30,
    })
  })

  it('falls back to the busiest thread when no dedicated worker ran', () => {
    const others = (list: Thread[]) => list.filter(({ key }) => key === '20/20')
    expect(workerAccount(others(before), others(after), 5000)).toEqual({
      thread: 'chrome-headless',
      window: 5000,
      onCore: 3000,
      wait: 600,
    })
  })

  it('gives no account for a thread that ended in the window', () => {
    expect(workerAccount(before, [], 5000)).toBeUndefined()
  })
})

describe('readThreads (#166)', () => {
  let proc = ''
  const task = (pid: number, tid: number, name: string, sched: string) => {
    const dir = join(proc, String(pid), 'task', String(tid))
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'comm'), `${name}\n`)
    writeFileSync(join(dir, 'schedstat'), sched)
  }
  const addProcess = (pid: number, parent: number) => {
    mkdirSync(join(proc, String(pid)), { recursive: true })
    writeFileSync(join(proc, String(pid), 'stat'), `${String(pid)} (x) S ${String(parent)} 0 0`)
  }

  beforeAll(() => {
    proc = mkdtempSync(join(tmpdir(), 'web-sched-'))
    addProcess(500, 1)
    addProcess(510, 500)
    addProcess(520, 510)
    addProcess(530, 1)
    task(500, 500, 'node', '1 1 1\n')
    task(510, 510, 'chrome-headless', '3000000 2000000 9\n')
    task(520, 521, 'DedicatedWorker', '7000000 4000000 9\n')
    task(530, 531, 'DedicatedWorker', '9000000 1 1\n')
    mkdirSync(join(proc, 'self'))
    mkdirSync(join(proc, 'sys'))
  })
  afterAll(() => {
    rmSync(proc, { recursive: true, force: true })
  })

  it('lists the threads of the processes that descend from the root, not the root its own', () => {
    const threads = readThreads(500, proc) ?? []
    expect(threads.toSorted((a, b) => a.key.localeCompare(b.key))).toEqual([
      thread('510/510', 'chrome-headless', 3, 2),
      thread('520/521', 'DedicatedWorker', 7, 4),
    ])
  })

  it('reads nothing where there is no /proc', () => {
    expect(readThreads(500, join(proc, 'missing'))).toBeUndefined()
  })

  it('times a window from its start, with no account where there is no /proc', () => {
    const end = startAccount(500, join(proc, 'missing'))
    expect(end()).toBeUndefined()
  })

  it('accounts a window of the threads it found', () => {
    const end = startAccount(500, proc)
    const account = end()
    expect(account?.thread).toBe('DedicatedWorker')
    expect(account?.onCore).toBe(0)
    expect(account?.window).toBeGreaterThanOrEqual(0)
  })
})
