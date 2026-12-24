import { describe, expect, it } from 'vitest'

import JSON_OF from '../../../test/fixtures/replays/gen5ou-2718717830.json'
import GEN9 from '../../../test/fixtures/replays/gen9ou-2719598518.json'
import { downloadedFile, jsonFile } from '../../script/saved-replay-testing'
import { FetchError } from '../fetch'
import { LARGEST_FILE } from '../replay-source'
import { VISITOR_LINES } from '../visitor'
import { type OwnDeps, ownReplay } from './own-replay'
import { replayPick } from './replay-pick'
import type { ReplayChoice } from './replay-player'
import { NUMBERS } from './replay-player-testing'
import { WAITING } from './replay-words'
import { NOT_A_REPLAY } from './wrong-file'

const ID = 'gen5ou-2718717830'
const URL_OF = `https://replay.pokemonshowdown.com/${ID}.json`
const LABEL = 'Gen 5 OU: isolatedstar vs abc2158 (2718717830)'

/** A page's own-replay loader: what it said, picked and how often it cleared the picker. */
function setup(more: Partial<OwnDeps> = {}) {
  const page = { said: [] as string[], picked: [] as ReplayChoice[], taken: 0, busy: false }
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
    busy: (on) => {
      page.busy = on
    },
    running: () => false,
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

  it("keeps a link's turn and says it plays from it", async () => {
    const { own, page } = setup()
    await own.link(`${ID}?turn=12&p2`)
    expect(page.picked[0]).toMatchObject({ turn: 12, near: 'p2' })
    expect(page.said.at(-1)).toBe(`Loaded ${LABEL}. It plays from turn 12. Waiting for a dump.`)
  })

  it("says that a link's turn lies past the end", async () => {
    const { own, page } = setup()
    await own.link(`${ID}?turn=99`)
    expect(page.said.at(-1)).toBe(
      `Loaded ${LABEL}. It ends in turn 20, so it has no turn 99. Waiting for a dump.`,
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

const saved = (text: string, name = 'saved.html') => new File([text], name)

/** A file whose text waits until the spec lets it go. */
function slowFile(text: string) {
  let answer: () => void = () => undefined
  const held = new Promise<string>((done) => {
    answer = () => {
      done(text)
    }
  })
  const file = saved(text)
  Object.defineProperty(file, 'text', { value: () => held })
  return {
    file,
    answer: () => {
      answer()
    },
  }
}

// Scene: the visitor picks a saved replay file, or drops one on the page (#220).
describe('ownReplay with a file', () => {
  it('picks a downloaded replay page and a JSON file', async () => {
    const { own, page } = setup()
    await own.file(saved(downloadedFile(JSON_OF)))
    await own.file(saved(jsonFile(JSON_OF), `${ID}.json`))
    expect(page.picked.map(({ id, label, near }) => [id, label, near])).toEqual([
      [ID, LABEL, undefined],
      [ID, LABEL, undefined],
    ])
    expect(page.taken).toBe(2)
    expect(page.said.slice(0, 2)).toEqual([
      'Loading the replay file.',
      `Loaded ${LABEL}. Waiting for a dump.`,
    ])
  })

  it('says that a file holds no replay, in the words of the Emerald page', async () => {
    const { own, page } = setup()
    await own.file(saved('<html><body>Hello</body></html>'))
    expect(page.said.at(-1)).toBe(VISITOR_LINES.fileReplay.text)
    await own.file(saved('{}', 'other.json'))
    expect(page.said.at(-1)).toBe(VISITOR_LINES.fileReplay.text)
    expect([page.picked, page.taken]).toEqual([[], 0])
  })

  it("refuses a file over the size bound with the Emerald page's line", async () => {
    const { own, page } = setup()
    await own.file(saved(' '.repeat(LARGEST_FILE + 1), 'huge.html'))
    expect(page.said.at(-1)).toBe(
      'huge.html holds 5.1 MB, and the viewer reads replay files up to 5 MB. Pick the replay file you saved from Showdown.',
    )
    expect(page.picked).toEqual([])
  })

  it('sends a game file to the dump field and keeps its name to itself', async () => {
    const { own, page } = setup()
    const dump = new File([new Uint8Array(LARGEST_FILE + 1)], 'my-dump.nds')
    await own.file(dump)
    expect(page.said.at(-1)).toBe(NOT_A_REPLAY)
    expect(page.said.join()).not.toContain('my-dump')
    expect([page.picked, page.taken]).toEqual([[], 0])
  })

  it('refuses a generation Black 2 does not play', async () => {
    const { own, page } = setup()
    await own.file(saved(jsonFile(GEN9), 'gen9.json'))
    expect(page.said.at(-1)).toBe('This replay is a Gen 9 battle. Black 2 plays Gen 1 to 5.')
    expect(page.picked).toEqual([])
  })

  it('lets the newer choice win over a slow file, as over a slow link', async () => {
    const slowOne = slowFile(jsonFile(JSON_OF))
    const { own, page } = setup()
    const first = own.file(slowOne.file)
    await own.link(`${ID}?p2`)
    slowOne.answer()
    await first
    expect(page.picked.map((choice) => choice.near)).toEqual(['p2'])
  })
})

// Scene: the panel of the replay before must not read as current while the next loads (#220).
describe('ownReplay, busy', () => {
  it('is busy from the Load until the load is over', async () => {
    const answer = slow()
    const { own, page } = setup({ fetchJson: answer.fetchJson })
    const loading = own.link(ID)
    expect(page.busy).toBe(true)
    answer.answer(JSON_OF)
    await loading
    expect(page.busy).toBe(false)
  })

  it('stays busy for the newer load when an older one ends', async () => {
    const [one, two] = [slow(), slow()]
    let calls = 0
    const fetchJson = () => (++calls === 1 ? one.fetchJson() : two.fetchJson())
    const { own, page } = setup({ fetchJson })
    const first = own.link(ID)
    void own.link(ID)
    one.answer(JSON_OF)
    await first
    expect(page.busy).toBe(true)
  })

  it('is free again after a refusal and after a drop', async () => {
    const { own, page } = setup()
    await own.link('not a link')
    expect(page.busy).toBe(false)
    void own.link(ID)
    own.drop()
    expect(page.busy).toBe(false)
  })
})

// Scene: the visitor picks the dump while a link or a file is on its way (#220).
describe('ownReplay, settled', () => {
  it('has nothing to wait for with no load in hand', async () => {
    await expect(setup().own.settled()).resolves.toBe(true)
  })

  it('does not wait for a fetch that never answers once a pick replaced it', async () => {
    const { own } = setup({ fetchJson: slow().fetchJson })
    void own.link(ID)
    const settled = own.settled()
    own.drop()
    await expect(settled).resolves.toBe(true)
    await expect(own.settled()).resolves.toBe(true)
  })

  it('says that the load in hand failed, was refused or did not build', async () => {
    const gone = () => Promise.reject(new FetchError('gone', URL_OF, 404))
    for (const more of [
      { fetchJson: gone },
      { fetchJson: () => Promise.resolve(GEN9) },
      { pick: () => Promise.resolve(false) },
    ]) {
      const { own } = setup(more)
      void own.link(ID)
      await expect(own.settled()).resolves.toBe(false)
    }
  })

  it('waits for the newer load when one replaces another', async () => {
    const [one, two] = [slow(), slow()]
    let calls = 0
    const fetchJson = () => (++calls === 1 ? one.fetchJson() : two.fetchJson())
    const { own } = setup({ fetchJson })
    void own.link(ID)
    const settled = own.settled()
    void own.link(ID)
    two.answer({})
    await expect(settled).resolves.toBe(false)
  })
})

// Scene: the visitor presses Watch from the other side while the linked replay builds (#220).
describe('ownReplay, a flip during the build', () => {
  it('shows the replay from the other side and says that it loaded', async () => {
    let near: 'p1' | 'p2' = 'p1'
    const said: string[] = []
    const shown: (string | undefined)[] = []
    const picker = replayPick({
      buildFiles: () => Promise.resolve({ numbers: NUMBERS }),
      near: {
        read: () => near,
        set: (next) => {
          near = next
        },
      },
      say: (line) => said.push(line),
      show: (picked) => shown.push(picked?.near),
      flippable: () => undefined,
      busy: () => undefined,
    })
    let flipped: Promise<unknown> | undefined
    const { own } = setup({
      say: (line) => said.push(line),
      pick: (choice) => {
        const built = picker.pick(choice)
        flipped = picker.flip()
        return built
      },
    })
    await own.link(ID)
    await flipped
    expect(shown).toEqual(['p2'])
    expect(said.at(-1)).toBe(`Loaded ${LABEL}. Waiting for a dump.`)
  })
})
