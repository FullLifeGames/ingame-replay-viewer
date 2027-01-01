import { describe, expect, it } from 'vitest'

import { ENTRY, ROUTINE } from './direct-entry.fixtures'
import { STAGE } from './disc.fixtures'
import { macroPlayer, type MacroStep } from './macro'
import { POSE_FRAMES, SCENERY_LIMIT, type SceneryChange, scenerySteps } from './scenery'
import { SCENERY } from './scenery.fixtures'
import { SCENERY_CALLS, SCENERY_MEMBERS, SCENERY_STAGES, type SceneryMember } from './scenery-order'
import { ADAPTER_LAYOUT } from './adapter.fixtures'

// Every number here is invented (scenery.fixtures.ts, direct-entry.fixtures.ts).

const ROOM = { offset: 0x35, size: 0x321 }

const numbersOf = (size = ROOM.size) => ({
  scenery: SCENERY,
  entry: ENTRY,
  stage: STAGE,
  adapter: {
    ...ADAPTER_LAYOUT,
    fields: { ...ADAPTER_LAYOUT.fields, 'sendCmd.data': { ...ROOM, size } },
  },
})

const CHANGE: SceneryChange = {
  adapter: 0x02134008,
  client: 0x02138000,
  style: 'single',
  background: 'route_19_winter',
  disc: 'shown',
}

const stepsOf = (change: Partial<SceneryChange> = {}) =>
  scenerySteps(numbersOf(), ROUTINE.scenery, { ...CHANGE, ...change })

const namesOf = (steps: readonly MacroStep[]) =>
  steps.map((step) => ('name' in step ? step.name : step.kind))

/** The order block of the change's first write: its address and its words by member. */
function blockOf(steps: readonly MacroStep[]) {
  const [first] = steps
  const write =
    first?.kind === 'write' ? first.writes.find((one) => one.field === BLOCK) : undefined
  if (write?.kind !== 'bytes') throw new Error('the change writes no order block')
  const view = new DataView(Uint8Array.from(write.bytes).buffer)
  const word = (member: SceneryMember) => view.getUint32(SCENERY_MEMBERS.indexOf(member) * 4, true)
  return { address: write.address, word }
}
const BLOCK = 'scenery block'

// Scene: the player has the page take a picture of each place. The game shows the next scenery at
// once, with no Pokémon, box or text in front, holds it until the picture is there, and then goes
// on with the battle as it stood.
describe('scenerySteps with a pose', () => {
  const posed = () => stepsOf({ quick: true, pose: POSE_FRAMES })

  it('hands the routine the change without a fade and the frames of the pose', () => {
    const { word } = blockOf(posed())
    expect([word('quick'), word('pose')]).toEqual([1, POSE_FRAMES])
  })

  it('names the pose between the change and its end, where the walk takes its picture', () => {
    const steps = posed()
    const { address } = blockOf(steps)
    expect(namesOf(steps)).toEqual(['scenery', 'posed', 'scenery-done'])
    // A page that missed the pose's few frames goes on with the change done, and never hangs.
    const oneOf = [SCENERY_STAGES.posed, SCENERY_STAGES.done]
    expect(steps[1]).toEqual({
      kind: 'until',
      name: 'posed',
      checks: [{ name: 'scenery stage', address, width: 4, oneOf }],
      holdFor: 1,
      limit: SCENERY_LIMIT,
    })
  })

  // Scene: the browser was busy for the whole pose, and the page hears of the change once it is
  // through, with the Pokémon back. The wait for the end, at which the walk takes its picture, then
  // never begins: the run passes it in the frame that ends the wait for the pose.
  it.each([
    ['stands', SCENERY_STAGES.posed, { step: 2, done: false }],
    ['is over', SCENERY_STAGES.done, { step: 3, done: true }],
  ])('while the pose %s, gives the walk its moment or passes it', (_, stage, heard) => {
    const player = macroPlayer(posed())
    player.next(() => SCENERY_STAGES.none)
    expect(player.next(() => SCENERY_STAGES.none)).toMatchObject({ step: 1, done: false })
    expect(player.next(() => stage)).toMatchObject(heard)
  })

  // Scene: a film set's disc. Its hide comes after the client is back, as in a change by itself.
  it("hides a film set's disc after the pose", () => {
    const steps = stepsOf({ pose: 3, disc: 'hidden', background: 'studio_11_1' })
    expect(namesOf(steps)).toEqual(['scenery', 'posed', 'scenery-done', 'stage', 'hide-disc'])
    const { word } = blockOf(steps)
    expect([word('quick'), word('pose')]).toEqual([0, 3])
  })

  it('names the places that the pose clears, and the functions it goes by', () => {
    const { word } = blockOf(posed())
    const places = [
      'mcssOffset',
      'mcssSysOffset',
      'countOffset',
      'cameraOffset',
      'waitOffset',
    ] as const
    expect(places.map(word)).toEqual([0x58, 0x1c, 0x24, 0x84, 0x34])
    expect(word('scenePlane')).toBe(SCENERY.constants.GX_PLANEMASK_BG0)
    const calls = ['getPlanes', 'setPlanes', 'getCamera', 'defaultCamera', 'setCamera'] as const
    expect(calls.map((member) => SCENERY_CALLS[member])).toEqual([
      'GFL_BGSysGetEnabledBGsA',
      'GFL_BGSysSetEnabledBGsA',
      'BtlvCamera_GetPosTarget',
      'BtlvCamera_GetDefaultPosTarget',
      'BtlvCamera_SetPosTarget',
    ])
    for (const member of calls) {
      expect(word(member), member).toBe(SCENERY.functions[SCENERY_CALLS[member]]?.call)
    }
  })

  it("leaves the routine's own words clear", () => {
    const { word } = blockOf(posed())
    const own = SCENERY_MEMBERS.filter((member) => member.startsWith('saved'))
    expect(own).toHaveLength(3 + 3 + 6)
    expect(own.map(word)).toEqual(own.map(() => 0))
  })
})

// Scene: the player picks a scenery. It still fades out and in, and nothing else changes.
describe('scenerySteps without a pose', () => {
  it('asks for the fade and no pose, and waits for no pose', () => {
    const steps = stepsOf()
    const { word } = blockOf(steps)
    expect([word('quick'), word('pose')]).toEqual([0, 0])
    expect(namesOf(steps)).toEqual(['scenery', 'scenery-done'])
  })

  // Scene: the walk's last change brings the battle's own scenery back, quick and with no pose.
  it('can go quick by itself', () => {
    const steps = stepsOf({ quick: true })
    const { word } = blockOf(steps)
    expect([word('quick'), word('pose')]).toEqual([1, 0])
    expect(namesOf(steps)).toEqual(['scenery', 'scenery-done'])
  })
})

describe("the longer block in the adapter's buffer", () => {
  it('still fits its tail, and throws by name where the buffer is too small', () => {
    const block = SCENERY_MEMBERS.length * 4
    const change = { ...CHANGE, quick: true, pose: POSE_FRAMES }
    const inRoom = (size: number) => () => scenerySteps(numbersOf(size), ROUTINE.scenery, change)
    expect(block).toBe(65 * 4)
    expect(inRoom(ROOM.size)).not.toThrow()
    expect(inRoom(block)).toThrow(
      "the adapter's sendCmd.data has no room for the scenery's routine",
    )
  })
})
