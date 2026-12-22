import { describe, expect, it } from 'vitest'

import { NO_BATTLE, receive } from '../live/battle'
import { partsOf } from '../live/testing'
import { buildBattleScript } from '../script/build'
import { REPLAYS } from '../script/testing'
import { buildGen3Stream } from './backend'
import { beginLive, type LiveStream, nextPart } from './live'
import { standInRequest } from './live-testing'
import { decodeStream } from './stream/decode'
import { STREAM } from './stream/format'

const GEN9 = REPLAYS.filter(({ id }) => id.includes('gen9ou'))

// Scene: both Gen 9 OU test replays played as live battles, cut after each part the server sends.
// At each cut a stand-in request, made from the log, stands for Showdown's. Every cut's held
// translation must open the next one (`nextPart` stops by name otherwise), every byte build must
// open the next byte build, and the last cut ends with the replay's own END.
describe.each(GEN9)('the live stream of $id, cut after each part', ({ id, log }) => {
  it('grows from cut to cut and ends with the replay’s END', { timeout: 300_000 }, () => {
    expect(id).toMatch(/gen9ou/)
    const parts = partsOf(log)
    let battle = NO_BATTLE
    let stream: LiveStream | undefined
    let appended = 0
    parts.forEach((part, at) => {
      battle = receive(battle, part)
      const script = buildBattleScript(battle.log, 'p1')
      const request = standInRequest(script, battle.log, parts[at + 1])
      if (stream === undefined) {
        const turn = script.events.findLast((event) => event.kind === 'turn')?.number
        if (request.requestType !== 'move' || turn !== 1) return
        stream = beginLive(script, request).stream
        appended++
        return
      }
      const grown = nextPart(stream, script, request)
      if (grown === undefined) return
      expect(grown.stream.bytes.slice(STREAM.tablesEnd, stream.bytes.length)).toEqual(
        stream.bytes.slice(STREAM.tablesEnd),
      )
      expect(decodeStream(grown.stream.bytes).live).toBe(true)
      // A live battle keeps the Frontier, which the decoder leaves out (#219).
      expect(decodeStream(grown.stream.bytes).background).toBeUndefined()
      stream = grown.stream
      appended++
    })
    expect(appended).toBeGreaterThan(20)
    expect(stream?.ended).toBe(true)
    const whole = buildGen3Stream(buildBattleScript(log, 'p1'))
    const replayEnd = decodeStream(whole.bytes).instructions.at(-1)
    expect(decodeStream(stream?.bytes ?? new Uint8Array()).instructions.at(-1)).toEqual(replayEnd)
  })
})
