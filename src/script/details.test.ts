import { describe, expect, it } from 'vitest'

import {
  abilityDetail,
  characterDetail,
  effectivenessTierDetail,
  effectName,
  effectWords,
  formByCauseDetail,
  formDetail,
  illusionDetail,
  itemDetail,
  keywordDetail,
  moveDetail,
  noStateDetail,
  phraseDetail,
  sheetDetail,
  sharedSlotDetail,
  teraTypeDetail,
} from './details'

describe('effectWords', () => {
  it.each([
    ['perish3', "Perish Song's count of 3"],
    ['stockpile1', "Stockpile's count of 1"],
    ['fallen2', 'Supreme Overlord with 2 fainted allies'],
    ['fallen1', 'Supreme Overlord with 1 fainted ally'],
    ['quarkdrivespe', 'Quark Drive raising Speed'],
    ['protosynthesisatk', 'Protosynthesis raising Attack'],
    ['highjumpkick', 'High Jump Kick'],
    ['deltastream', 'Delta Stream'],
    ['pokemon: Mimikyu-Busted', 'Mimikyu-Busted'],
    ['typechange', 'a type change'],
    ['typeadd', 'an added type'],
    ['nopp', 'no PP left'],
    ['healreplacement', 'the heal of the Pokémon that comes in'],
  ])('says %s as %j', (name, words) => {
    expect(effectWords(name)).toBe(words)
  })

  // One public log writes `|-end|…|fallenundefined|[silent]`: Showdown's own line, with no count.
  it('says a Supreme Overlord count the log leaves out as none', () => {
    expect(effectWords('fallenundefined')).toBe('Supreme Overlord with no count in the log')
  })

  it.each(['Electric Terrain', 'Strong Winds', 'a Pledge move', 'Gigantamax'])(
    'keeps the name %j, which is no ID',
    (name) => {
      expect(effectWords(name)).toBe(name)
    },
  )

  it('keeps an ID that the dex does not know', () => {
    expect(effectWords('slp')).toBe('slp')
  })
})

// A line of ours in the game names an effect as the game names a move or an ability: by its name
// alone, with no count or stat, which the line's detail keeps (#165).
describe('effectName', () => {
  it.each([
    ['perish3', 'Perish Song'],
    ['stockpile1', 'Stockpile'],
    ['fallen2', 'Supreme Overlord'],
    ['fallenundefined', 'Supreme Overlord'],
    ['quarkdrivespe', 'Quark Drive'],
    ['protosynthesisatk', 'Protosynthesis'],
    ['mindblown', 'Mind Blown'],
    ['deltastream', 'Delta Stream'],
    ['pokemon: Mimikyu-Busted', 'Mimikyu-Busted'],
    ['typechange', 'type change'],
    ['typeadd', 'added type'],
    ['nopp', 'no PP'],
    ['healreplacement', 'Z-Power heal'],
  ])('names %s %j', (name, words) => {
    expect(effectName(name)).toBe(words)
  })

  it.each(['Magma Storm', 'Strong Winds', 'slp'])(
    'keeps %j, a name or an ID no one knows',
    (name) => {
      expect(effectName(name)).toBe(name)
    },
  )

  // The review's U9: the table's lookup read a key every object inherits.
  it('keeps an ID that only an inherited key of the table matches', () => {
    expect(effectName('constructor')).toBe('constructor')
    expect(effectWords('constructor')).toBe('constructor')
  })
})

describe('the details of a fallback', () => {
  it('say an effect the stream holds no state for, with its phase', () => {
    expect(noStateDetail('perish3', 'start')).toBe("Perish Song's count of 3, as it starts")
    expect(noStateDetail('Protosynthesis', 'end')).toBe('Protosynthesis, as it ends')
    expect(noStateDetail('Heavy Rain', 'upkeep')).toBe('Heavy Rain, as it goes on')
    expect(noStateDetail('Future Sight', 'hitFromEmptySide')).toBe(
      'Future Sight, as it hits from a side with no Pokémon out',
    )
    expect(noStateDetail('a Pledge move', 'pledgeWaits')).toBe(
      'a Pledge move, as it waits for its ally',
    )
    expect(noStateDetail('a Pledge move', 'pledgeCombines')).toBe(
      "a Pledge move, as it combines with its ally's",
    )
    expect(noStateDetail('Fly', 'outOfReach')).toBe(
      'Fly, as it keeps its user out of reach after the user could not move',
    )
  })

  it('say what the game lacks and what it shows in its place', () => {
    expect(teraTypeDetail('Stellar')).toBe('the game has no Stellar Tera type')
    expect(formDetail('Aegislash-Blade', 'Aegislash')).toBe(
      'the game has no Aegislash-Blade; it shows Aegislash',
    )
    expect(moveDetail('Paleo Wave', 'Ancient Power', { type: 'Rock', category: 'Special' })).toBe(
      'the game has no Paleo Wave; it plays Ancient Power, its first special Rock move',
    )
    expect(abilityDetail('Special Order')).toBe(
      "the game has no Special Order; its line shows without the ability's pop-up",
    )
    expect(itemDetail('Miracle Berry')).toBe('the game has no Miracle Berry; its line shows alone')
  })

  it('say a form change by a cause the game lacks, and one with no cause', () => {
    expect(formByCauseDetail('Aegislash-Blade', 'Stance Change', 'Forecast')).toBe(
      'Aegislash-Blade through Stance Change: the game changes forms only through Forecast, and shows this one the same way',
    )
    expect(formByCauseDetail('Castform-Sunny', undefined, 'Forecast')).toBe(
      'Castform-Sunny with no cause in the log: the game changes forms only through Forecast, and shows this one the same way',
    )
  })

  it("say Illusion's end and the place two Pokémon share", () => {
    expect(illusionDetail()).toBe(
      "Illusion's end plays as a switch; the game's own scene changes the Pokémon in place",
    )
    expect(sharedSlotDetail('Zapdos')).toBe(
      "Zapdos and the ally disguised as it share one place in the game's team",
    )
  })

  it('say one character the font lacks as "it", and more as "they"', () => {
    expect(characterDetail('Pão', ['ã'], '?')).toBe(
      '"Pão" has ã, which the game\'s font lacks; it shows as ?',
    )
    expect(characterDetail('Pão #1', ['ã', '#'], '?')).toBe(
      '"Pão #1" has ã and #, which the game\'s font lacks; they show as ?',
    )
    expect(characterDetail('Pão #1!', ['ã', '#', '!'], '?')).toBe(
      '"Pão #1!" has ã, # and !, which the game\'s font lacks; they show as ?',
    )
  })

  it('say an effectiveness tier Showdown never writes and a team sheet no reader takes', () => {
    expect(effectivenessTierDetail('3')).toBe(
      'the effectiveness tier "3", where Showdown writes 1 or 2',
    )
    expect(sheetDetail()).toBe('an open team sheet the viewer cannot read')
  })

  it('say a keyword argument by its name', () => {
    expect(keywordDetail('still')).toBe('keyword argument [still]')
  })
})

describe('phraseDetail', () => {
  it('says the game has no line for the scene and our words show', () => {
    expect(phraseDetail('Sticky Web acting')).toBe(
      'the game has no line for Sticky Web acting; our words show',
    )
  })
})
