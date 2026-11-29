// The lines and the flow's numbers that the Gen 5 backend sends (#107 to #110) on pokebw2's
// real numbers: build/gen5/bw2.json, which scripts/gen5-bw2.ts generates from the pinned checkout.
// CI fetches the pin and generates the file before the check, so there a missing file fails the
// guard; on a machine without it the relations skip. CI's log is public, so every assertion
// compares names or booleans: a failure names the label or the role and shows no number of
// pokebw2.
import { existsSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { constantMatches, gameName, gen5, gen5Move } from '../src/gen5/backend/names.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { readSources } from './gen5-bw2.ts'
import { checkLineSources, LINE_TABLES } from './gen5-bw2-lines.ts'
import { listedReader } from './gen5-bw2-source.ts'
import { moveLineIndex } from './gen5-bw2-text.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FILE = GEN5_PATHS.bw2Json

// Scene: CI must never pass with the spec on real numbers skipped.
it.runIf(Boolean(process.env.CI))('finds build/gen5/bw2.json under CI', () => {
  expect(existsSync(FILE), 'build/gen5/bw2.json exists').toBe(true)
})

let cached: Bw2Numbers | undefined
const real = (): Bw2Numbers => (cached ??= JSON.parse(readFileSync(FILE, 'utf8')) as Bw2Numbers)

/** The label of `variant`'s line of `move` by the client's rule, and whether the line's text after
 * "used" names the move by its game name; the text itself stays out of the spec's output. */
function moveLine(lines: readonly string[], move: string, variant: 'own' | 'foe') {
  const index = moveLineIndex(real().text.moveMessage, gen5Move(move), variant)
  const [label = '', text = ''] = (lines[index] ?? '').split(' = ', 2)
  const shown = text.slice(text.lastIndexOf(' used') + ' used'.length).replace(/\\n/g, ' ')
  return { label, names: constantMatches(`TEXT_${shown}`, gameName('move', move)) }
}

/** The constants of a record of moves, each with whether a move of @pkmn's Gen 5 data that
 * `fits` matches it. */
const movesFit = (record: Readonly<Record<string, number>>, fits: (move: string) => boolean) =>
  Object.keys(record).filter(
    (constant) =>
      ![...gen5.moves].some((move) => fits(move.id) && constantMatches(constant, move.name)),
  )

describe.skipIf(!existsSync(FILE))("the backend's lines and the flow's numbers", () => {
  // Scene: a hit, a miss, a failure, a heal or an effect sends its line by the label's index in
  // its bank (#107, #109).
  it.each(Object.entries(LINE_TABLES))('find every label of the %s in its bank', (_, table) => {
    const { text } = real()
    const missing = Object.values(table).filter(
      (line) => !Object.hasOwn(text[line.bank], line.label),
    )
    expect(missing.map((line) => line.label)).toEqual([])
  })

  // Scene: the generator held each label to its function; the file must still match the pin. The
  // check's error names the label and the function alone.
  it.each(Object.entries(LINE_TABLES))('hold each of the %s to its C at the pin', (_, table) => {
    const sources = readSources(listedReader(GEN5_PATHS.pokebw2))
    expect(() => {
      checkLineSources(sources, real().text, table)
    }).not.toThrow()
  })

  // Scene: the hit flash's kind picks the hit sound, so the three must differ.
  it('give the three damage kinds values of their own', () => {
    const kinds = Object.values(real().flow.damageKinds)
    expect(
      kinds.every((kind) => Number.isInteger(kind)),
      'each kind an integer',
    ).toBe(true)
    expect(new Set(kinds).size === 3, 'three distinct kinds').toBe(true)
  })

  // Scene: a heal by Leftovers shows the heal effect at the Pokémon's position.
  it('give the heal effect as an integer', () => {
    expect(Number.isInteger(real().flow.recoverEffect), 'the heal effect an integer').toBe(true)
  })

  // Scene: a switch and a drag each recall the Pokémon with the effect the server passes on, and
  // a drag hides it at once, so the two must differ (#108).
  it('give the two recall effects as integers of their own', () => {
    const { switchOut, drag } = real().flow.switchEffects
    expect(
      [switchOut, drag].every((effect) => Number.isInteger(effect)),
      'each effect an integer',
    ).toBe(true)
    expect(switchOut !== drag, 'the two effects differ').toBe(true)
  })

  // Scene: U-turn and Volt Switch play their own effect at the user after the switch, and Dragon
  // Tail and Circle Throw drag with theirs (#142). Each record names two moves of @pkmn's kind,
  // its effects differ, and Baton Pass's flag is an integer. The list names a constant alone.
  it("give U-turn's, Volt Switch's, Dragon Tail's and Circle Throw's effects and Baton Pass's flag", () => {
    const keys = ['selfSwitchEffects', 'dragEffects', 'batonPassFlag']
    expect(
      keys.every((key) => Object.hasOwn(real().flow, key)),
      'the switch keys in flow',
    ).toBe(true)
    const { selfSwitchEffects, dragEffects, batonPassFlag } = real().flow
    const selfSwitch = (id: string) => gen5.moves.get(id)?.selfSwitch === true
    const drag = (id: string) => gen5.moves.get(id)?.forceSwitch === true
    expect(movesFit(selfSwitchEffects, selfSwitch), 'no self-switching move').toEqual([])
    expect(movesFit(dragEffects, drag), 'no dragging move').toEqual([])
    const effects = [...Object.values(selfSwitchEffects), ...Object.values(dragEffects)]
    expect(effects.length === 4 && new Set(effects).size === 4, 'four effects of their own').toBe(
      true,
    )
    expect(
      effects.every((effect) => Number.isInteger(effect)),
      'each effect an integer',
    ).toBe(true)
    expect(Number.isInteger(batonPassFlag), "Baton Pass's flag an integer").toBe(true)
  })

  // Scene: the run's log names each move's line by the client's rule (BtlString_FormatMoveMsg,
  // #142): every Gen 5 move of @pkmn finds on each side a Used or FoesUsed label whose line names
  // the move. A failure names the move and the side, never the bank's text.
  it("find every Gen 5 move's own and foe line by the client's rule", () => {
    expect(Object.hasOwn(real().text, 'moveMessage'), 'the move message rule in text').toBe(true)
    const lines = readSources(listedReader(GEN5_PATHS.pokebw2)).moveBank.split('\n')
    const wrong = [...gen5.moves].flatMap(({ name }) =>
      (
        [
          ['own', 'Bank0016_Text_Used'],
          ['foe', 'Bank0016_Text_FoesUsed'],
        ] as const
      )
        .filter(([variant, prefix]) => {
          const line = moveLine(lines, name, variant)
          return !line.label.startsWith(prefix) || !line.names
        })
        .map(([variant]) => `${name} (${variant})`),
    )
    expect(wrong).toEqual([])
  })

  // Scene: a Pokémon that faints with HP left has its bar emptied with the server's flag.
  it("give the faint's flag as an integer", () => {
    expect(Number.isInteger(real().flow.faintGaugeFlag), "the faint's flag an integer").toBe(true)
  })

  // Scene: Solar Beam in sun fires in the turn it charges, with the release's look (#110).
  it("give the charge's release index as an integer", () => {
    expect(Number.isInteger(real().flow.chargeRelease), 'the release index an integer').toBe(true)
  })

  // Scene: the direct entry writes a trainer's name into a StrBuf and the text box prints a line
  // into one; scripts/gen5-bw2.ts keeps the struct and the terminator under both keys, each read
  // from the same source, so the two must never part.
  it("hold the entry's StrBuf and CHAR_EOM at the text box's", () => {
    const { entry, textBox } = real()
    const ours = entry.layouts.StrBuf
    const parted = ['size', 'length', 'chars'].filter(
      (member) =>
        JSON.stringify(ours?.fields[member]) !== JSON.stringify(textBox.strBuf.fields[member]),
    )
    expect(parted, "the entry's StrBuf members away from the text box's").toEqual([])
    const same = ours?.size === textBox.strBuf.size && ours.align === textBox.strBuf.align
    expect(same, "the entry's StrBuf of the text box's size and alignment").toBe(true)
    const eom = entry.constants.CHAR_EOM === textBox.constants.CHAR_EOM
    expect(eom, "the entry's CHAR_EOM the text box's").toBe(true)
  })
})
