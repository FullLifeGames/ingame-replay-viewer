// A party member of the streams that scripts/rom-shot-stream.ts and scripts/rom-shot-two-turn.ts
// write with the stream encoder: full HP, level 100, not shiny, the species' name as nickname.
import type { StreamMon } from '../src/gen3/stream/instructions.ts'
import { speciesOf } from '../src/gen3/tables/lookup.ts'

export function monOf(name: string, gender: StreamMon['gender']): StreamMon {
  const species = speciesOf(name)
  return { species: species.number, maxHp: 100, level: 100, gender, shiny: false, nickname: name }
}
