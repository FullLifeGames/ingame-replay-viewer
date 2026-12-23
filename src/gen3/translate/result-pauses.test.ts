// The short pause before the line of a move that did nothing (#228), as the pinned expansion's
// scripts make it, and the move's own conditions, which pause none.
import { describe, expect, it } from 'vitest'

import { buildGen3Stream } from '../backend'
import { gen7ScriptOf, NEXT, scriptOf } from '../../script/testing'
import { pause, plain, printWait, untailed, withoutAvatars } from '../testing'
import type { BattleScript } from '../../script/events'

/** The steps of the lines after the leads, without the END. */
const stepsOf = (script: BattleScript) =>
  untailed(buildGen3Stream(withoutAvatars(script)).instructions)
    .filter(({ line, instruction }) => line >= NEXT && instruction.op !== 'end')
    .map(({ instruction }) => plain(instruction))

const scene = (...lines: string[]) => stepsOf(scriptOf(...lines))
const gen7Scene = (...lines: string[]) => stepsOf(gen7ScriptOf(...lines))

/** The step right before the print that holds `text`. */
function before(steps: ReturnType<typeof scene>, text: string): unknown {
  const at = steps.findIndex((step) => typeof step === 'string' && step.includes(text))
  expect(at).toBeGreaterThan(0)
  return steps[at - 1]
}

const DUGTRIO = 'p1a: Dugtrio'
const FOE = 'p2a: Tyranitar'
const move = (name: string, user = DUGTRIO, target = FOE) => `|move|${user}|${name}|${target}`
const flush = { op: 'flushTextBox' }

describe('the pause before a line of a move that did nothing', () => {
  it.each<[string, string[], string]>([
    ['a miss', [move('Scratch'), `|-miss|${DUGTRIO}|${FOE}`], 'avoided the attack'],
    ['a miss that names no target', [`|-miss|${DUGTRIO}`], 'attack missed'],
    ['a failure', [move('Scratch'), `|-fail|${FOE}`], 'But it failed!'],
    ['a move with no target', [move('Scratch'), `|-notarget|${DUGTRIO}`], 'But it failed!'],
    ['an immunity', [move('Scratch'), `|-immune|${FOE}`], "It doesn't affect"],
    ['a paralysis', [move('Thunder Wave'), `|-fail|${FOE}|par`], 'already paralyzed'],
    ['a sleep', [move('Spore'), `|-fail|${FOE}|slp`], 'already asleep'],
    ['a burn', [move('Will-O-Wisp'), `|-fail|${FOE}|brn`], 'already burned'],
    [
      'a Substitute that is up',
      [move('Substitute', DUGTRIO, DUGTRIO), `|-fail|${DUGTRIO}|move: Substitute`],
      'already has a substitute',
    ],
    [
      'a Substitute too weak',
      [move('Substitute', DUGTRIO, DUGTRIO), `|-fail|${DUGTRIO}|move: Substitute|[weak]`],
      'enough HP',
    ],
  ])('pauses short before %s', (_, lines, text) => {
    expect(before(scene(...lines), text)).toEqual(pause('short', 0))
  })

  it.each(['psn', 'tox'])('pauses long before an already poisoned target (%s)', (status) => {
    const lines = [move('Toxic'), `|-fail|${FOE}|${status}`]
    expect(before(scene(...lines), 'already poisoned')).toEqual(pause('long', 0))
  })

  it('pauses once for each line of a spread move', () => {
    const lines = [move('Rock Slide'), `|-miss|${DUGTRIO}|${FOE}`, `|-miss|${DUGTRIO}|${FOE}`]
    const steps = scene(...lines)
    const pauses = steps.filter((step) => typeof step === 'object' && step.op === 'pause')
    expect(pauses).toHaveLength(2)
  })
})

describe('the pause before a move that the game stops by its own condition', () => {
  // The line waits SHORT and the box is emptied (`BattleScript_ItDoesntAffectScrTarget`).
  it.each<[string, string[]]>([
    ['Dream Eater on a target awake', [move('Dream Eater'), `|-immune|${FOE}`]],
    ['Endeavor on a target lower', [move('Endeavor'), `|-immune|${FOE}`]],
    ['Synchronoise on another type', [move('Synchronoise'), `|-immune|${FOE}`]],
    ['a one-hit KO by level', [move('Sheer Cold'), `|-immune|${FOE}|[ohko]`]],
  ])('pauses none for %s', (_, lines) => {
    const steps = stepsOf(
      scriptOf('|switch|p2a: Snorlax|Snorlax|100/100', ...renamed(lines, 'p2a: Snorlax')),
    )
    const at = steps.findIndex((step) => typeof step === 'string' && step.includes("doesn't"))
    expect(steps.slice(at - 2)).toEqual([
      expect.stringContaining('used'),
      printWait('short'),
      expect.stringContaining("It doesn't affect"),
      flush,
    ])
  })

  // `BattleScript_DoesntAffectScripting`: the game checks the type before the one-hit KO.
  it('pauses short and waits long for Sheer Cold at an Ice type, immune by type', () => {
    const lines = [move('Sheer Cold'), `|-immune|${FOE}|[ohko]`]
    const steps = stepsOf(
      scriptOf('|switch|p2a: Glalie|Glalie|100/100', ...renamed(lines, 'p2a: Glalie')),
    )
    const at = steps.findIndex((step) => typeof step === 'string' && step.includes("doesn't"))
    expect(steps.slice(at - 1)).toEqual([pause('short', 0), expect.stringContaining('Glalie')])
  })

  it('pauses short for Dream Eater at a Dark type, which is immune by type', () => {
    const lines = [move('Dream Eater'), `|-immune|${FOE}`]
    const steps = stepsOf(
      scriptOf('|switch|p2a: Umbreon|Umbreon|100/100', ...renamed(lines, 'p2a: Umbreon')),
    )
    expect(before(steps, "It doesn't affect")).toEqual(pause('short', 0))
  })

  it('pauses short for Endeavor at a Ghost, which is immune by type', () => {
    const lines = [move('Endeavor'), `|-immune|${FOE}`]
    const steps = stepsOf(
      scriptOf('|switch|p2a: Gengar|Gengar|100/100', ...renamed(lines, 'p2a: Gengar')),
    )
    expect(before(steps, "It doesn't affect")).toEqual(pause('short', 0))
  })
})

/** `lines` with the far Pokémon named `ident`. */
function renamed(lines: readonly string[], ident: string): string[] {
  return lines.map((line) => line.replaceAll(FOE, ident))
}

describe('a line that another script pauses for', () => {
  const primal = ['|-weather|DesolateLand|[from] ability: Desolate Land|[of] p1a: Dugtrio']

  // The weather move goes on to its animation, which pauses short on a missed result
  // (`Cmd_attackanimation` calls `BattleScript_Pausex20`) before "But it failed!".
  it('pauses short before "But it failed!" after a primal weather line', () => {
    const lines = [
      ...primal,
      move('Rain Dance', FOE, FOE),
      `|-fail|${FOE}|Rain Dance|[from] desolateland`,
    ]
    const steps = gen7Scene(...lines)
    const failed = steps.findIndex(
      (step) => typeof step === 'string' && step.includes('But it failed!'),
    )
    expect(steps.slice(failed - 2, failed)).toEqual([
      expect.stringContaining('not lessened'),
      pause('short', 0),
    ])
  })

  it('leaves an ability that keeps the move out to the pause before its pop-up', () => {
    const lines = [move('Thunder Wave'), `|-immune|${FOE}|[from] ability: Levitate`]
    const steps = gen7Scene(...lines)
    const pauses = steps.filter((step) => typeof step === 'object' && step.op === 'pause')
    expect(pauses).toEqual([pause('short', 1)])
    const at = steps.findIndex((step) => typeof step === 'object' && step.op === 'pause')
    expect(steps[at + 1]).toMatchObject({ op: 'ability', show: true })
  })

  it.each(['Wonder Guard', 'Telepathy', 'Comatose', 'Leaf Guard', 'Oblivious'])(
    'pauses before the pop-up of %s',
    (ability) => {
      const lines = [move('Taunt'), `|-immune|${FOE}|[from] ability: ${ability}`]
      const steps = gen7Scene(...lines)
      const at = steps.findIndex((step) => typeof step === 'object' && step.op === 'ability')
      expect(steps[at - 1]).toEqual(pause('short', 1))
    },
  )

  // `BattleScript_ImmunityProtected`: the pop-up, then the pause, then the line.
  it.each(['Immunity', 'Limber', 'Water Veil', 'Water Bubble', 'Sweet Veil', 'Pastel Veil'])(
    'pauses short behind the pop-up of %s',
    (ability) => {
      const lines = [move('Thunder Wave'), `|-immune|${FOE}|[from] ability: ${ability}`]
      const steps = gen7Scene(...lines)
      const at = steps.findIndex((step) => typeof step === 'object' && step.op === 'ability')
      expect(steps.slice(at - 1, at + 3)).toEqual([
        expect.stringContaining('used'),
        expect.objectContaining({ op: 'ability', show: true }),
        pause('short', 0),
        expect.stringContaining("It doesn't affect"),
      ])
    },
  )

  // `BattleScript_PowderMoveNoEffect`: two branches and the call stand behind its pause.
  it('pauses before the pop-up of Overcoat, three commands ahead of it', () => {
    const lines = [move('Spore'), `|-immune|${FOE}|[from] ability: Overcoat`]
    const steps = gen7Scene(...lines)
    const at = steps.findIndex((step) => typeof step === 'object' && step.op === 'ability')
    expect(steps[at - 1]).toEqual(pause('short', 3))
    expect(steps[at + 1]).toEqual(expect.stringContaining("It doesn't affect"))
  })
})
