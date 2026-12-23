// What a game's live page and the add-on hand to each other, the same for both games (#177, #230):
// the battle's messages in, the game's picks out, and the answers to them.

/** A choice the page handed out for the add-on to send, numbered from 1 (#177). */
export interface LiveChoice {
  press: number
  /** Showdown's answer with the request's ID, such as `move 2|7`. */
  choice: string
}

/** A game's live play as the page's side of the add-on feeds it. */
export interface LiveReceiver {
  /** One message of the battle's server to the player, without its room line, and the room's ID,
   * which picks the background among those of the battle's format. */
  receive: (room: string, text: string) => void
  /** The outside's answer to choice `press`: none when sent, else why not, `late` among them. */
  answered: (press: number, refusal?: string) => void
}
