// The shelf of the sceneries' pictures (#273): one for each place's first look, held for the page
// and kept in the row beside the game file (../kept-file.ts), which goes with it. The room says
// what becomes of the file: the kept one brings its row along, and any other starts empty. No
// picture leaves the visitor's browser.
import { type BackgroundName, PLACES } from '../../gen5/background.ts'
import type { KeptRow } from '../kept-name.ts'
import type { FileWord } from '../live/room-kept.ts'
import type { KeptPictures } from './picture-shelf.ts'

/** The row's version; a row of another one holds no pictures for this page. */
const VERSION = 1
const FIRST_LOOKS: readonly BackgroundName[] = PLACES.map(([first]) => first)
/** The bytes that every PNG begins with. */
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null

const isPicture = (value: unknown): value is Uint8Array =>
  value instanceof Uint8Array && PNG.every((byte, at) => value[at] === byte)

/** The pictures of a row as the store gives it: those of names that are still first looks. */
function picturesOf(row: unknown): [BackgroundName, Uint8Array][] {
  if (!isRecord(row) || row.version !== VERSION) return []
  const { pictures } = row
  if (!isRecord(pictures)) return []
  return FIRST_LOOKS.flatMap((name) => {
    const png = pictures[name]
    return isPicture(png) ? [[name, png] satisfies [BackgroundName, Uint8Array]] : []
  })
}

/** The pictures held for the page, and who hears of a change. */
function held() {
  const pictures = new Map<BackgroundName, Uint8Array>()
  const listeners = new Set<() => void>()
  const tell = () => {
    for (const heard of listeners) heard()
  }
  return {
    pictures,
    tell,
    listen: (heard: () => void) => {
      listeners.add(heard)
      return () => {
        listeners.delete(heard)
      }
    },
  }
}

/** The shelf over the row beside the game file; `row` gives none in a page without a room. */
export function sceneryPictures(
  row: () => KeptRow | undefined,
): KeptPictures & { readonly file: (is: FileWord) => void } {
  const { pictures, tell, listen } = held()
  /** Counts the files that emptied the shelf: what began for an earlier one counts no more. */
  let turn = 0
  let reading: Promise<void> = Promise.resolve()
  const load = async (of: number) => {
    const found = picturesOf(await row()?.read())
    if (of !== turn) return
    // A picture taken while the row was read is the newer one.
    for (const [name, png] of found) if (!pictures.has(name)) pictures.set(name, png)
    tell()
  }
  const write = async (of: number) => {
    await reading
    if (of !== turn || pictures.size === 0) return
    await row()?.write({ version: VERSION, pictures: Object.fromEntries(pictures) })
  }
  return {
    file: (is) => {
      if (is === 'kept') {
        reading = load(turn)
        return
      }
      turn += 1
      pictures.clear()
      tell()
    },
    missing: () => FIRST_LOOKS.filter((name) => !pictures.has(name)),
    keep: (name, png) => {
      // A copy of its own: a view into a larger buffer would be stored with the whole of it.
      pictures.set(name, new Uint8Array(png))
      tell()
    },
    save: () => {
      void write(turn)
    },
    picture: (name) => pictures.get(name),
    listen,
  }
}
