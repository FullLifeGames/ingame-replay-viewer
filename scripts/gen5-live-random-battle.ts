// The scripted Random Battles of the live run (#269, `--random`): a single of @pkmn/sim in Gen 5's
// Random Battle with teams of ours after the generator's sets, so that one battle holds a Roar, a
// disguise of the foe's Zoroark, a Ditto with Imposter and replacements after knock-outs. The team
// `fox` holds the Zoroark, `main` the Ditto. With `late` turns the page comes to the battle only
// then, so its first message holds the whole log. Each side's picks follow a plan, and a pick a plan
// does not name is the first one there is. Pure; loaded through Vite's module runner.
import type { PokemonSet } from '@pkmn/sim'

import { setOf } from '../src/gen5/backend/live-testing.ts'
import { menuOf } from '../src/gen5/live-round.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import type { Menu } from '../src/gen5/menu.ts'
import type { Player } from '../src/script/types.ts'
import { type Option, optionsOf } from './gen5-live-acts.ts'
import { type FoeView, viewOf } from './gen5-live-random-foes.ts'
import { RunBase } from './gen5-live-run.ts'

export const LIVE_ROOM = 'battle-gen5randombattle-1'

export type TeamName = 'fox' | 'main'
export type Scene = 'drag' | 'switchIn' | 'replacement' | 'disguise' | 'imposter' | 'boot'

/** The seed of each team's battle, the trial's. */
const SEEDS: Readonly<Record<TeamName, number>> = { fox: 23, main: 6 }

const SCENES_OF: Readonly<Record<TeamName, readonly Scene[]>> = {
  fox: ['drag', 'switchIn', 'disguise', 'replacement'],
  main: ['drag', 'imposter', 'replacement'],
}

/** The scenes a run of `team` must show; a late start adds a foe that shows during the boot. */
export const scenesOf = (team: TeamName, late: boolean): Scene[] => [
  ...SCENES_OF[team],
  ...(late ? (['boot'] as const) : []),
]

/** What a line of the foe's shows by its kind alone. */
const BY_KIND: Readonly<Record<string, Scene>> = { drag: 'drag', replace: 'disguise' }

/** The foe's scenes of the lines from turn 1 on: a switch after a faint is a replacement. */
function farScenes(lines: readonly string[]): Scene[] {
  let fainted = false
  return lines.flatMap((line): Scene[] => {
    const [, kind = '', ident = ''] = line.split('|')
    if (!ident.startsWith('p2')) return []
    if (kind === 'faint') fainted = true
    if (kind !== 'switch') return BY_KIND[kind] === undefined ? [] : [BY_KIND[kind]]
    const scene = fainted ? 'replacement' : 'switchIn'
    fainted = false
    return [scene]
  })
}

/** The scenes that the log shows. */
export function scenesIn(log: string): Set<Scene> {
  const imposter: Scene[] = /\|-transform\|p2.*ability: Imposter/.test(log) ? ['imposter'] : []
  const after = log.slice(Math.max(0, log.indexOf('\n|turn|')))
  return new Set([...imposter, ...farScenes(after.split('\n'))])
}

const EVS = { hp: 85, atk: 85, def: 85, spa: 85, spd: 85, spe: 85 }

/** A member at the generator's level and EVs. */
const member = (species: string, level: number, moves: string[], rest: Partial<PokemonSet> = {}) =>
  setOf(species, moves, { level, evs: EVS, nature: 'Serious', ...rest })

const RAIKOU_IVS = { hp: 31, atk: 2, def: 30, spa: 31, spd: 31, spe: 31 }

const NEAR: PokemonSet[] = [
  member('Raikou', 81, ['Roar', 'Thunderbolt', 'Extrasensory', 'Hidden Power Ice'], {
    item: 'Leftovers',
    ability: 'Pressure',
    ivs: RAIKOU_IVS,
  }),
  member('Nidoqueen', 85, ['Earth Power', 'Ice Beam', 'Fire Blast', 'Toxic Spikes'], {
    gender: 'F',
    item: 'Life Orb',
    ability: 'Sheer Force',
  }),
  member('Heatran', 79, ['Fire Blast', 'Earth Power', 'Stealth Rock', 'Roar'], {
    gender: 'M',
    item: 'Leftovers',
    ability: 'Flash Fire',
  }),
  member('Starmie', 80, ['Hydro Pump', 'Ice Beam', 'Thunderbolt', 'Rapid Spin'], {
    item: 'Life Orb',
    ability: 'Natural Cure',
  }),
  member('Gallade', 85, ['Close Combat', 'Leaf Blade', 'Swords Dance', 'Night Slash'], {
    gender: 'M',
    item: 'Leftovers',
    ability: 'Justified',
  }),
  member('Snorlax', 82, ['Body Slam', 'Earthquake', 'Curse', 'Rest'], {
    gender: 'M',
    item: 'Leftovers',
    ability: 'Thick Fat',
  }),
]

const UNFEZANT = member('Unfezant', 91, ['Roost', 'Return', 'U-turn', 'Toxic'], {
  gender: 'F',
  item: 'Leftovers',
  ability: 'Super Luck',
})
const PELIPPER = member('Pelipper', 72, ['Roost', 'Surf', 'U-turn', 'Hurricane'], {
  gender: 'M',
  item: 'Damp Rock',
  ability: 'Keen Eye',
})
const JELLICENT = member('Jellicent', 83, ['Recover', 'Scald', 'Toxic', 'Taunt'], {
  gender: 'F',
  item: 'Leftovers',
  ability: 'Water Absorb',
})
const ROTOM = member('Rotom-Wash', 82, ['Pain Split', 'Hydro Pump', 'Volt Switch', 'Will-O-Wisp'], {
  item: 'Leftovers',
  ability: 'Levitate',
})
const DITTO = member('Ditto', 88, ['Transform'], { item: 'Choice Scarf', ability: 'Imposter' })
const ZOROARK = member(
  'Zoroark',
  80,
  ['Night Daze', 'Flamethrower', 'Nasty Plot', 'Sucker Punch'],
  {
    gender: 'M',
    item: 'Life Orb',
    ability: 'Illusion',
  },
)
/** The last of the team, whom the Zoroark poses as. */
const GOLEM = member('Golem', 86, ['Earthquake', 'Stone Edge', 'Stealth Rock', 'Sucker Punch'], {
  gender: 'M',
  item: 'Custap Berry',
  ability: 'Sturdy',
  shiny: true,
})

const FAR: Readonly<Record<TeamName, PokemonSet[]>> = {
  main: [UNFEZANT, PELIPPER, JELLICENT, ROTOM, DITTO, GOLEM],
  fox: [UNFEZANT, PELIPPER, JELLICENT, ZOROARK, ROTOM, GOLEM],
}

/** What each side picks, by its count of turns: a move by name, or `>` and a species to switch to,
 * `*` the first pick there is. The near player's turns end the run. */
const PLANS: Readonly<Record<TeamName, { near: string[]; far: string[] }>> = {
  main: {
    near: ['Roar', 'Thunderbolt', 'Roar', 'Thunderbolt', 'Thunderbolt', 'Roar'],
    far: ['Roost', '*', '*', '*', '>Ditto', '*', '*'],
  },
  fox: {
    near: ['Roar', 'Thunderbolt', 'Thunderbolt', 'Thunderbolt', 'Thunderbolt'],
    far: ['Roost', '*', '>Zoroark', '*', '*', '*'],
  },
}

export interface RandomAct {
  readonly menu: Menu
  readonly option: Option
}

export class RandomRun extends RunBase<Scene> {
  readonly seed: number
  readonly teams: Record<Player, PokemonSet[]>
  /** The foes the log showed when the page came; its lead alone on time. */
  readonly held: number
  private near = 0
  private far = 0
  private readonly plan: { near: string[]; far: string[] }

  constructor(team: TeamName, late = 0) {
    const teams = { p1: NEAR, p2: FAR[team] }
    const seed = SEEDS[team]
    super({ teams, format: 'gen5randombattle', seed, lead: 'team 1' }, LIVE_ROOM)
    this.teams = teams
    this.seed = seed
    this.plan = PLANS[team]
    if (late > 0) this.comeLate(late)
    this.held = viewOf([], this.game.live.p1.log, {}).shown.length
  }

  /** Plays `turns` picks and leaves the page the two messages of a tab that joins the battle. */
  private comeLate(turns: number): void {
    for (let turn = 0; turn < turns; turn += 1) {
      const act = this.next()
      if (act) this.send(act.option.choice)
    }
    const { log, request } = this.game.live.p1
    const { p1 } = this.game.messages
    p1.splice(0, p1.length, `|init|battle\n${log}`, `|request|${JSON.stringify(request)}`)
  }

  private option(player: Player, want: string | undefined): Option {
    const request = this.game.live[player].request
    if (request === undefined) throw new Error(`no request of ${player}`)
    const options = optionsOf(request)
    const mons = request.side?.pokemon ?? []
    const wanted = options.find(({ game, id }) => {
      if (want?.startsWith('>')) {
        return game.kind === 'switch' && mons[game.place]?.speciesForme === want.slice(1)
      }
      return id === want?.toLowerCase().replace(/[^a-z]/g, '')
    })
    const first = wanted ?? options[0]
    if (first === undefined) throw new Error(`${player} has no pick at turn ${String(this.turn())}`)
    return first
  }

  /** Picks for the far player until the near player's menu waits. */
  private farPicks(): void {
    for (;;) {
      const request = this.game.live.p2.request
      const side = this.game.battle.sides[1]
      if (!request || !menuOf(request) || side.isChoiceDone()) return
      const want = request.requestType === 'move' ? this.plan.far[this.far++] : undefined
      const { choice } = this.option('p2', want)
      if (!this.game.battle.choose('p2', choice)) throw new Error(`the far pick ${choice} refused`)
      this.game.battle.sendUpdates()
    }
  }

  /** The near player's next pick, after the far player's; none once its plan is played. */
  next(): RandomAct | undefined {
    if (this.over()) return undefined
    this.farPicks()
    const request = this.request()
    const menu = request && menuOf(request)
    if (!request || !menu) return undefined
    if (menu !== 'turn') return { menu, option: this.option('p1', undefined) }
    if (this.near >= this.plan.near.length) return undefined
    return { menu, option: this.option('p1', this.plan.near[this.near++]) }
  }

  send(choice: string): boolean {
    const taken = this.game.battle.choose('p1', choice)
    this.game.battle.sendUpdates()
    return taken
  }

  /** The foe's party as the game must show it now. */
  foes(numbers: ReplayNumbers): FoeView {
    const members = this.game.live.p2.request?.side?.pokemon ?? []
    return viewOf(members, this.game.live.p1.log, numbers.forms)
  }

  /** Each scene is met at its menu. */
  shown(): readonly Scene[] {
    return []
  }

  /** The scenes are met at their menus: the whole log adds none. */
  endScenes(): void {
    // Nothing to add.
  }
}
