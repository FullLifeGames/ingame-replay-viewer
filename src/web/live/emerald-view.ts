// The Emerald live page's DOM (#193): the elements of emerald/index.html and what main.ts shows in
// them. The status line, its "Details" and the environment's lines are the viewer's own
// (replay-view.ts), under the same ids; the line for the Showdown tab and the add-on's install
// link are the Gen 5 page's (#178).
import type { NotShownRow } from '../not-shown-list'
import { notShownList } from '../not-shown-parts'
import { growList, showList } from '../not-shown-view'
import { element as pageElement, showLine, showOnly, showVisitorLine } from '../replay-view'
import { battleLine, type VisitorLine } from '../visitor'
import { ADDON_SCRIPT, LIVE_PAGE_PATH } from '../practice/live-names'
import { KEY_TABLE } from './keys'
import type { Words } from './room-words'

const PAGE = 'the Emerald live page'

const element = <T extends HTMLElement>(id: string, type: new () => T): T =>
  pageElement(PAGE, id, type)

/** Fills the key table from the list the key code reads, one row for each key, as text. */
function fillKeyTable(body: HTMLElement): void {
  body.replaceChildren(
    ...KEY_TABLE.map((row) => {
      const tr = document.createElement('tr')
      for (const text of [row.shown, row.button, row.does]) {
        tr.append(Object.assign(document.createElement('td'), { textContent: text }))
      }
      return tr
    }),
  )
}

/** The page's controls, and the calls that show its lines, each in the `words` of where the page
 * stands. */
export function findEmeraldView(words: Words) {
  const link = element('link', HTMLParagraphElement)
  const install = element('live-install', HTMLParagraphElement)
  fillKeyTable(element('keys-body', HTMLTableSectionElement))
  return {
    dump: element('dump', HTMLInputElement),
    join: element('join', HTMLButtonElement),
    canvas: element('screen', HTMLCanvasElement),
    /** The line of the game's side: the dump, the start and the battle's course. */
    status: (line: string): void => {
      showLine(PAGE, words(line))
    },
    /** A failure as its visitor line: a wrong dump, a module that fails to load, a stopped run. */
    failure: (error: unknown): void => {
      const shown = battleLine(error)
      showVisitorLine(PAGE, { ...shown, line: words(shown.line) })
    },
    /** Hides everything but `shown`, for a browser that cannot run the game. */
    showOnly: (shown: VisitorLine): void => {
      showOnly(PAGE, shown)
    },
    /** What the battle in play does not show, which grows with each part (#231). */
    notShown: (rows: readonly NotShownRow[]): void => {
      growList(notShownList(rows))
    },
    /** Empties the list, for a new battle. */
    clearNotShown: (): void => {
      showList(notShownList([]))
    },
    /** The line for the Showdown tab. */
    say: (line: string): void => {
      link.textContent = words(line)
    },
    /** The link that installs the add-on. */
    offerAddon: (): void => {
      const anchor = document.createElement('a')
      anchor.href = `${LIVE_PAGE_PATH}${ADDON_SCRIPT}`
      anchor.textContent = 'Install the add-on'
      install.replaceChildren(anchor)
      install.hidden = false
    },
  }
}

export type EmeraldView = ReturnType<typeof findEmeraldView>
