// The battle structs of the pinned pokebw2 checkout that lead from the server to the Pokémon
// (#72): laid out by gen5-bw2-struct.ts, the long ones only up to the last member we read, whose
// offset does not depend on the members after it. The Pokémon's move slots and move count (#241)
// and what a foe's join writes (#269) are among them. Also the single battle's clients, the
// client at each position (#77) and the player's client and the opponent's (#93), from its setup,
// and the same of the double battle with BTL_POS_NONE (#167); the battle's constants and the
// mon-ID rule (#106). Part of build/gen5/bw2.json.
import type { BattleNumbers, BattleSetup } from '../src/gen5/bw2-numbers.ts'
import { JOIN_MEMBERS, JOIN_MOVE_MEMBERS } from '../src/gen5/foe-join.ts'
import {
  bodyOf,
  defineValue,
  definesByPrefix,
  enumAround,
  literal,
  stripComments,
} from './gen5-bw2-c.ts'
import { SETUPS, setupClients } from './gen5-bw2-clients.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { monIdRule } from './gen5-bw2-mon-ids.ts'
import { checkedLayout, firstMember, structLayout } from './gen5-bw2-struct.ts'

/** The sources read: btl_server.c and .h, btl_main.c and .h, btl_client.h, btl_pokeparam.h,
 * btl_pospoke.h and the battle's constants. */
export interface BattleSources {
  serverC: string
  serverH: string
  mainC: string
  mainH: string
  clientH: string
  pokeparamH: string
  posH: string
  battleH: string
}

/** The prefixes of the battle's constants the backend names: the weathers, a battle Pokémon's
 * conditions (the side's and the field's start otherwise), its stats and stat stages, and the
 * type effectiveness a hit on a Substitute carries (ServerControl_DamageSubstitute). */
export const CONSTANT_PREFIXES = ['BTL_WEATHER_', 'CONDITION_', 'BATTLEMON_', 'TYPE_EFFECTIVENESS_']

const WAIT_SELECT = 'BTL_SERVER_ACTION_SEQ_WAIT_SELECT'
const MON_CORE = 'BattleMonCore core'
/** What the page reads and writes of a move slot: what a foe's join fills (#269), the true move and
 * the one in use with their PP, and the flag that joins the two (#241). */
const MOVE_SLOT = [...JOIN_MOVE_MEMBERS, 'linked']

function value(text: string, setup: string, what: string): number {
  const found = literal(text)
  if (found === undefined) throw bw2Error(`${setup} sets ${what} to no plain number`)
  return found
}

const COUNT = /\bclientCount\s*=\s*([^;]+);/g
const POSITION = /\bposClientIds\[([^\]]+)\]\s*=\s*([^;]+);/g

/** The client at each position, by position; throws on a position the setup skips. */
function positions(body: string, setup: string): number[] {
  const posClientIds: number[] = []
  for (const [, pos = '', client = ''] of body.matchAll(POSITION)) {
    posClientIds[value(pos, setup, 'a position')] = value(client, setup, 'posClientIds')
  }
  const skipped = [...posClientIds.keys()].filter((pos) => posClientIds[pos] === undefined)
  if (skipped.length > 0) throw bw2Error(`${setup} skips a position`)
  return posClientIds
}

/** The client count, the client at each position, and the player's client and the opponent's,
 * as the setup function `setup` assigns them, each client of the count at `perClient`
 * positions. */
function battleSetup(sources: BattleSources, setup: string, perClient: number): BattleSetup {
  const body = stripComments(bodyOf(sources.mainC, `${setup}(`))
  const counts = [...body.matchAll(COUNT)].map((match) => match[1] ?? '')
  const [count] = counts
  if (counts.length !== 1 || count === undefined) {
    throw bw2Error(`${setup} sets clientCount not exactly once`)
  }
  const clientCount = value(count, setup, 'clientCount')
  const posClientIds = positions(body, setup)
  for (let client = 0; client < clientCount; client += 1) {
    const at = posClientIds.filter((id) => id === client).length
    if (at !== perClient) {
      throw bw2Error(`${setup} puts a client of the count at too few or too many positions`)
    }
  }
  const clients = setupClients(sources.mainC, sources.clientH, setup)
  if ([clients.player, clients.opponent].some((client) => client >= clientCount)) {
    throw bw2Error(`${setup} creates the player's or the opponent's client outside the count`)
  }
  return { clientCount, posClientIds, clients }
}

/** The Pokémon up to its form, which follows its move count, with every member that a foe's join
 * writes and the pointer it follows (#269), and one of its move slots (#241). */
function monMembers(pokeparamH: string): Pick<BattleNumbers, 'mon' | 'moveWork'> {
  const slots = ['moves', ...MOVE_SLOT.map((member) => `moves.${member}`)]
  const members = ['core.src', ...JOIN_MEMBERS, ...slots]
  return {
    mon: checkedLayout(pokeparamH, 'BattleMon', members, 'form'),
    moveWork: checkedLayout(pokeparamH, 'BattleMoveWork', MOVE_SLOT),
  }
}

export function battleNumbers(sources: BattleSources): BattleNumbers {
  const { serverC, serverH, mainC, mainH, pokeparamH, battleH } = sources
  const first = firstMember(pokeparamH, 'BattleMon')
  if (first !== MON_CORE) throw bw2Error(`BattleMon starts with a member other than ${MON_CORE}`)
  const waitSelectSeq = enumAround(serverC, WAIT_SELECT)[WAIT_SELECT]
  if (waitSelectSeq === undefined) throw bw2Error(`no value for ${WAIT_SELECT}`)
  return {
    server: structLayout(serverH, 'BtlServer', 'pokeCon'),
    mainModule: structLayout(mainH, 'BtlMainModule', 'server'),
    pokeCon: structLayout(mainH, 'BtlPokeCon'),
    party: structLayout(mainH, 'BattleParty'),
    monCore: structLayout(pokeparamH, 'BattleMonCore', 'monId'),
    ...monMembers(pokeparamH),
    waitSelectSeq,
    single: battleSetup(sources, SETUPS.single, 1),
    double: battleSetup(sources, SETUPS.double, 2),
    posNone: defineValue(sources.posH, 'BTL_POS_NONE'),
    monIds: monIdRule(mainC),
    constants: Object.fromEntries(
      CONSTANT_PREFIXES.flatMap((prefix) => Object.entries(definesByPrefix(battleH, prefix))),
    ),
  }
}
