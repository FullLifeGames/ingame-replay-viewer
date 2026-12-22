import { describe, expect, it } from 'vitest'

import JSON_OF from '../../../test/fixtures/replays/gen5ou-2718717830.json'
import GEN9 from '../../../test/fixtures/replays/gen9ou-2719598518.json'
import { FetchError } from '../fetch'
import { VISITOR_LINES } from '../visitor'
import { type OwnDeps, ownReplay } from './own-replay'
import type { ReplayChoice } from './replay-player'
import { WAITING } from './replay-words'

const ID = 'gen5ou-2718717830'
const URL_OF = `https://replay.pokemonshowdown.com/${ID}.json`
const LABEL = 'Gen 5 OU: isolatedstar vs abc2158 (2718717830)'

/** A page's own-replay loader: what it said, picked and how often it cleared the picker. */
function setup(more: Partial<OwnDeps> = {}) {
  const page = { said: [] as string[], picked: [] as ReplayChoice[], taken: 0 }
  const own = ownReplay({
    fetchJson: () => Promise.resolve(JSON_OF),
    say: (line) => page.said.push(line),
    pick: (choice) => {
      page.picked.push(choice)
      return Promise.resolve(true)
    },
    taken: () => {
      page.taken += 1
    },
    ...more,
  })
  return { own, page }
}

/** An answer that waits until the spec lets it go. */
function slow() {
  let answer: (json: unknown) => void = () => undefined
  const json = new Promise<unknown>((done) => {
    answer = done
  })
  return { fetchJson: () => json, answer }
}

// Scene: the visitor types a link or an ID and presses Load (#220).
describe('ownReplay', () => {
  it('picks the linked replay and says that it loaded', async () => {
    const { own, page } = setup()
    await own.link(ID)
    expect(page.picked.map(({ id, label, near }) => [id, label, near])).toEqual([
      [ID, LABEL, undefined],
    ])
    await expect(page.picked[0]?.load()).resolves.toMatchObject({ id: ID })
    expect(page.taken).toBe(1)
    expect(page.said).toEqual(['Loading the replay link.', `Loaded ${LABEL}. Waiting for a dump.`])
  })

  it('sets the near side of a link with ?p2 for that replay', async () => {
    const { own, page } = setup()
    await own.link(`${URL_OF}?p2`)
    expect(page.picked[0]?.near).toBe('p2')
  })

  it('says that it skips the turn of a link', async () => {
    const { own, page } = setup()
    await own.link(`${ID}?turn=12`)
    expect(page.said.at(-1)).toBe(
      `Loaded ${LABEL}. This page plays from the beginning and ignores the link's turn 12. Waiting for a dump.`,
    )
  })

  it('refuses a generation Black 2 does not play, and picks nothing', async () => {
    const { own, page } = setup({ fetchJson: () => Promise.resolve(GEN9) })
    await own.link('gen9ou-2719598518')
    expect(page.said.at(-1)).toBe('This replay is a Gen 9 battle. Black 2 plays Gen 1 to 5.')
    expect([page.picked, page.taken]).toEqual([[], 0])
  })

  it('says why a fetch or a link failed, in the words of the Emerald page', async () => {
    const gone = () => Promise.reject(new FetchError('gone', URL_OF, 404))
    const missing = setup({ fetchJson: gone })
    await missing.own.link(ID)
    expect(missing.page.said.at(-1)).toBe(VISITOR_LINES.showdownMissing.text)
    const bad = setup()
    await bad.own.link('not a link')
    expect(bad.page.said.at(-1)).toBe(VISITOR_LINES.linkInput.text)
    const empty = setup({ fetchJson: () => Promise.resolve({}) })
    await empty.own.link(ID)
    expect(empty.page.said.at(-1)).toBe(VISITOR_LINES.linkReplay.text)
  })

  it('drops a slow link that a pick overtook, and takes its line off', async () => {
    const answer = slow()
    const { own, page } = setup({ fetchJson: answer.fetchJson })
    const loading = own.link(ID)
    own.drop()
    answer.answer(JSON_OF)
    await loading
    expect([page.picked, page.taken]).toEqual([[], 0])
    expect(page.said).toEqual(['Loading the replay link.', WAITING])
    own.drop()
    expect(page.said).toHaveLength(2)
  })

  it('keeps the newest of two links', async () => {
    const answer = slow()
    let calls = 0
    const fetchJson = () => (++calls === 1 ? answer.fetchJson() : Promise.resolve(JSON_OF))
    const { own, page } = setup({ fetchJson })
    const first = own.link(ID)
    await own.link(`${ID}?p2`)
    answer.answer(JSON_OF)
    await first
    expect(page.picked.map((choice) => choice.near)).toEqual(['p2'])
  })

  it('is settled once the link in hand is', async () => {
    const answer = slow()
    const { own, page } = setup({ fetchJson: answer.fetchJson })
    void own.link(ID)
    const settled = own.settled()
    answer.answer(JSON_OF)
    await settled
    expect(page.picked).toHaveLength(1)
  })

  it('leaves the loaded line out when the replay did not build', async () => {
    const { own, page } = setup({ pick: () => Promise.resolve(false) })
    await own.link(ID)
    expect(page.said).toEqual(['Loading the replay link.'])
  })
})
