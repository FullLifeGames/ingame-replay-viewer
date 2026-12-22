import { describe, expect, it } from 'vitest'

import JSON_OF from '../../../test/fixtures/replays/gen5ou-2718717830.json'
import { downloadedFile, jsonFile, rawLog, replayPage } from '../../script/saved-replay-testing'
import { LARGEST_FILE } from '../replay-source'
import { dumpRefusal, isBinary, NOT_A_REPLAY, REPLAY_AS_DUMP } from './wrong-file'

const REASON = 'the words of the header check'
const file = (text: string, name = 'file') => new File([text], name)

// Scene: the visitor mixes the two file fields up (#220).
describe('isBinary', () => {
  it('takes a game file for one and no kind of saved replay', async () => {
    await expect(isBinary(new File([new Uint8Array(8192)], 'dump.nds'))).resolves.toBe(true)
    for (const make of [downloadedFile, replayPage, rawLog, jsonFile]) {
      await expect(isBinary(file(make(JSON_OF)))).resolves.toBe(false)
    }
    await expect(isBinary(file(''))).resolves.toBe(false)
  })
})

describe('dumpRefusal', () => {
  // The live page has no field "Replay file" to send the visitor to.
  it("keeps the header check's words on the live page", async () => {
    const saved = file(jsonFile(JSON_OF))
    await expect(dumpRefusal(saved, REASON, true)).resolves.toBe(REASON)
  })

  it('names the other field in both sentences', () => {
    expect(NOT_A_REPLAY).toBe(
      'This file holds no replay. If it is your Black 2 (USA) dump, pick it in the dump field below.',
    )
    expect(REPLAY_AS_DUMP).toBe(
      'This file is a replay. Pick it at "Replay file" above, and pick your Black 2 (USA) dump here.',
    )
  })

  it('sends a saved replay to the replay field', async () => {
    for (const make of [downloadedFile, replayPage, rawLog, jsonFile]) {
      await expect(dumpRefusal(file(make(JSON_OF)), REASON)).resolves.toBe(REPLAY_AS_DUMP)
    }
  })

  it("keeps the header check's words for any other file", async () => {
    await expect(dumpRefusal(file('just some text'), REASON)).resolves.toBe(REASON)
    await expect(dumpRefusal(new File([new Uint8Array(8192)], 'x'), REASON)).resolves.toBe(REASON)
  })

  it('does not read a file over the replay bound', async () => {
    const large = { name: 'large', size: LARGEST_FILE + 1, text: () => Promise.reject(new Error()) }
    await expect(dumpRefusal(large, REASON)).resolves.toBe(REASON)
  })
})
