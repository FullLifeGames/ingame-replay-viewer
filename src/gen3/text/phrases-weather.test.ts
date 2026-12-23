// The weathers' lines, each weather's and the primal weathers' (#227).
import { describe, expect, it } from 'vitest'

import { primalOf, weatherText } from './phrases-weather'
import { sceneOf } from './testing'

describe('weather (P1)', () => {
  it.each([
    ['|-weather|RainDance', 'It started to rain!'],
    [
      '|-weather|Sandstorm|[from] ability: Sand Stream|[of] p2a: Tyranitar',
      'A sandstorm kicked up!',
    ],
    ['|-weather|SunnyDay', 'The sunlight turned harsh!'],
    ['|-weather|Hail', 'It started to hail!'],
    ['|-weather|RainDance\n|-weather|RainDance|[upkeep]', 'Rain continues to fall.'],
    ['|-weather|Sandstorm\n|-weather|Sandstorm|[upkeep]', 'The sandstorm is raging.'],
    ['|-weather|SunnyDay\n|-weather|SunnyDay|[upkeep]', 'The sunlight is strong.'],
    ['|-weather|Hail\n|-weather|Hail|[upkeep]', 'The hail is crashing down.'],
    ['|-weather|RainDance\n|-weather|none', 'The rain stopped.'],
    ['|-weather|Sandstorm\n|-weather|none', 'The sandstorm subsided.'],
    ['|-weather|SunnyDay\n|-weather|none', 'The sunlight faded.'],
    ['|-weather|Hail\n|-weather|none', 'The hail stopped.'],
    ['|-weather|Snowscape', 'It started to snow!'],
    ['|-weather|Snowscape\n|-weather|Snowscape|[upkeep]', 'Snow continues to fall.'],
    ['|-weather|Snowscape\n|-weather|none', 'The snow stopped.'],
  ])('words %j', (lines, text) => {
    const { last } = sceneOf('weather', ...lines.split('\n'))
    expect(weatherText(last.weather, last.phase)).toEqual({ text })
  })

  it.each([
    ['|-weather|PrimordialSea', 'A heavy rain began to fall!'],
    ['|-weather|PrimordialSea\n|-weather|PrimordialSea|[upkeep]', 'Rain continues to fall.'],
    ['|-weather|PrimordialSea\n|-weather|none', 'The heavy rain has lifted!'],
    ['|-weather|DesolateLand', 'The sunlight turned extremely harsh!'],
    ['|-weather|DesolateLand\n|-weather|DesolateLand|[upkeep]', 'The sunlight is strong.'],
    ['|-weather|DesolateLand\n|-weather|none', 'The extremely harsh sunlight faded!'],
    ['|-weather|DeltaStream', 'Mysterious strong winds are protecting Flying-type Pokémon!'],
    [
      '|-weather|DeltaStream\n|-weather|DeltaStream|[upkeep]',
      'The mysterious strong winds blow on regardless!',
    ],
    ['|-weather|DeltaStream\n|-weather|none', 'The mysterious strong winds have dissipated!'],
  ])('words the primal weather of %j (#227)', (lines, text) => {
    const { last } = sceneOf('weather', ...lines.split('\n'))
    expect(weatherText(last.weather, last.phase)).toEqual({ text })
  })

  it('knows what each primal weather says to a move, by either spelling of its condition', () => {
    expect(primalOf('Desolate Land')).toEqual({
      keeps: 'sunNotLessened',
      stops: 'The Water-type attack evaporated in the extremely harsh sunlight!',
    })
    expect(primalOf('primordialsea')?.stops).toBe(
      'The Fire-type attack fizzled out in the heavy rain!',
    )
    expect(primalOf('deltastream')).toEqual({ keeps: 'windsBlowOn' })
    expect(primalOf('Sandstorm')).toBeUndefined()
  })
})
