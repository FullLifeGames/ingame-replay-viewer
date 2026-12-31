// The derived numbers of the table (scripts/gen5-derived-table.ts) that our code fixes: equal on
// both sides whatever pokebw2 holds, so the derivations' check (scripts/gen5-derived.ts) skips
// them by derivation, check and role key. Each carries its reason.
import { orderOffset } from '../src/gen5/routine-order.ts'
import type { OursDerived } from './gen5-derived.ts'

const ROUTINE_RUNS = ['takeover(ENTRY)', 'park(ENTRY)', 'directEntry(ENTRY, GAUGE)']
const COUNTS = ['partyChecks(ENTRY)', 'park(ENTRY)', 'directEntry(ENTRY, GAUGE)']

const PARTIES = ['partyWrites(ENTRY)', 'park(ENTRY)', 'directEntry(ENTRY, GAUGE)']
const PARKS = ['park(ENTRY)', 'directEntry(ENTRY, GAUGE)']
const REPLAY_PLAN = 'replayPlan(REPLAY_NUMBERS, ADAPTER_NUMBERS)'
const OPEN_MENU = 'openMenu(MENU_NUMBERS)'
const JUMP = 'jumpSteps(SKIP)'
const CHANGE = 'scenerySteps(SCENERY)'
const JOIN = 'joinWrites(BATTLE)'
const TEXT_BOX = 'textBox(REPLAY_NUMBERS.textBox)'

const ROUTES = ['newGameRoute(PLACES)', 'continueRoute(TRAINER)', 'trainerRoute(PLACES, TRAINER)']

/** The numbers in written bytes that our code fixes (#158). */
const OURS_WRITTEN: readonly Omit<OursDerived, 'key'>[] = [
  {
    derivations: ['takeover(ENTRY)', 'directEntry(ENTRY, GAUGE)'],
    check: /^routine code$/,
    reason: "the routine's code: ROUTINE is our build, the same on both sides",
  },
  {
    derivations: [CHANGE],
    check: /^scenery code$/,
    reason: "the scenery routine's code: ROUTINE holds our build, the same on both sides",
  },
  {
    derivations: [CHANGE],
    check: /^idleEffectTimer$/,
    reason: "the count to the camera's next idle play, which the change starts anew",
  },
  {
    derivations: PARKS,
    check: /^go$/,
    reason: "the block's go word, which the page sets once the park is read back",
  },
  {
    derivations: PARTIES,
    check: /^(player|opponent)\.party\.pkms\[\d+\]$/,
    reason: "the sealed Pokémon's bytes, which the table makes up for both sides",
  },
  {
    derivations: PARTIES,
    check: /^(player|opponent)\.party\.(count|slotExists)$/,
    reason: "the parties' length, and a bit for each of their Pokémon",
  },
  {
    derivations: PARKS,
    check: /^(player\.name|opponent\.name( length)?)$/,
    reason: "a trainer's name of the table and its length; the guard holds CHAR_EOM behind it",
  },
  {
    derivations: PARKS,
    check: /^fieldSituation\.env\.hour$/,
    reason: "the hour of a lit background's light: BACKGROUND_HOUR of background.ts, noon",
  },
  {
    derivations: [TEXT_BOX, REPLAY_PLAN],
    check: /^core\.strbuf( length)?$/,
    reason: "the printed block's page and its length; the guard holds CHAR_EOM behind it",
  },
  {
    derivations: [REPLAY_PLAN, OPEN_MENU, JUMP],
    check: /^(returnData|returnSize)$/,
    reason: 'the reply a command clears, as BtlAdapter_SetCmd does',
  },
  {
    derivations: [REPLAY_PLAN, JUMP],
    check: /^sendCmd\.size$/,
    reason: "the length of the block's packed bytes, whose widths say nothing alone",
  },
  {
    derivations: [OPEN_MENU],
    check: /^cmdLimitTime$/,
    reason: 'the limit our page writes: any value but 0 closes the menu, and 0 lets the next stay',
  },
  {
    derivations: [OPEN_MENU],
    check: /^sendCmd\.size$/,
    reason: "the length of a menu's data: a byte per position to fill, or nothing",
  },
  {
    derivations: ['moveWrites(BATTLE)'],
    check: /^(surface\.(id|pp|maxPP)|linked|moveCount)$/,
    reason: "the table's own moves with their PP and count, and the 0 that unlinks a copied slot",
  },
  {
    derivations: [JOIN],
    check:
      /^((truth|surface)\.(id|pp|maxPP|ppUp)|core\.(exp|species|maxHP|hp|baseAbility|level|baseAttack))$/,
    reason: "the table's own foe with its move, by @pkmn's numbers, and the empty slots' 0",
  },
  {
    derivations: [JOIN],
    check: /^(attack|defense|spAttack|spDefense|speed|ability|weight|moveCount)$/,
    reason: "the table's own foe, its stats, weight and ability by @pkmn's numbers",
  },
]

/** The derived numbers that our code fixes, equal on both sides whatever pokebw2 holds. */
export const OURS_DERIVED: readonly OursDerived[] = [
  {
    derivations: [JOIN],
    check: /^PartyPkm$/,
    key: 'address',
    reason: "the party Pokémon's address, which the table makes up for both sides",
  },
  {
    derivations: ROUTINE_RUNS,
    check: /^routine code at \d+$/,
    key: 'oneOf',
    reason: "the routine's code words: ROUTINE is our build, the same on both sides",
  },
  {
    derivations: ROUTINE_RUNS,
    check: new RegExp(`^routine block at ${String(orderOffset('go'))}$`),
    key: 'oneOf',
    reason: "the block's go word, which the page writes clear before the routine runs",
  },
  ...['oneOf', 'noneOf'].map((key) => ({
    derivations: ROUTINE_RUNS,
    check: /^stage$/,
    key,
    reason: "the routine's stages, ROUTINE_STAGES of our C file",
  })),
  {
    derivations: ROUTINE_RUNS,
    check: /^manager\.queued$/,
    key: 'noneOf',
    reason: 'a queued proc: the word holds no null pointer',
  },
  {
    derivations: COUNTS,
    check: /^(player|opponent)\.party\.count$/,
    key: 'oneOf',
    reason: "a side's count: empty before the park, the parties' length after it",
  },
  {
    derivations: PARKS,
    check: /^fieldSituation\.env\.hour$/,
    key: 'oneOf',
    reason: "the hour of a lit background's light: BACKGROUND_HOUR of background.ts, noon",
  },
  {
    derivations: ['battleRefs(CHECK_NUMBERS)'],
    check: /^(sCommMode|returned)$/,
    key: 'oneOf',
    reason: "the battle checks' clear words: a local battle, a command not yet answered",
  },
  {
    derivations: [REPLAY_PLAN, OPEN_MENU, JUMP],
    check: /^returned$/,
    key: 'value',
    reason: "the write that hands a command over clears returned, as BtlAdapter_SetCmd's last step",
  },
  {
    derivations: ROUTES,
    check: /^(player|field) [xz]$/,
    key: 'address',
    reason: "the player's tile, read at addresses of the routes' own (route.ts, trainer-route.ts)",
  },
  ...['oneOf', 'atMost'].map((key) => ({
    derivations: ROUTES,
    step: /^(lookout-row|plaza|stairs-foot|lookout-top|gate-column|gate-road)$/,
    check: /^player [xz]$/,
    key,
    reason: "a row or a column of the routes' own, read from RAM on the way, not generated",
  })),
  {
    derivations: ['partyRefs(PARTY_NUMBERS)'],
    check: /^(near|far)\.slot\d+(\.hp|\.maxHp)?$/,
    key: 'address',
    reason: "a slot's address, read from the run's RAM: the same start on both sides",
  },
  ...['oneOf', 'bytes', 'value'].map((key) => ({
    derivations: [JUMP],
    check: /^(recPlayer\.skipTarget|recPlayer\.skipCount|skipTarget|muteSE)$/,
    key,
    reason: "the skip's target and count, 0 before a jump and 1 in it, and the mute cleared",
  })),
  {
    derivations: [CHANGE],
    check: /^scenery stage$/,
    key: 'oneOf',
    reason: "the scenery routine's last stage, SCENERY_STAGES of our C file",
  },
  ...OURS_WRITTEN.map((one) => ({ ...one, key: 'bytes' })),
]
