// Which battle client and which setup index is the player's and which the opponent's (#93), from
// pokebw2 at its pin. A battle style's setup (BtlMain_SetupAloneSingle, and the double's
// BtlMain_SetupAloneDouble, #167) creates each client with BattleClient_Create, whose `clientId` names the client and whose `isAI` tells the
// opponent's from the player's. The trainer battle's setup (BtlSetup_SetTrainer1v1Single) loads
// the trainer at its `client` in the setup's per-client arrays, and BtlSetup_LoadPlayerParty and
// BtlSetup_LoadGameData put the player's party and info at the player's. Part of
// build/gen5/bw2.json; the errors name roles and show no number.
import type { Sides } from '../src/gen5/bw2-numbers.ts'
import { bodyOf, literal, stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'

/** The setups of the battle styles the backend plays, by style. */
export const SETUPS = {
  single: 'BtlMain_SetupAloneSingle',
  double: 'BtlMain_SetupAloneDouble',
} as const

const CREATE = 'BattleClient_Create'
const TRAINER_SETUP = 'BtlSetup_SetTrainer1v1Single'
const LOAD_TRAINER = 'BtlSetup_LoadTrainer'
const LOAD_PARTY = 'BtlSetup_LoadPlayerParty'
const LOAD_GAME_DATA = 'BtlSetup_LoadGameData'

function number(text: string | undefined, what: string): number {
  const found = text === undefined ? undefined : literal(text)
  if (found === undefined) throw bw2Error(`${what} is no plain number`)
  return found
}

/** How often a thing meant once stands, in words: an error shows no count. */
const notOnce = (count: number): string => (count === 0 ? 'never' : 'more than once')

/** The text inside the parentheses that open at `open`, split at the commas outside nested
 * parentheses and brackets. */
function argsAt(text: string, open: number): string[] {
  const args: string[] = []
  let depth = 0
  let start = open + 1
  for (let i = open; i < text.length; i += 1) {
    const char = text[i] ?? ''
    if ('([{'.includes(char)) depth += 1
    if (')]}'.includes(char)) depth -= 1
    if (depth === 0) return [...args, text.slice(start, i).trim()]
    if (depth === 1 && char === ',') {
      args.push(text.slice(start, i).trim())
      start = i + 1
    }
  }
  throw bw2Error('a parenthesis of the source is never closed')
}

/** The arguments of every call of `fn` in `text`, a declaration's parameters among them. */
const callsOf = (text: string, fn: string): string[][] =>
  [...text.matchAll(new RegExp(`\\b${fn}\\s*\\(`, 'g'))].map((match) =>
    argsAt(text, match.index + match[0].length - 1),
  )

/** The parameter names of the first declaration of `fn`: the one whose every parameter has a
 * type before its name. */
function paramNames(source: string, fn: string): string[] {
  const declared = callsOf(source, fn).find((params) =>
    params.every((param) => /[\w*]\s*[\s*]\s*\w+$/.test(param)),
  )
  if (declared === undefined) throw bw2Error(`no declaration of ${fn} names its parameters`)
  return declared.map((param) => /(\w+)$/.exec(param)?.[1] ?? '')
}

function paramIndex(names: readonly string[], fn: string, name: string): number {
  const at = names.indexOf(name)
  if (at < 0) throw bw2Error(`${fn} has no parameter ${name}`)
  return at
}

/** The one side whose `isAI` is `ai`; throws when `setup` creates none or more than one. */
function oneClient(
  created: readonly { client: number; ai: boolean }[],
  ai: boolean,
  setup: string,
): number {
  const found = created.filter((entry) => entry.ai === ai)
  const [first] = found
  if (found.length !== 1 || first === undefined) {
    const role = ai ? "the opponent's" : "the player's"
    const clients = found.length === 0 ? 'no client' : 'more than one client'
    throw bw2Error(`${setup} creates ${clients} as ${role}`)
  }
  return first.client
}

const CLIENT_SLOT = new RegExp(`\\bclients\\[([^\\]]+)\\]\\s*=\\s*${CREATE}\\s*\\(`, 'g')

/** The player's client and the opponent's, as the battle style's setup function `setup` creates
 * them: each at its own slot of the main module's clients, the player's not the AI. */
export function setupClients(mainC: string, clientH: string, setup: string): Sides {
  const names = paramNames(stripComments(clientH), CREATE)
  const id = paramIndex(names, CREATE, 'clientId')
  const ai = paramIndex(names, CREATE, 'isAI')
  const body = stripComments(bodyOf(mainC, `${setup}(`))
  const created = [...body.matchAll(CLIENT_SLOT)].map((match) => {
    const args = argsAt(body, match.index + match[0].length - 1)
    const client = number(args[id], `${CREATE}'s clientId`)
    if (number(match[1], 'a client slot') !== client) {
      throw bw2Error(`${setup} puts a client at another client's slot`)
    }
    return { client, ai: number(args[ai], `${CREATE}'s isAI`) !== 0 }
  })
  return { player: oneClient(created, false, setup), opponent: oneClient(created, true, setup) }
}

/** The index of the one assignment `pattern` matches in `fn`'s body. */
function onlyIndex(source: string, fn: string, pattern: RegExp, what: string): number {
  const found = [...bodyOf(source, `${fn}(`).matchAll(pattern)]
  const [first] = found
  if (found.length !== 1 || first === undefined) {
    throw bw2Error(`${fn} sets ${what} ${notOnce(found.length)}`)
  }
  return number(first[1], what)
}

/** The opponent's index in the trainer battle's setup: the `client` it loads the trainer at,
 * whose element of `party` it loads the trainer's party into. */
function trainerIndex(source: string): number {
  const names = paramNames(source, LOAD_TRAINER)
  const calls = callsOf(bodyOf(source, `${TRAINER_SETUP}(`), LOAD_TRAINER)
  const [args] = calls
  if (calls.length !== 1 || args === undefined) {
    throw bw2Error(`${TRAINER_SETUP} calls ${LOAD_TRAINER} ${notOnce(calls.length)}`)
  }
  const client = number(args[paramIndex(names, LOAD_TRAINER, 'client')], `${LOAD_TRAINER}'s client`)
  const party = args[paramIndex(names, LOAD_TRAINER, 'party')] ?? ''
  const element = /^&\s*\w+->party\[([^\]]+)\]$/.exec(party)?.[1]
  if (number(element, `${LOAD_TRAINER}'s party`) !== client) {
    throw bw2Error(`${TRAINER_SETUP} loads the trainer's party outside its client's element`)
  }
  return client
}

/** Each side's index in the setup's per-client arrays (party, playerInfo, trainers), as the
 * trainer battle's setup fills them. */
export function setupIndices(setupC: string): Sides {
  const source = stripComments(setupC)
  const opponent = trainerIndex(source)
  const party = /\b\w+->party\[([^\]]+)\]\s*=(?!=)/g
  const player = onlyIndex(source, LOAD_PARTY, party, "the player's party")
  const info = /\b\w+->playerInfo\[([^\]]+)\]\s*=\s*GetGameDataPlayerInfo\s*\(/g
  if (onlyIndex(source, LOAD_GAME_DATA, info, "the player's info") !== player) {
    throw bw2Error(`${LOAD_GAME_DATA} puts the player's info outside the player's party element`)
  }
  if (player === opponent) throw bw2Error("the setup puts the trainer at the player's element")
  return { player, opponent }
}

/** Throws unless the player's client is the one the setup names as the player's
 * (`fieldSituation.playerClientId` in BtlSetup_LoadGameData), which the battle takes over. */
export function checkPlayerClient(clients: Sides, setupC: string): void {
  const named = /\bfieldSituation\.playerClientId\s*=\s*([^;]+);/g
  const id = onlyIndex(stripComments(setupC), LOAD_GAME_DATA, named, 'playerClientId')
  if (id !== clients.player) {
    throw bw2Error(
      `the setup's playerClientId is not the client ${SETUPS.single} creates as the player's`,
    )
  }
}
