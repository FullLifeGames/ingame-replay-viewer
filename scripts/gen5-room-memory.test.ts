import { describe, expect, it } from 'vitest'

import { PeakMemory, processName } from './gen5-room-memory'

describe("the browser's memory over a run (#247)", () => {
  it('names each process of both browsers, and no other', () => {
    expect(processName(['/x/headless_shell', '--type=renderer', '--lang=en'])).toBe('renderer')
    expect(processName(['/x/chrome', '--no-sandbox'])).toBe('browser')
    expect(processName(['/x/firefox/firefox', '-contentproc', '-parentPid', '7', 'tab'])).toBe(
      'tab',
    )
    expect(processName(['/x/firefox/firefox', '-no-remote'])).toBe('browser')
    expect(processName(['/usr/bin/node', 'pokemon-showdown', 'start'])).toBeUndefined()
    expect(processName([])).toBeUndefined()
  })

  it('keeps the highest sum with its processes, and the least memory left', () => {
    const peak = new PeakMemory()
    peak.look([{ name: 'browser', rssMb: 300 }], 5000)
    peak.look(
      [
        { name: 'browser', rssMb: 310 },
        { name: 'renderer', rssMb: 1500 },
      ],
      3400,
    )
    peak.look([{ name: 'browser', rssMb: 320 }], 4800)
    expect(peak.line()).toBe(
      'the browser held at most 1810 MB (renderer 1500, browser 310); the machine had at least 3400 MB left',
    )
  })

  it('says so when it never looked', () => {
    expect(new PeakMemory().line()).toContain('at most 0 MB ()')
  })
})
