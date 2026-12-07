import { describe, expect, it } from 'vitest'

import { gen5ScriptOf, NEXT, replayScript } from '../../script/testing.ts'
import { printedCommand, printedPages } from './printed.ts'
import { buildGen5Replay, type Gen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented box: every character 8 pixels wide but the space, which is 2; a line of 248
// pixels, three lines a page.
const narrow = { ...NUMBERS, textBox: { ...NUMBERS.textBox, windowWidth: 40 } }

// Scene: the last lines of replay 1 print in Black 2's text box (#118).
describe('printedPages', () => {
  it('prints the forfeit of replay 1 as one page of one line', () => {
    expect(printedPages('isolatedstar forfeited.', 40, NUMBERS)).toEqual({
      pages: ['isolatedstar forfeited.'],
      fallbacks: [],
    })
  })

  // Scene: a clause's note of the simulator, longer than the window.
  it('breaks a text past the width at the last space that fits', () => {
    const note = 'Sleep Clause Mod activated. Bob cannot put a second foe to sleep.'
    expect(printedPages(note, 40, NUMBERS).pages).toEqual([
      'Sleep Clause Mod activated. Bob\ncannot put a second foe to sleep.',
    ])
  })

  it('breaks a word wider than a line inside it', () => {
    expect(printedPages('Thunderstorm', 40, narrow).pages).toEqual(['Thund\nersto\nrm'])
  })

  // Lane plan D4: a text past a page's lines goes out as one block per page.
  it('gives a page for each of the window’s lines in turn', () => {
    expect(printedPages('Rain Sun Hail Sand', 40, narrow).pages).toEqual([
      'Rain\nSun\nHail',
      'Sand',
    ])
  })

  // Lane plan D10: a character the font lacks shows as "?", as in a name.
  it('puts "?" for a character the font lacks and lists it at the line', () => {
    expect(printedPages('Pokémon Center forfeited.', 7, NUMBERS)).toEqual({
      pages: ['Pok?mon Center forfeited.'],
      fallbacks: [
        {
          line: 7,
          kind: 'character',
          detail: 'the printed line "Pokémon Center forfeited." shows "?" for "é"',
        },
      ],
    })
  })

  it('fails by name on a character with no advance', () => {
    const advances = Object.fromEntries(
      Object.entries(NUMBERS.textBox.advances).filter(([char]) => char !== 'Z'),
    )
    const box = { ...NUMBERS, textBox: { ...NUMBERS.textBox, advances } }
    expect(() => printedPages('Zekrom forfeited.', 7, box)).toThrow(
      'font 0 has no advance for "Z" (log line 8)',
    )
  })
})

// Scene: a printed block sends the carrier, and the page writes the text over it (lane plan D3).
describe('printedCommand', () => {
  it('sends the carrier line of the standard bank', () => {
    expect(printedCommand(NUMBERS)).toEqual({
      command: 'SC_MSG_STD',
      message: NUMBERS.text.standard.Bank0019_Text_ButNothingHappened,
      args: [],
    })
  })

  it('fails by name on a carrier the standard bank lacks', () => {
    const text = { ...NUMBERS.text, standard: {} }
    expect(() => printedCommand({ ...NUMBERS, text })).toThrow(
      'bw2.json has no Bank0019_Text_ButNothingHappened',
    )
  })
})

// Scenes of #141 (D7): Black 2 shows none of the simulator's messages from a command of ours, so
// each prints once, in a block of its own that sends the carrier alone.
describe('a message prints once', () => {
  /** The printed blocks of `replay` and each other block that names line `line`. */
  const around = (replay: Gen5Replay, line: number) => ({
    printed: replay.blocks.filter((block) => block.print !== undefined),
    others: replay.blocks.filter(
      (block) => block.print === undefined && block.lines.includes(line),
    ),
  })

  // Scene: gen5ou-2718717830 ends on isolatedstar's forfeit after the last turn, at index 286 of
  // its log.
  it('prints isolatedstar’s forfeit in one block that sends the carrier alone', () => {
    const replay = buildGen5Replay(replayScript('gen5ou-2718717830'), NUMBERS, 'gen5ou-2718717830')
    const { printed, others } = around(replay, 286)
    const forfeit = printed.filter((block) => block.print === 'isolatedstar forfeited.')
    expect(forfeit).toHaveLength(1)
    expect(forfeit[0]?.lines).toEqual([286])
    expect(forfeit[0]?.commands).toEqual([printedCommand(NUMBERS)])
    expect(others).toEqual([])
  })

  // Scene: Sleep Clause Mod stops Dugtrio's second Spore, as the simulator's rule
  // (sleepclausemod.onSetStatus) adds its note and refuses the sleep.
  it('leaves the Spore’s commands as they are and prints Sleep Clause Mod’s note once after it', () => {
    const spore = '|move|p1a: Dugtrio|Spore|p2a: Tyranitar'
    const note = '|-message|Sleep Clause Mod activated.'
    const alone = buildGen5Replay(gen5ScriptOf('|turn|1', spore), NUMBERS, 'gen5ou-1')
    const noted = buildGen5Replay(gen5ScriptOf('|turn|1', spore, note), NUMBERS, 'gen5ou-1')
    const sporeLine = NEXT + 1
    const sporeCommands = (replay: Gen5Replay) =>
      replay.blocks
        .filter((block) => block.lines.includes(sporeLine))
        .map((block) => block.commands)
    expect(sporeCommands(noted)).toEqual(sporeCommands(alone))
    expect(
      sporeCommands(alone)
        .flat()
        .map(({ command }) => command),
    ).toEqual(['SC_MOVE_MSG', 'SC_MOVE_ANIM'])
    const { printed, others } = around(noted, NEXT + 2)
    expect(printed.map(({ print, lines, commands }) => ({ print, lines, commands }))).toEqual([
      {
        print: 'Sleep Clause Mod activated.',
        lines: [NEXT + 2],
        commands: [printedCommand(NUMBERS)],
      },
    ])
    expect(others).toEqual([])
    expect(noted.blocks.findIndex((block) => block.print !== undefined)).toBeGreaterThan(
      noted.blocks.findIndex((block) => block.lines.includes(sporeLine)),
    )
  })
})
