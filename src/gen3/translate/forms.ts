// Form changes (#65): in Gen 3 only Castform's Forecast changes a form in battle. The game plays
// `BattleScript_BattlerFormChangeWithString`: the ability pop-up (the cause's pop-up, as for any
// event an ability causes), flushtextbox, the change with `B_ANIM_FORM_CHANGE` (FORM_CHANGE), then
// "X transformed!". The weather's end turns Castform back with the same scene and its base
// species. Showdown logs no change back when Castform leaves the field; the ROM's switch-in takes
// the species of the team table again, and live play turns the party's Pokémon back as it leaves
// (`formeOver`). A change by another cause plays the same scene and names
// the fallback. A lasting change (#171) plays its ability's scene instead (`lasting-forms.ts`), and
// the Tera formes' change stands between the two Tera lines (#203, `form-scenes.ts`).
//
// A Terastallization (#88, #89) plays `BattleScript_Terastallization`: flushtextbox, "X is
// storing energy!", TERA with the game's number of the type, which plays the two animations and
// leaves the tint and the type's mark, then "X terastallized into the T type!". The charge plays
// right after the first line (PRINT_WAIT none, #146). A type the game lacks keeps both lines at
// PRINT's own wait and names a mechanic fallback. A Hangry Morpeko keeps its forme from then on
// (#258), and no line of Showdown says so: a lasting FORM_CHANGE into the forme it has, which draws
// nothing, tells the ROM's party slot before TERA, so each later entry shows it.
//
// A Mega Evolution (#125, #126) plays `BattleScript_MegaEvolution`: flushtextbox, "X's stone is
// reacting to P's Mega Ring!", MEGA_EVOLVE, then "X has Mega Evolved into Mega S!". Rayquaza takes
// `BattleScript_WishMegaEvolution`, whose wish line comes first in place of the stone's. The form
// change and the Mega mark are MEGA_EVOLVE, which plays the game's Mega animation; a Mega that
// comes back keeps its form, since the ROM keeps the species of a party slot that Mega Evolved. A
// forme the game lacks keeps both lines and names the form fallback.
import { Dex, toID } from '@pkmn/dex'

import { formByCauseDetail } from '../../script/details'
import type { Effect, PlacedRef, PokemonRef } from '../../script/types'
import { teraTypeGap } from '../fallbacks'
import { speciesOf, typeOf } from '../tables/lookup'
import { formChanged, megaEvolving, terastallizing } from '../text/phrases-effects'
import { type Context, type EventOf, sameMon } from './context'
import { changeLook } from './form-scenes'
import { lastingFormChange } from './lasting-forms'
import { LINE_WAITS } from './line-wait'

const FORECAST = 'forecast'

const isForecast = (cause: Effect | undefined) =>
  cause?.kind === 'ability' && toID(cause.name) === FORECAST

function notByForecast(species: string, cause: Effect | undefined) {
  const forecast = Dex.abilities.get(FORECAST).name
  return { kind: 'form', detail: formByCauseDetail(species, cause?.name, forecast) } as const
}

export function formChange(event: EventOf<'formChange'>, ctx: Context): void {
  if (event.lasting === true) {
    lastingFormChange(event, ctx)
    return
  }
  const { who, line, species, cause } = event
  const side = ctx.positionOf(who)
  const found = speciesOf(species)
  ctx.note(line, found.fallback)
  if (!isForecast(cause)) ctx.note(line, notByForecast(species, cause))
  ctx.emit(line, { op: 'flushTextBox' })
  ctx.emit(line, { op: 'formChange', side, species: found.number, look: 'change', lasting: false })
  ctx.print(line, formChanged(ctx.mon(who)))
}

/**
 * The change into a Tera forme (Ogerpon, Terapagos) stands between "storing energy" and the Tera
 * animation (`BattleScript_TeraFormChange`). Showdown logs it right after the Terastallization; the
 * change plays here, and its own event is played whole.
 */
function playTeraForme(who: PokemonRef, ctx: Context): void {
  const next = ctx.near(1)
  if (next?.kind !== 'formChange' || next.scene !== 'tera' || !sameMon(next.who, who)) return
  ctx.playedWhole.add(next)
  changeLook(next, 'none', ctx)
}

const HUNGER_SWITCH = 'hungerswitch'

/** The last change by Hunger Switch of `who` since it came in. */
function hungerOf(who: PokemonRef, { script, at }: Context): EventOf<'formChange'> | undefined {
  const last = script.events
    .slice(0, at)
    .findLast(
      (event) =>
        (event.kind === 'switchIn' || event.kind === 'formChange') && sameMon(event.who, who),
    )
  return last?.kind === 'formChange' && toID(last.cause?.name ?? '') === HUNGER_SWITCH
    ? last
    : undefined
}

/** Whether a Terastallization keeps `change`: Hunger Switch's forme, unless it is its own or a
 * copy's. */
const staysAtTera = ({ who, species }: EventOf<'formChange'>, ctx: Context) =>
  Dex.species.get(species).battleOnly === ctx.revealed(who).species

/** Keeps the forme that Hunger Switch gave `who`. */
function keepHangry({ who, line }: EventOf<'terastallize'>, ctx: Context): void {
  const change = hungerOf(who, ctx)
  if (change !== undefined && staysAtTera(change, ctx)) {
    changeLook({ ...change, line }, 'none', ctx)
  }
}

/** The last change of the form of `who` since it came in, and whether a Terastallization came
 * after it. */
function lastChange(who: PokemonRef, { script, at }: Context) {
  let tera = false
  for (const event of script.events.slice(0, at).toReversed()) {
    if (event.kind === 'switchIn' && sameMon(event.who, who)) return undefined
    if (event.kind === 'formChange' && sameMon(event.who, who)) return { change: event, tera }
    tera ||= event.kind === 'terastallize' && sameMon(event.who, who)
  }
  return undefined
}

/** The change of a forme of the battle that `who` stands in: its last one since it came in, unless
 * that one lasts or its Terastallization kept it. */
function formeOfBattle(who: PokemonRef, ctx: Context): EventOf<'formChange'> | undefined {
  const last = lastChange(who, ctx)
  if (last === undefined || last.change.lasting === true) return undefined
  const { change, tera } = last
  const hunger = toID(change.cause?.name ?? '') === HUNGER_SWITCH
  return tera && hunger && staysAtTera(change, ctx) ? undefined : change
}

/** The species `who` has off the field: its last lasting forme, or its own. */
function speciesOffField(who: PokemonRef, ctx: Context): string {
  const { script, at } = ctx
  const lasting = script.events
    .slice(0, at)
    .findLast(
      (event) => event.kind === 'formChange' && event.lasting === true && sameMon(event.who, who),
    )
  return lasting?.kind === 'formChange' ? lasting.species : ctx.revealed(who).species
}

/**
 * In live play, as `who` leaves the field: a forme of the battle ends with no line, and the party
 * list shows the Pokémon at the next menu (#259). So its party's Pokémon turns back, which draws
 * nothing. The game does the same by itself (FORM_CHANGE_BATTLE_SWITCH_OUT). A replay opens no party
 * list and keeps its bytes.
 */
export function formeOver(who: PlacedRef, line: number, ctx: Context): void {
  if (ctx.options.live !== true) return
  const change = formeOfBattle(who, ctx)
  if (change === undefined) return
  const species = speciesOf(speciesOffField(who, ctx)).number
  if (species === speciesOf(change.species).number) return
  const side = ctx.positionOf(who)
  ctx.emit(line, { op: 'formChange', side, species, look: 'none', lasting: false })
}

export function terastallize(event: EventOf<'terastallize'>, ctx: Context): void {
  const { who, line, type } = event
  const [storing, into] = terastallizing(ctx.mon(who), type)
  const teraType = typeOf(type)
  ctx.emit(line, { op: 'flushTextBox' })
  ctx.print(line, storing, teraType === undefined ? undefined : LINE_WAITS.teraStoring)
  playTeraForme(who, ctx)
  keepHangry(event, ctx)
  if (teraType === undefined) ctx.note(line, teraTypeGap(type))
  else ctx.emit(line, { op: 'tera', side: ctx.positionOf(who), teraType })
  ctx.print(line, into)
}

export function megaEvolve(event: EventOf<'megaEvolve'>, ctx: Context): void {
  const { who, line, species, item } = event
  const trainer = ctx.player(who.side).text
  const [reacting, evolved] = megaEvolving(ctx.mon(who), item, trainer, species)
  const found = speciesOf(species)
  ctx.emit(line, { op: 'flushTextBox' })
  ctx.print(line, reacting)
  ctx.note(line, found.fallback)
  if (found.fallback === undefined) {
    ctx.emit(line, { op: 'megaEvolve', side: ctx.positionOf(who), species: found.number })
  }
  ctx.print(line, evolved)
}
