// What the kept game file (#247, kept-file.ts) is called and what it offers its caller. They stand in
// a module of their own, so that the run scripts and the e2e, which compile without the DOM's types,
// take them without the browser's store.

/** The one IndexedDB database the pages keep a game file in. */
export const KEPT_DATABASE = 'irv-game-files'

/** What became of a write: `refused` where the browser keeps nothing at all. */
export type Written = 'kept' | 'refused' | 'failed'

export interface KeptFile {
  /** The kept file that passed its check, or none. It rejects never. */
  read(): Promise<File | undefined>
  write(file: File): Promise<Written>
  /** True once the store holds no file of the game. */
  forget(): Promise<boolean>
}
