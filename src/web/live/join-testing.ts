// A Showdown tab by hand for a page's spec: the join of the add-on (join.ts) over values that the
// spec writes, as the Showdown half would store them, and the page's live play behind it (#260).
import type { LiveChoice } from '../../live/choice'
import type { BattleValue, SentValue } from '../../live/relay'
import type { Addon } from '../addon/page'
import { type JoinDeps, joinGame } from './join'

const FIRST = { tab: 'first', joined: 1, press: 1 }

export function fakeTab(live: JoinDeps['live'], room: string) {
  let held: BattleValue = { version: 1, room, messages: [], state: 'playing', claim: FIRST }
  let sent: SentValue | undefined
  let changed: () => void = () => undefined
  const addon: Addon = {
    version: 1,
    battle: () => held,
    sent: () => sent,
    choose: () => 1,
    join: () => undefined,
    leave: () => undefined,
    onChange: (listener) => {
      changed = listener
    },
  }
  const page = joinGame({ addon, live, say: () => undefined, wait: () => undefined })
  page.join()
  return {
    /** The tab writes its battle anew; a pick or a Cancel of the player's goes unless named. */
    write(value: Partial<BattleValue> = {}): void {
      const { version, messages, state, claim } = { ...held, ...value }
      const { own, undone } = value
      held = {
        version,
        room,
        messages,
        state,
        ...(claim && { claim }),
        ...(own !== undefined && { own }),
        ...(undone !== undefined && { undone }),
      }
      changed()
    },
    /** The game's pick goes out, and the add-on says that it sent it. */
    sends(choice: LiveChoice): void {
      page.chose(choice)
      sent = { version: 1, press: 1 }
      changed()
    },
  }
}
