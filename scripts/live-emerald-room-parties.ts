// Both parties as the game holds them at each menu of a whole battle of the run in Showdown's battle
// room (#261), by the rule of the module's runs (wasm-live-parties.ts, wasm-live-random.ts): the near
// side against the menu's request, with no excuse for a healed bench, since the page writes it from
// the request (src/gen3/live-bench.ts); the far side against the other player's latest request, with
// the heals that no line of the log tells. The run has no simulator, so a foe's disguise comes from
// that request and the log. The run loads this module with its picks, through Vite's module runner.
import { Dex } from '@pkmn/dex'
import { Protocol } from '@pkmn/protocol'

import { stepOf } from '../src/live/truth.ts'
import { speciesIn } from '../src/live/true-log.ts'
import type { Side } from '../src/script/types.ts'
import type { LiveParties } from '../src/web/wasm/live-channel.ts'
import { compareParty, hiddenIn, type PartyNow, partyOf } from './wasm-live-parties.ts'
import { RandomJudge } from './wasm-live-random.ts'

/** What the run sees at a menu. */
export interface PartiesSeen {
  /** The menu's request. */
  readonly request: Protocol.Request
  /** The other player's latest request as Showdown's client holds it, a wait among them. */
  readonly far: string | undefined
  /** The battle's log as the player got it. */
  readonly log: string
  /** What the page's hook gives. */
  readonly parties: LiveParties | undefined
}

/** The sample teams of a battle with Team Preview, in its order. */
export interface Sets {
  readonly near: readonly { readonly species: string }[]
  readonly far: readonly { readonly species: string }[]
}

const baseOf = (species: string): string => Dex.species.get(species).baseSpecies

/** The species that each place of the far side shows, by the log's last send-in there. */
function shownAt(log: string): (string | undefined)[] {
  const shown: (string | undefined)[] = []
  for (const line of log.split('\n')) {
    const [, kind, ident = '', details] = line.split('|')
    const step = stepOf(line, 'p2')
    if (step?.kind === 'swap') {
      ;[shown[step.place], shown[step.to]] = [shown[step.to], shown[step.place]]
    } else if (step?.kind === 'in') shown[step.place] = speciesIn(details)
    else if (kind === 'replace' && ident.startsWith('p2')) {
      shown['abc'.indexOf(ident.charAt(2))] = speciesIn(details)
    }
  }
  return shown
}

/** The species that each far Pokémon on the field shows in place of its own, by its place in the
 * request, which lists those on the field first. */
function posesIn(far: Protocol.Request, log: string): (string | undefined)[] {
  const shown = shownAt(log)
  return (far.side?.pokemon ?? []).map(({ active, baseAbility, speciesForme }, place) => {
    if (!active || baseAbility !== 'illusion') return undefined
    const as = shown[place]
    return as === undefined || baseOf(as) === baseOf(speciesForme) ? undefined : as
  })
}

/** Why a menu cannot be compared, if so. */
function lacking({ request, far, parties }: PartiesSeen, menu: number): string | undefined {
  if (parties?.menu !== menu) return 'the page gives no parties of this menu'
  if (far === undefined) return 'no request of the other player'
  // The log's lines of the far side are read as p2's.
  return request.side?.id === 'p1' ? undefined : 'the player of the game is not p1'
}

export class PartiesJudge {
  private readonly sets: Sets | undefined
  private random: RandomJudge | undefined
  private readonly seenAt = new Set<number>()
  private readonly found: string[] = []
  private compared = 0

  /** With `sets` for a battle with Team Preview, without for a random one. */
  constructor(sets?: Sets) {
    this.sets = sets
  }

  /** Compares the parties at one menu and gives what differed there. */
  compare({ number, turn }: { number: number; turn: number }, seen: PartiesSeen): string[] {
    const before = this.found.length
    this.judge(number, turn, seen)
    return this.found.slice(before)
  }

  private judge(number: number, turn: number, seen: PartiesSeen): void {
    const at = `menu ${String(number)} (turn ${String(turn)}): `
    this.seenAt.add(number)
    const why = lacking(seen, number)
    const { far, parties } = seen
    if (why !== undefined || far === undefined || parties === undefined) {
      this.found.push(`${at}${why ?? 'nothing to compare'}`)
      return
    }
    const now = this.partiesNow(seen, Protocol.parseRequest(far as Protocol.RequestJSON))
    for (const side of ['near', 'far'] as const) {
      const report = compareParty(side, parties[side], now[side])
      this.found.push(...report.differences.map((what) => `${at}${what}`))
      this.compared += report.compared
    }
  }

  private partiesNow(seen: PartiesSeen, far: Protocol.Request): Record<Side, PartyNow> {
    const [near, foe] = this.sets ? this.shown(this.sets, seen, far) : this.drawn(seen, far)
    return {
      near: { ...near, benchHeals: false },
      // A foe's heal on the bench stands in no line, so the game cannot know it.
      far: { ...foe, benchHeals: true },
    }
  }

  private shown(
    sets: Sets,
    { request, log }: PartiesSeen,
    far: Protocol.Request,
  ): [PartyNow, PartyNow] {
    const foe = partyOf('far', sets.far, far, log)
    return [partyOf('near', sets.near, request, log), { ...foe, hidden: hiddenIn(log, foe.team) }]
  }

  private drawn({ request, log }: PartiesSeen, far: Protocol.Request): [PartyNow, PartyNow] {
    const judge = (this.random ??= new RandomJudge(request))
    const poses = posesIn(far, log)
    judge.note(far, poses)
    return [judge.party('near', request, log, []), judge.party('far', far, log, poses)]
  }

  /** What differed, and each of the run's `menus` that was not compared. */
  faults(menus: readonly number[]): string[] {
    const missed = menus
      .filter((menu) => !this.seenAt.has(menu))
      .map((menu) => `menu ${String(menu)}: the parties were not compared`)
    if (menus.length === 0) missed.push('no menu was compared')
    return [...this.found, ...missed]
  }

  saw(): string {
    return `${String(this.seenAt.size)} menus, ${String(this.compared)} Pokémon compared`
  }
}
