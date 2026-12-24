// The line beside the closed choice of a replay (#242).
import { describe, expect, it } from 'vitest'

import { heldNote } from './held-note'
import { STRANDED_NOTE } from './replay-words'

const written = 'As index.html writes it.'

describe('the note beside the closed choice', () => {
  it('shows with the page’s own words while the choice is closed', () => {
    const element = { hidden: true, textContent: written }
    const note = heldNote(element)
    note.hold(true)
    expect(element).toEqual({ hidden: false, textContent: written })
    note.hold(false)
    expect(element.hidden).toBe(true)
  })

  it('asks for a reload once the replay failed for good', () => {
    const element = { hidden: true, textContent: written }
    const note = heldNote(element)
    note.hold(true)
    note.stranded()
    expect(element.textContent).toBe(STRANDED_NOTE)
    expect(STRANDED_NOTE).toBe('To watch another replay, reload the page.')
    note.hold(false)
    note.hold(true)
    expect(element.textContent).toBe(written)
  })

  it('does nothing on a page without the line', () => {
    const note = heldNote(null)
    note.hold(true)
    note.stranded()
  })
})
