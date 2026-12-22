// The Gen 5 backend's hand lists held to pokebw2's handler tables (#158). A list such as
// SWAP_MOVES names what the backend plays by one sequence, since one handler of the game serves
// them all. Each list stands here with that handler, and the check names what a list lacks and what
// it holds beside the handler, by @pkmn's IDs, so it shows no number of pokebw2.
import { RAISERS } from '../src/gen5/backend/ability-raises.ts'
import {
  POPUP_HEALS,
  ROUGH_SKIN,
  SHOWN,
  STAT_GUARDS,
  SUN_DAMAGE,
} from '../src/gen5/backend/abilities.ts'
import { OWN_LINES } from '../src/gen5/backend/ability-status.ts'
import { DRAWS } from '../src/gen5/backend/absorb.ts'
import { BINDING_MOVES } from '../src/gen5/backend/binding.ts'
import { SUN_SKIPS } from '../src/gen5/backend/charge.ts'
import { CHARGE_STARTS } from '../src/gen5/backend/charge-lines.ts'
import { EJECT_ITEMS } from '../src/gen5/backend/eject-button.ts'
import { GEN5_STATUS, GEN5_WEATHER } from '../src/gen5/backend/effect-names.ts'
import { FIELD_EFFECTS } from '../src/gen5/backend/field-effects.ts'
import { DAMAGE_LINES as WEATHER_DAMAGE_LINES, GUARDS, HAZARDS } from '../src/gen5/backend/field.ts'
import {
  BERRIES,
  CONFUSION_BERRIES,
  DAMAGE_LINES as ITEM_DAMAGE_LINES,
  PLUCK_MOVES,
} from '../src/gen5/backend/items.ts'
import { ATTENTION_MOVES, SIDE_GUARDS } from '../src/gen5/backend/move-effects.ts'
import { effectId, type EffectKind, gen5 } from '../src/gen5/backend/names.ts'
import {
  DAMAGE_LINES as STATUS_DAMAGE_LINES,
  ORB_LINES,
  TEAM_CURES,
} from '../src/gen5/backend/status.ts'
import { SWAP_MOVES, THIEVES } from '../src/gen5/backend/swap.ts'
import { SYNCHRONIZE } from '../src/script/synchronize.ts'
import { stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { bodyText, type FlowInput } from './gen5-bw2-flow.ts'
import {
  ABILITY_TABLE,
  type EventTable,
  ITEM_TABLE,
  MOVE_TABLE,
  servedBy,
} from './gen5-bw2-handler-moves.ts'

/** One hand list: its name and module, the names it holds, and the names pokebw2 gives. */
export interface HandList {
  readonly list: string
  readonly held: Iterable<string>
  readonly game: (sources: FlowInput) => readonly string[]
}

const TABLES: Readonly<Record<EffectKind, { role: keyof FlowInput; table: EventTable }>> = {
  ability: { role: 'abilitiesC', table: ABILITY_TABLE },
  item: { role: 'itemsC', table: ITEM_TABLE },
  move: { role: 'movesC', table: MOVE_TABLE },
}

/** @pkmn's ID of a constant such as MOVE_SOLAR_BEAM, and the constant where @pkmn has none. */
const idOf = (kind: EffectKind, constant: string): string =>
  effectId(kind, constant.slice(constant.indexOf('_') + 1)) ?? constant

/** The IDs of what `handlers` serve in their event table; throws on a handler that serves none. */
export const servedIds =
  (kind: EffectKind, ...handlers: readonly string[]): HandList['game'] =>
  (sources) => {
    const { role, table } = TABLES[kind]
    const code = stripComments(sources[role])
    return handlers.flatMap((handler) => {
      const constants = servedBy(code, table, handler)
      if (constants.length === 0) throw bw2Error(`${handler} serves nothing of ${table}`)
      return constants.map((constant) => idOf(kind, constant))
    })
  }

/** The names of `constants` that have a case of their own in the function `fn`. */
export const casesOf =
  (role: keyof FlowInput, fn: string, constants: Iterable<readonly [string, string | undefined]>) =>
  (sources: FlowInput): string[] => {
    const cases = [...bodyText(sources[role], fn).matchAll(/\bcase (\w+):/g)].map(([, one]) => one)
    return [...constants]
      .filter(([, constant]) => constant !== undefined && cases.includes(constant))
      .map(([name]) => name)
  }

const CONDITIONS = Object.entries(GEN5_STATUS).map(
  ([name, { condition }]) => [name, condition] as const,
)

/** The handlers at BTL_EVENT_CHARGE_START that take their user out of sight (IsSemiInvulnMove):
 * five set the flag themselves, Sky Drop's through ServerControl_SkyDropCatch. */
const HIDING_CHARGES = [
  'HandlerFly',
  'HandlerDig',
  'HandlerDive',
  'HandlerBounce',
  'HandlerShadowForce',
  'HandlerSkyDropGrab',
]

export const HAND_LISTS: readonly HandList[] = [
  {
    list: 'SHOWN in abilities.ts',
    held: Object.keys(SHOWN),
    game: servedIds('ability', 'HandlerMoldBreakerMemberIn', 'HandlerPressureMemberIn'),
  },
  {
    list: 'ROUGH_SKIN in abilities.ts',
    held: ROUGH_SKIN,
    game: servedIds('ability', 'HandlerRoughSkin'),
  },
  {
    list: 'STAT_GUARDS in abilities.ts',
    held: STAT_GUARDS,
    game: servedIds('ability', 'HandlerClearBodyGuard'),
  },
  {
    list: 'POPUP_HEALS in abilities.ts',
    held: POPUP_HEALS,
    game: servedIds(
      'ability',
      'HandlerPoisonHeal',
      'HandlerDrySkinWeather',
      'HandlerRainDish',
      'HandlerIceBody',
    ),
  },
  {
    list: 'SUN_DAMAGE in abilities.ts',
    held: SUN_DAMAGE,
    game: servedIds('ability', 'HandlerDrySkinWeather', 'HandlerSolarPowerWeather'),
  },
  {
    list: 'OWN_LINES in ability-status.ts',
    held: Object.keys(OWN_LINES),
    game: servedIds('ability', 'HandlerPoisonTouch'),
  },
  {
    list: 'SYNCHRONIZE in src/script/synchronize.ts',
    held: [SYNCHRONIZE],
    game: servedIds('ability', 'HandlerSynchronize'),
  },
  {
    list: 'DAMAGE_LINES in items.ts',
    held: Object.keys(ITEM_DAMAGE_LINES),
    game: servedIds('item', 'HandlerLifeOrbReaction', 'HandlerRockyHelmet'),
  },
  {
    list: 'BERRIES in items.ts',
    held: BERRIES,
    game: servedIds(
      'item',
      'HandlerSitrusBerryUse',
      'HandlerCustapBerryUse',
      'HandlerLumBerryUse',
      'HandlerOranBerryUse',
      'HandlerFigyBerryUse',
      'HandlerWikiBerryUse',
      'HandlerMagoBerryUse',
      'HandlerAguavBerryUse',
      'HandlerIapapaBerryUse',
      'HandlerCherryBerryUse',
      'HandlerChestoBerryUse',
      'HandlerPechaBerryUse',
      'HandlerRawstBerryUse',
      'HandlerAspearBerryUse',
      'HandlerPersimBerryUse',
      'HandlerSalacBerry',
      'HandlerLiechiBerry',
      'HandlerPetayaBerry',
    ),
  },
  {
    list: 'CONFUSION_BERRIES in items.ts',
    held: CONFUSION_BERRIES,
    game: servedIds('item', 'HandlerLumBerryUse', 'HandlerPersimBerryUse'),
  },
  {
    list: 'EJECT_ITEMS in eject-button.ts',
    held: EJECT_ITEMS,
    game: servedIds('item', 'HandlerEjectButtonUse'),
  },
  { list: 'PLUCK_MOVES in items.ts', held: PLUCK_MOVES, game: servedIds('move', 'HandlerPluck') },
  {
    list: 'ORB_LINES in status.ts',
    held: Object.keys(ORB_LINES),
    game: servedIds('item', 'HandlerToxicOrb', 'HandlerFlameOrb'),
  },
  {
    list: "the Gems of @pkmn's data in hit-items.ts",
    held: [...gen5.items].filter((item) => item.isGem).map(({ id }) => id),
    game: servedIds('item', 'HandlerGemEnd'),
  },
  { list: 'SWAP_MOVES in swap.ts', held: SWAP_MOVES, game: servedIds('move', 'HandlerTrick') },
  { list: 'THIEVES in swap.ts', held: THIEVES, game: servedIds('move', 'HandlerThief') },
  {
    list: 'TEAM_CURES in status.ts',
    held: Object.keys(TEAM_CURES),
    game: servedIds('move', 'HandlerHealBell', 'HandlerAromatherapy'),
  },
  {
    list: 'HAZARDS in field.ts',
    held: Object.keys(HAZARDS),
    game: servedIds('move', 'HandlerStealthRock', 'HandlerSpikes'),
  },
  {
    list: 'GUARDS in field.ts',
    held: Object.keys(GUARDS),
    game: servedIds(
      'move',
      'HandlerReflect',
      'HandlerSafeguard',
      'HandlerLightScreen',
      'HandlerTailwind',
    ),
  },
  {
    list: 'FIELD_EFFECTS in field-effects.ts',
    held: Object.keys(FIELD_EFFECTS),
    game: servedIds(
      'move',
      'HandlerTrickRoom',
      'HandlerGravity',
      'HandlerWonderRoom',
      'HandlerMagicRoom',
    ),
  },
  {
    list: 'DRAWS in absorb.ts',
    held: DRAWS,
    game: servedIds('ability', 'HandlerLightningRodStart'),
  },
  {
    list: 'SIDE_GUARDS in move-effects.ts',
    held: Object.keys(SIDE_GUARDS),
    game: servedIds('move', 'HandlerWideGuard', 'HandlerQuickGuard'),
  },
  {
    list: 'ATTENTION_MOVES in move-effects.ts',
    held: ATTENTION_MOVES,
    game: servedIds('move', 'HandlerFollowMeTextSet'),
  },
  {
    list: 'RAISERS in ability-raises.ts',
    held: RAISERS,
    game: servedIds(
      'ability',
      'HandlerDownload',
      'HandlerSpeedBoost',
      'HandlerDefiant',
      'HandlerJustified',
      'HandlerRattled',
    ),
  },
  {
    list: 'BINDING_MOVES in binding.ts',
    held: Object.keys(BINDING_MOVES),
    game: servedIds('move', 'HandlerBindTextSet'),
  },
  {
    list: 'CHARGE_STARTS in charge-lines.ts',
    held: Object.keys(CHARGE_STARTS),
    game: servedIds(
      'move',
      ...HIDING_CHARGES,
      'HandlerRazorWindCharge',
      'HandlerSkyAttack',
      'HandlerSkullBash',
      'HandlerFreezeShock',
      'HandlerSolarBeamCharge',
    ),
  },
  {
    list: 'the moves of CHARGE_STARTS that hide their user in charge-lines.ts',
    held: Object.keys(CHARGE_STARTS).filter((move) => CHARGE_STARTS[move]?.hides),
    game: servedIds('move', ...HIDING_CHARGES),
  },
  {
    list: 'the moves of CHARGE_STARTS that take their user into the air in charge-lines.ts',
    held: Object.keys(CHARGE_STARTS).filter((move) => CHARGE_STARTS[move]?.hides === 'air'),
    game: servedIds('move', 'HandlerFly', 'HandlerBounce', 'HandlerSkyDropGrab'),
  },
  {
    list: 'SUN_SKIPS in charge.ts',
    held: SUN_SKIPS,
    game: servedIds('move', 'HandlerSolarBeamSunCheck'),
  },
  {
    list: 'DAMAGE_LINES in field.ts',
    held: Object.keys(WEATHER_DAMAGE_LINES),
    game: casesOf('flowC', 'ServerControl_WeatherDamage', Object.entries(GEN5_WEATHER)),
  },
  {
    list: 'DAMAGE_LINES in status.ts',
    held: Object.keys(STATUS_DAMAGE_LINES),
    game: casesOf('conditionsC', 'GetConditionDamageMessage', CONDITIONS),
  },
]

/** What `list` lacks of the game's names, and what it holds beside them, each as a line. */
export function handListFaults({ list, held, game }: HandList, sources: FlowInput): string[] {
  const [ours, theirs] = [new Set(held), new Set(game(sources))]
  return [
    ...[...theirs].filter((name) => !ours.has(name)).map((name) => `${list} lacks ${name}`),
    ...[...ours]
      .filter((name) => !theirs.has(name))
      .map((name) => `${list} holds ${name} too many`),
  ]
}
