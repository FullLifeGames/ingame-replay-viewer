// The effect the census keys an unplayed fallback by (#141): the log line's own effect, its
// action's opening move for an action that waits whole or a line that names none, else the
// nearest effect before it in its turn. Pure.
import { Protocol } from '@pkmn/protocol'

import type { BattleScript } from '../src/script/events.ts'
import { type LogLine, readLines } from '../src/script/lines.ts'
import { actionsOf } from '../src/gen5/backend/blocks.ts'
import { isHeldCause, type UnplayedCause } from '../src/gen5/backend/fallbacks.ts'
import { inGen5Shape } from '../src/gen5/backend/older.ts'

/** The key the census gives an effect with no name. */
const NO_EFFECT = 'no effect named'

/** The tags whose third field names what ends, which comes before what ended it (`[from]`). */
const END_TAGS: ReadonlySet<string> = new Set(['-end', '-sideend', '-fieldend'])

/** The tags of a field effect, which have no side or Pokémon: their second field names the effect
 * (`move: Trick Room`). */
const FIELD_TAGS: ReadonlySet<string> = new Set(['-fieldstart', '-fieldend', '-fieldactivate'])

/** The tags whose third field names a stat, no effect. */
const STAT_TAGS: ReadonlySet<string> = new Set(['-boost', '-unboost', '-setboost'])

/** The name a line's tag and fields give: an end line what ends, else its `[from]`, else its
 * third field unless that is a stat. */
function namedBy(tag: string, field: string | undefined, from: string | undefined) {
  if (END_TAGS.has(tag)) return field ?? from
  return from ?? (STAT_TAGS.has(tag) ? undefined : field)
}

/** The effect a move line or a minor line names itself, when that is no HP or count: so a move
 * line names what called it, else its move. */
function ownEffect(line: LogLine | undefined): string | undefined {
  if (line === undefined) return undefined
  const [tag, second, third] = line.args as readonly (string | undefined)[]
  if (tag === undefined || !(tag === 'move' || tag.startsWith('-'))) return undefined
  const field = FIELD_TAGS.has(tag) ? second : third
  const named = namedBy(tag, field, 'from' in line.kwArgs ? line.kwArgs.from : undefined)
  return named === undefined || /^\d|^$/.test(named) ? undefined : Protocol.parseEffect(named).name
}

/** The nearest effect a line before line `index` names, within its turn (Leech Seed's heal after
 * its drain). */
function effectBefore(lines: readonly LogLine[], index: number): string {
  for (let at = index - 1; at >= 0; at -= 1) {
    const line = lines[at]
    if (line === undefined || line.args[0] === 'turn') break
    const named = ownEffect(line)
    if (named !== undefined) return named
  }
  return NO_EFFECT
}

/** The census's effect of each unplayed fallback of `script`, by its line and cause. */
export function effectsOf(script: Pick<BattleScript, 'events' | 'dropped'>, log: string) {
  const lines = readLines(log)
  const opener = new Map<number, number>()
  const events = inGen5Shape(script.events)
  for (const action of actionsOf({ events, dropped: script.dropped })) {
    const [first] = action
    if (first?.kind === 'move') for (const event of action) opener.set(event.line, first.line)
  }
  return (line: number, cause: UnplayedCause): string => {
    const at = opener.get(line)
    const opening = at === undefined ? undefined : ownEffect(lines[at])
    if (isHeldCause(cause) && opening !== undefined) return opening
    return ownEffect(lines[line]) ?? opening ?? effectBefore(lines, line)
  }
}
