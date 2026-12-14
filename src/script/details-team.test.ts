import { describe, expect, it } from 'vitest'

import {
  avatarClassDetail,
  extraMoveDetail,
  fontCharacterDetail,
  heldItemDetail,
  leadAbilityDetail,
  monNameWords,
  nameCutDetail,
  teamSizeDetail,
  TRAINER_NAME_PLACES,
  TRAINER_NAME_WORDS,
  unrevealedSetDetail,
} from './details-team'

// Scene: a row of the Black 2 page's list reads "<kind>: <log line>; <detail>", and the log line
// already shows whose Pokémon or team it is (#170). The detail names a Pokémon by its species,
// in a plain sentence that repeats none of the kind's words.
describe('the details of a party row', () => {
  it('say what the game gives a Pokémon the log reveals nothing of', () => {
    expect(unrevealedSetDetail('Magneton', { ability: 'Magnet Pull', gen: 3 })).toBe(
      'the game gives Magneton Magnet Pull, its first ability in Gen 3, and no moves or item',
    )
    expect(unrevealedSetDetail('Gengar', undefined)).toBe(
      'the game gives Gengar no moves, item or ability',
    )
  })

  it('say what a Pokémon holds in the log and in the game', () => {
    expect(heldItemDetail('Snorlax', 'Miracle Berry')).toBe(
      'Snorlax holds Miracle Berry in the log and no item in the game',
    )
  })

  it('count the team, with one member and with several', () => {
    expect(teamSizeDetail(3, 6, 'Kestrel')).toBe(
      `the team of "Kestrel" has 6 Pokémon and the log shows 3, so the game's team holds those 3`,
    )
    expect(teamSizeDetail(1, 6, 'Kestrel')).toBe(
      `the team of "Kestrel" has 6 Pokémon and the log shows 1, so the game's team holds that one`,
    )
    expect(teamSizeDetail(3, 6, 'Kestrel 42')).toBe(
      `the team of "Kestrel 42" has 6 Pokémon and the log shows 3, so the game's team holds those 3`,
    )
  })

  it('count a team whose trainer the log does not name', () => {
    expect(teamSizeDetail(3, 6, undefined)).toBe(
      "the team has 6 Pokémon and the log shows 3, so the game's team holds those 3",
    )
  })

  it('name a lead’s ability and a move past four', () => {
    expect(leadAbilityDetail('Pressure', 'Dusclops')).toBe(
      "the game shows Dusclops's Pressure as it comes in",
    )
    expect(extraMoveDetail('Ferrothorn', 'Protect')).toBe(
      "the log shows Protect after Ferrothorn's first four moves; the game holds those four",
    )
  })

  it('name the stand-in of an avatar, never the avatar', () => {
    expect(avatarClassDetail('Youngster')).toBe('the game shows a Youngster')
    expect(avatarClassDetail('Ace Trainer')).toBe('the game shows an Ace Trainer')
  })

  it('never name a side', () => {
    const details = [
      unrevealedSetDetail('Magneton', { ability: 'Magnet Pull', gen: 3 }),
      heldItemDetail('Snorlax', 'Miracle Berry'),
      teamSizeDetail(3, 6, 'Kestrel'),
      teamSizeDetail(3, 6, undefined),
      TRAINER_NAME_WORDS,
      leadAbilityDetail('Pressure', 'Dusclops'),
      extraMoveDetail('Ferrothorn', 'Protect'),
      monNameWords('Charizard'),
    ]
    expect(details.filter((detail) => /\b(near|far|side)\b/.test(detail))).toEqual([])
  })
})

// Scene: a name past the game's room shows cut short, and a name with a character the font lacks
// shows "?" in its place (#142, #170).
describe('the details of a name', () => {
  it('name a trainer by no side and a Pokémon by species', () => {
    expect(TRAINER_NAME_WORDS).toBe("the trainer's name")
    expect(monNameWords('Charizard')).toBe("Charizard's name")
  })

  it('show a cut name as the game shows it', () => {
    expect(nameCutDetail(monNameWords('Charizard'), 'battle beast', 'battle bea')).toBe(
      `Charizard's name "battle beast" shows as "battle bea"`,
    )
    expect(nameCutDetail(TRAINER_NAME_WORDS, 'isolatedstar', 'isola')).toBe(
      `the trainer's name "isolatedstar" shows as "isola"`,
    )
  })

  // Scene (#204): the game cuts a trainer's name where it keeps it, and the far and the near
  // trainer's name show in other places; the win line prints the name whole and is named nowhere.
  it('name the places that show a trainer’s cut name, near and far', () => {
    expect(
      nameCutDetail(TRAINER_NAME_WORDS, 'isolatedstar', 'isola', TRAINER_NAME_PLACES.near),
    ).toBe(
      `the trainer's name "isolatedstar" shows as "isola" when a Pokémon goes back to the trainer`,
    )
    expect(
      nameCutDetail(TRAINER_NAME_WORDS, 'isolatedstar', 'isola', TRAINER_NAME_PLACES.far),
    ).toBe(
      `the trainer's name "isolatedstar" shows as "isola" in the challenge and when the trainer sends out, withdraws or takes back a Pokémon`,
    )
    expect(TRAINER_NAME_PLACES.near).not.toContain('win')
    expect(TRAINER_NAME_PLACES.far).not.toContain('win')
  })

  it('show a cut that ends in spaces without them', () => {
    expect(
      nameCutDetail(TRAINER_NAME_WORDS, 'second children', 'second ', TRAINER_NAME_PLACES.near),
    ).toBe(`the trainer's name "second children" shows as "second" ${TRAINER_NAME_PLACES.near}`)
  })

  it('show a character the font lacks as its stand-in', () => {
    expect(fontCharacterDetail(monNameWords('Ferrothorn'), 'Fé', 'é', '?')).toBe(
      `Ferrothorn's name "Fé" shows "?" for "é"`,
    )
  })
})
