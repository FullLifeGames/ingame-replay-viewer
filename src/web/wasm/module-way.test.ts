import { describe, expect, it } from 'vitest'

import { memoryOf, moduleWay } from './module-way'

const [YES, NO] = [true, false]

describe('the way a page runs the module (#248)', () => {
  // The pages of today, in a tab of their own: the worker, whether or not the browser suspends.
  it.each([
    [YES, YES, YES, 'worker'],
    [YES, YES, NO, 'worker'],
    // A frame in another site's page has no shared memory.
    [NO, NO, YES, 'page'],
    [NO, NO, NO, 'no-suspension'],
    // Shared memory without the isolation cannot reach a worker.
    [NO, YES, YES, 'page'],
    [NO, YES, NO, 'no-suspension'],
    [YES, NO, YES, 'page'],
    [YES, NO, NO, 'no-suspension'],
  ] as const)(
    'isolated %s, shared memory %s, suspends %s: %s',
    (isolated, shared, suspends, way) => {
      const has = { crossOriginIsolated: isolated, sharedMemory: shared, suspends }
      expect(moduleWay(has)).toBe(way)
    },
  )

  it('takes shared memory for the worker and plain memory for the page', () => {
    expect(memoryOf('worker')).toBe('shared')
    expect(memoryOf('page')).toBe('plain')
  })
})
