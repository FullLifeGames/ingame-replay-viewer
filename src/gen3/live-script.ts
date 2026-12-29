// The battle script of a running battle as Emerald's live play takes it (#258). Showdown's log names
// the Pokémon that shows: to its owner too, a Zoroark goes by the name of the member it copies. So
// the log goes into the script by the real names of the player's own side (../live/truth.ts, as for
// Black 2), and `poses` holds who shows in place of whom. Two kinds of battle need that: one with
// no Team Preview, whose members the backend finds by those names, and one where a member of the
// player's party has Illusion. In every other battle the log's own names tell each member already.
import type { LiveBattle } from '../live/battle'
import { spentPp, type SpentPp } from '../live/spent-pp'
import { speciesIn, trueLog } from '../live/true-log'
import { lateTruth, type Member, type Truth, truthAfter, truthOf } from '../live/truth'
import { buildBattleScript } from '../script/build'
import type { BattleScript } from '../script/events'
import type { TeamMember } from '../script/types'
import { startOrder } from './live-pick'

/** A battle script with the disguises of the player's own side and the PP they spent. */
export interface PosedScript extends BattleScript {
  /** By the log line of an entry of the player's that Illusion disguises: the row of the member it
   * shows in the first request's list. */
  readonly poses?: ReadonlyMap<number, number>
  /** What the log has spent of each member's PP, by its index in the team of this script. */
  readonly spent?: SpentPp
}

/** The details of a send-in's line without the Tera Type. */
const detailsIn = (line: string | undefined): string =>
  (line?.split('|')[3] ?? '').replace(/, tera:\w+/, '')

/** The row of the member that goes by `name` in the log. Of two alike it takes the one with the
 * details of `line`, else its species, which a Zoroark of the same name lacks, else the one
 * without Illusion. */
function copiedBy(members: readonly Member[], name: string, line: string | undefined): number {
  const details = detailsIn(line)
  const alike = members.filter((member) => member.name === name)
  const copied =
    alike.find((member) => member.details === details) ??
    alike.find((member) => speciesIn(member.details) === speciesIn(details)) ??
    alike.find((member) => !member.poses) ??
    alike[0]
  return copied === undefined ? -1 : members.indexOf(copied)
}

/** The near team of a battle with Team Preview by the names of the log. The preview lists species,
 * and a disguise can show a member's name before that one comes in. */
function namedTeam({ teams: { near } }: BattleScript, members: readonly Member[]): TeamMember[] {
  const names = new Map(members.map(({ ident, name }) => [ident, name]))
  const order = startOrder(near, { side: { pokemon: members.map(({ mon }) => mon) } })
  return near.map((mon, index) => {
    const name = names.get(mon.name) ?? members[order.indexOf(index)]?.name ?? mon.name
    return { ...mon, name }
  })
}

/** `script`, built from the log by the real names, in the words of `log` as Showdown wrote it. */
function posed(
  script: BattleScript,
  log: string,
  { members, poses }: { members: readonly Member[]; poses: ReadonlyMap<number, string> },
): PosedScript {
  const lines = log.split('\n')
  // Without Team Preview the backend finds each member by its ident, and names it itself.
  const near = script.preview === undefined ? script.teams.near : namedTeam(script, members)
  return {
    ...script,
    teams: { ...script.teams, near },
    dropped: script.dropped.map((line) => ({ ...line, text: lines[line.line] ?? line.text })),
    poses: new Map([...poses].map(([at, name]) => [at, copiedBy(members, name, lines[at])])),
  }
}

/** Follows a battle message by message, and gives its script as the backend takes it. */
export class LiveScripts {
  private truth: Truth | undefined
  /** The log's own names do for this battle; undefined before the first request for a move. */
  private plain: boolean | undefined
  /** The truth still stands at the first request of a battle that went on since. */
  private late = false
  private built: { readonly log: string; readonly script: PosedScript } | undefined

  /**
   * The script of a battle past turn 1 at its first request for a move, `first` (#260): the next
   * `at` comes from there in one pass, with none of the requests between. It throws
   * `FirstUnknownError` where they alone would say who came in, at each try.
   */
  begin(first: LiveBattle): PosedScript | undefined {
    const script = this.at(first)
    this.late = true
    return script
  }

  /**
   * The script of `battle`, from the first request for a move on; the same object while the log is
   * the same. Nothing before that request, and nothing while the log leaves more than one answer to
   * who came in: the next request names it. Throws by name as the truth and the script do.
   */
  at(battle: LiveBattle): PosedScript | undefined {
    if (this.plain === undefined) {
      if (battle.request?.requestType !== 'move') return undefined
      const truth = truthOf(battle)
      this.plain = /^\|teampreview/m.test(battle.log) && truth.members.every(({ poses }) => !poses)
      if (!this.plain) this.truth = truth
    } else if (this.truth !== undefined && !this.goesOn(this.truth, battle)) return undefined
    if (this.built?.log !== battle.log) {
      this.built = { log: battle.log, script: this.scriptOf(battle) }
    }
    return this.built.script
  }

  /** Whether the log leaves one answer to who came in since `held`, which is the truth then. */
  private goesOn(held: Truth, battle: LiveBattle): boolean {
    const truth = (this.late ? lateTruth : truthAfter)(held, battle)
    if (truth === undefined) return false
    this.truth = truth
    this.late = false
    return true
  }

  private scriptOf({ log, player }: LiveBattle): PosedScript {
    const { truth } = this
    if (truth === undefined) {
      return { ...buildBattleScript(log, player), spent: spentPp(log, player) }
    }
    const { log: named, poses } = trueLog(truth, log)
    const script = posed(buildBattleScript(named, player), log, { members: truth.members, poses })
    return { ...script, spent: spentPp(named, player) }
  }
}
