// The memory of the browser's processes over the run in Showdown's battle room (#247), read every
// few seconds: the highest sum of their resident memory with each process at that moment, and the
// least the machine had left. Showdown's server runs beside the browser under the same parent, so
// the processes go by their command lines.
import { readFileSync } from 'node:fs'

import { descendants, kbField } from './gen5-proc.ts'

export interface ProcessMemory {
  readonly name: string
  readonly rssMb: number
}

const EVERY_MS = 3_000
const KB_PER_MB = 1024

/** A browser process by its command line (`/proc/<pid>/cmdline`, its words split): what it is for,
 * `browser` for the first one; none for any other process. */
export function processName(words: readonly string[]): string | undefined {
  const [program = ''] = words
  if (!/firefox|chrom|headless_shell/i.test(program)) return undefined
  const type = words.find((word) => word.startsWith('--type='))
  if (type !== undefined) return type.slice('--type='.length)
  // Firefox names a child's kind in its last word.
  return words.includes('-contentproc') ? (words.at(-1) ?? 'child') : 'browser'
}

/** The highest sum over the looks so far, and the least memory left. */
export class PeakMemory {
  private peak: readonly ProcessMemory[] = []
  private left = Infinity

  look(processes: readonly ProcessMemory[], leftMb: number): void {
    if (this.sum(processes) > this.sum(this.peak)) this.peak = processes
    this.left = Math.min(this.left, leftMb)
  }

  line(): string {
    const each = [...this.peak]
      .sort((a, b) => b.rssMb - a.rssMb)
      .map(({ name, rssMb }) => `${name} ${String(rssMb)}`)
    const left = this.left === Infinity ? 'unknown' : `${String(this.left)} MB`
    return `the browser held at most ${String(this.sum(this.peak))} MB (${each.join(', ')}); the machine had at least ${left} left`
  }

  private sum(processes: readonly ProcessMemory[]): number {
    return processes.reduce((all, { rssMb }) => all + rssMb, 0)
  }
}

const readOr = (path: string) => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

/** The browser processes this process started, each with its resident memory. */
function browserNow(): ProcessMemory[] {
  return descendants(process.pid).flatMap((pid) => {
    const words = readOr(`/proc/${String(pid)}/cmdline`)
      .split('\0')
      .filter(Boolean)
    const name = processName(words)
    const rss = kbField(readOr(`/proc/${String(pid)}/status`), 'VmRSS')
    return name === undefined ? [] : [{ name, rssMb: Math.round(rss / KB_PER_MB) }]
  })
}

/** Looks at the browser's memory every few seconds; `stop` ends it and gives the line. */
export function watchMemory(): { stop(): string } {
  const peak = new PeakMemory()
  const look = () => {
    const left = kbField(readOr('/proc/meminfo'), 'MemAvailable')
    peak.look(browserNow(), Math.round(left / KB_PER_MB))
  }
  const timer = setInterval(look, EVERY_MS)
  return {
    stop: () => {
      clearInterval(timer)
      return peak.line()
    },
  }
}
