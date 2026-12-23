// Where the pinned tree sends a Pokémon down each battle script of the pop-up table
// (`src/gen3/translate/pop-up-wait.ts`), read from the C as the expansion's ABILITY_* constants
// (#134, #172). `scripts/gen3-pop-up-waits.test.ts` holds each row's abilities to these readers,
// so an arm the expansion adds or drops fails by the ability's name. Nothing here reads a ROM.

/** The files of the tree's `src/` folder the readers take, by their path there. */
export const SENDER_FILES = [
  'battle_util.c',
  'battle_stat_change.c',
  'battle_script_commands.c',
  'battle_move_resolution.c',
  'battle_end_turn.c',
  'data/pokemon/form_change_tables.h',
] as const
type SenderFile = (typeof SENDER_FILES)[number]

/** The files of the tree by name, read once. */
export type Sources = (file: SenderFile) => string

/** The text of the C function `name`, from its definition to the brace that closes it. */
function functionOf(source: string, name: string): string {
  const lines = source.split('\n')
  const head = new RegExp(`^\\w[\\w\\s*]*\\b${name}\\(`)
  const start = lines.findIndex((line) => head.test(line) && !line.trimEnd().endsWith(';'))
  if (start === -1) throw new Error(`the tree defines no ${name}`)
  const end = lines.findIndex((line, at) => at > start && line.startsWith('}'))
  return lines.slice(start, end + 1).join('\n')
}

const CASE = /^\s*case (ABILITY_\w+):/
const ARM_END = /^\s*(?:case \w+:|default:)|^}/
const indentOf = (line: string) => line.length - line.trimStart().length

/**
 * The arms of `case ABILITY_*` in `source`: each arm's abilities (cases stacked on one body), its
 * body, and whether it falls into the next arm. An arm falls through where its last line sits
 * deeper than its first, under a condition, as Illuminate's config check falls into Keen Eye's.
 */
function armsOf(source: string) {
  const lines = source.split('\n')
  return lines.flatMap((line, at) => {
    const ability = CASE.exec(line)?.[1]
    if (ability === undefined) return []
    const rest = lines.slice(at + 1)
    const body = rest.slice(
      Math.max(
        0,
        rest.findIndex((next) => !CASE.test(next)),
      ),
    )
    const text = body.slice(
      0,
      body.findIndex((next) => ARM_END.test(next)),
    )
    const filled = text.filter((next) => next.trim() !== '')
    const [first = '', last = first] = [filled[0], filled.at(-1)]
    return [{ ability, body: text.join('\n'), fallsThrough: indentOf(last) > indentOf(first) }]
  })
}

/** The abilities of the `case ABILITY_*` arms whose body holds `needle`, falling through. */
export function armsHolding(source: string, needle: string): string[] {
  const arms = armsOf(source)
  const reaches = (at: number): boolean => {
    const arm = arms[at]
    if (arm === undefined) return false
    return arm.body.includes(needle) || (arm.fallsThrough && reaches(at + 1))
  }
  return arms.flatMap(({ ability }, at) => (reaches(at) ? [ability] : []))
}

/** The abilities that `text` compares with `==` or `!=`. */
const comparedIn = (text: string) =>
  [...text.matchAll(/[=!]=\s*(ABILITY_\w+)/g)].map(([, id = '']) => id)

/** The abilities the nearest `if` above each line that holds `needle` compares. */
function conditionsBefore(source: string, needle: string): string[] {
  const lines = source.split('\n')
  return lines.flatMap((line, at) => {
    if (!line.includes(needle)) return []
    return comparedIn(lines.slice(0, at).findLast((above) => /\bif \(/.test(above)) ?? '')
  })
}

/**
 * The same for an `if` whose condition runs over several lines: the abilities from that `if` down
 * to the line that holds `needle`.
 */
function wholeConditionBefore(source: string, needle: string): string[] {
  const lines = source.split('\n')
  return lines.flatMap((line, at) => {
    if (!line.includes(needle)) return []
    const from = lines.slice(0, at).findLastIndex((above) => /\bif \(/.test(above))
    return comparedIn(lines.slice(from, at).join('\n'))
  })
}

/** The abilities the nearest `if` above each line that holds `needle` names, compared or not. */
const namedBefore = (c: Sources, needle: string) => {
  const lines = c('battle_util.c').split('\n')
  return lines.flatMap((line, at) => {
    if (!line.includes(needle)) return []
    const condition = lines.slice(0, at).findLast((above) => /\bif \(/.test(above)) ?? ''
    return [...condition.matchAll(/\bABILITY_\w+/g)].map(([id]) => id)
  })
}

const calledBy = (label: string) => (c: Sources) =>
  armsHolding(c('battle_util.c'), `BattleScriptCall(${label})`)

const BLOCK_START = /^\s*case ABILITYEFFECT_\w+:|^\w[^;]*\)\s*$/
const BLOCK_END = /^\s*case ABILITYEFFECT_\w+:|^}/

/**
 * The blocks of `source` that call `label`: from the `case ABILITYEFFECT_*` or the function head
 * above each call to the next such case or the function's closing brace.
 */
function blocksCalling(source: string, label: string): string[] {
  const lines = source.split('\n')
  const calls = lines.flatMap((line, at) =>
    line.includes(`BattleScriptCall(${label})`) ? [at] : [],
  )
  const blocks = calls.map((at) => {
    const start = lines.slice(0, at).findLastIndex((line) => BLOCK_START.test(line))
    const after = lines.slice(at + 1).findIndex((line) => BLOCK_END.test(line))
    return lines.slice(start, after === -1 ? undefined : at + 1 + after).join('\n')
  })
  return [...new Set(blocks)]
}

const METHOD = /TryBattleFormChange\(\w+, (FORM_CHANGE_BATTLE_\w+)/g

/** The abilities of the form change table's rows of the methods `methods`. */
function tableAbilities(table: string, methods: readonly string[]): string[] {
  return table.split('\n').flatMap((line) => {
    const method = /\{(FORM_CHANGE_BATTLE_\w+),/.exec(line)?.[1]
    if (method === undefined || !methods.includes(method)) return []
    return [...line.matchAll(/\b(ABILITY_\w+)/g)].map(([, id = '']) => id)
  })
}

/**
 * The abilities a form change script runs for: in each block that calls it, the abilities whose
 * arm holds the call, or else every ability the form change table gives the block's methods, but
 * those with an arm of their own in the block (Zen Mode, Hunger Switch and Power Construct take
 * scripts of their own).
 */
const formSenders = (label: string) => (c: Sources) => {
  const files = ['battle_util.c', 'battle_end_turn.c', 'battle_move_resolution.c'] as const
  return files.flatMap((file) =>
    blocksCalling(c(file), label).flatMap((block) => {
      const armed = armsHolding(block, `BattleScriptCall(${label})`)
      if (armed.length > 0) return armed
      const methods = [...block.matchAll(METHOD)].map(([, method = '']) => method)
      const own = armsOf(block).map(({ ability }) => ability)
      return tableAbilities(c('data/pokemon/form_change_tables.h'), methods).filter(
        (id) => !own.includes(id),
      )
    }),
  )
}

const absorbArms = (c: Sources, needle: string) =>
  armsHolding(functionOf(c('battle_util.c'), 'CanAbilityAbsorbMove'), needle)

const orichalcum = (label: string) => (c: Sources) =>
  conditionsBefore(
    functionOf(c('battle_util.c'), 'TryChangeWeatherWithAbility'),
    `BattleScriptCall(${label});`,
  )

/** The abilities the arms holding `needle` in the C function `name` of `file` name. */
const armsIn = (file: SenderFile, name: string, needle: string) => (c: Sources) =>
  armsHolding(functionOf(c(file), name), needle)

/** The abilities the C function `name` of `file` compares. */
const comparedInFunction = (file: SenderFile, name: string) => (c: Sources) =>
  comparedIn(functionOf(c(file), name))

/**
 * The abilities that keep a move out by its type (`ctx->abilityBlocked`), without Eelevate, which
 * @pkmn has no ability for.
 */
const typeBlocks = (c: Sources) =>
  wholeConditionBefore(c('battle_util.c'), 'ctx->abilityBlocked = TRUE;').filter(
    (id) => id !== 'ABILITY_EELEVATE',
  )

/**
 * Each script of the table and where the tree sends a Pokémon down it. Flag-driven scripts read
 * the abilities that set the flag: Sturdy's two, Magic Bounce's pending bit, and the check before
 * both calls of `BattleScript_EmergencyExit`. `BattleScript_AbilityProtectedTarget` reads the arms
 * of `CanAbilityAbsorbMove` and the type chart's blocks (Levitate, Wonder Guard, Telepathy);
 * Captivate's Oblivious reaches it too and has no row yet.
 */
export const SENDERS: Readonly<Record<string, (c: Sources) => string[]>> = {
  BattleScript_WeatherAbilityActivates: (c) => {
    const own = comparedIn(functionOf(c('battle_util.c'), 'TryChangeWeatherWithAbility'))
    const arms = armsHolding(c('battle_util.c'), 'TryChangeWeatherWithAbility(')
    return arms.filter((id) => !own.includes(id))
  },
  BattleScript_OrichalcumPulseActivates: orichalcum('BattleScript_OrichalcumPulseActivates'),
  BattleScript_OrichalcumPulseActivatesInSun: orichalcum(
    'BattleScript_OrichalcumPulseActivatesInSun',
  ),
  BattleScript_ElectricSurgeActivates: calledBy('BattleScript_ElectricSurgeActivates'),
  BattleScript_GrassySurgeActivates: calledBy('BattleScript_GrassySurgeActivates'),
  BattleScript_MistySurgeActivates: calledBy('BattleScript_MistySurgeActivates'),
  BattleScript_PsychicSurgeActivates: calledBy('BattleScript_PsychicSurgeActivates'),
  BattleScript_HadronEngineActivates: calledBy('BattleScript_HadronEngineActivates'),
  BattleScript_HadronEngineActivatesInTerrain: calledBy(
    'BattleScript_HadronEngineActivatesInTerrain',
  ),
  BattleScript_SeedSowerActivates: calledBy('BattleScript_SeedSowerActivates'),
  BattleScript_TraceActivates: calledBy('BattleScript_TraceActivates'),
  BattleScript_AbilityNoStatLoss: armsIn(
    'battle_stat_change.c',
    'CanAbilityPreventStatLoss',
    'return TRUE',
  ),
  BattleScript_AbilityNoSpecificStatLoss: (c) => [
    ...armsIn('battle_stat_change.c', 'AbilityPreventsSpecificStatDrop', 'return stat')(c),
    ...armsIn(
      'battle_stat_change.c',
      'IsIntimidateBlocked',
      'BattleScript_AbilityNoSpecificStatLoss',
    )(c),
  ],
  BattleScript_PrintAbilityMadeIneffective: (c) =>
    conditionsBefore(c('battle_util.c'), '= BattleScript_PrintAbilityMadeIneffective;'),
  // `BattleScript_PowderMoveNoEffect` shows a pop-up for the ability `IsAffectedByPowderMove` names.
  BattleScript_PowderMoveNoEffect: comparedInFunction('battle_util.c', 'IsAffectedByPowderMove'),
  // The status checks of `CanSetNonVolatileStatus`, one of them by `IsAbilityOnSide`.
  BattleScript_ImmunityProtected: (c) => namedBefore(c, '= BattleScript_ImmunityProtected;'),
  BattleScript_ProteanActivates: comparedInFunction(
    'battle_script_commands.c',
    'ProteanTryChangeType',
  ),
  BattleScript_FlashFireBoost: (c) => absorbArms(c, 'AbsorbedByFlashFire('),
  BattleScript_MoveHPDrain: (c) => absorbArms(c, 'AbsorbedByDrainHpAbility('),
  BattleScript_AbilityProtectedTarget: (c) => [
    ...absorbArms(c, 'AbsorbedByDrainHpAbility('),
    ...absorbArms(c, 'AbsorbedByStatIncreaseAbility('),
    ...absorbArms(c, 'BattleScript_AbilityProtectedTarget'),
    ...typeBlocks(c),
  ],
  // The status checks that send the script there by name, and Leaf Guard's and Shields Down's.
  BattleScript_AbilityProtectsDoesntAffectRet: (c) => [
    ...wholeConditionBefore(c('battle_util.c'), '= BattleScript_AbilityProtectsDoesntAffect;'),
    ...comparedInFunction('battle_script_commands.c', 'IsLeafGuardProtected')(c),
    ...comparedInFunction('battle_script_commands.c', 'IsShieldsDownProtected')(c),
  ],
  BattleScript_NotAffectedAbilityPopUp: (c) => [
    ...new Set(
      conditionsBefore(c('battle_script_commands.c'), '= BattleScript_NotAffectedAbilityPopUp;'),
    ),
  ],
  BattleScript_SturdiedMsg: (c) => conditionsBefore(c('battle_util.c'), '|= MOVE_RESULT_STURDIED;'),
  BattleScript_SturdyPreventsOHKO: (c) =>
    conditionsBefore(c('battle_util.c'), '|= MOVE_RESULT_ONE_HIT_KO_STURDY;'),
  BattleScript_MagicBounce: comparedInFunction('battle_move_resolution.c', 'TryMagicBounce'),
  BattleScript_EmergencyExit: comparedInFunction('battle_util.c', 'EmergencyExitCanBeTriggered'),
  BattleScript_BattleBondActivatesOnMoveEndAttacker: calledBy(
    'BattleScript_BattleBondActivatesOnMoveEndAttacker',
  ),
  // `BattleScript_IceFaceNullsDamage` calls it and does nothing else (#171).
  BattleScript_TargetFormChangeWithString: calledBy('BattleScript_IceFaceNullsDamage'),
  BattleScript_ZeroToHeroActivates: calledBy('BattleScript_ZeroToHeroActivates'),
  BattleScript_BattlerFormChange: formSenders('BattleScript_BattlerFormChange'),
  BattleScript_BattlerFormChangeWithString: formSenders('BattleScript_BattlerFormChangeWithString'),
}
