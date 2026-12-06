// The bare live page: it joins the player's Showdown battle through the add-on, shows the battle's
// state and the last lines of its log, and offers the open request as buttons. Each press goes to
// the Showdown tab as a choice (live-state.ts holds the rules).

import type { Addon } from '../addon/page'
import { whenAddon } from './addon-link'
import { element } from './elements'
import { SAID } from './live-said'
import {
  ANSWER_WAIT_MS,
  answerOf,
  follow,
  joinedPage,
  mayPress,
  openedPage,
  picksOf,
  pressed,
} from './live-state'
import type { LivePage, Offer } from './live-state'

/** How many lines of the log the page shows. */
const LOG_LINES = 20

const HEADINGS: Record<Offer['pick']['kind'], string> = {
  move: 'Moves',
  switch: 'Team',
  lead: 'Lead',
}

const view = {
  install: element('live', 'install', HTMLParagraphElement),
  join: element('live', 'join', HTMLButtonElement),
  sentence: element('live', 'sentence', HTMLParagraphElement),
  picks: element('live', 'picks', HTMLDivElement),
  answer: element('live', 'answer', HTMLParagraphElement),
  log: element('live', 'log', HTMLPreElement),
}

const lastLines = (log: string): string => log.trimEnd().split('\n').slice(-LOG_LINES).join('\n')

/** The buttons of the open request, a row per kind of pick. */
function drawPicks(page: LivePage, enabled: boolean, onPick: (offer: Offer) => void): void {
  const rows = new Map<Offer['pick']['kind'], HTMLDivElement>()
  for (const offer of picksOf(page.battle.request)) {
    let row = rows.get(offer.pick.kind)
    if (row === undefined) {
      row = document.createElement('div')
      row.className = 'picks'
      const heading = document.createElement('span')
      heading.textContent = HEADINGS[offer.pick.kind]
      row.append(heading)
      rows.set(offer.pick.kind, row)
    }
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = offer.label
    button.disabled = !enabled
    button.addEventListener('click', () => {
      onPick(offer)
    })
    row.append(button)
  }
  view.picks.replaceChildren(...rows.values())
}

/** The line under the buttons: the answer to the last press, or the wait for the other player. */
function answerLine(page: LivePage, addon: Addon): string {
  const answer = answerOf(page, addon.sent(), Date.now())
  if (answer !== undefined) return answer
  return page.battle.request?.requestType === 'wait' ? SAID.reasons.wait : ''
}

/** Follows the add-on's battle and sends the player's picks. */
function play(addon: Addon): void {
  let page = openedPage(addon.battle())
  const draw = () => {
    view.sentence.textContent = page.sentence ?? ''
    drawPicks(page, mayPress(page, addon.sent(), Date.now()), (offer) => {
      page = pressed(page, addon, offer.pick, Date.now())
      draw()
      window.setTimeout(draw, ANSWER_WAIT_MS)
    })
    view.answer.textContent = answerLine(page, addon)
    view.log.textContent = lastLines(page.battle.log)
  }
  const refresh = () => {
    const next = follow(page, addon.battle(), addon.sent())
    page = next.page
    if (next.leave) addon.leave()
    draw()
  }
  view.join.addEventListener('click', () => {
    page = joinedPage()
    addon.join()
    refresh()
  })
  view.join.disabled = false
  addon.onChange(refresh)
  refresh()
}

/** Offers the add-on when the page finds none. */
function offerInstall(link: string): void {
  const anchor = document.createElement('a')
  anchor.href = link
  anchor.textContent = 'Install the add-on'
  view.install.replaceChildren(`${SAID.noAddon} `, anchor)
  view.install.hidden = false
}

void whenAddon(window).then((found) => {
  if ('addon' in found) play(found.addon)
  else offerInstall(found.install)
})
