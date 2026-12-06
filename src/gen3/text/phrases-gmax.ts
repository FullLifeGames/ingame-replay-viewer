// Phrases for the G-Max Moves' side effects (#171). G-Max Steelsurge lays its hazard with
// `BattleScript_MoveEffectSteelsurge` and hurts at a switch-in by `gDmgHazardsStringIds`; G-Max
// Vine Lash, Cannonade, Wildfire and Volcalith say their start from
// `gDamageNonTypesStartStringIds` and hurt each turn by `gDamageNonTypesDmgStringIds`, both by the
// move's type (`ChooseDamageNonTypesString`). Their timer ends with no line.
import type { Side } from '../../script/types'
import { type Mon, nameAtStart, nameInside, teamAtStart, teamInside } from './names'
import { tagged } from './template'

export const GMAX_TEMPLATES = {
  steelsurge: tagged('STRINGID_SHARPSTEELFLOATS', (team: string) => {
    return `Sharp-pointed pieces of steel started floating around ${team} Pokémon!`
  }),
  vineLash: tagged('STRINGID_TEAMTRAPPEDWITHVINES', (Team: string) => {
    return `${Team} Pokémon got trapped with vines!`
  }),
  cannonade: tagged('STRINGID_TEAMCAUGHTINVORTEX', (Team: string) => {
    return `${Team} Pokémon got caught in a vortex of water!`
  }),
  wildfire: tagged('STRINGID_TEAMSURROUNDEDBYFIRE', (Team: string) => {
    return `${Team} Pokémon were surrounded by fire!`
  }),
  volcalith: tagged('STRINGID_TEAMSURROUNDEDBYROCKS', (Team: string) => {
    return `${Team} Pokémon became surrounded by rocks!`
  }),
  // The game names B_DEF, the last move's target at a switch-in; the line names the one it hurts.
  steelsurgeHurt: tagged('STRINGID_SHARPSTEELDMG', (who: Mon) => {
    return `The sharp steel bit into ${nameInside(who)}!`
  }),
  vineLashHurt: tagged('STRINGID_PKMNHURTBYVINES', (who: Mon) => {
    return `${nameAtStart(who)} is hurt by G-Max Vine Lash's ferocious beating!`
  }),
  cannonadeHurt: tagged('STRINGID_PKMNHURTBYVORTEX', (who: Mon) => {
    return `${nameAtStart(who)} is hurt by G-Max Cannonade's vortex!`
  }),
  wildfireHurt: tagged('STRINGID_PKMNBURNINGUP', (who: Mon) => {
    return `${nameAtStart(who)} is burning up within G-Max Wildfire's flames!`
  }),
  volcalithHurt: tagged('STRINGID_PKMNHURTBYROCKSTHROWN', (who: Mon) => {
    return `${nameAtStart(who)} is hurt by rocks thrown out by G-Max Volcalith!`
  }),
  // `gRemoveHazardsStringIds`, as Defog or Rapid Spin clears the hazard.
  steelsurgeGone: tagged('STRINGID_SHARPSTEELDISAPPEAREDFROMTEAM', (team: string) => {
    return `The pieces of steel surrounding ${team} Pokémon disappeared!`
  }),
}

const G = GMAX_TEMPLATES

/** The G-Max side starts by the condition's id, for the side they act on. */
export const GMAX_SIDE_STARTS: Readonly<Record<string, (side: Side) => string>> = {
  gmaxsteelsurge: (side) => G.steelsurge.render(teamInside(side)),
  gmaxvinelash: (side) => G.vineLash.render(teamAtStart(side)),
  gmaxcannonade: (side) => G.cannonade.render(teamAtStart(side)),
  gmaxwildfire: (side) => G.wildfire.render(teamAtStart(side)),
  gmaxvolcalith: (side) => G.volcalith.render(teamAtStart(side)),
}

/** The G-Max side ends with a line of their own, by the condition's id. */
export const GMAX_SIDE_ENDS: Readonly<Record<string, (side: Side) => string>> = {
  gmaxsteelsurge: (side) => G.steelsurgeGone.render(teamInside(side)),
}

/** The damage of the G-Max side effects by the cause's id. */
export const GMAX_HURT_BY: Readonly<Record<string, (who: Mon) => string>> = {
  gmaxsteelsurge: G.steelsurgeHurt.render,
  gmaxvinelash: G.vineLashHurt.render,
  gmaxcannonade: G.cannonadeHurt.render,
  gmaxwildfire: G.wildfireHurt.render,
  gmaxvolcalith: G.volcalithHurt.render,
}
