// The turn row of the Gen 5 page (#223), in the panel beside the game: it rests until a replay is
// shown, its field takes a link's turn, its steps rest until turn 1 stands, and its presses go to
// the page's player. Before the game starts, the field holds the turn that the start jumps to.
// turn-row.ts holds the field's rules, turn-jumps.ts what a press does. The e2e covers this, since
// Node specs have no DOM.
import type { ReplayProgress } from '../../gen5/hook.ts'
import { findTurnRow, onPick } from '../turn-row.ts'
import type { Picked } from './replay-pick.ts'
import type { replayPlayer } from './replay-player.ts'
import { PICKED_WORDS } from './replay-words.ts'

type Player = Pick<ReturnType<typeof replayPlayer>, 'go' | 'step' | 'progress'>

export function turnsView(player: () => Player, say: (text: string) => void) {
  const row = findTurnRow(PICKED_WORDS)
  let picked: Picked | undefined
  const summary = (pick: Picked) => {
    const { label, turn } = pick.choice
    const { lastTurn } = pick.loaded
    return { label, lastTurn, ...(turn === undefined ? {} : { turn }) }
  }
  /** Goes to the turn the field names, and empties it. */
  const take = () => {
    const { text, turn } = row.typedTurn()
    if (turn !== undefined && player().go(turn)) row.takeTurn(text, turn)
  }
  row.turnForm.addEventListener('submit', (event) => {
    event.preventDefault()
    const { turn } = row.typedTurn()
    if (player().progress() !== undefined) take()
    else if (turn !== undefined && picked !== undefined) {
      const line = onPick({ ...summary(picked), turn }, PICKED_WORDS).line
      if (line !== undefined) say(line)
    }
  })
  row.previousTurn.addEventListener('click', () => player().step(-1))
  row.nextTurn.addEventListener('click', () => player().step(1))
  return {
    /** The replay shown beside the game; a change of side, which keeps the replay's loader, keeps
     * what the field holds. */
    picked: (next: Picked | undefined) => {
      const same = next?.choice.load === picked?.choice.load
      picked = next
      row.enableTurn(next !== undefined)
      if (next !== undefined && !same) row.turnLine(summary(next))
    },
    moved: (progress: ReplayProgress) => {
      row.restSteps(progress.stands !== true)
    },
    /** The game starts: goes to the turn in the field; a run from outside takes no jumps. */
    started: () => {
      if (player().progress() === undefined) row.enableTurn(false)
      else if ((row.typedTurn().turn ?? 0) > 0) take()
    },
  }
}
