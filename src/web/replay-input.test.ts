import { describe, expect, it } from 'vitest'

import { LONGEST_REPLAY_ID } from '../script/replay-id'
import { replayLink, ReplayInputError } from './replay-input'

const JSON_URL = 'https://replay.pokemonshowdown.com/smogtours-gen3ou-994052.json'

describe('the URL that replayLink reads', () => {
  it.each([
    'smogtours-gen3ou-994052',
    '  smogtours-gen3ou-994052  ',
    'smogtours-gen3ou-994052.json',
    'smogtours-gen3ou-994052.log',
    'https://replay.pokemonshowdown.com/smogtours-gen3ou-994052',
    'http://replay.pokemonshowdown.com/smogtours-gen3ou-994052',
    'replay.pokemonshowdown.com/smogtours-gen3ou-994052',
    'https://replay.pokemonshowdown.com/smogtours-gen3ou-994052.json',
    'https://replay.pokemonshowdown.com/smogtours-gen3ou-994052.log',
    'https://replay.pokemonshowdown.com/smogtours-gen3ou-994052?p2',
    'https://replay.pokemonshowdown.com/smogtours-gen3ou-994052#turn-3',
    'https://replay.pokemonshowdown.com/smogtours-gen3ou-994052/',
    'HTTPS://Replay.PokemonShowdown.com/smogtours-gen3ou-994052',
  ])('reads %j as the replay smogtours-gen3ou-994052', (input) => {
    expect(replayLink(input).url).toBe(JSON_URL)
  })

  it('keeps the password of a private replay in its ID', () => {
    const id = 'gen3ou-2345678901-0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5dpw'
    expect(replayLink(`https://replay.pokemonshowdown.com/${id}`).url).toBe(
      `https://replay.pokemonshowdown.com/${id}.json`,
    )
  })

  it('refuses a link to another host', () => {
    expect(() => replayLink('https://example.com/smogtours-gen3ou-994052').url).toThrow(
      ReplayInputError,
    )
    expect(() => replayLink('https://example.com/smogtours-gen3ou-994052').url).toThrow(
      'example.com is not replay.pokemonshowdown.com: paste a replay ID or a link to replay.pokemonshowdown.com',
    )
  })

  it('refuses a link that is not http or https', () => {
    expect(() => replayLink('ftp://replay.pokemonshowdown.com/gen3ou-1').url).toThrow(
      'ftp: is not a web link: paste a replay ID or a link to replay.pokemonshowdown.com',
    )
  })

  it('refuses text with a slash that is no link', () => {
    expect(() => replayLink('https://replay pokemonshowdown/x').url).toThrow(
      '"https://replay pokemonshowdown/x" is not a link: paste a replay ID or a link to replay.pokemonshowdown.com',
    )
  })

  it('refuses empty input', () => {
    expect(() => replayLink('   ').url).toThrow(
      'No replay given: paste a replay ID or a link to replay.pokemonshowdown.com',
    )
  })

  it.each([
    'smogtours gen3ou 994052',
    'https://replay.pokemonshowdown.com/',
    'https://replay.pokemonshowdown.com/a/b',
    'https://replay.pokemonshowdown.com/-gen3ou',
    'Smogtours-Gen3ou-994052',
  ])('refuses %j, which holds no replay ID', (input) => {
    expect(() => replayLink(input).url).toThrow(/is not a replay ID: replay IDs look like /)
  })

  it('refuses an ID longer than the longest Showdown writes', () => {
    const id = 'w'.repeat(LONGEST_REPLAY_ID)
    expect(replayLink(id).url).toBe(`https://replay.pokemonshowdown.com/${id}.json`)
    expect(() => replayLink(`${id}w`).url).toThrow(/is not a replay ID: replay IDs look like /)
  })
})

describe('replayLink', () => {
  const LINK = 'https://replay.pokemonshowdown.com/smogtours-gen3ou-994052'

  it.each([
    `${LINK}?p2`,
    `${LINK}.json?p2`,
    `${LINK}/?p2#turn-3`,
    `${LINK}?turn=3&p2`,
    `${LINK}?p2&t=3`,
    'replay.pokemonshowdown.com/smogtours-gen3ou-994052?p2',
    'smogtours-gen3ou-994052?p2',
  ])('reads %j as a replay watched from player 2', (input) => {
    expect(replayLink(input)).toMatchObject({ url: JSON_URL, near: 'p2' })
  })

  it.each([
    LINK,
    'smogtours-gen3ou-994052',
    `${LINK}?turn=3`,
    `${LINK}?p20`,
    `${LINK}#?p2`,
    'smogtours-gen3ou-994052#?p2',
  ])('reads %j as a replay watched from player 1', (input) => {
    expect(replayLink(input)).toMatchObject({ url: JSON_URL, near: 'p1' })
  })
})

// A link's turn (#217), read as Showdown's replay page reads it: `turn`, else `t`, the leading
// digits, and a negative number as the start.
describe('the turn of a link', () => {
  const ID = 'smogtours-gen3ou-994052'

  it.each([
    ['?turn=31', 31],
    ['?t=31', 31],
    ['?p2&turn=31', 31],
    ['?turn=31&t=4', 31],
    ['?turn=&t=4', 4],
    ['?turn=3abc', 3],
    ['?turn=31#turn-4', 31],
  ])('reads %j as turn %i', (query, turn) => {
    expect(replayLink(`${ID}${query}`).turn).toBe(turn)
  })

  it.each(['', '?turn=-2', '?turn=x', '?turn=', '?turn=0', '?p2', '#?turn=31'])(
    'reads %j as a replay from its start',
    (query) => {
      expect(replayLink(`${ID}${query}`).turn).toBeUndefined()
    },
  )

  it('reads the turn and the side of one link', () => {
    expect(replayLink(`${ID}?p2&turn=31`)).toMatchObject({ near: 'p2', turn: 31 })
  })
})
