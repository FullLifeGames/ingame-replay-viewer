// Phrases for the lasting form changes that play a script of their own (#203): the Primal
// Reversion (`BattleScript_PrimalReversion`), Ultra Burst (`BattleScript_UltraBurst`) and Power
// Construct (`BattleScript_PowerConstruct`). Each line's Pokémon is the script's own placeholder.
import { type Mon, nameAtStart, nameInside, ownerAtStart } from './names'
import { tagged } from './template'

export const FORM_TEMPLATES = {
  // The Pokémon as B_SCR.
  primalReverted: tagged('STRINGID_PKMNREVERTEDTOPRIMAL', (who: Mon) => {
    return `${ownerAtStart(who)} Primal Reversion! It reverted to its primal state!`
  }),
  // The Pokémon as B_ATK, named inside the line, then at its start.
  burstReacting: tagged('STRINGID_ULTRABURSTREACTING', (who: Mon) => {
    return `Bright light is about to burst out of ${nameInside(who)}!`
  }),
  burstCompleted: tagged('STRINGID_ULTRABURSTCOMPLETED', (who: Mon) => {
    return `${nameAtStart(who)} regained its true power through Ultra Burst!`
  }),
  constructPresence: tagged('STRINGID_POWERCONSTRUCTPRESENCEOFMANY', () => {
    return 'You sense the presence of many!'
  }),
  constructTransformed: tagged('STRINGID_POWERCONSTRUCTTRANSFORM', (who: Mon) => {
    return `${nameAtStart(who)} transformed into its Complete Forme!`
  }),
}

/** `who`'s Primal Reversion, after its change. */
export const primalReverted = (who: Mon) => FORM_TEMPLATES.primalReverted.render(who)

/** The two lines of `who`'s Ultra Burst, in the order the game says them. */
export const bursting = (who: Mon): readonly [string, string] => [
  FORM_TEMPLATES.burstReacting.render(who),
  FORM_TEMPLATES.burstCompleted.render(who),
]

/** The two lines of `who`'s Power Construct, in the order the game says them. */
export const constructing = (who: Mon): readonly [string, string] => [
  FORM_TEMPLATES.constructPresence.render(),
  FORM_TEMPLATES.constructTransformed.render(who),
]
