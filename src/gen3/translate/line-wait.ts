// The wait after a line (#146, plan §2 "Line waits"): PRINT waits B_WAIT_TIME_LONG after its text,
// as a battle script's `waitmessage B_WAIT_TIME_LONG` does, and most lines of the pinned expansion
// wait that. A row here names a line whose script waits otherwise, by the script's label and the
// instruction that prints the line: `waitmessage B_WAIT_TIME_MED` after it gives med, and no
// `waitmessage` before the script shows its next thing gives none. The translate writes PRINT_WAIT
// before such a line where the stream plays that next thing too; a line whose next thing the
// stream lacks keeps PRINT's own wait. `scripts/gen3-line-waits.test.ts` holds each row to the
// pinned tree.
import type { Instruction, Wait } from '../stream/instructions'

export interface LineWait {
  /** The battle script's label in `data/battle_scripts_1.s`. */
  readonly script: string
  /** The script's instruction that prints the line, as the file writes it. */
  readonly print: string
  readonly wait: Wait
}

export const LINE_WAITS = {
  // The weather an ability starts: its line, `waitstate`, then the weather's animation.
  weatherByAbility: {
    script: 'BattleScript_WeatherAbilityActivates',
    print: 'printfromtable gAbilityWeatherChangeStringId',
    wait: 'none',
  },
  // A primal weather's end, which `trytoclearprimalweather` prints with no `waitmessage`: the
  // script's next command shows its next thing (#227).
  primalWeatherEnds: {
    script: 'BattleScript_FaintedMonSendOutNew',
    print: 'trytoclearprimalweather',
    wait: 'none',
  },
  // A move's own condition keeps it from a target (#228); the box empties after the wait.
  itDoesntAffect: {
    script: 'BattleScript_ItDoesntAffectScrTarget',
    print: 'printstring STRINGID_ITDOESNTAFFECTSCR',
    wait: 'short',
  },
  // Stockpile's end, as Spit Up or Swallow uses the stock up (#228).
  stockpileWoreOff: {
    script: 'BattleScript_MoveEffectStockpileWoreOff',
    print: 'printstring STRINGID_STOCKPILEDEFFECTWOREOFF',
    wait: 'short',
  },
  // Sand Spit's own line, then the weather script's `waitstate` and animation.
  sandSpit: {
    script: 'BattleScript_SandSpitActivates',
    print: 'printstring STRINGID_ASANDSTORMKICKEDUP',
    wait: 'none',
  },
  orichalcumPulse: {
    script: 'BattleScript_OrichalcumPulseActivates',
    print: 'printfromtable gAbilityWeatherChangeStringId',
    wait: 'none',
  },
  // The first Tera line, then the charge animation.
  teraStoring: {
    script: 'BattleScript_Terastallization',
    print: 'printstring STRINGID_PKMNSTORINGENERGY',
    wait: 'none',
  },
  timeToDynamax: {
    script: 'BattleScript_DynamaxBegins',
    print: 'printstring STRINGID_TIMETODYNAMAX',
    wait: 'med',
  },
  timeToGigantamax: {
    script: 'BattleScript_DynamaxBegins',
    print: 'printstring STRINGID_TIMETOGIGANTAMAX',
    wait: 'med',
  },
  // The Z-Power line, then the activation, for a damaging Z-Move and for a status one.
  zPower: {
    script: 'BattleScript_ZMoveActivateDamaging',
    print: 'printstring STRINGID_ZPOWERSURROUNDS',
    wait: 'none',
  },
  zPowerStatus: {
    script: 'BattleScript_ZMoveActivateStatus',
    print: 'printstring STRINGID_ZPOWERSURROUNDS',
    wait: 'none',
  },
  // Battle Bond's first line, then Greninja's change and its animation (#171).
  bondCharged: {
    script: 'BattleScript_BattleBondActivatesOnMoveEndAttacker',
    print: 'printstring STRINGID_ATTACKERBECAMEFULLYCHARGED',
    wait: 'none',
  },
  disguiseBusted: {
    script: 'BattleScript_BattlerFormChangeDisguise',
    print: 'printstring STRINGID_PKMNDISGUISEWASBUSTED',
    wait: 'short',
  },
  // Power Construct's two lines, each with a short wait (#203): the presence, then the pop-up, and
  // the Complete forme after the change.
  constructPresence: {
    script: 'BattleScript_PowerConstruct',
    print: 'printstring STRINGID_POWERCONSTRUCTPRESENCEOFMANY',
    wait: 'short',
  },
  constructTransformed: {
    script: 'BattleScript_PowerConstruct',
    print: 'printstring STRINGID_POWERCONSTRUCTTRANSFORM',
    wait: 'short',
  },
  // The lines of Quark Drive, Protosynthesis and Booster Energy, each waiting a medium wait (#197).
  quarkDrive: {
    script: 'BattleScript_QuarkDriveActivates',
    print: 'printstring STRINGID_ELECTRICTERRAINACTIVATEDABILITY',
    wait: 'med',
  },
  quarkDriveHeightened: {
    script: 'BattleScript_QuarkDriveActivates',
    print: 'printstring STRINGID_STATWASHEIGHTENED',
    wait: 'med',
  },
  protosynthesis: {
    script: 'BattleScript_ProtosynthesisActivates',
    print: 'printstring STRINGID_SUNLIGHTACTIVATEDABILITY',
    wait: 'med',
  },
  protosynthesisHeightened: {
    script: 'BattleScript_ProtosynthesisActivates',
    print: 'printstring STRINGID_STATWASHEIGHTENED',
    wait: 'med',
  },
  boosterEnergy: {
    script: 'BattleScript_BoosterEnergy',
    print: 'printstring STRINGID_BOOSTERENERGYACTIVATES',
    wait: 'med',
  },
  boosterEnergyHeightened: {
    script: 'BattleScript_BoosterEnergy',
    print: 'printstring STRINGID_STATWASHEIGHTENED',
    wait: 'med',
  },
} as const satisfies Readonly<Record<string, LineWait>>

/** The PRINT_WAIT before the line of `row`; none where PRINT's own wait holds. */
export function printWaitOf(row: LineWait | undefined): Instruction | undefined {
  return row === undefined || row.wait === 'long' ? undefined : { op: 'printWait', wait: row.wait }
}
