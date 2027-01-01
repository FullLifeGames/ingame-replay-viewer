// The list of the sceneries' panel (#273): "As the battle gives it", then the groups of places with
// their tiles, each a radio input of one name, so that the arrows step through them and a screen
// reader says name and group. It is built once, and each look changes only what differs, which
// keeps the focus and the scroll.
import type { BackgroundName, PlaceName } from '../../gen5/background.ts'
import { pictureOn } from './scenery-picture.ts'
import type { SceneryRows } from './scenery-rows.ts'

const RADIO = 'room-scenery-place'

function made<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  element.className = className
  element.textContent = text
  return element
}

interface Choice {
  readonly label: HTMLLabelElement
  readonly input: HTMLInputElement
}

/** A radio input over its whole label, which shows `word`. */
function radioOf(className: string, value: string, word: string): Choice {
  const label = made('label', className)
  const input = made('input')
  input.type = 'radio'
  input.name = RADIO
  input.value = value
  label.append(input, made('span', 'sceneries-word', word))
  return { label, input }
}

interface Tile extends Choice {
  readonly show: (png: Uint8Array | undefined) => void
}

function tileOf(place: PlaceName, word: string): Tile {
  const radio = radioOf('sceneries-tile', place, word)
  const picture = made('span', 'sceneries-picture sceneries-empty')
  picture.setAttribute('aria-hidden', 'true')
  radio.label.prepend(picture)
  return { ...radio, show: pictureOn(picture) }
}

function groupOf(group: SceneryRows['groups'][number], tiles: Map<PlaceName, Tile>) {
  const set = made('fieldset')
  const grid = made('div', 'sceneries-grid')
  for (const { place, word } of group.tiles) {
    const tile = tileOf(place, word)
    tiles.set(place, tile)
    grid.append(tile.label)
  }
  set.append(made('legend', '', group.word), grid)
  return set
}

export interface SceneryList {
  readonly element: HTMLElement
  /** Marks the choice and shows the pictures that `picture` holds. */
  readonly look: (rows: SceneryRows, picture: (place: PlaceName) => Uint8Array | undefined) => void
  /** Gives the keys to the chosen radio. */
  readonly focus: () => void
  /** Whether the chosen tile stands whole in the list, as the list is scrolled. */
  readonly inSight: () => boolean
  /** Scrolls the list, and nothing around it, until the chosen tile does; a tile that stands whole
   * stays where it is. */
  readonly reveal: () => void
}

/** How far the chosen label's upper and lower edge stand below those of the list `element`. */
function offChosen(element: HTMLElement): { above: number; below: number } {
  const chosen = element.querySelector('label:has(input:checked)')
  if (chosen === null) return { above: 0, below: 0 }
  const [tile, list] = [chosen.getBoundingClientRect(), element.getBoundingClientRect()]
  return { above: tile.top - list.top, below: tile.bottom - list.bottom }
}

/** The list of `rows`; `chose` hears each choice that the player makes in it. */
export function sceneryList(
  rows: SceneryRows,
  chose: (name: BackgroundName | undefined) => void,
): SceneryList {
  const element = made('div', 'sceneries-list')
  const given = radioOf('sceneries-given', '', rows.asGiven.word)
  const tiles = new Map<PlaceName, Tile>()
  element.append(given.label, ...rows.groups.map((group) => groupOf(group, tiles)))
  element.addEventListener('change', ({ target }) => {
    const { value } = target as HTMLInputElement
    chose(value === '' ? undefined : (value as BackgroundName))
  })
  return {
    element,
    look: ({ asGiven, groups }, picture) => {
      given.input.checked = asGiven.chosen
      for (const { place, chosen } of groups.flatMap((group) => group.tiles)) {
        const tile = tiles.get(place)
        if (tile === undefined) continue
        tile.input.checked = chosen
        tile.show(picture(place))
      }
    },
    focus: () => {
      element.querySelector<HTMLInputElement>('input:checked')?.focus()
    },
    inSight: () => {
      const { above, below } = offChosen(element)
      return above > -1 && below < 1
    },
    reveal: () => {
      const { above, below } = offChosen(element)
      // A tile higher than the list keeps its top in sight.
      if (above < 0) element.scrollTop += above
      else if (below > 0) element.scrollTop += Math.min(below, above)
    },
  }
}
