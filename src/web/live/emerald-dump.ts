// The player's Emerald dump on the live page (#193, #248): the build starts at the pick, and the
// newest pick alone counts. In Showdown's battle room the file is taken as soon as it passed its
// check, before the build is through: the browser keeps it, and the page joins the battle. There a
// kept file comes the same way. A file of another game is asked for again, and any other failure
// ends the page's try and leaves the kept file where it is.
import { dumpPicks } from '../dump-pick'
import { DumpRefusal } from '../rom'
import { BUILDING_LINE } from '../status'
import type { Built, buildModule } from '../wasm/run'

/** What the pick touches in the battle room (emerald-room.ts). */
interface DumpRoom {
  picked(file: File): void
  failed(error: unknown): void
  takeKept(use: (file: File) => Promise<void>): void
}

interface DumpDeps {
  readonly view: {
    readonly dump: HTMLInputElement
    status(line: string): void
    failure(error: unknown): void
  }
  readonly build: typeof buildModule
  /** Takes the game that the newest pick built. */
  readonly built: (built: Built) => void
  /** The battle room; none on a page in a tab of its own. */
  readonly room: DumpRoom | undefined
}

export function wireDump({ view, build, built, room }: DumpDeps): void {
  let newest: File | undefined
  const dumps = dumpPicks((dump) =>
    build(dump, () => {
      // The check of a pick that a newer one replaced ends here too.
      if (newest !== undefined && dump === newest) room?.picked(newest)
    }),
  )
  /** The game from `file`, or none for a file that counts for nothing. */
  const gameFrom = async (file: File): Promise<Built | undefined> => {
    try {
      return await dumps.pick(file)
    } catch (error) {
      view.failure(error)
      if (room === undefined || error instanceof DumpRefusal) return undefined
      room.failed(error)
      throw error
    }
  }
  const take = async (file: File): Promise<void> => {
    newest = file
    view.status(BUILDING_LINE)
    const done = await gameFrom(file)
    if (done === undefined) return
    // The pick leaves the field's focus to the game's keys.
    view.dump.blur()
    built(done)
  }
  view.dump.addEventListener('change', () => {
    const file = view.dump.files?.[0]
    // The page said the failure already.
    if (file !== undefined) take(file).catch(() => undefined)
  })
  room?.takeKept(take)
}
