import { describe, expect, it } from 'vitest'

import { weatherPlaces, weatherNow, type WeatherInput } from './gen5-room-scenery-weather'

// Invented sources: pokebw2's names, with members in an order of their own.
const INPUT: WeatherInput = {
  clientC: 'struct BtlClient {\n    u32 lamps[3];\n    BtlField *field;\n    u32 cmdProc;\n};\n',
  calcH: '',
  actionH: '',
  fieldC: 'struct BtlField {\n    u16 kites;\n    u32 weatherTurns;\n    u32 weather;\n};\n',
}
const CONSTANTS = { BTL_WEATHER_NONE: 9, BTL_WEATHER_RAIN: 4, CONDITION_BURN: 4 }
const [CLIENT, FIELD] = [0x02200000, 0x02210000]

// Scene: the near client keeps the field of the battle, whose weather a change must leave.
describe('the weather that the near client keeps', () => {
  const places = weatherPlaces(INPUT)
  const ram = (weather: number) => {
    const words = new Map([
      [CLIENT + 12, FIELD],
      [FIELD + 4, 5],
      [FIELD + 8, weather],
    ])
    return (address: number) => words.get(address) ?? 0
  }

  it('reads it by name, with its turns', () => {
    expect(weatherNow(places, CONSTANTS, CLIENT, ram(4))).toEqual({
      weather: 'rain',
      weatherTurns: 5,
    })
    expect(weatherNow(places, CONSTANTS, CLIENT, ram(9)).weather).toBe('')
  })

  it('throws on a weather without a name', () => {
    expect(() => weatherNow(places, CONSTANTS, CLIENT, ram(7))).toThrow('no name for the weather')
  })
})
