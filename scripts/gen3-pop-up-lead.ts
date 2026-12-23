// The commands a battle script of the pinned expansion runs between its pause and its pop-up
// (#172, plan D4). The game runs one command a frame (`RunBattleScriptCommands`, battle_main.c):
// `Cmd_pause` moves on in the pause's last frame, each command after it takes a frame, and
// `showabilitypopup` opens the pop-up in its own. `scripts/gen3-pop-up-waits.test.ts` holds each
// row's lead of `src/gen3/translate/pop-up-wait.ts` to this count less one. Nothing here reads a
// ROM.

const LABEL = /^(\w+)::?$/
const JUMP = /^(?:call|goto) (\w+)$/
const BRANCH = /^jump\w*\b/
const ENDS = /^(?:return|end\d?)$/
const POP_UP_CALL = 'call BattleScript_AbilityPopUp'

/** The script lines of `source`, trimmed, without comments and blank lines. */
const linesOf = (source: string) =>
  source
    .split('\n')
    .map((line) => line.replace(/@.*$/, '').trim())
    .filter((line) => line !== '')

/** Each label of `lines` by the index of the line after it. */
function labelsOf(lines: readonly string[]): ReadonlyMap<string, number> {
  return new Map(
    lines.flatMap((line, at) => {
      const label = LABEL.exec(line)?.[1]
      return label === undefined ? [] : [[label, at + 1] as const]
    }),
  )
}

/**
 * What ends the walk at `line`: the pop-up with the count so far, or what keeps the script from a
 * count. `commands` is undefined until the pause. `branches` tells whether the walk may pass one.
 */
function stopAt(
  line: string,
  commands: number | undefined,
  branches: boolean,
): number | string | undefined {
  if (line === 'showabilitypopup') return commands ?? 'opens its pop-up before any pause'
  const counting = commands !== undefined
  if (!counting && JUMP.test(line)) return `leaves for ${line.split(' ')[1] ?? ''} before any pause`
  if (counting && !branches && BRANCH.test(line)) {
    return `a branch stands between its pause and its pop-up: ${line}`
  }
  return ENDS.test(line) ? `ends at ${line} before its pop-up` : undefined
}

/** The count after `line`: a label runs no command, and the count starts at the pause. */
function countAfter(line: string, commands: number | undefined): number | undefined {
  if (LABEL.test(line)) return commands
  if (commands !== undefined) return commands + 1
  return line.startsWith('pause ') ? 0 : undefined
}

/**
 * The commands of the script `label`, trimmed, up to the next global label, without comments and
 * blank lines; undefined for a label the file lacks.
 */
export function commandsOf(source: string, label: string): string[] | undefined {
  const lines = source.split('\n').map((line) => line.replace(/@.*$/, '').trim())
  // A local label takes one colon, such as BattleScript_NoReliefFromHeavyRain.
  const start = lines.findIndex((line) => line === `${label}::` || line === `${label}:`)
  if (start === -1) return undefined
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((line) => /^\w+::$/.test(line))
  return (end === -1 ? rest : rest.slice(0, end)).filter((line) => line !== '')
}

/** Where `line` sends the walk: a `call`, a `goto`, or the branch that matches `taken`. */
function targetOf(line: string, taken: RegExp | undefined): string | undefined {
  const branch = BRANCH.test(line) && taken?.test(line) === true
  return branch ? line.split(' ').at(-1) : JUMP.exec(line)?.[1]
}

/**
 * The commands between the first `pause` of `label` and its first `showabilitypopup`, following
 * `call` and `goto` and counting each of them, or what keeps the script from a count: a branch, an
 * end or a label the file lacks. With `taken`, the walk takes the branch that matches it and
 * passes the others.
 */
export function commandsToPopUp(source: string, label: string, taken?: RegExp): number | string {
  const lines = linesOf(source)
  const labels = labelsOf(lines)
  let at = labels.get(label)
  if (at === undefined) return `battle_scripts_1.s does not define ${label}`
  let commands: number | undefined
  for (let budget = lines.length; budget > 0; budget -= 1) {
    const line: string = lines[at] ?? 'end'
    const stop = stopAt(line, commands, taken !== undefined)
    if (stop !== undefined) return stop
    commands = countAfter(line, commands)
    const target: string | undefined = targetOf(line, taken)
    at = target === undefined ? at + 1 : labels.get(target)
    if (at === undefined) return `battle_scripts_1.s does not define ${target ?? label}`
  }
  return 'loops before its pop-up'
}

/**
 * The commands between the first `pause` of `label` and its first `playanimation`, counted as
 * `commandsToPopUp` counts them (the animation and the pause do not count), or what
 * keeps the script from a count: a branch, a call or an end before the animation (#198, the
 * Disguise change). The script's own commands before its pause run in an earlier frame and are
 * not counted.
 */
export function commandsToAnimation(source: string, label: string): number | string {
  const lines = linesOf(source)
  const start = labelsOf(lines).get(label)
  if (start === undefined) return `battle_scripts_1.s does not define ${label}`
  let commands: number | undefined
  for (const line of lines.slice(start)) {
    if (commands !== undefined && line.startsWith('playanimation')) return commands
    if (commands !== undefined && (BRANCH.test(line) || JUMP.test(line))) {
      return `"${line}" stands between its pause and its animation`
    }
    if (ENDS.test(line)) return `ends at ${line} before its animation`
    commands = countAfter(line, commands)
  }
  return 'ends before its animation'
}

/** The line behind the first pop-up's call of `label` in `lines`, or why there is none. */
function behindPopUp(
  lines: readonly string[],
  labels: ReadonlyMap<string, number>,
  label: string,
): number | string {
  const start = labels.get(label)
  if (start === undefined) return `battle_scripts_1.s does not define ${label}`
  const call = lines.findIndex(
    (line, at) => at >= start && (line.startsWith(POP_UP_CALL) || ENDS.test(line)),
  )
  return lines[call]?.startsWith(POP_UP_CALL) ? call + 1 : `${label} calls no pop-up`
}

/**
 * The commands that `label` runs behind its first pop-up's call before one that `until` matches,
 * following `call` and `goto` and counting each, or what keeps the script from a count. A branch
 * counts and is not taken (#228).
 */
export function commandsAfterPopUp(source: string, label: string, until: RegExp): number | string {
  const lines = linesOf(source)
  const labels = labelsOf(lines)
  const behind = behindPopUp(lines, labels, label)
  if (typeof behind === 'string') return behind
  let at = behind
  let commands = 0
  for (let budget = lines.length; budget > 0; budget -= 1) {
    const line: string = lines[at] ?? 'end'
    if (until.test(line)) return commands
    if (ENDS.test(line)) return `ends at ${line} before the command`
    commands += LABEL.test(line) ? 0 : 1
    const target: string | undefined = JUMP.exec(line)?.[1]
    at = target === undefined ? at + 1 : (labels.get(target) ?? lines.length)
  }
  return 'loops before the command'
}
