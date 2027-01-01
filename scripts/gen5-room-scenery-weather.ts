// The weather as Black 2's near client keeps it in live play (#273), for the run with the sceneries
// in Showdown's battle room: the client points at the field of the battle, and a server command of
// the page's sets the weather there. Both places come from the pinned checkout by name.
import type { ReadRam } from '../src/gen5/ram-check.ts'
import { ACTION_SOURCES } from './gen5-bw2-action.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { checkedLayout } from './gen5-bw2-struct.ts'

/** The files of the weather's places, by role. */
export const WEATHER_SOURCES = {
  clientC: ACTION_SOURCES.clientC,
  calcH: 'include/battle/btl_calc.h',
  actionH: ACTION_SOURCES.actionH,
  fieldC: 'src/battle/btl_field.c',
}

/** The texts of WEATHER_SOURCES by role. */
export type WeatherInput = Record<keyof typeof WEATHER_SOURCES, string>

interface WeatherPlaces {
  readonly field: number
  readonly weather: number
  readonly turns: number
}

const offsetIn = (source: string, struct: string, member: string): number =>
  checkedLayout(source, struct, [member], member).fields[member]?.offset ?? 0

export const weatherPlaces = ({
  clientC,
  calcH,
  actionH,
  fieldC,
}: WeatherInput): WeatherPlaces => ({
  field: offsetIn([clientC, calcH, actionH].join('\n'), 'BtlClient', 'field'),
  weather: offsetIn(fieldC, 'BtlField', 'weather'),
  turns: offsetIn(fieldC, 'BtlField', 'weatherTurns'),
})

const PREFIX = 'BTL_WEATHER_'

/** The weather's name among `constants`, '' for none, and the turns that the command set. */
export function weatherNow(
  places: WeatherPlaces,
  constants: Readonly<Record<string, number>>,
  client: number,
  read: ReadRam,
): { weather: string; weatherTurns: number } {
  const field = read(client + places.field, 4)
  const held = read(field + places.weather, 4)
  const name = Object.keys(constants).find(
    (each) => each.startsWith(PREFIX) && constants[each] === held,
  )
  if (name === undefined) throw bw2Error('no name for the weather that the client keeps')
  const weather = name.slice(PREFIX.length).toLowerCase()
  return {
    weather: weather === 'none' ? '' : weather,
    weatherTurns: read(field + places.turns, 4),
  }
}
