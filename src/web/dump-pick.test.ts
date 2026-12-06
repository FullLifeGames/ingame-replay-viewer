import { describe, expect, it } from 'vitest'

import { dumpPicks } from './dump-pick'

/** A promise and its two ends, so a spec settles each pick when it likes. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined
  let reject: (error: Error) => void = () => undefined
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

/** Picks whose work the spec settles: each file names the deferred work it starts. */
function picksOf(...works: ReturnType<typeof deferred<string>>[]) {
  const files = works.map((_, index) => new Blob([String(index)]))
  const picks = dumpPicks((file: Blob) => {
    const work = works[files.indexOf(file)]
    if (work === undefined) throw new Error('no work for this file')
    return work.promise
  })
  return { files, picks }
}

describe('a dump pick', () => {
  // W7-92: a wrong file picked a second before the right one failed after the game began, and
  // its refusal took the status line from the running game.
  it('gives nothing for a pick that a newer one replaced, even when it fails late', async () => {
    const wrong = deferred<string>()
    const right = deferred<string>()
    const { files, picks } = picksOf(wrong, right)
    const first = picks.pick(files[0] as Blob)
    const second = picks.pick(files[1] as Blob)
    right.resolve('built')
    expect(await second).toBe('built')
    wrong.reject(new Error('This file is not US Emerald'))
    expect(await first).toBeUndefined()
    expect(picks.ready()).toBe(true)
    expect(await picks.get()).toBe('built')
  })

  it("passes the newest pick's refusal on, to the pick and to Start", async () => {
    const wrong = deferred<string>()
    const { files, picks } = picksOf(wrong)
    const pick = picks.pick(files[0] as Blob)
    wrong.reject(new Error('refused'))
    await expect(pick).rejects.toThrow('refused')
    await expect(picks.get()).rejects.toThrow('refused')
    expect(picks.ready()).toBe(false)
  })

  // #129: Start plays the pick only once the newest dump is built.
  it('is ready once the newest pick is done, and not while a newer one runs', async () => {
    const first = deferred<string>()
    const second = deferred<string>()
    const { files, picks } = picksOf(first, second)
    expect(picks.get()).toBeUndefined()
    const done = picks.pick(files[0] as Blob)
    first.resolve('first')
    expect(await done).toBe('first')
    expect(picks.ready()).toBe(true)
    const later = picks.pick(files[1] as Blob)
    expect(picks.ready()).toBe(false)
    second.resolve('second')
    expect(await later).toBe('second')
    expect(picks.ready()).toBe(true)
  })

  // The tester's finding 1 of #165: a wrong file picked during a run took Restart's module too.
  it('gives Restart the last pick that passed once a newer pick is refused', async () => {
    const right = deferred<string>()
    const wrong = deferred<string>()
    const { files, picks } = picksOf(right, wrong)
    const first = picks.pick(files[0] as Blob)
    right.resolve('built')
    expect(await first).toBe('built')
    const second = picks.pick(files[1] as Blob)
    wrong.reject(new Error('refused'))
    await expect(second).rejects.toThrow('refused')
    await expect(picks.get()).rejects.toThrow('refused')
    expect(await picks.forRestart(true)).toBe('built')
  })

  // The review's U4: before any run, Restart played the last pick that passed where Start refused.
  it('gives Restart before any run the newest pick, as Start, even after a pick passed', async () => {
    const right = deferred<string>()
    const wrong = deferred<string>()
    const { files, picks } = picksOf(right, wrong)
    expect(picks.forRestart(false)).toBeUndefined()
    const first = picks.pick(files[0] as Blob)
    right.resolve('built')
    expect(await first).toBe('built')
    const second = picks.pick(files[1] as Blob)
    wrong.reject(new Error('refused'))
    await expect(second).rejects.toThrow('refused')
    await expect(picks.forRestart(false)).rejects.toThrow('refused')
    expect(await picks.forRestart(true)).toBe('built')
  })

  it("gives Restart the newest pick's work while it runs, and its refusal when none passed", async () => {
    const wrong = deferred<string>()
    const right = deferred<string>()
    const { files, picks } = picksOf(wrong, right)
    expect(picks.forRestart(true)).toBeUndefined()
    const refused = picks.pick(files[0] as Blob)
    wrong.reject(new Error('refused'))
    await expect(refused).rejects.toThrow('refused')
    await expect(picks.forRestart(true)).rejects.toThrow('refused')
    const later = picks.pick(files[1] as Blob)
    const restart = picks.forRestart(true)
    right.resolve('built')
    expect(await later).toBe('built')
    expect(await restart).toBe('built')
  })
})
