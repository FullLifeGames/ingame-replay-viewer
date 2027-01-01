// The button and the panel of the sceneries in Showdown's battle room (#273). The button stands in
// the bar behind the size, and the panel opens over the right part of the game: the picture walk at
// its top, the list of places (scenery-list.ts) and the look of the chosen place at its foot. What
// each part says and offers comes from scenery-rows.ts; this module draws it. It looks at the start,
// at each change of the shelf of pictures, at each choice and when the room's page says so.
import { type BackgroundName, PLACES } from '../../gen5/background.ts'
import type { RoomPanels } from '../live/room-panel.ts'
import { element } from '../practice/elements.ts'
import type { SceneryControl } from './live-scenery.ts'
import type { KeptPictures } from './picture-shelf.ts'
import { type SceneryList, sceneryList } from './scenery-list.ts'
import { countLine, type SceneryRows, sceneryRows } from './scenery-rows.ts'

const PAGE = 'the page in the battle room'

const BUTTON = `
<button id="room-scenery" type="button" title="Scenery" aria-label="Scenery"
  aria-controls="room-sceneries" aria-expanded="false">
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M1.5 3h13v10h-13zM2 11.5l4-4 3 3 2-2 3 3" />
  </svg>
</button>`

const PANEL = `
<section id="room-sceneries" aria-label="Scenery" tabindex="-1">
  <div class="sceneries-top" hidden><p></p><button type="button"></button></div>
  <p class="sceneries-spoken" role="status"></p>
  <div class="sceneries-foot" hidden>
    <label hidden>Look <select></select></label>
    <p></p>
  </div>
</section>`

export interface SceneryParts {
  readonly control: SceneryControl
  readonly pictures: KeptPictures
  readonly add: RoomPanels['add']
}

function write(line: Element, text: string): void {
  if (line.textContent !== text) line.textContent = text
}

const COUNTING = 'Taking pictures'

/** The line and the button of the picture walk at the panel's top. A screen reader hears each new
 * line but the counts between the walk's start and its end. */
function topOf(panel: Element, pictures: SceneryControl['pictures']) {
  const top = panel.querySelector<HTMLElement>('.sceneries-top') as HTMLElement
  const line = top.querySelector('p') as HTMLElement
  const button = top.querySelector('button') as HTMLButtonElement
  const spoken = panel.querySelector('.sceneries-spoken') as HTMLElement
  let counted = false
  let stops = false
  button.addEventListener('click', () => {
    if (stops) pictures?.stop()
    else pictures?.start()
  })
  const say = (text: string, ended: boolean) => {
    const counts = text.startsWith(COUNTING)
    if (!counts || !counted || ended) write(spoken, text)
    counted = counts && !ended
  }
  return {
    /** True where the keys were on the part when it went. */
    look: (rows: SceneryRows['top']): boolean => {
      const held = top.contains(document.activeElement)
      top.hidden = rows === undefined
      if (rows === undefined) {
        // The last picture ends the top, and the count's end is still to be said.
        if (counted) say(countLine(PLACES.length), true)
        return held
      }
      write(line, rows.line)
      write(button, rows.button.word)
      button.disabled = rows.button.off
      stops = rows.button.word === 'Stop'
      say(rows.line, false)
      return false
    },
  }
}

/** The look of the chosen place and the word on when a choice counts. */
function footOf(panel: Element, chose: (name: BackgroundName) => void) {
  const foot = panel.querySelector<HTMLElement>('.sceneries-foot') as HTMLElement
  const label = foot.querySelector('label') as HTMLLabelElement
  const select = foot.querySelector('select') as HTMLSelectElement
  const note = foot.querySelector('p') as HTMLElement
  let listed = ''
  select.addEventListener('change', () => {
    chose(select.value as BackgroundName)
  })
  return (rows: SceneryRows) => {
    const looks = rows.looks ?? []
    const names = looks.map(({ name }) => name).join()
    if (names !== listed) {
      select.replaceChildren(...looks.map(({ name, word }) => new Option(word, name)))
      listed = names
    }
    const chosen = looks.find((each) => each.chosen)?.name
    if (chosen !== undefined && select.value !== chosen) select.value = chosen
    label.hidden = rows.looks === undefined
    note.hidden = rows.note === undefined
    write(note, rows.note ?? '')
    foot.hidden = rows.looks === undefined && rows.note === undefined
  }
}

/** Puts the button into the bar and the panel over the game. */
function built(): { button: HTMLButtonElement; panel: HTMLElement } {
  element(PAGE, 'room-size', HTMLButtonElement).insertAdjacentHTML('afterend', BUTTON)
  element(PAGE, 'beside', HTMLElement).insertAdjacentHTML('beforebegin', PANEL)
  return {
    button: element(PAGE, 'room-scenery', HTMLButtonElement),
    panel: element(PAGE, 'room-sceneries', HTMLElement),
  }
}

/** The panel's parts over `rows`, and what they show at each look. */
function parts(panel: HTMLElement, { control, pictures }: SceneryParts) {
  const rows = () =>
    sceneryRows({
      choice: control.choice(),
      takes: control.takes(),
      walk: control.pictures?.walk() ?? 'off',
      missing: pictures.missing(),
    })
  const chose = (name: BackgroundName | undefined) => {
    control.choose(name)
    look()
  }
  const first = rows()
  const list: SceneryList = sceneryList(first, chose)
  panel.querySelector('.sceneries-foot')?.before(list.element)
  const top = topOf(panel, control.pictures)
  const foot = footOf(panel, chose)
  let chosen = control.choice()
  const look = () => {
    const now = rows()
    const inSight = list.inSight()
    list.look(now, (place) => pictures.picture(place))
    foot(now)
    // A page without a picture walk has no top part.
    const walks = control.pictures !== undefined
    if (top.look(walks ? now.top : undefined)) list.focus()
    // A new choice comes into sight, and so does a tile that the foot or the top grew over. A list
    // that the player scrolled away from the chosen tile stays.
    const choice = control.choice()
    if (choice !== chosen || (inSight && !list.inSight())) list.reveal()
    chosen = choice
  }
  return { look, list }
}

/** Sets the button and the panel up; `look` brings them up to date. */
export function roomScenery(given: SceneryParts): { look: () => void } {
  const { button, panel } = built()
  const { look, list } = parts(panel, given)
  given.add(button, { tabIndex: -1, classList: panel.classList, focus: list.focus })
  button.addEventListener('click', () => {
    look()
    list.reveal()
  })
  given.pictures.listen(look)
  look()
  return { look }
}
