// The sentence that a game's page shows in the game's place in Showdown's battle room (#247, #248):
// why the game stopped or did not start, or that it waits for a click. Each game decides its own
// (../gen5/room-note.ts); what they share stands here, without the DOM's types, since the e2e reads
// it through them.

export const NO_PORT =
  'The add-on did not connect this page to your battle. Reload this page. If that does not help, install the add-on again.'

export interface Note {
  /** `sound` goes with a click or a key, `busy` with the work it names, `going` once the game
   * stands at the turn it names, and the others leave nothing to press. */
  readonly kind: 'failed' | 'stopped' | 'sound' | 'busy' | 'going'
  readonly text: string
}
