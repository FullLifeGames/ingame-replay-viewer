// Phrases for a Dynamax (#135): the line `BattleScript_DynamaxBegins` says before the growth,
// STRINGID_TIMETOGIGANTAMAX where `jumpifcangigantamax` takes it. The script's other line,
// STRINGID_PKMNDYNAMAXED, waits on B_SHOW_DYNAMAX_MESSAGE, which the pinned config sets
// FALSE (`scripts/gen3-dynamax.test.ts`); a Dynamax's end says nothing. A move that would drag the
// Pokémon out says STRINGID_MOVEBLOCKEDBYDYNAMAX (#259).
import { tagged } from './template'

export const DYNAMAX_TEMPLATES = {
  timeToDynamax: tagged('STRINGID_TIMETODYNAMAX', () => 'Time to Dynamax!'),
  timeToGigantamax: tagged('STRINGID_TIMETOGIGANTAMAX', () => 'Time to Gigantamax!'),
  blocked: tagged(
    'STRINGID_MOVEBLOCKEDBYDYNAMAX',
    () => 'The move was blocked by the power of Dynamax!',
  ),
}

/** The line before the growth, for a Gigantamax where `gigantamax` is set. */
export const timeToDynamax = (gigantamax: boolean) =>
  (gigantamax ? DYNAMAX_TEMPLATES.timeToGigantamax : DYNAMAX_TEMPLATES.timeToDynamax).render()
