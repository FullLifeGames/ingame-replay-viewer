// The turn row of the Gen 5 page (#223), in the panel beside the game: it rests until a replay is
// shown, its field takes a link's turn, its steps rest until turn 1 stands, and its presses go to
// the page's player. Before the game starts, the field holds the turn that the start jumps to.
// turn-row.ts holds the field's rules, turn-jumps.ts what a press does. The e2e covers this, since
// Node specs have no DOM.
import type { ReplayProgress } from '../../gen5/hook.ts'
import { findTurnRow, onPick, pastEnd } from '../turn-row.ts'
import type { Picked } from './replay-pick.ts'
import type { replayPlayer } from './replay-player.ts'
import { PICKED_WORDS } from './replay-words.ts'

type Player = Pick<ReturnType<typeof replayPlayer>, 'go' | 'step' | 'progress'>

type Row = ReturnType<typeof findTurnRow>

export function turnsView(
  player: () => Player,
  say: (text: string) => void,
  row: Row = findTurnRow(PICKED_WORDS),
) {
  let picked: Picked | undefined
  const summary = (pick: Picked) => {
    const { label, turn } = pick.choice
    const { lastTurn } = pick.loaded
    return { label, lastTurn, ...(turn === undefined ? {} : { turn }) }
  }
  /** True for a replay that stopped before turn 1 stood: it takes no press. */
  const stopped = (progress: ReplayProgress | undefined) =>
    progress?.phase === 'failed' && progress.stands !== true
  /** The turn a jump goes to, else the one on screen: the last one after the battle's end. */
  const stepsAt = ({ going, phase, turn }: ReplayProgress) => {
    if (picked === undefined) return undefined
    const last = picked.loaded.lastTurn
    return { turn: going ?? (phase === 'ended' ? last : turn), last }
  }
  /** Goes to the turn the field names, and empties it. */
  const take = () => {
    const { text, turn } = row.typedTurn()
    if (turn !== undefined && player().go(turn)) row.takeTurn(text, turn)
  }
  row.turnForm.addEventListener('submit', (event) => {
    event.preventDefault()
    const { turn } = row.typedTurn()
    const progress = player().progress()
    // A replay picked after a failed start is as one picked before the start.
    if (progress !== undefined && !stopped(progress)) take()
    else if (turn !== undefined && picked !== undefined) {
      const line = onPick({ ...summary(picked), turn }, PICKED_WORDS).line
      if (line !== undefined) say(line)
    }
  })
  row.sayPastEnd(() => picked && summary(picked), say)
  row.previousTurn.addEventListener('click', () => player().step(-1))
  row.nextTurn.addEventListener('click', () => player().step(1))
  /** The game starts: goes to the turn in the field; a run from outside takes no jumps. */
  const started = () => {
    if (player().progress() === undefined) row.enableTurn(false)
    else if ((row.typedTurn().turn ?? 0) > 0) take()
  }
  return {
    started,
    /** Another replay took the run (#242): as at the start, and a link's turn past the end gets
     * its line, since the replay plays from its beginning. */
    changed: () => {
      started()
      const past = picked && pastEnd(summary(picked), picked.choice.turn ?? 0)
      if (past !== undefined) say(past)
    },
    /** The replay shown beside the game; a change of side, which keeps the replay's loader, keeps
     * what the field holds. */
    picked: (next: Picked | undefined) => {
      const same = next?.choice.load === picked?.choice.load
      picked = next
      row.limitTurn(next?.loaded.lastTurn)
      row.enableTurn(next !== undefined && !(same && stopped(player().progress())))
      if (next !== undefined && !same) row.turnLine(summary(next))
    },
    /** The row rests after a replay that stopped before turn 1: the status line says what did. */
    moved: (progress: ReplayProgress) => {
      row.enableTurn(!stopped(progress))
      row.restSteps(progress.stands !== true, stepsAt(progress))
    },
  }
}
