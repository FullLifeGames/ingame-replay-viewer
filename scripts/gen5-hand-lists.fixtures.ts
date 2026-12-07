// The invented C that the hand lists' spec hands to its readers (#158): an event table each for
// moves, abilities and items with handlers of their own, and a switch over two weathers and one
// condition. It holds names alone and no number.
import type { FlowInput } from './gen5-bw2-flow.ts'

/** An event table `table` that gives each constant its adder, and the adders' C, each with its
 * count's parameter under a name of its own. */
const eventC = (
  table: string,
  count: string,
  served: Readonly<Record<string, readonly string[]>>,
): string => {
  const entries = Object.entries(served).flatMap(([handler, constants]) =>
    constants.map((constant) => `    { ${constant}, Add${handler} },`),
  )
  const adders = Object.keys(served).map(
    (handler) => `static const BattleEventHandlerEntry s${handler}[] = {
    { BTL_EVENT_INVENTED, ${handler} },
};

static const BattleEventHandlerEntry *Add${handler}(u32 *${count}) {
    *${count} = NELEMS(s${handler});
    return s${handler};
}
`,
  )
  return `static const EventAddEntry ${table}[] = {\n${entries.join('\n')}\n};\n\n${adders.join('\n')}`
}

export const HAND_LISTS_INPUT: FlowInput = {
  movesC: eventC('sMoveEventAddTable', 'priority', {
    HandlerSwap: ['MOVE_TRICK', 'MOVE_SWITCHEROO'],
    HandlerOther: ['MOVE_CURSE'],
  }),
  abilitiesC: eventC('sAbilityEventAddTable', 'packed', {
    HandlerSpiky: ['ABILITY_IRON_BARBS'],
    HandlerOther: ['ABILITY_STATIC'],
  }),
  itemsC: eventC('sItemEventAddTable', 'numHandlers', { HandlerOrb: ['ITEM_LIFE_ORB'] }),
  sideC: '',
  posC: '',
  flowC: `void WeatherHurts(BtlServerFlow *flow, u32 weather) {
    switch (weather) {
    case BTL_WEATHER_HAIL:
    case BTL_WEATHER_SANDSTORM:
        Hurt(flow);
        break;
    default:
        return;
    }
}
`,
  conditionsC: '',
}
