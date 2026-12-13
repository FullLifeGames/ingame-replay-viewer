import { describe, expect, it } from 'vitest'

import { overLine } from './over-line'

function holder() {
  const shown: string[] = []
  let playing = true
  const line = overLine(
    (text) => shown.push(text),
    () => playing,
  )
  return { line, shown, play: (on: boolean) => (playing = on) }
}

describe('the holder of the result line (#194)', () => {
  // Scene: the log holds the result while the game plays the last turn.
  it('keeps the line while the game plays', () => {
    const { line, shown } = holder()
    line.over('Alice won.')
    line.tick()
    expect(shown).toEqual([])
  })

  it('shows the line once the game is over, and once', () => {
    const { line, shown, play } = holder()
    line.over('Alice won.')
    play(false)
    line.tick()
    line.tick()
    expect(shown).toEqual(['Alice won.'])
  })

  // Scene: no dump, a refusal, a stop or a failed run: no game plays.
  it('shows the line at once when no game plays', () => {
    const { line, shown, play } = holder()
    play(false)
    line.over('Alice won.')
    expect(shown).toEqual(['Alice won.'])
  })

  // Scene: the player pressed Join my battle again.
  it('drops a held line when a new join begins', () => {
    const { line, shown, play } = holder()
    line.over('Alice won.')
    line.drop()
    play(false)
    line.tick()
    expect(shown).toEqual([])
  })
})
