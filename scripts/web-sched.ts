// The kernel's account of the WebAssembly page's game worker over a window of the browser test
// (#166, D3 of wave 8). Linux keeps, for each thread, the time it ran on a core and the time it
// waited on a run queue for one (`/proc/<pid>/task/<tid>/schedstat`). The test reads both for the
// threads of the browser it launched, the processes that descend from its own, at a window's start
// and end. The game worker is the dedicated worker thread that ran most in the window; where no
// thread of that name ran, the busiest thread stands in and the account names it, and the pace
// gate takes no excuse from it. Where there is no /proc there is no account, and the pace gate
// says so (scripts/web-pace.ts).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { hrtime } from 'node:process'

/** Chromium's name for a dedicated worker's thread, cut to the kernel's 15 characters. */
const WORKER_THREAD = 'DedicatedWorker'

/** Whether a thread of this name is a dedicated worker, the thread the game runs in. */
export const isWorkerThread = (name: string): boolean => name.startsWith(WORKER_THREAD)

/** A thread's account so far, in milliseconds, under the key `<pid>/<tid>`. */
export interface Thread {
  readonly key: string
  readonly name: string
  readonly onCore: number
  readonly wait: number
}

/** A thread's account over a window of `window` ms: time on a core and time on a run queue. */
export interface Account {
  readonly thread: string
  readonly window: number
  readonly onCore: number
  readonly wait: number
}

const NS_PER_MS = 1e6

/** A process's name and its parent's pid from its `stat` line; the name may hold `)`. */
export function parseStat(text: string): { name: string; parent: number } | undefined {
  const open = text.indexOf('(')
  const close = text.lastIndexOf(')')
  if (open < 0 || close < open) return undefined
  const parent = Number(text.slice(close + 2).split(' ')[1])
  return Number.isInteger(parent) ? { name: text.slice(open + 1, close), parent } : undefined
}

/** A thread's time on a core and its wait on a run queue from its `schedstat` line, in ms. */
export function parseSchedstat(text: string): { onCore: number; wait: number } | undefined {
  const [onCore, wait] = text.trim().split(' ').map(Number)
  if (onCore === undefined || wait === undefined) return undefined
  if (!Number.isFinite(onCore) || !Number.isFinite(wait)) return undefined
  return { onCore: onCore / NS_PER_MS, wait: wait / NS_PER_MS }
}

// A file under /proc of a process or thread that may end between the listing and the read.
const readGone = (path: string): string | undefined => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return undefined
  }
}

const listGone = (path: string): string[] => {
  try {
    return readdirSync(path)
  } catch {
    return []
  }
}

/** The pids under `proc` that descend from `root`, not `root` itself. */
function descendants(root: number, proc: string): string[] {
  const parents = new Map<string, string>()
  for (const pid of listGone(proc).filter((name) => /^\d+$/.test(name))) {
    const stat = parseStat(readGone(join(proc, pid, 'stat')) ?? '')
    if (stat) parents.set(pid, String(stat.parent))
  }
  const found = new Set([String(root)])
  let grown = true
  while (grown) {
    const added = [...parents].filter(([pid, parent]) => found.has(parent) && !found.has(pid))
    for (const [pid] of added) found.add(pid)
    grown = added.length > 0
  }
  found.delete(String(root))
  return [...found]
}

function readThread(proc: string, pid: string, tid: string): Thread | undefined {
  const dir = join(proc, pid, 'task', tid)
  const name = readGone(join(dir, 'comm'))
  const sched = parseSchedstat(readGone(join(dir, 'schedstat')) ?? '')
  if (name === undefined || !sched) return undefined
  return { key: `${pid}/${tid}`, name: name.trim(), ...sched }
}

/**
 * Every thread of the processes that descend from `root`, with its account so far; undefined
 * where `proc` is missing, as on a machine that is not Linux.
 */
export function readThreads(root: number = process.pid, proc = '/proc'): Thread[] | undefined {
  if (listGone(proc).length === 0) return undefined
  return descendants(root, proc).flatMap((pid) =>
    listGone(join(proc, pid, 'task')).flatMap((tid) => readThread(proc, pid, tid) ?? []),
  )
}

const busiest = (spans: readonly Account[]): Account | undefined =>
  spans.reduce<Account | undefined>(
    (best, span) => (best && best.onCore >= span.onCore ? best : span),
    undefined,
  )

/**
 * The account over a window of `window` ms of the dedicated worker that ran most in it, from the
 * threads read at its start and end; the busiest thread where no dedicated worker ran. Undefined
 * when no thread lived through the window.
 */
export function workerAccount(
  before: readonly Thread[],
  after: readonly Thread[],
  window: number,
): Account | undefined {
  const start = new Map(before.map((thread) => [thread.key, thread]))
  const spans = after.flatMap(({ key, name, onCore, wait }) => {
    const from = start.get(key)
    return from
      ? [{ thread: name, window, onCore: onCore - from.onCore, wait: wait - from.wait }]
      : []
  })
  return busiest(spans.filter(({ thread }) => isWorkerThread(thread))) ?? busiest(spans)
}

const nowMs = () => Number(hrtime.bigint()) / NS_PER_MS

/** Reads the threads now; the returned function reads them again and gives the window's account. */
export function startAccount(
  root: number = process.pid,
  proc = '/proc',
): () => Account | undefined {
  const before = readThreads(root, proc)
  const start = nowMs()
  return () => {
    const after = readThreads(root, proc)
    if (!before || !after) return undefined
    return workerAccount(before, after, nowMs() - start)
  }
}
