// The rules of the turn row on both games' pages (#217, #223): what a pick puts into the field, what
// the field holds after a run took its turn, and the line for a turn past the end.
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  afterTake,
  findTurnRow,
  linkTurn,
  onPick,
  pastEnd,
  stepRests,
  type TurnSummary,
} from './turn-row'
import { turnOfText } from './replay-input'

const summary = (over: Partial<TurnSummary> = {}): TurnSummary => ({
  label: 'A',
  lastTurn: 54,
  ...over,
})

describe('what a pick puts into the turn field', () => {
  it("fills it with a link's turn, and empties it without one", () => {
    expect(onPick(summary({ turn: 31 }))).toEqual({
      field: '31',
      line: 'Picked A, from turn 31. Press Start to play it.',
    })
    expect(onPick(summary())).toEqual({ field: '', line: undefined })
  })

  it('leaves it empty for a turn past the end, and says so', () => {
    const picked = onPick(summary({ turn: 99 }))
    expect(picked.field).toBe('')
    expect(picked.line).toContain('it has no turn 99')
  })

  it('takes the words of the page that asks', () => {
    const words = {
      picked: (label: string, turn: number) => `${label} ${String(turn)}`,
      pastEnd: (label: string, turn: number, last: number) =>
        `${label} ${String(turn)} ${String(last)}`,
    }
    expect(onPick(summary({ turn: 3 }), words).line).toBe('A 3')
    expect(onPick(summary({ turn: 99 }), words).line).toBe('A 99 54')
  })

  it('empties after a run took its turn, unless the user typed since', () => {
    expect(afterTake('31', '31', 31)).toBe('')
    expect(afterTake('12', '31', 31)).toBe('12')
  })

  // A Start on an empty field took the turn of a link, which the field then got.
  it("empties a link's turn that an early Start took", () => {
    expect(afterTake('31', '', 31)).toBe('')
    expect(afterTake('12', '', 31)).toBe('12')
    expect(afterTake('12', '', 0)).toBe('12')
  })
})

describe('a turn that the replay lacks', () => {
  it('has a line past the last turn alone', () => {
    expect(pastEnd(summary(), 54)).toBeUndefined()
    expect(pastEnd(summary(), 99)).toBe('A ends in turn 54, so it has no turn 99.')
    expect(pastEnd(undefined, 99)).toBeUndefined()
  })

  it("has no link's turn past the end", () => {
    expect(linkTurn(summary({ turn: 54 }))).toBe(54)
    expect(linkTurn(summary({ turn: 55 }))).toBeUndefined()
    expect(linkTurn(summary())).toBeUndefined()
  })
})

describe('the steps at the ends of a replay', () => {
  it('rests Previous turn at turn 0 and Next turn at the last turn', () => {
    expect(stepRests(0, 54)).toEqual({ previous: true, next: false })
    expect(stepRests(1, 54)).toEqual({ previous: false, next: false })
    expect(stepRests(54, 54)).toEqual({ previous: false, next: true })
    // A battle that ends before its first turn.
    expect(stepRests(0, 0)).toEqual({ previous: true, next: true })
  })
})

/** The row on a page of our own, which drops the focus of a button that is disabled under it. */
function rowOnPage() {
  const page = { activeElement: undefined as unknown }
  class Element {
    disabled = false
    max = ''
    value = ''
    heard = new Map<string, () => void>()
    addEventListener(type: string, listener: () => void): void {
      this.heard.set(type, listener)
    }
    focus(): void {
      if (!this.disabled) page.activeElement = this
    }
  }
  const elements = new Map<string, Element>()
  for (const name of ['HTMLFormElement', 'HTMLInputElement', 'HTMLButtonElement']) {
    vi.stubGlobal(name, Element)
  }
  vi.stubGlobal('document', {
    get activeElement() {
      return page.activeElement
    },
    getElementById: (id: string) => {
      const found = elements.get(id) ?? new Element()
      elements.set(id, found)
      return found
    },
  })
  const row = findTurnRow()
  const at = (id: string) => elements.get(id) as Element
  return { row, page, field: at('turn'), previous: at('previous-turn'), next: at('next-turn') }
}

// Scene: a step reaches an end of the replay while it holds the focus (#223).
describe('the focus of a step that starts to rest', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    ['Next turn at the last turn', 'next', 54],
    ['Previous turn at turn 0', 'previous', 0],
  ] as const)('goes from %s to the turn field', (_, step, turn) => {
    const view = rowOnPage()
    view[step].focus()
    view.row.restSteps(false, { turn, last: 54 })
    expect(view[step].disabled).toBe(true)
    expect(view.page.activeElement).toBe(view.field)
  })

  it('stays where it is for every other rest, and elsewhere on the page', () => {
    const view = rowOnPage()
    view.next.focus()
    view.row.restSteps(true, { turn: 3, last: 54 })
    expect(view.page.activeElement).toBe(view.next)
    const elsewhere = {}
    view.page.activeElement = elsewhere
    view.row.restSteps(false, { turn: 3, last: 54 })
    view.row.restSteps(false, { turn: 54, last: 54 })
    expect(view.page.activeElement).toBe(elsewhere)
  })
})

describe('the turn that the field holds', () => {
  // Scene: the number field takes "1e1" and reads it as 10.
  it.each([
    ['12', 12],
    [' 012 ', 12],
    ['1e1', 10],
    ['0', 0],
    ['-3', 0],
  ])('reads %j as %i', (text, turn) => {
    expect(turnOfText(text)).toBe(turn)
  })

  it.each(['', ' ', '1.5', '12abc', 'x', 'Infinity'])('reads no turn in %j', (text) => {
    expect(turnOfText(text)).toBeUndefined()
  })
})

// Scene: 999 and Go. The browser refuses the number at the field, with its own bubble, and tells the
// field alone (#242).
describe('a number that the browser refuses at the field', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const refused = (typed: string, replay: TurnSummary | undefined) => {
    const view = rowOnPage()
    const said: string[] = []
    view.row.sayPastEnd(
      () => replay,
      (line) => said.push(line),
    )
    view.field.value = typed
    view.field.heard.get('invalid')?.()
    return said
  }

  it('gets the line for a turn past the end', () => {
    expect(refused('999', summary())).toEqual(['A ends in turn 54, so it has no turn 999.'])
  })

  it.each(['1.5', '54', ''])('says nothing for %j', (typed) => {
    expect(refused(typed, summary())).toEqual([])
  })

  it('says nothing without a replay', () => {
    expect(refused('999', undefined)).toEqual([])
  })
})
