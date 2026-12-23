// The floor a replay plays on (#219): each kind of format has a group of the game's backgrounds,
// and the replay's ID picks one of them, so a replay keeps its floor on every play, from either
// side and after a jump. The table of groups is the one place that says which kind gets which.
import type { BattleScript } from '../script/events'
import { type FormatKind, formatKind } from '../script/format-group'
import { idNumber } from '../script/replay-id'
import type { Background } from './stream/instructions'

/** The floors of each kind. A background stands in one group, and the first is the kind's own. */
export const FLOORS: Readonly<Record<FormatKind, readonly [Background, ...Background[]]>> = {
  ou: ['sidney', 'phoebe', 'glacia', 'drake', 'champion'],
  ubers: ['groudon', 'kyogre', 'rayquaza'],
  random: ['grass', 'longGrass', 'sand', 'mountain', 'cave', 'water', 'pond', 'underwater'],
  doubles: ['gym', 'leader'],
  other: ['frontier', 'building', 'plain', 'magma', 'aqua'],
}

/**
 * The floor of the replay `id`, its password part left out; without an ID the first floor of the
 * battle's kind.
 */
export function backgroundOf(
  script: Pick<BattleScript, 'format' | 'doubles'>,
  id?: string,
): Background {
  const floors = FLOORS[formatKind(script)]
  if (id === undefined) return floors[0]
  return floors[idNumber(id) % floors.length] as Background
}
