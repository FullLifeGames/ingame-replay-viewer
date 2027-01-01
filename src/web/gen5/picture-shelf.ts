// Where the pictures of the sceneries go (#273). The picture walk fills the shelf, and the panel of
// the sceneries shows what it holds; scenery-pictures.ts keeps it beside the game file.
import type { BackgroundName } from '../../gen5/background.ts'

/** What the picture walk needs of the shelf. */
export interface PictureShelf {
  /** The first looks without a picture, in the order of the panel's list. */
  missing(): readonly BackgroundName[]
  /** Takes a picture of `name`, a place's first look, as the core wrote it. */
  keep(name: BackgroundName, png: Uint8Array): void
  /** The walk ended: the pictures go to the browser's store, where it takes them. */
  save(): void
}

/** The shelf as the open panel reads it. */
export interface KeptPictures extends PictureShelf {
  picture(name: BackgroundName): Uint8Array | undefined
  /** Calls `heard` at each change of the shelf, until the returned call. */
  listen(heard: () => void): () => void
}
