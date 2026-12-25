// Emerald's menus without the page, for the specs of the gimmicks (#252): the CHOOSE that a request
// opens, and what follows the player's end of it. The page plays Gen 9 alone, so a Dynamax reaches
// its menus through here.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { chooseOf } from '../../gen3/live-choose'
import { startOrder } from '../../gen3/live-pick'
import type { PlacePick } from '../../live/answer'
import type { LiveMirror } from '../wasm/live-channel'
import { type Menu, stepAfter } from './emerald-menus'
import type { RoundStep } from './emerald-round'

/** How the player ended a menu, as the live block says it. */
export type Ended = Pick<LiveMirror, 'end' | 'slot' | 'gimmick' | 'target'>

/** The menu that `request` opens past `picks`, for the player who brought `team` whole. */
export function menuOf(
  request: Protocol.Request,
  team: readonly PokemonSet[],
  picks: readonly PlacePick[] = [],
) {
  const choose = chooseOf(request, startOrder(team, request), { picks })
  if (choose === undefined) throw new Error('the request opens no menu')
  const menu: Menu = {
    choose: { op: 'choose', ...choose },
    round: { request, log: '', picks },
    spent: false,
  }
  const near = team.map(({ species }) => ({ species }))
  const party = { near, brought: team.map((_, slot) => slot) }
  return {
    choose,
    ends: (ended: Ended): RoundStep =>
      stepAfter(menu, ended as LiveMirror, party as unknown as Parameters<typeof stepAfter>[2]),
  }
}
