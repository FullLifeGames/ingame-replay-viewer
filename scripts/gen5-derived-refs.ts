// The derived table's row of the refs that a replay's run reads at every mark
// (gen5-derived-table.ts): each party slot's mon ID (gen5-moment-party.ts), HP and maximum
// (gen5-moment-hp.ts).
import type { BattleNumbers } from '../src/gen5/bw2-numbers.ts'
import { hpRefs } from './gen5-moment-hp.ts'
import { partyRefs } from './gen5-moment-party.ts'

/** One party slot per side for the moment's refs, at addresses of the run's own. */
const PARTY_START = {
  near: { client: 1, slots: 0x02180010, mons: [{ monId: 20, species: 1 }] },
  far: { client: 2, slots: 0x02180100, mons: [{ monId: 40, species: 4 }] },
}

export const partyAndHpRefs = (numbers: { readonly battle: BattleNumbers }) => [
  ...partyRefs({ parties: PARTY_START }, numbers),
  ...hpRefs({ parties: PARTY_START }, numbers),
]
