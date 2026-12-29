import { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { RELAY_VERSION } from '../../live/relay'
import type { BattleValue, SentValue } from '../../live/relay'
import { member, requestLine } from '../../live/testing'
import { HELD_LINE, HELD_WAITS, OWN_LINE, SAID } from './live-said'
import {
  ANSWER_WAIT_MS,
  answerLine,
  answerOf,
  endedIn,
  follow,
  joinedPage,
  mayPress,
  openedPage,
  picksOf,
  pressed,
} from './live-state'
import type { LivePage } from './live-state'

const ROOM = 'battle-gen5randombattle-1000000001'
const JOIN = '|init|battle\n|title|Alice vs. Bob\n|j|☆Alice\n|j|☆Bob'
const INTRO = [
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|gen|5',
  '|',
  '|start',
  '|switch|p1a: Tyranitar|Tyranitar, M|100/100',
  '|switch|p2a: Dragonite|Dragonite, M|300/300',
  '|turn|1',
].join('\n')
const TURN = '|\n|move|p2a: Dragonite|Splash|p2a: Dragonite\n|-nothing\n|\n|turn|2'
const OTHER_TURN = '|\n|move|p1a: Tyranitar|Splash|p1a: Tyranitar\n|-nothing\n|\n|turn|2'
const MOVES = [
  { move: 'Outrage', id: 'outrage' },
  { move: 'Surf', id: 'surf', disabled: true },
]
const MOVE = requestLine({ active: [{ moves: MOVES }] })
const WIN = '|\n|win|Alice'

const valueOf = (messages: string[], state: BattleValue['state'] = 'playing'): BattleValue => ({
  version: RELAY_VERSION,
  room: ROOM,
  messages,
  state,
})

const sentOf = (press: number, refused?: SentValue['refused']): SentValue => ({
  version: RELAY_VERSION,
  press,
  ...(refused === undefined ? {} : { refused }),
})

/** A page that followed `messages`. */
const playing = (...messages: string[]): LivePage => follow(joinedPage(), valueOf(messages)).page

/** The add-on as the page uses it, with a record of its calls. */
function fakeAddon(value: BattleValue | undefined) {
  const calls = { leave: 0, chosen: [] as string[] }
  let stored = value
  return {
    calls,
    battle: () => stored,
    leave: () => {
      calls.leave += 1
      stored = undefined
    },
    choose: (choice: string) => {
      calls.chosen.push(choice)
      return calls.chosen.length
    },
  }
}

describe('what our live page says', () => {
  it.each([
    [undefined, SAID.noBattle],
    // Scene: only an add-on from before the stall's fix writes `reload`, and a reload cannot fix it.
    [valueOf([], 'reload'), SAID.refusals.version],
    [valueOf([JOIN, INTRO], 'unknown-client'), SAID.unknownClient],
    [valueOf([JOIN, INTRO], 'closed'), SAID.closed],
    [valueOf([JOIN, INTRO], 'gone'), SAID.gone],
  ])('says what the battle needs: %j', (value, sentence) => {
    const { page, leave } = follow(joinedPage(), value)
    expect(page.sentence).toBe(sentence)
    expect(page.battle.request).toBeUndefined()
    expect(leave).toBe(false)
  })

  it('reads nothing before the press', () => {
    const page = openedPage(undefined)
    expect(page.joined).toBe(false)
    expect(follow(page, valueOf([JOIN, INTRO])).page).toBe(page)
    const value = valueOf([JOIN, INTRO])
    expect(follow(openedPage(value), value).page.battle.log).toBe(`${INTRO}\n`)
  })

  it('plays on after a reload when the log begins as before', () => {
    const before = playing(JOIN, INTRO, MOVE)
    expect(before.sentence).toBeUndefined()
    expect(before.battle.request?.rqid).toBe(7)
    const { page } = follow(before, valueOf([`${JOIN}\n${INTRO}`, TURN, MOVE]))
    expect(page.sentence).toBeUndefined()
    expect(page.played).toBe(`${INTRO}\n${TURN}\n`)
    expect(page.battle.request?.rqid).toBe(7)
  })

  it('says to finish in Showdown when it does not', () => {
    const before = playing(JOIN, INTRO, TURN)
    const { page } = follow(before, valueOf([`${JOIN}\n${INTRO}`, OTHER_TURN, MOVE]))
    expect(page.sentence).toBe(SAID.apart)
    expect(page.played).toBe(before.played)
    expect(page.battle.request).toBeUndefined()
  })

  it('deletes the battle at the end', () => {
    const addon = fakeAddon(valueOf([JOIN, INTRO, MOVE, WIN]))
    const { page, leave } = follow(joinedPage(), addon.battle())
    expect(leave).toBe(true)
    expect(page.sentence).toBe('Alice won.')
    const after = follow(page, undefined)
    expect(after.leave).toBe(false)
    expect(after.page.sentence).toBe('Alice won.')
    expect(endedIn(`${INTRO}\n|tie\n`)).toBe(SAID.tie)
    expect(endedIn(`${INTRO}\n`)).toBeUndefined()
  })
})

describe('the picks our live page offers', () => {
  const request = (line: string) =>
    Protocol.parseRequest(line.slice('|request|'.length) as Protocol.RequestJSON)

  it('names each move and each team member', () => {
    const picks = picksOf(request(MOVE))
    expect(picks.map(({ label, pick }) => [label, pick.kind, pick.slot])).toEqual([
      ['Outrage', 'move', 0],
      ['Surf', 'move', 1],
      ['Dragonite', 'switch', 0],
      ['Skarmory', 'switch', 1],
      ['Zapdos', 'switch', 2],
    ])
    const forced = picksOf(request(requestLine({ forceSwitch: [true] })))
    expect(forced.map(({ pick }) => pick.kind)).toEqual(['switch', 'switch', 'switch'])
    expect(picksOf(request(requestLine({ wait: true })))).toEqual([])
    expect(picksOf(undefined)).toEqual([])
  })

  it('offers no lead pick; the Showdown tab takes it', () => {
    const preview = requestLine({ teamPreview: true }, [member('Zapdos')])
    expect(picksOf(request(preview))).toEqual([])
    const page = playing(JOIN, preview)
    expect(page.battle.request?.requestType).toBe('team')
    expect(answerLine(page, undefined, 0)).toBe(SAID.leadInShowdown)
    expect(SAID.leadInShowdown).toBe('Pick your lead in the Showdown tab.')
    expect(answerLine(playing(JOIN, INTRO, requestLine({ wait: true })), undefined, 0)).toBe(
      SAID.reasons.wait,
    )
    expect(answerLine(playing(JOIN, INTRO, MOVE), undefined, 0)).toBe('')
  })

  it('sends a pick the request allows, and says why not for the rest', () => {
    const page = playing(JOIN, INTRO, MOVE)
    const addon = fakeAddon(undefined)
    const sent = pressed(page, addon, { kind: 'move', slot: 0 }, 1000)
    expect(addon.calls.chosen).toEqual(['move 1|7'])
    expect(sent.pressed).toEqual({ press: 1, rqid: 7, at: 1000 })
    expect(sent.said).toBeUndefined()
    const fainted = pressed(page, addon, { kind: 'switch', slot: 1 }, 1000)
    expect(fainted.said).toBe(SAID.reasons.fainted)
    const disabled = pressed(page, addon, { kind: 'move', slot: 1 }, 1000)
    expect(disabled.said).toBe(SAID.reasons.disabled)
    expect(addon.calls.chosen).toEqual(['move 1|7'])
  })

  it('takes one press per request until the Showdown tab refuses it or stays silent', () => {
    const page = playing(JOIN, INTRO, MOVE)
    expect(mayPress(page, undefined, 0)).toBe(true)
    const sent = pressed(page, fakeAddon(undefined), { kind: 'move', slot: 0 }, 1000)
    expect(mayPress(sent, undefined, 1000)).toBe(false)
    expect(mayPress(sent, sentOf(1), 1000)).toBe(false)
    expect(answerOf(sent, sentOf(1), 1000)).toBeUndefined()
    expect(mayPress(sent, sentOf(1, 'late'), 1000)).toBe(true)
    expect(answerOf(sent, sentOf(1, 'late'), 1000)).toBe(SAID.refusals.late)
    expect(answerOf(sent, undefined, 1000 + ANSWER_WAIT_MS - 1)).toBeUndefined()
    expect(answerOf(sent, undefined, 1000 + ANSWER_WAIT_MS)).toBe(SAID.noAnswer)
    expect(mayPress(sent, undefined, 1000 + ANSWER_WAIT_MS)).toBe(true)
    const next = follow(
      sent,
      valueOf([JOIN, INTRO, MOVE, TURN, MOVE.replace('"rqid":7', '"rqid":8')]),
    )
    expect(mayPress(next.page, sentOf(1), 1000)).toBe(true)
    expect(answerOf(next.page, sentOf(1), 1000)).toBeUndefined()
    const ended = follow(sent, valueOf([JOIN, INTRO, MOVE, WIN])).page
    expect(mayPress(ended, undefined, 1000)).toBe(false)
  })

  it('says why the Showdown tab refused a press the page did not make, until the next request', () => {
    const value = valueOf([JOIN, INTRO, MOVE])
    const opened = follow(openedPage(value), value, sentOf(2, 'late')).page
    expect(answerOf(opened, sentOf(2, 'late'), 0)).toBeUndefined()
    expect(answerOf(opened, sentOf(3, 'late'), 0)).toBe(SAID.refusals.late)
    expect(answerOf(opened, sentOf(3), 0)).toBeUndefined()
    expect(mayPress(opened, sentOf(3, 'late'), 0)).toBe(true)
    const kept = follow(opened, value, sentOf(3, 'late')).page
    expect(answerOf(kept, sentOf(3, 'late'), 0)).toBe(SAID.refusals.late)
    const disabled = pressed(opened, fakeAddon(value), { kind: 'move', slot: 1 }, 0)
    expect(answerOf(disabled, sentOf(3, 'late'), 0)).toBe(SAID.reasons.disabled)
    const next = follow(
      opened,
      valueOf([JOIN, INTRO, MOVE, TURN, MOVE.replace('"rqid":7', '"rqid":8')]),
      sentOf(3, 'late'),
    ).page
    expect(answerOf(next, sentOf(3, 'late'), 0)).toBeUndefined()
  })
})

describe('the line of a pick made among Showdown’s own buttons (#247)', () => {
  const own = (request = 7): BattleValue => ({ ...valueOf([JOIN, INTRO, MOVE]), own: request })
  const followed = (page: LivePage, value = own()) => follow(page, value).page

  it('stands while the open request has the pick, and goes with it', () => {
    const page = followed(joinedPage())
    expect(answerLine(page, undefined, 0)).toBe(OWN_LINE)
    expect(OWN_LINE).toBe(
      'You picked in your Showdown tab. Waiting for the other player. A pick here replaces it.',
    )
    expect(mayPress(page, undefined, 0)).toBe(true)
    expect(answerLine(followed(page, valueOf([JOIN, INTRO, MOVE])), undefined, 0)).toBe('')
  })

  it('stands for no other request, and not once the tab left the battle', () => {
    expect(answerLine(followed(joinedPage(), own(6)), undefined, 0)).toBe('')
    const gone = followed(followed(joinedPage()), { ...own(), state: 'gone' })
    expect(answerLine(gone, undefined, 0)).toBe('')
  })

  it('leaves this page’s own press to speak for itself', () => {
    const addon = fakeAddon(own())
    const page = pressed(followed(joinedPage()), addon, { kind: 'move', slot: 0 }, 0)
    expect(answerLine(page, sentOf(1), 0)).toBe('')
    expect(answerLine(page, sentOf(1, 'offline'), 0)).toBe(SAID.refusals.offline)
  })
})

// Scene: the page or the Showdown tab was reloaded with the pick standing (#270).
describe('the line of a pick that the server holds', () => {
  const HELD = `${MOVE}\n|sentchoice|`
  const followed = (value: BattleValue) => follow(joinedPage(), value).page
  const line = (value: BattleValue) => answerLine(followed(value), undefined, 0)
  const holding = (request: string): BattleValue => ({
    ...valueOf([JOIN, `${request}\n|sentchoice|`]),
    held: 7,
  })

  // It may have been made on this page.
  it('says that it stands, and names no place', () => {
    expect(line(holding(MOVE))).toBe(HELD_LINE)
    expect(HELD_LINE).toBe(
      'Your pick stands. Waiting for the other player. A pick here replaces it.',
    )
    expect(line(valueOf([JOIN, INTRO, MOVE]))).toBe('')
  })

  it('says nothing once the player took it back', () => {
    expect(line({ ...valueOf([JOIN, INTRO, HELD]), undone: 7 })).toBe('')
    expect(line(valueOf([JOIN, INTRO, HELD]))).toBe('')
  })

  it('says at Team Preview that the pick stands, with nothing to replace it here', () => {
    const preview = requestLine({ teamPreview: true }, [member('Tyranitar')])
    expect(line(holding(preview))).toBe(HELD_WAITS)
    expect(HELD_WAITS).toBe('Your pick stands. Waiting for the other player.')
  })
})
