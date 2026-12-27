// The disguise of a Zoroark that goes by the same name as the member it copies (#261). Every name,
// HP and stat is invented. truth.test.ts holds the other cases of the true log.
import { describe, expect, it } from 'vitest'

import { NO_BATTLE, receive } from './battle'
import { member, requestLine } from './testing'
import { trueLog } from './true-log'
import { truthOf } from './truth'

/** A team member with fields of its own past `member`'s. */
const mon = (name: string, rest: object = {}) => ({ ...member(name), ...rest })
const FOX = { ident: 'p2: Mew', moves: ['nightdaze'], baseAbility: 'illusion' }
const TEAM = [
  mon('Zoroark', { ...FOX, condition: '260/260' }),
  mon('Skarmory', { condition: '270/270' }),
  mon('Mew', { condition: '310/310' }),
]
const HEAD = [
  '|gametype|singles',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|start',
  '|switch|p1a: Tyranitar|Tyranitar, M|100/100',
]

/** The true log's line of Bob's lead, which came in by `lead`, and the names it poses by. */
function linesOf(lead: string) {
  const asks = requestLine({ active: [{ moves: [{ move: 'Splash', id: 'splash' }] }] }, TEAM)
  const messages = [[...HEAD, lead, '|turn|1'].join('\n'), asks]
  const battle = messages.reduce(receive, NO_BATTLE)
  const { log, poses } = trueLog(truthOf(battle), battle.log)
  return { lead: log.split('\n')[HEAD.length], poses: [...poses] }
}

// Scene: Bob nicknames his Zoroark "Mew", so the line of its disguise names no one else.
describe('a Zoroark nicknamed like the member it copies', () => {
  it.each(['Mew, M', 'Mew, L80, M'])('poses where its line shows the details %s', (details) => {
    expect(linesOf(`|switch|p2a: Mew|${details}|260/260`)).toEqual({
      lead: '|switch|p2a: Mew|Zoroark, M|260/260',
      poses: [[HEAD.length, 'Mew']],
    })
  })

  it('does not pose where its line shows its own species', () => {
    expect(linesOf('|switch|p2a: Mew|Zoroark, M|260/260').poses).toEqual([])
  })
})
