import { describe, expect, it } from 'vitest'

import { ROUTINE } from '../../gen5/direct-entry.fixtures'
import { entryRun, MOMENT_GAP, playRun } from '../../gen5/replay-run'
import {
  ADAPTER,
  BATTLE_FRAME,
  BLOCKS,
  CHOICE,
  FILM_CHOICE,
  FILM_LOADED,
  ID,
  LABEL,
  LOADED,
  MARKS,
  NUMBERS,
  playing,
  setup,
  stepOf,
} from './replay-player-testing'
import {
  endLine,
  entryFailedLine,
  everyRefused,
  loadFailedLine,
  loadingLine,
  OUTSIDE_RUN,
  playingLine,
  SAVE_REFUSED,
  stoppedLine,
} from './replay-words'

// Scene: the visitor picks a test replay and the dump; the page queues the direct entry before
// the emulator starts, so the entry plays from boot's first frame.
/** The progress of a replay refused before anything loaded, so window.gen5.replay() reads why. */
const refused = (failed: string) => ({
  phase: 'failed',
  replay: ID,
  near: 'p1',
  turn: 0,
  block: 0,
  blocks: 0,
  failed,
})

describe('replayPlayer.start', () => {
  it('queues the entry before the emulator starts', async () => {
    const { player, plans, said } = setup()
    await expect(player.start(CHOICE, '')).resolves.toBe(true)
    expect(plans).toEqual([entryRun(LOADED.replay, NUMBERS, ROUTINE).plan])
    expect(said).toEqual([loadingLine(LABEL)])
    const entry = { phase: 'entry', replay: ID, near: 'p1', turn: 0, block: 0, blocks: BLOCKS }
    expect(player.progress()).toEqual(entry)
  })

  // Scene: the visitor ticked "Hide the pale disc"; the replay plays on a film set (#182, J3 a).
  it('asks the entry for the disc as the option stands at the start', async () => {
    let disc: 'hidden' | 'shown' = 'hidden'
    const { player, plans } = setup({ disc: () => disc })
    await player.start(FILM_CHOICE, '')
    disc = 'shown'
    const { replay } = FILM_LOADED
    expect(plans).toEqual([entryRun(replay, NUMBERS, ROUTINE, { disc: 'hidden' }).plan])
    expect(plans[0]).not.toEqual(entryRun(replay, NUMBERS, ROUTINE).plan)
  })

  // Scene: a script queued its own run before the pick; the page leaves it alone (D14).
  it('lets a run queued from outside win', async () => {
    const { player, plans, said, report } = setup()
    report.status = 'queued'
    await expect(player.start(CHOICE, '')).resolves.toBe(true)
    expect(plans).toEqual([])
    expect(said).toEqual([OUTSIDE_RUN])
    expect(player.progress()).toBeUndefined()
  })

  // Scene: the entry starts from power-on with no save, so a save in the address stops it (D15).
  it('refuses a replay with ?save= before anything loads', async () => {
    for (const search of ['?save=new-game', '?save=Not_A_Name']) {
      const { player, plans, said } = setup()
      await expect(player.start(CHOICE, search)).resolves.toBe(false)
      expect(plans).toEqual([])
      expect(said).toEqual([SAVE_REFUSED])
      expect(player.progress()).toEqual(refused(SAVE_REFUSED))
    }
  })

  it('refuses a frame count that is no whole number above 0', async () => {
    const { player, plans, said } = setup()
    await expect(player.start(CHOICE, '?every=0')).resolves.toBe(false)
    expect(plans).toEqual([])
    expect(said).toEqual([everyRefused('0')])
    expect(player.progress()).toEqual(refused(everyRefused('0')))
  })

  it('says why the build files are missing and does not start', async () => {
    const problem = 'The server has no build/gen5/bw2.json.'
    const { player, plans, said } = setup({ buildFiles: () => Promise.resolve({ problem }) })
    await expect(player.start(CHOICE, '')).resolves.toBe(false)
    expect(plans).toEqual([])
    expect(said.at(-1)).toBe(problem)
    expect(player.progress()).toMatchObject({ phase: 'failed', failed: problem })
  })

  it('says why the replay did not build and does not start', async () => {
    const { player, plans, said } = setup()
    const bad = { ...CHOICE, load: () => Promise.resolve('no replay') }
    await expect(player.start(bad, '')).resolves.toBe(false)
    expect(plans).toEqual([])
    expect(said.at(-1)).toBe(loadFailedLine(LABEL, 'replay JSON is not an object'))
  })
})

// Scene: once the entry stands at the action menu, the page reads the player's adapter and
// queues the play MOMENT_GAP frames after the mark battle, as the run script does.
describe('replayPlayer after the entry', () => {
  it('queues the play at battle + MOMENT_GAP with the adapter read', async () => {
    const { plans, player } = await playing()
    expect(plans[1]).toEqual(
      playRun(LOADED.replay, NUMBERS, { adapter: ADAPTER, marks: MARKS, side: 'p1' }),
    )
    expect(plans[1]?.startAt).toBe(BATTLE_FRAME + MOMENT_GAP)
    expect(player.progress()).toMatchObject({ phase: 'play', block: 0 })
  })

  it('asks the play for a frame every ?every= frames', async () => {
    const { plans } = await playing('?every=30')
    const asked = playRun(LOADED.replay, NUMBERS, {
      adapter: ADAPTER,
      marks: MARKS,
      every: 30,
      side: 'p1',
    })
    expect(plans[1]).toEqual(asked)
  })

  it('says a failed entry', async () => {
    const { player, end, said, plans } = setup()
    await player.start(CHOICE, '')
    end('failed', 'the frame hook threw: Error: x')
    expect(plans).toHaveLength(1)
    expect(said.at(-1)).toBe(entryFailedLine('the frame hook threw: Error: x'))
    expect(player.progress()).toMatchObject({ phase: 'failed' })
  })

  it('says an entry that ended with no mark battle', async () => {
    const { player, end, said } = setup()
    await player.start(CHOICE, '')
    end('done')
    expect(said.at(-1)).toBe(entryFailedLine('the entry ended with no mark battle'))
  })
})

// Scene: the play runs block by block; the page says which block plays, the end at the last
// scene, or the block where it stopped with its log lines.
describe('replayPlayer during the play', () => {
  it('says block N of M each tick', async () => {
    const { plans, report, ticks, said, player } = await playing()
    ticks.tick?.()
    expect(said.at(-1)).toBe(playingLine(LABEL, 0, BLOCKS))
    report.step = stepOf(plans[1], 'until', 'b3')
    ticks.tick?.()
    expect(said.at(-1)).toBe(playingLine(LABEL, 3, BLOCKS))
    expect(player.progress()).toMatchObject({ phase: 'play', block: 3 })
  })

  it('says the end line at the play’s end', async () => {
    const { end, said, player, ticks } = await playing()
    end('done')
    expect(said.at(-1)).toBe(endLine(LOADED.end))
    const last = { phase: 'ended', replay: ID, block: BLOCKS, blocks: BLOCKS }
    expect(player.progress()).toEqual({ ...last, near: 'p1', turn: LOADED.turns.at(-1) })
    expect(ticks.stopped).toBe(true)
  })

  // Scene: the list beside the game takes the end line at the play's end, and only then.
  it('hands the end line to the list at the play’s end alone', async () => {
    const ended: string[] = []
    const page = setup({ ended: (line) => ended.push(line) })
    await page.player.start(CHOICE, '')
    page.report.marks.push(...MARKS)
    page.end('done')
    expect(ended).toEqual([])
    page.end('failed', 'step 3 "b1" did not hold within 3000 frames')
    expect(ended).toEqual([])
    const done = setup({ ended: (line) => ended.push(line) })
    await done.player.start(CHOICE, '')
    done.report.marks.push(...MARKS)
    done.end('done')
    done.end('done')
    expect(ended).toEqual([endLine(LOADED.end)])
  })

  it('names a stuck block with its lines', async () => {
    const { plans, report, end, said, player } = await playing()
    const failed = 'step 40 "b12" did not hold within 3000 frames'
    report.step = stepOf(plans[1], 'until', 'b12')
    end('failed', failed)
    const line = stoppedLine(LOADED.replay.blocks[11], failed)
    expect(said.at(-1)).toBe(line)
    expect(player.progress()).toMatchObject({ phase: 'failed', block: 12, failed: line })
  })

  it('says a play that stopped outside a block', async () => {
    const { end, said } = await playing()
    end('failed', 'the run was to start at frame 4921, and the hook first saw frame 5000')
    expect(said.at(-1)).toBe(
      stoppedLine(
        undefined,
        'the run was to start at frame 4921, and the hook first saw frame 5000',
      ),
    )
  })

  it('hears no run when no replay was picked', () => {
    const { end, said, player } = setup()
    end('done')
    expect(said).toEqual([])
    expect(player.progress()).toBeUndefined()
  })
})
