// The two ability scripts of the pinned expansion that do more than a pop-up and a line (#240):
// `BattleScript_ToxicDebrisActivates` and `BattleScript_EmergencyExit`.
import { describe, expect, it } from 'vitest'

import { doublesSceneOf, gen9SceneOf, pause, popUp, textOf } from '../testing'

// The first case loads the translator's tables, which took over 1.5 s under load.
const TIMEOUT = { timeout: 30_000 }

const shard = '|switch|p2a: Shardling|Glimmora|100/100'
const hit = [
  '|move|p1a: Dugtrio|Slash|p2a: Shardling',
  '|-damage|p2a: Shardling|60/100',
  '|-activate|p2a: Shardling|ability: Toxic Debris',
]
const spikes = '|-sidestart|p1: Alice|move: Toxic Spikes'

/** The steps from the pop-up's show on. */
const fromPopUp = (steps: readonly unknown[]) =>
  steps.slice(steps.findIndex((step) => typeof step === 'object' && opOf(step) === 'ability'))

const opOf = (step: unknown) => (step as { op?: string }).op

describe('Toxic Debris (#240)', TIMEOUT, () => {
  it('raises the pop-up, pauses, says the spikes inside it and takes it down', () => {
    const { steps, fallbacks } = gen9SceneOf(shard, ...hit, spikes)
    expect(fromPopUp(steps)).toEqual([
      popUp('far', 'Toxic Debris', true),
      pause('short', 0),
      expect.stringMatching(/^Toxic spikes were scattered/),
      popUp('far', 'Toxic Debris', false),
    ])
    expect(textOf(steps as never).join(' ')).not.toContain('used Toxic Debris')
    expect(fallbacks).toEqual([])
  })

  it('leaves the faint behind it as it was', () => {
    const faint = '|faint|p2a: Shardling'
    const plain = gen9SceneOf(shard, faint).steps
    const { steps } = gen9SceneOf(shard, ...hit, spikes, faint)
    expect(steps.slice(-plain.length + 1)).toEqual(plain.slice(1))
  })

  it('shows the pop-up and no line of ours when no spikes follow', () => {
    const { steps, fallbacks } = gen9SceneOf(shard, ...hit, '|turn|3')
    expect(fromPopUp(steps).slice(0, 3)).toEqual([
      popUp('far', 'Toxic Debris', true),
      pause('short', 0),
      popUp('far', 'Toxic Debris', false),
    ])
    expect(fallbacks).toEqual([])
  })

  it('keeps a side start of another kind out of the pop-up', () => {
    const rocks = '|-sidestart|p1: Alice|move: Stealth Rock'
    const { steps } = gen9SceneOf(shard, ...hit, rocks)
    expect(fromPopUp(steps).slice(0, 3)).toEqual([
      popUp('far', 'Toxic Debris', true),
      pause('short', 0),
      popUp('far', 'Toxic Debris', false),
    ])
  })

  it('does the same for the right one of a double', () => {
    const scene = doublesSceneOf(
      '|switch|p2b: Shardling|Glimmora|100/100',
      '|move|p1a: Dugtrio|Slash|p2b: Shardling',
      '|-damage|p2b: Shardling|60/100',
      '|-activate|p2b: Shardling|ability: Toxic Debris',
      spikes,
    )
    expect(fromPopUp(scene)).toEqual([
      popUp('farRight', 'Toxic Debris', true),
      pause('short', 0),
      expect.stringMatching(/^Toxic spikes were scattered/),
      popUp('farRight', 'Toxic Debris', false),
    ])
  })
})

const bug = '|switch|p1a: Pillbug|Golisopod|100/100'
const weasel = '|switch|p1a: Pillbug|Wimpod|100/100'
const tank = '|switch|p1a: Rocky|Aggron|100/100'
const exit = (ability: string) => [
  '|move|p2a: Tyranitar|Slash|p1a: Pillbug',
  '|-damage|p1a: Pillbug|40/100',
  `|-activate|p1a: Pillbug|ability: ${ability}`,
]
const isComeBack = (text: unknown) => typeof text === 'string' && text.includes('come back!')

describe('Emergency Exit and Wimp Out (#240)', TIMEOUT, () => {
  it.each([
    ['Emergency Exit', bug],
    ['Wimp Out', weasel],
  ])('raises the pop-up of %s around a long pause, then withdraws without a word', (name, lead) => {
    const { steps, fallbacks } = gen9SceneOf(lead, ...exit(name), tank)
    const at = steps.findIndex((step) => opOf(step) === 'ability')
    expect(steps.slice(at - 1, at + 4)).toEqual([
      pause('five', 3),
      popUp('near', name, true),
      pause('long', 0),
      popUp('near', name, false),
      { op: 'withdraw', side: 'near' },
    ])
    expect(steps.filter(isComeBack)).toEqual([])
    expect(textOf(steps as never).join(' ')).not.toContain(`used ${name}`)
    expect(fallbacks).toEqual([])
  })

  it('speaks again at the next switch of the same Pokémon', () => {
    const { steps } = gen9SceneOf(bug, ...exit('Emergency Exit'), tank, bug, tank)
    expect(steps.filter(isComeBack)).toHaveLength(2)
    const later = gen9SceneOf(bug, ...exit('Emergency Exit'), '|turn|3', tank).steps
    expect(later.filter(isComeBack)).toHaveLength(1)
  })

  it('has nothing to withdraw when the holder faints first', () => {
    const faint = '|faint|p1a: Pillbug'
    const { steps } = gen9SceneOf(bug, ...exit('Emergency Exit'), faint, tank)
    expect(steps.filter((step) => opOf(step) === 'withdraw')).toEqual([])
    expect(steps.filter(isComeBack)).toEqual([])
  })

  it('takes the pop-up down when the battle ends before a switch', () => {
    const { steps } = gen9SceneOf(bug, ...exit('Emergency Exit'), '|win|Bob')
    const at = steps.findIndex((step) => opOf(step) === 'ability')
    expect(steps.slice(at, at + 3)).toEqual([
      popUp('near', 'Emergency Exit', true),
      pause('long', 0),
      popUp('near', 'Emergency Exit', false),
    ])
    expect(steps.at(-1)).toEqual(expect.stringContaining('Bob'))
  })

  it('leaves the partner of a double its own words', () => {
    const scene = doublesSceneOf(
      '|switch|p1b: Pillbug|Golisopod|100/100',
      '|turn|2',
      '|-activate|p1b: Pillbug|ability: Emergency Exit',
      '|switch|p1a: Rocky|Aggron|100/100',
      '|switch|p1b: Sandy|Sandslash|100/100',
    )
    expect(textOf(scene).filter(isComeBack)).toEqual([
      'Skarmory, come back!',
      'Dugtrio, come back!',
    ])
  })

  it('does nothing when Mummy names it as the ability it took', () => {
    const { steps } = gen9SceneOf(
      bug,
      '|-activate|p1a: Pillbug|ability: Mummy|Emergency Exit|[of] p2a: Tyranitar',
      tank,
    )
    expect(steps.filter(isComeBack)).toHaveLength(1)
    expect(steps).not.toContainEqual(pause('long', 0))
  })
})
