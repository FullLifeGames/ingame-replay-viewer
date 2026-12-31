// The foe's party as Black 2 holds it at a menu of a Random Battle (#269): each battle Pokémon of the
// far side in the server's order, the one in front first, with the form and the sex of the sealed
// party Pokémon that it points to, which give its picture. gen5-live-random-foes.ts compares them.
import { nameOfNumber } from '../src/gen5/backend/names.ts'
import { clientOf } from '../src/gen5/backend/slots.ts'
import { offsetOf, partyMons, waitingServer } from '../src/gen5/battle-mons.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { MAIN_RAM_START } from '../src/gen5/main-ram.ts'
import { openPkm } from '../src/gen5/pkm-cipher.ts'
import { readPkm } from '../src/gen5/pkm-fields.ts'
import { pkmFormat } from '../src/gen5/pkm-members.ts'
import { type GamePage, ramOf } from './gen5-live-page.ts'
import type { GameFoe } from './gen5-live-random-foes.ts'

const SEXES = { male: 'M', female: 'F', none: 'N' } as const

/** The far side's party in main RAM; `server` of the battle's one server, which `at` keeps. */
export async function gameFoes(
  page: GamePage,
  numbers: Bw2Numbers,
  at: { server?: number },
): Promise<GameFoe[]> {
  const { ram, read } = await ramOf(page)
  at.server ??= waitingServer(ram, numbers)
  const { battle } = numbers
  const size = numbers.pkm.layouts.PartyPkm?.size ?? 0
  const pointer = offsetOf(battle.mon, 'core.src', 'BattleMon')
  const far = clientOf(battle.single, 'far')
  return partyMons(read, at.server, battle, far).map((mon) => {
    const start = read(mon.address + pointer, 4) - MAIN_RAM_START
    const { plain } = openPkm(ram.slice(start, start + size), numbers.pkm)
    const pkm = readPkm(plain, pkmFormat(numbers))
    return {
      species: nameOfNumber('species', mon.species) ?? String(mon.species),
      form: pkm.form,
      level: mon.level,
      gender: SEXES[pkm.gender],
      hp: mon.hp,
      maxHp: mon.maxHp,
    }
  })
}
