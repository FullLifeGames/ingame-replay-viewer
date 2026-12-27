// What a Pokémon of the player's held before it copied its foe (#262): a page that never saw Team
// Preview gets the copied moves in its place. A species with Imposter in the library learns
// Transform and nothing else (own-copy.test.ts holds it to the learnsets), so its own move is sure
// once the log shows it transformed. Game-neutral.
import { Dex, toID } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

type RequestMon = Protocol.Request.Pokemon

/** Whether a Pokémon of `species` can only have held Transform. */
export const transformsOnly = (species: string): boolean =>
  Object.values(Dex.species.get(species).abilities).includes('Imposter')

/** Whether the log shows that `mon` transformed. */
function transformed(log: string, { ident }: RequestMon): boolean {
  const [side = '', name = ''] = ident.split(': ')
  return log.split('\n').some((line) => {
    const [, kind, who = ''] = line.split('|')
    return kind === '-transform' && who.startsWith(side) && who.endsWith(`: ${name}`)
  })
}

/** `mon` with its own move, where `log` shows that it copied others; else `mon` itself. */
export function ownCopy(mon: RequestMon, log: string): RequestMon {
  const own = toID('Transform')
  const isOwn = mon.moves.length === 1 && mon.moves[0] === own
  if (isOwn || !transformsOnly(mon.speciesForme) || !transformed(log, mon)) return mon
  return { ...mon, moves: [own] as RequestMon['moves'] }
}
