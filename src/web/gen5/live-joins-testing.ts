// Helpers for the specs of a live Random Battle on the Gen 5 page (#269): the page with a battle of
// @pkmn/sim in that format and the placeholders in its main RAM, and the order in which its runs
// write the foe's Pokémon and send them in.
import { type Foe, randomTeams } from '../../gen5/backend/live-random-testing'
import { PLACEHOLDER } from '../../gen5/backend/live-party'
import { gen5Move, gen5Specie } from '../../gen5/backend/names'
import type { Gen5Block } from '../../gen5/backend/replay'
import { clientOf, monIdOf } from '../../gen5/backend/slots'
import { offsetOf } from '../../gen5/battle-mons'
import type { RunPlan } from '../../gen5/hook'
import { monAddressOf } from './live-battle-testing'
import { LiveFollow } from './live-follow'
import { ADDRESSES, NUMBERS } from './live-scenery-testing'
import { livePage, planNames } from './live-testing'

export const RANDOM_ROOM = 'battle-gen5randombattle-1'
/** The foe's team of most specs, its lead first. */
const SIX: readonly Foe[] = ['unfezant', 'pelipper', 'jellicent', 'rotom', 'ditto', 'golem']

const { battle } = NUMBERS
const FAR = clientOf(battle.single, 'far')
const SLOTS = [0, 1, 2, 3, 4, 5]

/** Where the foe's Pokémon of start slot `slot` lies. */
export const foeAt = (slot: number): number => monAddressOf(monIdOf(battle.monIds, FAR, slot))
/** The place of its species, and of the pointer to its party's Pokémon. */
export const speciesAt = (slot: number): number =>
  foeAt(slot) + offsetOf(battle.monCore, 'species', 'BattleMonCore')
export const srcAt = (slot: number): number =>
  foeAt(slot) + offsetOf(battle.mon, 'core.src', 'BattleMon')
/** An invented place of the party's Pokémon that the battle's one points to. */
export const partyAt = (slot: number): number => 0x02300000 + slot * 0x100

type More = NonNullable<Parameters<typeof livePage>[3]>

/** The page with a Random Battle against `foes`, its build files loaded and the battle's messages
 * not yet heard. */
export async function randomPage(foes: readonly Foe[] = SIX, more: More = {}) {
  const page = livePage(NUMBERS, RANDOM_ROOM, ADDRESSES, {
    teams: randomTeams(foes),
    format: 'gen5randombattle',
    ...more,
  })
  for (const slot of SLOTS) {
    page.ram.set(speciesAt(slot), gen5Specie(PLACEHOLDER.species).num)
    page.ram.set(srcAt(slot), partyAt(slot))
  }
  await page.live.load()
  /** Both pick and the server's messages come in; none for a player who has nothing to pick. */
  const picks = (near: string | undefined, far: string | undefined) => {
    for (const [player, choice] of [['p1', near] as const, ['p2', far] as const]) {
      if (choice === undefined || page.game.battle.choose(player, choice)) continue
      throw new Error(`the simulator refuses ${player} the choice ${choice}`)
    }
    page.game.battle.sendUpdates()
  }
  const both = (near: string | undefined, far: string | undefined) => {
    picks(near, far)
    page.feed()
  }
  /** Ends the run in hand and each that follows it, until a menu waits or none follows. */
  const settle = () => {
    for (let run = 0; run < 12 && page.live.progress().phase !== 'menu'; run += 1) {
      const queued = page.plans.length
      const waits = planNames(page.plans.at(-1)).includes('until pick')
      if (waits) page.atPick()
      else page.end()
      if (!waits && page.plans.length === queued) return
    }
  }
  return { ...page, picks, both, settle }
}

type Page = ReturnType<typeof livePage>
export type RandomPage = Awaited<ReturnType<typeof randomPage>>

/** The page at the battle's first menu. */
export async function atRandomMenu(foes: readonly Foe[] = SIX, more: More = {}) {
  const page = await randomPage(foes, more)
  page.feed()
  page.live.picked(() => undefined)
  page.end()
  page.atPick()
  return page
}

/** The place of `species` in the foe's party of Showdown now, for a switch. */
export function placeOf({ game }: RandomPage, species: string): string {
  const mons = game.live.p2.request?.side?.pokemon ?? []
  return String(mons.findIndex((mon) => mon.speciesForme === species) + 1)
}

/** The start slots whose battle's Pokémon a plan's step `joins` writes. */
export function joinedBy(plan: RunPlan | undefined): number[] {
  const steps = plan?.steps.filter((step) => step.kind === 'write' && step.name === 'joins') ?? []
  const writes = steps.flatMap((step) => (step.kind === 'write' ? step.writes : []))
  const at = writes.flatMap((write) => ('address' in write ? [write.address] : []))
  return SLOTS.filter((slot) =>
    at.some((one) => one >= foeAt(slot) && one < foeAt(slot) + battle.mon.size),
  )
}

/** The start slots of the foe's Pokémon that each of `blocks` sends in, by the block's name. */
function sentBy(blocks: readonly Gen5Block[]): Map<string, number[]> {
  const order = [...SLOTS]
  return new Map(
    blocks.map(({ name, commands }) => {
      const sent: number[] = []
      for (const { command, args } of commands) {
        const [client, place = NaN, slot = NaN] = args
        if (command !== 'SC_OP_SEND_IN' || client !== FAR) continue
        sent.push(order[slot] ?? NaN)
        ;[order[place], order[slot]] = [order[slot] ?? NaN, order[place] ?? NaN]
      }
      return [name, sent]
    }),
  )
}

/** The blocks of the page's battle so far, by a second follower that heard every message. */
function blocksOf({ game }: Pick<Page, 'game'>): readonly Gen5Block[] {
  const follow = new LiveFollow()
  for (const text of game.messages.p1) {
    follow.receive(RANDOM_ROOM, text)
    follow.follow(NUMBERS)
  }
  return follow.replay?.blocks ?? []
}

/** What the page's runs did to the foe's Pokémon, step by step: `join 2` where one writes the
 * Pokémon of start slot 2, `in 2` where a block sends it in, `skip in 2` where the jump to the
 * newest turn does. */
export function timeline(page: Pick<Page, 'game' | 'plans'>): string[] {
  const sent = sentBy(blocksOf(page))
  const played = page.plans.map((plan) =>
    plan.steps.flatMap((step) => ('name' in step && step.kind === 'write' ? [step.name] : [])),
  )
  const inRounds = new Set(played.flat())
  const skipped = [...sent].flatMap(([name, slots]) => (inRounds.has(name) ? [] : slots))
  return page.plans.flatMap((plan, at) =>
    (played[at] ?? []).flatMap((name) => {
      if (name === 'joins') return joinedBy(plan).map((slot) => `join ${String(slot)}`)
      if (name === 'j1') return skipped.map((slot) => `skip in ${String(slot)}`)
      return (sent.get(name) ?? []).map((slot) => `in ${String(slot)}`)
    }),
  )
}

/** The faults of a timeline whose entry held the slots `held`: a foe that comes in before it was
 * written, and one that is written twice or over a Pokémon the entry held. */
export function faultsOf(steps: readonly string[], held: readonly number[]): string[] {
  const known = new Set(held.map(String))
  return steps.filter((step) => {
    const slot = step.split(' ').at(-1) ?? ''
    if (!step.startsWith('join')) return !known.has(slot)
    const twice = known.has(slot)
    known.add(slot)
    return twice
  })
}

/** The fixtures' action word of the near lead's move `name`. */
export const moveWord = (name: string): number => 11 * 2 ** 10 + gen5Move(name)
