// The lines of Black 2's set bank that a two-turn move puts as it charges, and those of a charge
// that ends (#225), each by its label in pokebw2's bank and with the C that puts it, as lines.ts
// holds the others. Solar Beam's stands in effect-lines.ts since #110. The generator holds each
// label against the message IDs its function puts (scripts/gen5-bw2-lines.ts), so a pin that moves
// a line stops it by the line's label.
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { FLOW, type Gen5Line, type SetSource, setLine } from './lines.ts'

/** The source of a line that the move handler `fn` sets up as its string, or picks by the move. */
const handler = (fn: string, put: SetSource['put'] = 'StrSetup set'): SetSource => ({
  file: 'src/battle/handler/move_handlers.c',
  function: fn,
  put,
})

/** The lines as a move charges, Sky Drop's with its target; then the line of a Pokémon that Sky
 * Drop lets go (ServerControl_SkyDropCheckRelease passes it to ServerDisplay_SkyDropTargetAppear),
 * and the one of a Pokémon that Gravity brings down (BattleHandler_GravityCheck). */
export const GEN5_CHARGE_LINES = {
  flewUp: setLine('FlewUpHigh', handler('HandlerFly')),
  burrowed: setLine('BurrowedItsWayUnder', handler('HandlerDig')),
  hidUnderwater: setLine('HidUnderwater', handler('HandlerDive')),
  sprangUp: setLine('SprangUp', handler('HandlerBounce')),
  vanished: setLine('VanishedInstantly', handler('HandlerShadowForce')),
  whippedUp: setLine('WhippedUpWhirlwind', handler('HandlerRazorWindCharge')),
  harshLight: setLine('BecameCloakedHarshLight', handler('HandlerSkyAttack')),
  tuckedHead: setLine('TuckedItsHead', handler('HandlerSkullBash')),
  freezingLight: setLine(
    'BecameCloakedFreezingLight',
    handler('HandlerFreezeShock', 'message literal'),
  ),
  freezingAir: setLine(
    'BecameCloakedFreezingAir',
    handler('HandlerFreezeShock', 'message literal'),
  ),
  tookIntoSky: setLine('TookIntoSky', handler('HandlerSkyDropGrab')),
  freedFromSkyDrop: setLine('FreedFromSkyDrop', {
    file: FLOW,
    function: 'ServerControl_SkyDropCheckRelease',
    put: 'message literal',
  }),
  grounded: setLine('CouldntStayAirborneBecause', {
    file: FLOW,
    function: 'BattleHandler_GravityCheck',
    put: 'PutMsg SC_MSG_SET',
  }),
} as const satisfies Record<string, Gen5Line>

/** How a two-turn move charges: its line, where its user is out of sight as the turn ends
 * (IsSemiInvulnMove), in the air, whence Gravity and Smack Down bring it down, or away from there,
 * and whether the line follows the look, as Skull Bash's handler puts it at
 * BTL_EVENT_CHARGE_START_FIXED. */
export interface ChargeStart {
  readonly line: Gen5Line
  readonly hides?: 'air' | 'away'
  readonly lineAfterLook?: true
}

/** Sky Drop, by @pkmn's Gen 5 move ID: the one move whose charge takes its target up too
 * (HandlerSkyDropGrab). */
export const SKY_DROP = 'skydrop'

/** How each two-turn move of Gen 5 charges, by its move ID. */
export const CHARGE_STARTS: Readonly<Partial<Record<string, ChargeStart>>> = {
  bounce: { line: GEN5_CHARGE_LINES.sprangUp, hides: 'air' },
  dig: { line: GEN5_CHARGE_LINES.burrowed, hides: 'away' },
  dive: { line: GEN5_CHARGE_LINES.hidUnderwater, hides: 'away' },
  fly: { line: GEN5_CHARGE_LINES.flewUp, hides: 'air' },
  freezeshock: { line: GEN5_CHARGE_LINES.freezingLight },
  iceburn: { line: GEN5_CHARGE_LINES.freezingAir },
  razorwind: { line: GEN5_CHARGE_LINES.whippedUp },
  shadowforce: { line: GEN5_CHARGE_LINES.vanished, hides: 'away' },
  skullbash: { line: GEN5_CHARGE_LINES.tuckedHead, lineAfterLook: true },
  skyattack: { line: GEN5_CHARGE_LINES.harshLight },
  [SKY_DROP]: { line: GEN5_CHARGE_LINES.tookIntoSky, hides: 'air' },
  solarbeam: { line: GEN5_EFFECT_LINES.absorbedLight },
}
