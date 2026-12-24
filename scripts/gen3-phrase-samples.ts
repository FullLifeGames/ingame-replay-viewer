// Samples for the pinned-tree phrase spec (P2, `gen3-phrases.test.ts`): the arguments each tagged
// template takes and the values the pinned string's placeholders take in the same scene. The
// spec renders both and holds them equal. A template that takes one Pokémon and no other value
// needs no sample: it gets the far Pokémon, which every Pokémon placeholder names by default.
import type { Mon } from '../src/gen3/text/names.ts'
import type { AnyTemplate } from '../src/gen3/text/template.ts'
import { ABILITY_TEMPLATES } from '../src/gen3/text/phrases-abilities.ts'
import { CHARGE_TEMPLATES } from '../src/gen3/text/phrases-charge.ts'
import { DYNAMAX_TEMPLATES } from '../src/gen3/text/phrases-dynamax.ts'
import { EFFECT_END_TEMPLATES } from '../src/gen3/text/phrases-effect-ends.ts'
import { EFFECT_TEMPLATES } from '../src/gen3/text/phrases-effects.ts'
import { FIELD_TEMPLATES } from '../src/gen3/text/phrases-field.ts'
import { WEATHER_TEMPLATES } from '../src/gen3/text/phrases-weather.ts'
import { FORM_TEMPLATES } from '../src/gen3/text/phrases-forms.ts'
import { GMAX_TEMPLATES } from '../src/gen3/text/phrases-gmax.ts'
import { HP_TEMPLATES } from '../src/gen3/text/phrases-hp.ts'
import { ITEM_TEMPLATES } from '../src/gen3/text/phrases-items.ts'
import { ROOM_TEMPLATES } from '../src/gen3/text/phrases-rooms.ts'
import { CANT_TEMPLATES, STATUS_TEMPLATES } from '../src/gen3/text/phrases-status.ts'
import { TURN_TEMPLATES } from '../src/gen3/text/phrases-turn.ts'
import { TYPE_TEMPLATES } from '../src/gen3/text/phrases-types.ts'
import { Z_TEMPLATES } from '../src/gen3/text/phrases-z.ts'
import { MOVE_TEMPLATES, STAT_TEMPLATES } from '../src/gen3/text/phrases.ts'
import { NAME_TEMPLATES } from '../src/gen3/text/names.ts'

/** What the game puts into a name it inserts: no-break spaces. Written here on its own. */
const nb = (text: string) => text.replaceAll(' ', ' ')

export const FAR: Mon = { side: 'far', name: nb('Machine Passage') }
const NEAR: Mon = { side: 'near', name: 'Dugtrio' }

const FAR_START = `The opposing ${nb('Machine Passage')}`
const FAR_INSIDE = `the opposing ${nb('Machine Passage')}`
const FOES = nb('The opposing')
const FOES_INSIDE = nb('the opposing')
const ERIC = nb('xX Eric')

/** Every Pokémon placeholder names the far Pokémon unless a sample says otherwise. */
export function defaultFill(placeholder: string): string | undefined {
  if (/^B_(ATK|DEF|EFF|SCR)_NAME_WITH_PREFIX$/.test(placeholder)) return FAR_START
  if (/^B_(ATK|DEF|EFF|SCR)_NAME_WITH_PREFIX2$/.test(placeholder)) return FAR_INSIDE
  if (/^B_(ATK|DEF|EFF)_TEAM1$/.test(placeholder)) return FOES
  if (/^B_(ATK|DEF|EFF)_TEAM2$/.test(placeholder)) return FOES_INSIDE
  return undefined
}

export interface Sample {
  readonly args: readonly unknown[]
  readonly fill?: Readonly<Record<string, string>>
}

/** Every tagged template, by group and name. */
export const TEMPLATE_GROUPS: Readonly<Record<string, Readonly<Record<string, AnyTemplate>>>> = {
  names: NAME_TEMPLATES,
  moves: MOVE_TEMPLATES,
  stats: STAT_TEMPLATES,
  hp: HP_TEMPLATES,
  status: STATUS_TEMPLATES,
  cant: CANT_TEMPLATES,
  field: FIELD_TEMPLATES,
  weather: WEATHER_TEMPLATES,
  rooms: ROOM_TEMPLATES,
  effects: EFFECT_TEMPLATES,
  effectEnds: EFFECT_END_TEMPLATES,
  abilities: ABILITY_TEMPLATES,
  turns: TURN_TEMPLATES,
  types: TYPE_TEMPLATES,
  items: ITEM_TEMPLATES,
  charge: CHARGE_TEMPLATES,
  z: Z_TEMPLATES,
  gmax: GMAX_TEMPLATES,
  dynamax: DYNAMAX_TEMPLATES,
  forms: FORM_TEMPLATES,
}

const withValue = (placeholder: string, value: string, ...before: unknown[]): Sample => ({
  args: [...before, value],
  fill: { [placeholder]: value },
})

const lumBerry = withValue('B_LAST_ITEM', nb('Lum Berry'), FAR)
/** Two foes of a spread move: the game inserts the second one's name alone. */
const twoFoes = withValue('B_DEF_PARTNER_NAME', 'Dugtrio', FAR)
const rockSlide = withValue('B_CURRENT_MOVE', nb('Rock Slide'), FAR)

export const SAMPLES: Readonly<Record<string, Sample>> = {
  'moves.usedMove': withValue('B_BUFF3', nb('Rock Slide'), FAR),
  'moves.hitCount': { args: [3], fill: { B_BUFF1: '3', B_BUFF2: 's' } },
  'moves.superEffectiveOnTwo': twoFoes,
  'moves.notVeryEffectiveOnTwo': twoFoes,
  'moves.extremelyEffectiveOnTwo': twoFoes,
  'moves.mostlyIneffectiveOnTwo': twoFoes,
  'stats.rose': {
    args: [FAR, nb('Sp. Atk'), nb(' sharply')],
    fill: { B_BUFF1: nb('Sp. Atk'), B_BUFF2: nb(' sharply') },
  },
  'stats.fell': {
    args: [FAR, 'Attack', nb('harshly ')],
    fill: { B_BUFF1: 'Attack', B_BUFF2: nb('harshly ') },
  },
  'stats.itemRose': {
    args: [FAR, nb('Berserk Gene'), 'Attack', nb(' sharply')],
    fill: { B_LAST_ITEM: nb('Berserk Gene'), B_BUFF1: 'Attack', B_BUFF2: nb(' sharply') },
  },
  'stats.itemFell': {
    args: [FAR, nb('Room Service'), 'Speed', ''],
    fill: { B_LAST_ITEM: nb('Room Service'), B_BUFF1: 'Speed', B_BUFF2: '' },
  },
  'stats.heightened': withValue('B_BUFF1', 'Attack', FAR),
  'stats.wontRise': withValue('B_BUFF1', 'Speed', FAR),
  'stats.wontFall': withValue('B_BUFF1', nb('Sp. Def'), FAR),
  'hp.revived': withValue('B_BUFF1', nb('Iron Valiant')),
  'hp.trapped': withValue('B_BUFF1', nb('Fire Spin'), FAR),
  'hp.item': withValue('B_LAST_ITEM', nb('Shell Bell'), FAR),
  'hp.ability': {
    args: [NEAR, FAR, nb('Rough Skin')],
    fill: { B_ATK_NAME_WITH_PREFIX: 'Dugtrio', B_BUFF1: nb('Rough Skin') },
  },
  'hp.leftovers': withValue('B_LAST_ITEM', 'Leftovers', FAR),
  'hp.wish': { args: [FAR], fill: { B_BUFF1: FAR_START } },
  'status.itemParalysis': lumBerry,
  'status.itemPoison': lumBerry,
  'status.itemBurn': lumBerry,
  'status.itemFreeze': lumBerry,
  'status.itemSleep': lumBerry,
  'status.itemConfusion': withValue('B_LAST_ITEM', nb('Persim Berry'), FAR),
  'cant.taunt': rockSlide,
  'cant.disabled': rockSlide,
  'field.challenged': withValue('B_LINK_OPPONENT1_NAME', ERIC),
  'field.sentOut': {
    args: [ERIC, FAR.name],
    fill: { B_LINK_OPPONENT1_NAME: ERIC, B_BUFF1: FAR.name },
  },
  'field.sentOutTwo': {
    args: [ERIC, FAR.name, NEAR.name],
    fill: {
      B_LINK_OPPONENT1_NAME: ERIC,
      B_OPPONENT_MON1_NAME: FAR.name,
      B_OPPONENT_MON2_NAME: NEAR.name,
    },
  },
  'field.go': withValue('B_BUFF1', FAR.name),
  'field.goTwo': {
    args: [FAR.name, NEAR.name],
    fill: { B_PLAYER_MON1_NAME: FAR.name, B_PLAYER_MON2_NAME: NEAR.name },
  },
  'field.comeBack': withValue('B_BUFF1', FAR.name),
  'field.withdrew': {
    args: [ERIC, FAR.name],
    fill: { B_LINK_OPPONENT1_NAME: ERIC, B_BUFF1: FAR.name },
  },
  'field.spikes': { args: [FOES_INSIDE] },
  'field.stealthRock': { args: [FOES_INSIDE] },
  'field.toxicSpikes': { args: [FOES_INSIDE] },
  'field.toxicSpikesAbsorbed': { args: [FOES_INSIDE] },
  'field.stealthRockCleared': { args: [FOES_INSIDE] },
  'field.reflect': { args: [FOES_INSIDE] },
  'field.lightScreen': { args: [FOES_INSIDE] },
  'field.auroraVeil': { args: [FOES_INSIDE] },
  'field.safeguard': { args: [FOES] },
  'field.reflectGone': { args: [FOES] },
  'field.lightScreenGone': { args: [FOES] },
  'field.safeguardGone': { args: [FOES] },
  'field.tailwind': { args: [FOES_INSIDE] },
  'field.tailwindEnds': { args: [FOES] },
  'field.woreOff': withValue('B_BUFF1', nb('Light Screen'), FOES),
  'gmax.steelsurge': { args: [FOES_INSIDE] },
  'gmax.steelsurgeGone': { args: [FOES_INSIDE] },
  'gmax.vineLash': { args: [FOES] },
  'gmax.cannonade': { args: [FOES] },
  'gmax.wildfire': { args: [FOES] },
  'gmax.volcalith': { args: [FOES] },
  'effects.perish': withValue('B_BUFF1', '3', FAR),
  'effects.stockpiled': withValue('B_BUFF1', '2', FAR),
  'effects.cursed': { args: [NEAR, FAR], fill: { B_ATK_NAME_WITH_PREFIX: 'Dugtrio' } },
  'effectEnds.freed': withValue('B_BUFF1', nb('Fire Spin'), FAR),
  'effects.disabled': withValue('B_BUFF1', nb('Body Slam'), FAR),
  'effects.transformed': withValue('B_BUFF1', 'Tyranitar', FAR),
  'effects.terastallized': withValue('B_BUFF1', 'Fairy', FAR),
  'effects.megaReacting': {
    args: [FAR, 'Venusaurite', ERIC],
    fill: { B_LAST_ITEM: 'Venusaurite', B_ATK_TRAINER_NAME: ERIC },
  },
  'effects.megaEvolved': withValue('B_BUFF1', 'Venusaur', FAR),
  'effects.megaWish': { args: [ERIC, FAR], fill: { B_ATK_TRAINER_NAME: ERIC } },
  'effects.celebrated': withValue('B_PLAYER_NAME', ERIC),
  'effectEnds.tookAttack': withValue('B_BUFF1', nb('Future Sight'), FAR),
  'effectEnds.bufferEnds': withValue('B_BUFF1', 'Taunt', FAR),
  'effects.inLoveWith': { args: [FAR, NEAR], fill: { B_SCR_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'effects.tookAim': { args: [FAR, NEAR], fill: { B_DEF_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'effects.snatched': { args: [FAR, NEAR], fill: { B_SCR_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'effects.switchedStat': withValue('B_BUFF1', 'Speed', FAR),
  'effects.copiedStats': { args: [FAR, NEAR], fill: { B_EFF_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'effects.squeezed': { args: [FAR, NEAR], fill: { B_SCR_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'effects.wrapped': { args: [FAR, NEAR], fill: { B_SCR_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'effects.clamped': { args: [FAR, NEAR], fill: { B_SCR_NAME_WITH_PREFIX: 'Dugtrio' } },
  'effects.poltergeist': lumBerry,
  'abilities.boosterEnergy': {
    args: [FAR, nb('Booster Energy'), nb('Quark Drive')],
    fill: { B_LAST_ITEM: nb('Booster Energy'), B_SCR_ABILITY: nb('Quark Drive') },
  },
  'abilities.imposter': { args: [FAR, NEAR], fill: { B_DEF_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'types.changedType': withValue('B_BUFF1', 'Ice', FAR),
  'types.changedTypeWith': withValue('B_BUFF1', 'Water', FAR),
  'types.typeChangedTo': withValue('B_BUFF1', 'Electric', FAR),
  'types.reflectedType': { args: [FAR, NEAR], fill: { B_DEF_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'types.typeAdded': withValue('B_BUFF1', 'Ghost', FAR),
  'items.stole': {
    args: [NEAR, FAR, 'Leftovers'],
    fill: { B_ATK_NAME_WITH_PREFIX: 'Dugtrio', B_BUFF2: FAR_INSIDE, B_LAST_ITEM: 'Leftovers' },
  },
  'items.obtained': withValue('B_BUFF1', nb('Choice Band'), FAR),
  'items.knockedOff': {
    args: [NEAR, FAR, nb('Choice Band')],
    fill: { B_ATK_NAME_WITH_PREFIX: 'Dugtrio', B_LAST_ITEM: nb('Choice Band') },
  },
  'items.frisked': withValue('B_LAST_ITEM', 'Leftovers', FAR),
  'items.flung': withValue('B_LAST_ITEM', 'Leftovers', FAR),
  'items.redCard': { args: [FAR, NEAR], fill: { B_ATK_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'items.hungOn': withValue('B_LAST_ITEM', nb('Focus Sash'), FAR),
  'items.gemActivated': withValue('B_LAST_ITEM', nb('Fire Gem'), FAR),
  'items.berryWeakened': withValue('B_LAST_ITEM', nb('Chople Berry'), FAR),
  'items.ejected': withValue('B_LAST_ITEM', nb('Eject Button'), FAR),
  'items.whiteHerb': withValue('B_LAST_ITEM', nb('White Herb'), FAR),
  'items.destinyKnot': withValue('B_LAST_ITEM', nb('Destiny Knot'), FAR),
  'items.actsFaster': withValue('B_BUFF1', nb('Custap Berry'), FAR),
  'items.acquired': withValue('B_ATK_ABILITY', 'Mummy', FAR),
  'items.traced': {
    args: [FAR, nb('Sand Stream')],
    fill: { B_BUFF1: FAR_INSIDE, B_BUFF2: nb('Sand Stream') },
  },
  'turns.switchedPlaces': { args: [FAR, NEAR], fill: { B_SCR_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'turns.readyToHelp': { args: [FAR, NEAR], fill: { B_DEF_NAME_WITH_PREFIX2: 'Dugtrio' } },
  'turns.protectsTeam': {
    args: [nb('Wide Guard'), FOES_INSIDE],
    fill: { B_CURRENT_MOVE: nb('Wide Guard') },
  },
  'charge.tookTarget': { args: [FAR, NEAR], fill: { B_DEF_NAME_WITH_PREFIX2: 'Dugtrio' } },
}
