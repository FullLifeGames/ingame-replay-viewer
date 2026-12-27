// The turns of a whole battle of the run in Showdown's battle room (#258, `--whole`): the near side
// picks at random by the keys in the game, the friend at random by commands of its own window, until
// the server's log has a winner; nobody forfeits. The game then tells the end, the winner is held to
// the log in the page's line and the game's outcome, and the player closes the game.
// live-emerald-room-whole.ts judges the requests and the picks.
//
// A run that cannot end says why: a menu that does not come within 10 minutes, MOST_MENUS menus,
// or the run's --minutes, of which CLOSE_MS stay for the report.
import type { Page } from '@playwright/test'
import type { Protocol } from '@pkmn/protocol'

import { look } from '../e2e/live-emerald-keys.ts'
import { seen } from '../e2e/live-room-seen.ts'
import { clientFlow } from './gen5-live-practice-client.ts'
import { ENDED } from './gen5-live-practice-verdict.ts'
import { log } from './gen5-page.ts'
import { runFormat } from './live-emerald-practice-options.ts'
import type * as Picks from './live-emerald-practice-picks.ts'
import { winnerFaults } from './live-emerald-practice-verdict.ts'
import type { PageMenu } from './live-emerald-practice-watch.ts'
import { type Battle, type EmeraldRun, nextMenu, shot } from './live-emerald-room-battle.ts'
import { secondMenu } from './live-emerald-room-double.ts'
import { handedOut, pressKeys, requestAt } from './live-emerald-room-turns.ts'
import {
  type Booked,
  bookedOf,
  dynamaxFaults,
  judgeBattle,
  requestFaults,
} from './live-emerald-room-whole.ts'
import { endLine, waitFor } from './live-room-game.ts'
import { viewFaults } from './live-room-view.ts'

/** More menus than a battle of 100 turns holds. */
const MOST_MENUS = 300
const CLOSE_MS = 3 * 60_000
/** The friend's answer to a request is sent again, as `default`, where the request still stands this
 * long after it: Showdown refused it, such as a switch out of a trap. */
const AGAIN_MS = 45_000
const END_MS = 8 * 60_000
const CLOSE = 'Close the game'

interface ClientRooms {
  rooms: Record<string, { request?: { rqid?: number; wait?: unknown } | null } | undefined>
}

/** Runs in Showdown's page: the client's open request in the room, as JSON, also a wait, which
 * holds the side's party. The new client sets it to null once the battle is over. */
export function openRequest(
  room: string,
): { rqid: number; wait: boolean; json: string } | undefined {
  const { app, PS } = globalThis as unknown as { app?: ClientRooms; PS?: ClientRooms }
  const request = (app ?? PS)?.rooms[room]?.request
  if (!request) return undefined
  const { rqid = 0, wait } = request
  return { rqid, wait: wait !== undefined, json: JSON.stringify(request) }
}

/** The request that the friend's client asks it to answer now, none for a wait. */
async function toAnswer({ run, room }: Battle) {
  const request = await run.blue.evaluate(openRequest, room)
  return request?.wait === false ? request : undefined
}

/** What the friend did. */
interface Friendly {
  drawn: number
  byDefault: number
}

/** The friend who picks at random: `nextMenu` asks it to answer while it waits. */
function atRandom(battle: Battle, count: Friendly): Battle {
  const { run, room, friend } = battle
  const flow = clientFlow(run.options.client)
  let answered: { rqid: number; at: number } | undefined
  const answer = async () => {
    const request = await toAnswer(battle)
    if (request === undefined) return
    const again = request.rqid === answered?.rqid
    if (again && Date.now() - (answered?.at ?? 0) < AGAIN_MS) return
    const choice = again ? 'default' : run.picks.friendChoice(request.json, run.random)
    if (choice === undefined) return
    answered = { rqid: request.rqid, at: Date.now() }
    count[choice.startsWith('default') ? 'byDefault' : 'drawn'] += 1
    await flow.send(run.blue, `/choose ${choice}`, room)
    log(`Blue picks ${choice}`)
  }
  return { ...battle, friend: { ...friend, sendIn: answer } }
}

/** The menu's request, and what differed between both parties at the menu and it and the other
 * player's request. */
export async function askedAt(battle: Battle & Pick<Whole, 'judge'>, menu: PageMenu) {
  const asked = await requestAt(battle, menu)
  const far = await battle.run.blue.evaluate(openRequest, battle.room)
  const { parties } = await look(battle.keys)
  const { request, log: lines, turn } = asked
  const seen = { request, far: far?.json, log: lines, parties }
  const faults = battle.judge.compare({ number: menu.number, turn }, seen)
  for (const fault of faults) log(`the parties differ: ${fault}`)
  return { ...asked, faults }
}

/** The menus of one request of a double, one Pokémon after the other; the choice that went out. */
async function doubleRound(battle: Whole, first: PageMenu): Promise<string> {
  const { run } = battle
  let round: InstanceType<typeof run.picks.DoubleRound> | undefined
  let menu = first
  for (;;) {
    const { request, log: lines } = await askedAt(battle, menu)
    round ??= new run.picks.DoubleRound(battle.party(request))
    const at = round.open(request, lines)
    const act = run.picks.randomDoubleAct(at, run.random)
    const before = await pressKeys(battle, act, `menu-${String(at.place)}`)
    const choice = round.made(at, act)
    if (choice !== undefined) return handedOut(battle, before, choice)
    menu = await secondMenu(battle, menu, before)
    battle.menus.push(menu.number)
  }
}

/** A single's menu by the keys; the choice that went out. */
async function singleRound(battle: Whole, menu: PageMenu): Promise<string> {
  const { run } = battle
  const { request } = await askedAt(battle, menu)
  const act = run.picks.wholeAct(request, run.random, battle.party(request))
  const before = await pressKeys(battle, act, 'menu')
  return handedOut(battle, before, act.choice)
}

/** What the battle's menus gave. */
interface Played {
  readonly booked: Booked[]
  readonly faults: Set<string>
  menus: number
  turn: number
}

interface Clock {
  readonly since: number
  readonly deadline: number
}

/** Plays one menu and books its picks. */
async function playMenu(battle: Whole, menu: PageMenu, played: Played, clock: Clock) {
  const { run, friend } = battle
  const doubles = runFormat(run.options.format).doubles
  const { request, turn } = await requestAt(battle, menu)
  if (turn !== played.turn) {
    const minutes = ((Date.now() - clock.since) / 60_000).toFixed(1)
    log(`turn ${String(turn)} after ${minutes} min, ${String(played.menus)} menus so far`)
  }
  played.turn = turn
  played.menus += 1
  run.times.menu(turn, Date.now())
  const first = battle.first ?? request
  battle.first = first
  for (const fault of requestFaults(first, request))
    played.faults.add(`turn ${String(turn)}: ${fault}`)
  const from = (await friend.log()).length
  const choice = doubles ? await doubleRound(battle, menu) : await singleRound(battle, menu)
  log(`Red picks ${choice}`)
  played.booked.push(...bookedOf({ request, turn, choice, from, doubles }))
}

/** A battle with the first request its menus showed, the judge of its parties, and the number of
 * each menu the game opened. */
type Whole = Battle & {
  first?: Protocol.Request
  readonly judge: ReturnType<typeof Picks.partiesJudge>
  readonly menus: number[]
}

/** Plays every menu until the battle ends; a fault ends the loop with its words. */
async function playOut(battle: Whole, first: PageMenu, played: Played): Promise<void> {
  const clock = { since: Date.now(), deadline: battle.run.deadline }
  let menu: PageMenu | 'ended' = first
  while (menu !== 'ended') {
    if (played.menus >= MOST_MENUS) throw new Error(`no winner after ${String(MOST_MENUS)} menus`)
    if (Date.now() > clock.deadline)
      throw new Error(`the run’s time ran out at turn ${String(played.turn)} (--minutes)`)
    battle.menus.push(menu.number)
    await playMenu(battle, menu, played, clock)
    menu = await nextMenu(battle)
  }
}

const listed = (words: readonly string[], fine: string): string => words.join('; ') || fine

/** The picks against the server's log, and the winner in the page's line and the game's outcome. */
async function judgeEnd(battle: Whole, played: Played): Promise<void> {
  const { run, game, keys, friend } = battle
  const { report, options, red, blue } = run
  const phase = async () => (await look(keys)).progress.phase === 'ended'
  await waitFor("the battle's end in the game", phase, END_MS)
  const line = await endLine(game)
  report.check('end', ENDED.test(line), `the page says "${line}"`)
  const lines = await friend.log()
  const judged = judgeBattle(lines, played.booked)
  const turns = `${String(judged.turns)} turns, ${String(played.menus)} menus`
  report.check('request', played.faults.size === 0, listed([...played.faults], turns))
  const differing = battle.judge.faults(battle.menus)
  report.check('parties', differing.length === 0, listed(differing, battle.judge.saw()))
  report.check('turns', judged.missing.length === 0, listed(judged.missing, turns))
  const picks = `${String(judged.picks)} picks, ${String(judged.unseen)} that no line can show`
  report.check('picks', judged.faults.length === 0, listed(judged.faults, picks))
  if (runFormat(options.format).gimmicks.includes('max')) {
    const faults = dynamaxFaults(lines, played.booked)
    const saw = 'a Dynamax by the keys, in the log of its turn'
    report.check('gimmick', faults.length === 0, listed(faults, saw))
  }
  const name = (window: Page) => clientFlow(options.client).name(window)
  const names = { near: await name(red), far: await name(blue) }
  const { outcome } = await look(keys)
  const winner = winnerFaults({ log: lines, line, outcome }, names)
  report.check('winner', winner.length === 0, listed(winner, `"${line}", ${outcome}`))
}

/** The player closes the game, and Showdown's view stands as before. */
async function closeGame({ run, room, game, before }: Battle): Promise<void> {
  const { red, report } = run
  const back = game.locator('#room-back')
  await waitFor(CLOSE, async () => (await back.textContent()) === CLOSE)
  await shot(run, 'end')
  await back.click()
  await waitFor('the close of the game', async () => (await red.locator('#irv-room').count()) === 0)
  const faults = viewFaults(before.view, await seen({ s: red, room }))
  report.check('close', faults.length === 0, faults.join('; ') || 'the scene at its place')
  await shot(run, 'closed')
}

/** The run's deadline less the time that the report takes. */
const sooner = (run: EmeraldRun): EmeraldRun => ({ ...run, deadline: run.deadline - CLOSE_MS })

/** A whole battle from its first menu to its winner, and the judgement of it. */
export async function playWhole(battle: Battle, first: PageMenu): Promise<void> {
  const count = { drawn: 0, byDefault: 0 }
  const run = sooner(battle.run)
  const whole: Whole = {
    ...atRandom({ ...battle, run }, count),
    judge: run.picks.partiesJudge(run.options.format),
    menus: [],
  }
  const played: Played = { booked: [], faults: new Set(), menus: 0, turn: 0 }
  const { report } = battle.run
  const minutes = ((whole.run.deadline - Date.now()) / 60_000).toFixed(0)
  log(
    `a whole battle: a line each turn; it gives up after ${minutes} min or ${String(MOST_MENUS)} menus`,
  )
  try {
    await playOut(whole, first, played)
    await judgeEnd(whole, played)
    await closeGame(whole)
  } finally {
    report.note(`${String(played.turn)} turns, ${String(played.menus)} menus`)
    report.note(
      `Blue picked at random ${String(count.drawn)} times, by default ${String(count.byDefault)}`,
    )
    report.note(battle.run.times.line() ?? 'seconds a turn: no two turns in a row')
  }
}
