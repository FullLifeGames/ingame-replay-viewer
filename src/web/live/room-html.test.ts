// The markup that the room's page puts into each game's page (#248), held against the elements that
// the room's modules look up.
import { describe, expect, it } from 'vitest'

import black2Page from '../gen5/index.html?raw'
import { roomHtml } from './room-html'

const SOURCES = import.meta.glob<string>(['./room-*.ts', '!./*.test.ts', '!./*-testing.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** The ids that the modules look up, each once. */
const LOOKED_UP = new Set(
  Object.values(SOURCES).flatMap((source) =>
    [...source.matchAll(/\b(?:box|button|element)\((?:PAGE, )?'([a-z-]+)'/g)].map(([, id]) => id),
  ),
)

const TIN = { name: 'Tin', pickLine: 'Pick your Tin file.', licences: './papers.html' }

/** The markup for a game with one view, such as Emerald, and for one with two (#257). */
const { bar, stage } = roomHtml(TIN)
const withViews = roomHtml({ ...TIN, views: {} })

const idsOf = (html: string) => [...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id)

describe("the markup of a game's page in the battle room", () => {
  it('holds each of the room’s elements that a module looks up, once', () => {
    const looked = [...LOOKED_UP].filter((id) => id?.startsWith('room-'))
    expect(looked.length).toBeGreaterThan(10)
    const ids = idsOf(withViews.bar + withViews.stage)
    for (const id of looked) expect(ids.filter((each) => each === id)).toEqual([id])
  })

  // The order is the focus order too: the bar, then what stands over the game.
  it('keeps the elements in the order that the keys and a screen reader go', () => {
    expect(idsOf(bar)).toEqual([
      'room-bar',
      'room-name',
      'room-lines',
      'room-back',
      'room-not-shown',
      'room-sound',
      'room-full',
    ])
    expect(idsOf(stage)).toEqual([
      'room-reading',
      'room-reading-line',
      'room-pick',
      'room-file',
      'room-note',
      'room-kept',
      'room-kept-line',
      'room-forget',
    ])
  })

  // The button changes between the top screen and both, so it stands before the ways out.
  it('has the button of the views for a game that has them, and is the same without it', () => {
    expect(idsOf(withViews.bar)).toEqual([
      'room-bar',
      'room-name',
      'room-lines',
      'room-view',
      'room-stand',
      'room-back',
      'room-not-shown',
      'room-sound',
      'room-full',
    ])
    const column =
      /\s*<div class="room-column">(\s*<button id="room-(view|stand)"[^>]*><\/button>)+\s*<\/div>/
    expect(withViews.bar.replace(column, '')).toBe(bar)
    expect(withViews.stage).toBe(stage)
  })

  it('says the name, the sentence and the licences of the given game', () => {
    expect(bar).toMatch(/<button\s+id="room-name"[^>]*>\s*Tin\s*<\/button>/)
    expect(bar).toContain('<a href="./papers.html" target="_blank"')
    expect(stage).toMatch(/<p>\s*Pick your Tin file\.\s*<\/p>/)
  })

  it('names each button that shows an icon', () => {
    for (const id of ['room-sound', 'room-full']) {
      expect(new RegExp(`id="${id}"[^>]*>`).exec(bar)?.[0]).toMatch(/title="[^"]+"\s+aria-label="/)
    }
  })

  it('leaves to Black 2’s page the elements that it has without the room', () => {
    const ids = idsOf(black2Page)
    const own = [...LOOKED_UP].filter((id) => !id?.startsWith('room-'))
    expect(own.sort()).toEqual(['beside', 'dump', 'stage', 'status'])
    for (const id of own) expect(ids.filter((each) => each === id)).toEqual([id])
    expect(ids.filter((id) => id?.startsWith('room-'))).toEqual([])
  })
})
