import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { ScriptError } from '../script/errors'
import type { BattleScript } from '../script/events'
import { DOUBLES_REPLAYS, replayScript, scriptOf } from '../script/testing'
import { buildGen3Stream, gensText, PLAYED_GENS, PLAYED_GENS_TEXT } from './backend'
import { Gen3Error, GenerationRefusal } from './errors'
import { decodeStream } from './stream/decode'
import { speciesOf } from './tables/lookup'
import trainerPics from './tables/trainer-pics.json'
import { streamOfLog, withoutAvatars } from './testing'

const full = { maxHp: 100, level: 100, shiny: false } as const

/** A Gen 9 script that names Gen 10, which no log gives today. */
const gen10Script = (): BattleScript => ({ ...buildBattleScript('|gen|9\n'), gen: 10 })

describe('buildGen3Stream', () => {
  it('takes each trainer pic from the avatar on the player line (#20)', () => {
    const log = [
      '|gen|3',
      '|player|p1|Alice|steven|',
      '|player|p2|Bob|red|',
      '|start',
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
      '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
    ]
    const { trainers } = decodeStream(buildGen3Stream(buildBattleScript(log.join('\n'))).bytes)
    expect(trainers.near.trainerPic).toBe(trainerPics.TRAINER_PIC_STEVEN)
    expect(trainers.far.trainerPic).toBe(trainerPics.TRAINER_PIC_RED)
  })

  it('opens with the trainers, the teams, INTRO and the leads far first (X1)', () => {
    const result = streamOfLog()
    const stream = decodeStream(result.bytes)
    expect(stream.trainers).toEqual({
      near: {
        name: 'Alice',
        trainerPic: trainerPics.TRAINER_PIC_BRENDAN,
        teamSize: 6,
        revealed: 1,
      },
      far: { name: 'Bob', trainerPic: trainerPics.TRAINER_PIC_MAY, teamSize: 6, revealed: 1 },
    })
    const dugtrio = { ...full, species: speciesOf('Dugtrio').number, gender: 'male' }
    const tyranitar = { ...full, species: speciesOf('Tyranitar').number, gender: 'male' }
    expect(stream.parties.near).toEqual([{ ...dugtrio, nickname: 'Dugtrio' }, ...nulls(5)])
    expect(stream.parties.far).toEqual([{ ...tyranitar, nickname: 'Tyranitar' }, ...nulls(5)])
    expect(result.instructions).toEqual([
      { line: 5, instruction: { op: 'intro' } },
      { line: 5, instruction: { op: 'print', text: 'You are challenged by Bob!' } },
      { line: 7, instruction: { op: 'print', text: 'Bob sent out Tyranitar!' } },
      { line: 7, instruction: { op: 'sendOut', side: 'far', slot: 0, hp: 100, status: 'none' } },
      { line: 6, instruction: { op: 'print', text: 'Go! Dugtrio!' } },
      { line: 6, instruction: { op: 'sendOut', side: 'near', slot: 0, hp: 100, status: 'none' } },
      { line: 7, instruction: { op: 'end', outcome: 'unknown' } },
    ])
    expect(stream.instructions).toEqual(result.instructions.map(({ instruction }) => instruction))
  })

  it('sends out leads with exact full HP at their own maximum (#41, #218)', () => {
    const script = buildBattleScript(
      ['|gen|3', '|player|p1|Alice|1|', '|player|p2|Bob|2|', '|start'].join('\n') +
        '\n|switch|p1a: Metagross|Metagross|319/319\n|switch|p2a: Regice|Regice|364/364\n',
    )
    const sendOuts = buildGen3Stream(script).instructions.filter(
      ({ instruction }) => instruction.op === 'sendOut',
    )
    expect(sendOuts.map(({ instruction }) => instruction)).toEqual([
      { op: 'sendOut', side: 'far', slot: 0, hp: 364, status: 'none' },
      { op: 'sendOut', side: 'near', slot: 0, hp: 319, status: 'none' },
    ])
  })

  it('passes the dropped lines on and lists no fallback for a plain battle', () => {
    const script = withoutAvatars(scriptOf('|', '|turn|1'))
    const result = buildGen3Stream(script)
    expect(result.dropped).toBe(script.dropped)
    expect(result.fallbacks).toEqual([])
    expect(result.instructions.at(-2)).toEqual({ line: 9, instruction: { op: 'turn', number: 1 } })
  })

  it('builds a stream for a Gen 4 battle (#86)', () => {
    const script = buildBattleScript(
      ['|gen|4', '|player|p1|Alice|1|', '|player|p2|Bob|2|', '|start'].join('\n') +
        '\n|switch|p1a: Dugtrio|Dugtrio, M|100/100\n|switch|p2a: Tyranitar|Tyranitar, M|100/100\n',
    )
    expect(buildGen3Stream(script).instructions.at(-1)).toEqual({
      line: 5,
      instruction: { op: 'end', outcome: 'unknown' },
    })
  })

  it('builds a stream for a Gen 5 battle (#87)', () => {
    const script = buildBattleScript(
      ['|gen|5', '|player|p1|Alice|1|', '|player|p2|Bob|2|', '|start'].join('\n') +
        '\n|switch|p1a: Jirachi|Jirachi|100/100\n|switch|p2a: Tyranitar|Tyranitar, M|100/100\n',
    )
    expect(buildGen3Stream(script).instructions.at(-1)).toEqual({
      line: 5,
      instruction: { op: 'end', outcome: 'unknown' },
    })
  })

  it('builds a stream for a Gen 6 battle (#125)', () => {
    const script = buildBattleScript(
      ['|gen|6', '|player|p1|Alice|1|', '|player|p2|Bob|2|', '|start'].join('\n') +
        '\n|switch|p1a: Venusaur|Venusaur, M|100/100\n|switch|p2a: Sylveon|Sylveon, F|100/100\n',
    )
    expect(buildGen3Stream(script).instructions.at(-1)).toEqual({
      line: 5,
      instruction: { op: 'end', outcome: 'unknown' },
    })
  })

  it('builds a stream for a Gen 9 battle (#88)', () => {
    const script = buildBattleScript(
      ['|gen|9', '|player|p1|Alice|1|', '|player|p2|Bob|2|', '|start'].join('\n') +
        '\n|switch|p1a: Ogerpon|Ogerpon, F|100/100\n|switch|p2a: Gholdengo|Gholdengo|100/100\n',
    )
    expect(buildGen3Stream(script).instructions.at(-1)).toEqual({
      line: 5,
      instruction: { op: 'end', outcome: 'unknown' },
    })
  })

  it('builds a stream for a Gen 7 battle (#131)', () => {
    const script = buildBattleScript(
      ['|gen|7', '|player|p1|Alice|1|', '|player|p2|Bob|2|', '|start'].join('\n') +
        '\n|switch|p1a: Kartana|Kartana|100/100\n|switch|p2a: Toxapex|Toxapex, F|100/100\n',
    )
    expect(buildGen3Stream(script).instructions.at(-1)).toEqual({
      line: 5,
      instruction: { op: 'end', outcome: 'unknown' },
    })
  })

  it('builds a stream for a Gen 8 battle (#135)', () => {
    const script = buildBattleScript(
      ['|gen|8', '|player|p1|Alice|1|', '|player|p2|Bob|2|', '|start'].join('\n') +
        '\n|switch|p1a: Dragapult|Dragapult, F|100/100\n|switch|p2a: Corviknight|Corviknight, M|100/100\n',
    )
    expect(buildGen3Stream(script).instructions.at(-1)).toEqual({
      line: 5,
      instruction: { op: 'end', outcome: 'unknown' },
    })
  })

  // No log reaches the refusal since Gen 8 plays (#135): the script stops at a later generation
  // first. These specs build a Gen 10 script by hand, as a client that follows Gen 10 would.
  it('stops a |gen|10 log at the script, which the client cannot follow (#135)', () => {
    expect(() => buildBattleScript('|gen|10\n')).toThrow(ScriptError)
    expect(() => buildBattleScript('|gen|10\n')).toThrow('the client cannot follow "|gen|10"')
  })

  it('refuses a Gen 10 script with a GenerationRefusal that carries the gen (#87, #135)', () => {
    expect(() => buildGen3Stream(gen10Script())).toThrow(GenerationRefusal)
    expect(() => buildGen3Stream(gen10Script())).toThrow(expect.objectContaining({ gen: 10 }))
  })

  it('refuses a Gen 10 script with a GenerationRefusal that names the played generations (#59, #135)', () => {
    expect(() => buildGen3Stream(gen10Script())).toThrow(Gen3Error)
    expect(() => buildGen3Stream(gen10Script())).toThrow(
      expect.objectContaining({
        name: 'GenerationRefusal',
        gen: 10,
        message: 'the stream plays Gen 1 to 9 battles, this one is Gen 10',
      }),
    )
  })

  it.each(DOUBLES_REPLAYS)('builds a stream for the double $id (#160)', ({ id }) => {
    const { bytes, instructions } = buildGen3Stream(replayScript(id))
    const stream = decodeStream(bytes)
    expect(stream.battleType).toBe('double')
    expect(stream.instructions).toHaveLength(instructions.length)
    expect(stream.instructions.at(-1)?.op).toBe('end')
  })

  it('refuses a double with one lead on a side by name (#160)', () => {
    const log = [
      '|gen|9',
      '|gametype|doubles',
      '|player|p1|Alice|1|',
      '|player|p2|Bob|2|',
      '|start',
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
      '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
      '|switch|p2b: Zapdos|Zapdos|100/100',
      '|turn|1',
    ]
    const build = () => buildGen3Stream(buildBattleScript(log.join('\n')))
    expect(build).toThrow(Gen3Error)
    expect(build).toThrow('a double starts with two Pokémon a side, the near side with one')
  })

  it('refuses a Gen 10 double by its generation, as a single (#160)', () => {
    const double = buildBattleScript('|gen|9\n|gametype|doubles\n')
    expect(() => buildGen3Stream({ ...double, gen: 10 })).toThrow(GenerationRefusal)
  })
})

describe('gensText', () => {
  it('writes a run of generations as a range and joins the runs with "and" (#88, #131)', () => {
    expect(gensText([1, 2, 3, 9])).toBe('Gen 1 to 3 and Gen 9')
  })

  it('writes the played generations as one run (#135)', () => {
    expect(gensText(PLAYED_GENS)).toBe('Gen 1 to 9')
  })

  it('sorts the generations before it joins their runs', () => {
    expect(gensText([9, 1, 2])).toBe('Gen 1 to 2 and Gen 9')
  })

  it('writes a lone generation by its number', () => {
    expect(gensText([3])).toBe('Gen 3')
  })

  it('gives the played generations their words', () => {
    expect(PLAYED_GENS_TEXT).toBe(gensText(PLAYED_GENS))
  })
})

describe('the team tables', () => {
  it('give each Pokémon its gender, and a side without a team size its revealed count', () => {
    const script = buildBattleScript(
      ['|gen|3', '|player|p1|Alice|1|', '|player|p2|Bob|2|', '|start'].join('\n') +
        '\n|switch|p1a: Skarmory|Skarmory, F|100/100\n|switch|p2a: Magneton|Magneton|100/100\n',
    )
    const { trainers, parties } = decodeStream(buildGen3Stream(script).bytes)
    expect([trainers.near.teamSize, trainers.far.teamSize]).toEqual([1, 1])
    expect([parties.near[0]?.gender, parties.far[0]?.gender]).toEqual(['female', 'none'])
  })

  it('list a nickname and a player name outside the charset with their lines', () => {
    const result = buildGen3Stream(
      buildBattleScript(
        [
          '|gen|3',
          '|player|p1|Alice★|',
          '|player|p2|Bob|',
          '|start',
          '|switch|p1a: Dug🙂|Dugtrio, M|100/100',
          '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
        ].join('\n') + '\n',
      ),
    )
    expect(result.fallbacks.map(({ line, kind }) => [line, kind])).toEqual([
      [1, 'character'],
      [4, 'character'],
    ])
    const { trainers, parties } = decodeStream(result.bytes)
    expect([trainers.near.name, parties.near[0]?.nickname]).toEqual(['Alice?', 'Dug?'])
  })

  it('refuse a seventh Pokémon on one side', () => {
    const switches = ['Zapdos', 'Suicune', 'Claydol', 'Blissey', 'Gengar', 'Jirachi'].map(
      (species) => `|switch|p1a: ${species}|${species}|100/100`,
    )
    expect(() => streamOfLog(...switches)).toThrow(/reveals 7 Pokémon/)
  })
})

const nulls = (count: number) => Array.from({ length: count }, () => null)
