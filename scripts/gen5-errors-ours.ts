// The calls in messages of src/gen5/'s errors that print no number of pokebw2, for the errors'
// check (gen5-errors.ts).
import type { OurCalls } from './gen5-errors.ts'

/** By reason: each module below src/gen5/ with a call's text, or with `*` for all its calls. */
export const OUR_CALLS: OurCalls = {
  "the log's own line": [
    'backend/battle-state.ts String(line)',
    'backend/blocks.ts String(line)',
    'backend/effect-names.ts String(line)',
    'backend/effect-testing.ts String(at)',
    'backend/party-state.ts String(event.line)',
    'backend/printed.ts String(line)',
    'backend/rules.ts String(event.line)',
  ],
  "a block's name with its log lines": ['replay-plan.ts labelOf(block)'],
  "the log's generation and the generations that our backend plays": [
    'backend/replay.ts String(PLAYED_GENS[0])',
    'backend/replay.ts String(PLAYED_GENS.at(-1))',
    'backend/replay.ts String(gen)',
    'backend/ruled-set.ts String(gen)',
  ],
  "a count of the log's team, or a Pokémon's place in it": [
    'backend/party-state.ts String(missing)',
    'backend/party-state.ts String(order.length)',
    'backend/replay.ts String(held)',
    'backend/slots.ts String(ref.index)',
    'backend/slots.ts String(slot)',
    'backend/teams.ts String(index)',
    'battle-mons.ts String(i)',
    'direct-party.ts String(i)',
  ],
  'a name of @pkmn, or words about one': [
    'backend/battle-state.ts speciesOf(script, ref)',
    'backend/name-cuts.ts monNameWhat(side, mon.species)',
    'backend/names.ts squashed(nature.name)',
    'backend/party-state.ts backRefusal(party, event)',
    'backend/party-state.ts inRefusal(party, event.who)',
    'backend/party-state.ts speciesOf(script, event.replaces)',
    'backend/party-state.ts speciesOf(script, held)',
  ],
  "a name of pokebw2's or ours": [
    'macro.ts String(from)',
    'macro.ts String(to)',
    "pkm-members.ts at.join('.')",
    'routine-layout.ts ROUTINE_PIECES.slice(0, i).find((earlier) => meet(layout[earlier], at))',
    "routine-order.ts unknown.join(', ')",
  ],
  "a character's place in a name": ['game-string.ts String(i)'],
  'a place in the arguments or bytes that our code hands in': [
    'ram-write.ts String(i)',
    'server-cmd.ts String(field.arg)',
    'server-cmd.ts String(i)',
  ],
  "a replay's version": [
    'replay-plan.ts String(GEN5_REPLAY_VERSION)',
    'replay-plan.ts String(replay.version)',
  ],
  'the HP of a Pokémon in the battle': [
    'moment.ts String(after)',
    'moment.ts String(hp)',
    'moment.ts String(maxHp)',
  ],
  'the shiny flag, true or false': ['pkm-fields.ts String(shiny)'],
  "the DS's own addresses, and one outside its main RAM, where pokebw2 has none": [
    'main-ram.ts hex(MAIN_RAM_START + MAIN_RAM_SIZE - 1)',
    'main-ram.ts hex(MAIN_RAM_START)',
    'main-ram.ts hex(address)',
  ],
  "the size of the visitor's file and of a DS header": [
    'nds-header.ts String(HEADER_SIZE)',
    'nds-header.ts String(bytes.length)',
  ],
  "the archives of EmulatorJS's cores, which hold nothing of the game": [
    'lzma.ts *',
    'lzma2.ts *',
    'seven-zip-files.ts *',
    'seven-zip-header.ts *',
    'seven-zip-reader.ts *',
    'seven-zip.ts *',
  ],
}
