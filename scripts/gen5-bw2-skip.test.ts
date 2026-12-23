import { describe, expect, it } from 'vitest'

import { skipNumbers, skipRelations } from './gen5-bw2-skip'
import { SKIP_INPUT } from './gen5-bw2-skip.fixtures'

const swap = (role: keyof typeof SKIP_INPUT, from: string, to: string) => {
  if (!SKIP_INPUT[role].includes(from)) throw new Error(`the fixture's ${role} lacks ${from}`)
  return { ...SKIP_INPUT, [role]: SKIP_INPUT[role].replace(from, to) }
}

// Every address, offset, size and step here is invented (gen5-bw2-skip.fixtures.ts).

// Scene: a visitor goes to turn 12, and the page switches the near client to the game's own skip:
// it writes the other procedure into the client's mainProc and a target into its recording, and
// afterwards lets the sound effects be heard again (#223).
describe('skipNumbers', () => {
  it('finds both procedures, the effect work and the members of the switch by name', () => {
    const { procs, effect, layouts } = skipNumbers(SKIP_INPUT)
    expect(procs).toEqual({
      normal: { call: 0x02191b41, thumb: true },
      skip: { call: 0x02191a11, thumb: true },
    })
    expect(effect).toMatchObject({ name: 'sBtlvEffect', address: 0x0221d0d4 })
    expect(layouts.BtlMainModule.fields.clients).toEqual({ offset: 0x18, size: 12 })
    expect(layouts.BtlClient).toMatchObject({ size: 0x50, upTo: 'mainProc' })
    expect(layouts.BtlClient.fields).toMatchObject({
      'recPlayer.skipCount': { offset: 0x3a, size: 2 },
      'recPlayer.skipTarget': { offset: 0x48, size: 2 },
      mainProc: { offset: 0x4c, size: 4 },
    })
    expect(layouts.BtlvEffect).toMatchObject({ upTo: 'muteSE' })
    expect(layouts.BtlvEffect.fields.muteSE).toEqual({ offset: 0x24, size: 4, bit: 3, bits: 1 })
  })

  it('follows a member that moves', () => {
    const client = skipNumbers(swap('clientC', 'u8 clientId;', 'u32 clientIds[3];'))
    expect(client.layouts.BtlClient.fields).toMatchObject({
      'recPlayer.skipTarget': { offset: 0x52, size: 2 },
      mainProc: { offset: 0x54, size: 4 },
    })
    const wide = skipNumbers(swap('setupH', 'u32 lamps[2];', 'u32 lamps[4];'))
    expect(wide.layouts.BtlvEffect.fields.muteSE?.offset).toBe(0x2c)
    const late = skipNumbers(swap('effectC', 'u32 state : 3;', 'u32 state : 7;'))
    expect(late.layouts.BtlvEffect.fields.muteSE?.bit).toBe(7)
  })

  it('stops by name on two waits that disagree, at the switch and at the switch back', () => {
    const start = swap('clientC', 'CLIENT_SKIP_SEQ_INIT = 5', 'CLIENT_SKIP_SEQ_INIT = 4')
    expect(() => skipNumbers(start)).toThrow(
      'CLIENT_MAIN_SEQ_RECV_CMD and CLIENT_SKIP_SEQ_INIT are two steps',
    )
    const back = swap('clientC', 'CLIENT_SKIP_SEQ_RECV_CMD = 9', 'CLIENT_SKIP_SEQ_RECV_CMD')
    expect(() => skipNumbers(back)).toThrow(
      'CLIENT_MAIN_SEQ_RUN_CMD and CLIENT_SKIP_SEQ_RECV_CMD are two steps',
    )
  })

  it('throws by name on a member, a symbol or a procedure it lacks', () => {
    expect(() => skipNumbers(swap('mainH', 'clients[3]', 'kites[3]'))).toThrow(
      'the struct BtlMainModule has no member clients',
    )
    expect(() => skipNumbers(swap('clientC', 'u16 skipTarget;', 'u16 target;'))).toThrow(
      'BtlClient lacks recPlayer.skipTarget',
    )
    expect(() => skipNumbers(swap('clientC', '(*mainProc)', '(*proc)'))).toThrow(
      'the struct BtlClient has no member mainProc',
    )
    expect(() => skipNumbers(swap('effectC', 'u32 muteSE : 1;', 'u32 muteSE;'))).toThrow(
      'BtlvEffect.muteSE is no single bit',
    )
    expect(() => skipNumbers(swap('symbols', 'MainProcRecPlay', 'MainProcSpin'))).toThrow(
      'the symbol BattleClient_MainProcRecPlay is missing',
    )
    expect(() => skipNumbers(swap('symbols', 'addr:0x02191a10', 'addr:0x02191b40'))).toThrow(
      'BattleClient_MainProcNormal and BattleClient_MainProcRecPlay are one',
    )
  })
})

// Scene: a layout read wrong would write the switch into another member; the source's own comments
// catch it before a run (scripts/gen5-bw2-battle-real.test.ts runs these on the real numbers).
describe('skipRelations', () => {
  it('finds none broken on the fixture', () => {
    expect(skipRelations(skipNumbers(SKIP_INPUT), SKIP_INPUT)).toEqual([])
  })

  it('names each broken relation and no number', () => {
    const moved = skipNumbers(swap('setupH', 'u32 lamps[2];', 'u32 lamps[4];'))
    const shifted = skipNumbers(swap('effectC', 'u32 state : 3;', 'u32 state : 7;'))
    expect(skipRelations(moved, SKIP_INPUT)).toEqual([
      "BtlvEffect.executing at its comment's offset",
      "muteSE in the word before heapId's comment",
    ])
    expect(skipRelations(shifted, SKIP_INPUT)).toEqual(["muteSE at its comment's bit"])
    const { procs, ...rest } = skipNumbers(SKIP_INPUT)
    const outside = {
      ...rest,
      effect: { ...rest.effect, address: 0x01ff8200 },
      procs: { ...procs, skip: { call: 0x01ff8301, thumb: true } },
    }
    expect(skipRelations(outside, SKIP_INPUT)).toEqual([
      'sBtlvEffect in main RAM',
      'both procedures in main RAM',
    ])
  })
})
