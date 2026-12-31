import { describe, expect, it } from 'vitest'

import {
  flashVerdict,
  grownVerdict,
  listVerdict,
  screensVerdict,
  wordsVerdict,
} from './gen5-room-low-verdict'

const grown = { frames: 40, covered: [], playing: true }

describe('the verdicts of the run in a low window of Black 2 (#270)', () => {
  it('passes a growth that was seen with no button covered', () => {
    const { ok, saw } = grownVerdict([grown, { ...grown, playing: false }])
    expect(ok).toBe(true)
    expect(saw).toBe("40 and 40 of the browser's frames with Showdown's buttons under the scene")
  })

  // Scene: the frame never stood over the scene while the buttons stood under it, so no covered
  // button could have shown.
  it('fails where no frame was noted', () => {
    expect(grownVerdict([]).ok).toBe(false)
    const none = grownVerdict([{ ...grown, frames: 0 }])
    expect(none).toEqual({ ok: false, saw: 'no frame was noted in growth 1' })
    expect(grownVerdict([grown, { ...grown, frames: 0 }]).ok).toBe(false)
  })

  it('fails on a covered button, and on a first growth after the turn had played', () => {
    const covered = grownVerdict([{ ...grown, covered: ['620: Surf'] }])
    expect(covered).toEqual({ ok: false, saw: 'covered in growth 1: 620: Surf' })
    const late = grownVerdict([{ ...grown, playing: false }])
    expect(late).toEqual({ ok: false, saw: 'the turn did not play as the window grew' })
  })

  // Each look is one taken before the game stood; `showed` holds from before the press on.
  it('fails where the frame showed before the game stood, and where no look found it on its way', () => {
    const way = { going: true, showed: false }
    expect(flashVerdict([{ going: false, showed: false }, way, way]).ok).toBe(true)
    expect(flashVerdict([{ going: false, showed: true }, way])).toEqual({
      ok: false,
      saw: 'the frame showed before the game stood',
    })
    expect(flashVerdict([{ going: false, showed: false }])).toEqual({
      ok: false,
      saw: 'no look found the game on its way',
    })
  })

  it("wants the button's two lines, and fails where no button was found", () => {
    const both = 'Back to Black 2\nBlack 2 is catching up.'
    expect(wordsVerdict([undefined, 'Back to Black 2', both]).ok).toBe(true)
    expect(wordsVerdict(['Back to Black 2'])).toEqual({
      ok: false,
      saw: 'the button read "Back to Black 2"',
    })
    expect(wordsVerdict([undefined])).toEqual({ ok: false, saw: 'no button found' })
    expect(wordsVerdict([]).ok).toBe(false)
  })

  // Scene: Showdown gives a guest one of a few trainer pictures by chance, and Black 2 has no match
  // for some of them. The list then holds one row, and its button belongs in the bar.
  it("wants the list's button where the list has a row, and there alone", () => {
    expect(listVerdict({ found: 1, visible: false, rows: 0 })).toEqual({
      ok: true,
      saw: 'away, with no row in the list',
    })
    expect(listVerdict({ found: 1, visible: true, rows: 1 })).toEqual({
      ok: true,
      saw: 'shows, with 1 in the list',
    })
    expect(listVerdict({ found: 1, visible: true, rows: 0 })).toEqual({
      ok: false,
      saw: 'shows, with no row in the list',
    })
    expect(listVerdict({ found: 1, visible: false, rows: 2 })).toEqual({
      ok: false,
      saw: 'away, with 2 in the list',
    })
    expect(listVerdict({ found: 0, visible: false, rows: 0 })).toEqual({
      ok: false,
      saw: 'the bar holds no button of the list',
    })
  })

  it('takes both screens by the shape of the picture, with the choice of views off', () => {
    const stacked = { picture: { width: 200, height: 300 }, frame: true, choice: false }
    expect(screensVerdict(stacked).ok).toBe(true)
    expect(screensVerdict({ ...stacked, picture: { width: 640, height: 240 } }).ok).toBe(true)
    expect(screensVerdict({ ...stacked, picture: { width: 320, height: 240 } }).ok).toBe(false)
    expect(screensVerdict({ ...stacked, choice: true }).ok).toBe(false)
    expect(screensVerdict({ ...stacked, frame: false }).ok).toBe(false)
    expect(screensVerdict({ frame: true, choice: false })).toEqual({
      ok: false,
      saw: 'no picture found',
    })
  })
})
