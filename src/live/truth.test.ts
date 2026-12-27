import { describe, expect, it } from 'vitest'

import { type LiveBattle, NO_BATTLE, receive } from './battle'
import { member, requestLine } from './testing'
import { trueLog } from './true-log'
import { membersOf, type Truth, truthAfter, truthOf, truthOver } from './truth'

// Bob, player 2, is the near side. Every name, HP and stat is invented.

const FOX = { moves: ['nightdaze'], baseAbility: 'illusion' }
/** A team member with fields of its own past `member`'s. */
const mon = (name: string, rest: object = {}) => ({ ...member(name), ...rest })
const DRAGONITE = mon('Dragonite', { condition: '310/310' })
const ZOROARK = mon('Zoroark', { ...FOX, condition: '260/260' })
const SKARMORY = mon('Skarmory', { condition: '270/270' })
const BOLD = mon('Skarmory', { condition: '290/290', moves: ['roost'] })
const JIRACHI = mon('Jirachi', { condition: '340/340' })

const ACTIVE = { active: [{ moves: [{ move: 'Splash', id: 'splash' }] }] }
const asksMove = (...pokemon: readonly object[]) => requestLine(ACTIVE, pokemon)

const HEAD = [
  '|gametype|singles',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|start',
  '|switch|p1a: Tyranitar|Tyranitar, M|100/100',
]
const part = (...lines: readonly string[]) => ['|', '|t:|1700000010', ...lines].join('\n')

/** The battle of Bob's lead after `lead`, the line it came in by, and the first request. */
const begun = (lead: string, ...team: readonly object[]) =>
  [[...HEAD, lead, '|turn|1'].join('\n'), asksMove(...team)].reduce(receive, NO_BATTLE)

/** The battle and its truth after each of `messages`. */
function after(battle: LiveBattle, ...messages: readonly string[]) {
  const last = messages.reduce(receive, battle)
  const seen = messages.map((_, at) => messages.slice(0, at + 1).reduce(receive, battle))
  return { battle: last, truth: truthOver(truthOf(battle), seen) }
}

/** The lines of the true log that name Bob's side from line `from` of `battle`'s log on. */
const nearLines = (truth: Truth, { log }: LiveBattle, from = HEAD.length) =>
  trueLog(truth, log)
    .log.split('\n')
    .slice(from)
    .filter((line) => line.includes('p2'))

const DRAGONITE_IN = '|switch|p2a: Dragonite|Dragonite, M|310/310'
const POSED_IN = '|switch|p2a: Dragonite|Dragonite, M|260/260'

describe('membersOf', () => {
  const parsed = (...team: readonly object[]) =>
    membersOf(begun(DRAGONITE_IN, ...team).request?.side?.pokemon ?? [])

  it('gives each of two alike a name of its own', () => {
    expect(parsed(DRAGONITE, SKARMORY, BOLD).map(({ ident }) => ident)).toEqual([
      'Dragonite',
      'Skarmory',
      'Skarmory (2)',
    ])
  })

  // Scene: a nickname already reads as the second one's name.
  it('passes a name that another member holds', () => {
    const named = mon('Skarmory (2)')
    expect(parsed(SKARMORY, BOLD, named).map(({ ident }) => ident)).toEqual([
      'Skarmory',
      'Skarmory (2)',
      'Skarmory (2) (2)',
    ])
  })
})

// Scene: Bob's lead left by its Eject Pack before turn 1, so the first request for a move lists the
// party after it.
describe('a lead that left before turn 1', () => {
  const left = (lead: string, next: string, ...team: readonly object[]) =>
    truthOf(begun(`${lead}\n${next}`, ...team)).sendIns
  const ZAPDOS = mon('Zapdos', { condition: '321/321' })
  const ZAPDOS_IN = '|switch|p2a: Zapdos|Zapdos|321/321'

  it('is found on the bench by its name', () => {
    expect(left(DRAGONITE_IN, ZAPDOS_IN, ZAPDOS, ZOROARK, DRAGONITE)).toEqual([2, 0])
  })

  it('is the Zoroark whose HP its line shows', () => {
    expect(left(POSED_IN, ZAPDOS_IN, ZAPDOS, ZOROARK, DRAGONITE)).toEqual([1, 0])
  })

  it('goes by its name where no HP fits', () => {
    const hurt = '|switch|p2a: Dragonite|Dragonite, M|100/100'
    expect(left(hurt, ZAPDOS_IN, ZAPDOS, ZOROARK, DRAGONITE)).toEqual([2, 0])
  })
})

describe('a lead Zoroark', () => {
  const battle = begun(POSED_IN, ZOROARK, SKARMORY, DRAGONITE)
  const truth = truthOf(battle)

  it('stands under its own name, with its own details', () => {
    expect(nearLines(truth, battle)).toEqual(['|switch|p2a: Zoroark|Zoroark, M|260/260'])
  })

  it('keeps the name the log gave it by its line', () => {
    expect([...trueLog(truth, battle.log).poses]).toEqual([[HEAD.length, 'Dragonite']])
  })

  // Scene: the hit ends the disguise, and the log names Zoroark from there on.
  it('names every line of it, before and after its disguise ends', () => {
    const hit = part(
      '|move|p1a: Tyranitar|Crunch|p2a: Dragonite',
      '|-damage|p2a: Dragonite|90/260',
      '|replace|p2a: Zoroark|Zoroark, M',
      '|-end|p2a: Zoroark|Illusion',
      '|move|p2a: Zoroark|Night Daze|p1a: Tyranitar',
      '|-damage|p1a: Tyranitar|40/100|[from] item: Rocky Helmet|[of] p2a: Zoroark',
    )
    const now = after(battle, hit)
    expect(nearLines(now.truth, now.battle, battle.log.split('\n').length)).toEqual([
      '|move|p1a: Tyranitar|Crunch|p2a: Zoroark',
      '|-damage|p2a: Zoroark|90/260',
      '|replace|p2a: Zoroark|Zoroark, M',
      '|-end|p2a: Zoroark|Illusion',
      '|move|p2a: Zoroark|Night Daze|p1a: Tyranitar',
      '|-damage|p1a: Tyranitar|40/100|[from] item: Rocky Helmet|[of] p2a: Zoroark',
    ])
  })
})

describe('a switch the log alone does not settle', () => {
  const battle = begun('|switch|p2a: Skarmory|Skarmory, M|270/270', SKARMORY, DRAGONITE, ZOROARK)
  const sent = receive(battle, part(POSED_IN))

  it('waits for the request', () => {
    expect(truthAfter(truthOf(battle), sent)).toBeUndefined()
  })

  it('takes Zoroark where the request lists it first', () => {
    const { truth } = after(battle, part(POSED_IN), asksMove(ZOROARK, DRAGONITE, SKARMORY))
    expect(nearLines(truth, sent).at(-1)).toBe('|switch|p2a: Zoroark|Zoroark, M|260/260')
  })

  it('takes Dragonite where the request lists that first', () => {
    const { truth } = after(battle, part(DRAGONITE_IN), asksMove(DRAGONITE, SKARMORY, ZOROARK))
    expect(nearLines(truth, receive(battle, part(DRAGONITE_IN))).at(-1)).toBe(DRAGONITE_IN)
    expect(trueLog(truth, sent.log).poses.size).toBe(0)
  })

  // Scene: Roar drags Zoroark in, and the foe moves first in the next turn.
  it('reads a drag the same way', () => {
    const drag = part('|drag|p2a: Dragonite|Dragonite, M|260/260')
    expect(truthAfter(truthOf(battle), receive(battle, drag))).toBeUndefined()
    const now = after(battle, drag, asksMove(ZOROARK, DRAGONITE, SKARMORY))
    expect(nearLines(now.truth, now.battle).at(-1)).toBe('|drag|p2a: Zoroark|Zoroark, M|260/260')
  })

  it.each(['|tie', '|win|Alice'])('waits no longer once the battle ends by %s', (end) => {
    const last = receive(battle, part(POSED_IN, '|faint|p2a: Dragonite', end))
    const truth = truthAfter(truthOf(battle), last)
    // The HP on the line is Zoroark's.
    expect(truth && nearLines(truth, last).slice(-2)).toEqual([
      '|switch|p2a: Zoroark|Zoroark, M|260/260',
      '|faint|p2a: Zoroark',
    ])
  })

  it('does not wait where one member alone can have come in', () => {
    const jirachi = begun(DRAGONITE_IN, DRAGONITE, SKARMORY, JIRACHI)
    const next = receive(jirachi, part('|switch|p2a: Jirachi|Jirachi|340/340'))
    const truth = truthAfter(truthOf(jirachi), next)
    expect(truth?.order).toEqual([2, 1, 0])
  })
})

// Scene: Zoroark faints under its disguise by Stealth Rock, which ends no disguise in the log, and
// the Pokémon it posed as comes in.
describe('a faint in disguise', () => {
  const battle = begun(POSED_IN, ZOROARK, DRAGONITE, SKARMORY)
  const down = part('|-damage|p2a: Dragonite|0 fnt', '|faint|p2a: Dragonite')
  const FAINTED = { ...ZOROARK, condition: '0 fnt' }
  const forced = requestLine({ forceSwitch: [true] }, [FAINTED, DRAGONITE, SKARMORY])

  it('counts for Zoroark, so the real one needs no request', () => {
    const now = after(battle, down, forced)
    const next = receive(now.battle, part(DRAGONITE_IN))
    const truth = truthAfter(now.truth, next)
    expect(truth && nearLines(truth, next).slice(-3)).toEqual([
      '|-damage|p2a: Zoroark|0 fnt',
      '|faint|p2a: Zoroark',
      DRAGONITE_IN,
    ])
  })
})

describe('two alike', () => {
  const SK_IN = '|switch|p2a: Skarmory|Skarmory, M|290/290'

  it('gives the second one its own name once the first stands fainted', () => {
    const battle = begun('|switch|p2a: Skarmory|Skarmory, M|270/270', SKARMORY, BOLD, JIRACHI)
    const next = receive(battle, part('|faint|p2a: Skarmory', SK_IN))
    const truth = truthAfter(truthOf(battle), next)
    expect(truth && nearLines(truth, next)).toEqual([
      '|switch|p2a: Skarmory|Skarmory, M|270/270',
      '|faint|p2a: Skarmory',
      '|switch|p2a: Skarmory (2)|Skarmory, M|290/290',
    ])
  })

  it('tells them apart on the bench by what the request lists of them', () => {
    const battle = begun('|switch|p2a: Jirachi|Jirachi|340/340', JIRACHI, SKARMORY, BOLD)
    const request = asksMove({ ...BOLD, active: true }, SKARMORY, JIRACHI)
    const now = after(battle, part(SK_IN), request)
    expect(now.truth.order).toEqual([2, 1, 0])
    expect(nearLines(now.truth, now.battle).at(-1)).toContain('p2a: Skarmory (2)|')
  })

  // Scene: Roar drags one in and Whirlwind's foe drags it out again before the next request, so
  // the order alone does not say who stood there.
  it('takes the one whose HP the line shows where two ways lead to one order', () => {
    const battle = begun('|switch|p2a: Jirachi|Jirachi|340/340', JIRACHI, SKARMORY, BOLD)
    const back = '|drag|p2a: Jirachi|Jirachi|340/340'
    const now = after(
      battle,
      part(SK_IN, back, '|switch|p2a: Skarmory|Skarmory, M|270/270', back),
      asksMove(JIRACHI, SKARMORY, BOLD),
    )
    expect(now.truth.sendIns).toEqual([0, 2, 0, 1, 0])
  })

  // Scene: Heal Bell cures the poisoned one on the bench, which the log names without a place.
  it('names the ailing one on the bench where the log names no place', () => {
    const battle = begun('|switch|p2a: Skarmory|Skarmory, M|270/270', SKARMORY, BOLD, JIRACHI)
    const now = after(
      battle,
      part(
        SK_IN,
        '|-status|p2a: Skarmory|psn',
        '|switch|p2a: Jirachi|Jirachi|340/340',
        '|-curestatus|p2: Skarmory|psn|[msg]',
      ),
      asksMove(JIRACHI, { ...SKARMORY, active: false }, BOLD),
    )
    expect(nearLines(now.truth, now.battle).at(-1)).toBe('|-curestatus|p2: Skarmory (2)|psn|[msg]')
  })

  // Scene: the foe's move finds the place empty and names the one that fainted there.
  it('names the one that fainted in place where the log names no place', () => {
    const battle = begun(SK_IN, BOLD, SKARMORY, JIRACHI)
    const now = after(
      battle,
      part('|faint|p2a: Skarmory', '|move|p1a: Tyranitar|Crunch|p2: Skarmory'),
    )
    expect(nearLines(now.truth, now.battle).at(-1)).toBe('|move|p1a: Tyranitar|Crunch|p2: Skarmory')
  })
})

describe('a double', () => {
  const doubled = { active: [ACTIVE.active[0], ACTIVE.active[0]] }
  const LEFT = '|switch|p2a: Dragonite|Dragonite, M|310/310'
  const RIGHT = '|switch|p2b: Jirachi|Jirachi|340/340'
  const team = [DRAGONITE, JIRACHI, SKARMORY, ZOROARK]
  const battle = [[...HEAD, LEFT, RIGHT, '|turn|1'].join('\n'), requestLine(doubled, team)].reduce(
    receive,
    NO_BATTLE,
  )

  it('follows each place on its own', () => {
    const next = part('|switch|p2b: Skarmory|Skarmory, M|260/260')
    const now = after(battle, next, requestLine(doubled, [DRAGONITE, ZOROARK, SKARMORY, JIRACHI]))
    expect(now.truth.order).toEqual([0, 3, 2, 1])
    expect(nearLines(now.truth, now.battle).at(-1)).toBe('|switch|p2b: Zoroark|Zoroark, M|260/260')
  })

  // Scene: Ally Switch; the log names the places as they were before it.
  it.each(['1', 'p2b: Jirachi'])('follows two allies that swap their places by %s', (to) => {
    const next = part(`|swap|p2a: Dragonite|${to}`, '|-damage|p2a: Jirachi|300/340')
    const now = after(battle, next, requestLine(doubled, [JIRACHI, DRAGONITE, SKARMORY, ZOROARK]))
    expect(now.truth.order).toEqual([1, 0, 2, 3])
    expect(nearLines(now.truth, now.battle).slice(-1)).toEqual(['|-damage|p2a: Jirachi|300/340'])
  })
})

// Scene (#258): Rabsca brings its partner back with Revival Blessing. The partner fainted in place b,
// and Showdown sends it in there again. In a single the revived one waits on the bench, and a drag
// can bring it in before the next request.
describe('Revival Blessing', () => {
  const RABSCA = mon('Rabsca', { condition: '230/230' })
  const DOWN = { ...JIRACHI, condition: '0 fnt' }
  const HEAL = '|-heal|p2: Jirachi|170/340|[from] move: Revival Blessing'
  const RABSCA_IN = '|switch|p2a: Rabsca|Rabsca, M|230/230'

  it('sends the partner in where it fainted', () => {
    const active = [ACTIVE.active[0], ACTIVE.active[0]]
    const lead = [RABSCA_IN, '|switch|p2b: Jirachi|Jirachi|340/340'].join('\n')
    const request = requestLine({ active }, [RABSCA, JIRACHI, DRAGONITE])
    const battle = [[...HEAD, lead, '|turn|1'].join('\n'), request].reduce(receive, NO_BATTLE)
    const reviving = requestLine({ forceSwitch: [true, false] }, [RABSCA, DOWN, DRAGONITE])
    const back = [HEAL, '|switch|p2b: Jirachi|Jirachi|170/340']
    const now = after(battle, part('|faint|p2b: Jirachi'), reviving, part(...back))
    expect(now.truth.order).toEqual([0, 1, 2])
    expect(now.truth.sendIns).toEqual([0, 1, 1])
    expect(now.truth.down.size).toBe(0)
    expect(nearLines(now.truth, now.battle).slice(-2)).toEqual(back)
  })

  it('lets a drag bring the revived one in before the next request', () => {
    const battle = begun(RABSCA_IN, RABSCA, DOWN, DRAGONITE)
    const fainted = after(battle, asksMove(RABSCA, DOWN, DRAGONITE))
    expect([...fainted.truth.down]).toEqual([1])
    const drag = receive(fainted.battle, part(HEAL, '|drag|p2a: Jirachi|Jirachi|170/340'))
    expect(truthAfter(fainted.truth, drag)?.order).toEqual([1, 0, 2])
  })

  // Scene: the foe's Rabsca revives, and a heal on Bob's side names one that never fainted.
  it('brings back no one but the fainted one it names', () => {
    const battle = begun(RABSCA_IN, RABSCA, DOWN, DRAGONITE)
    const { truth } = after(battle, asksMove(RABSCA, DOWN, DRAGONITE))
    for (const heal of [HEAL.replace('p2', 'p1'), '|-heal|p2: Dragonite|310/310']) {
      expect([...(truthAfter(truth, receive(battle, part(heal)))?.down ?? [])]).toEqual([1])
    }
  })
})

describe('a log the request does not fit', () => {
  const battle = begun(DRAGONITE_IN, DRAGONITE, SKARMORY)

  it('throws by the name that no benched member can have', () => {
    const next = receive(battle, part('|switch|p2a: Mew|Mew|300/300'))
    expect(() => truthAfter(truthOf(battle), next)).toThrow(/Mew/)
  })

  it('throws where the request lists another order', () => {
    const next = [part('|switch|p2a: Skarmory|Skarmory, M|270/270'), asksMove(DRAGONITE, SKARMORY)]
    expect(() => truthAfter(truthOf(battle), next.reduce(receive, battle))).toThrow(/order/)
  })

  it('needs a request for a move to begin', () => {
    expect(() => truthOf(NO_BATTLE)).toThrow(/request/)
  })
})

// Scene: the Showdown tab reloads, and the server sends the whole battle again.
describe('a battle sent again', () => {
  const battle = begun(POSED_IN, ZOROARK, SKARMORY, DRAGONITE)

  it('keeps its truth', () => {
    const { truth } = after(battle, part('|-damage|p2a: Dragonite|90/260', '|turn|2'))
    const again = battle.log.replace('|start', '|player|p2|Bob|2|\n|start')
    const kept = truthAfter(truth, { ...battle, request: undefined, log: again })
    expect(kept?.sendIns).toEqual([0])
    expect(trueLog(truth, again).log).toContain('|switch|p2a: Zoroark|Zoroark, M|260/260')
  })

  it('leaves a line as it is where another Pokémon stands on it now', () => {
    const changed = begun(DRAGONITE_IN, DRAGONITE, SKARMORY)
    const other = changed.log.replaceAll('Dragonite', 'Mew')
    expect(trueLog(truthOf(changed), other).log).toBe(other)
  })
})

// Scene: Bob's Zoroark never leaves the bench, while Dragonite comes in twice and goes again, the
// second time hurt. Its line shows Dragonite's most HP and not Zoroark's.
it('tells a Pokémon from Zoroark by its most HP, where its HP stood in no request', () => {
  const JIRACHI_IN = '|switch|p2a: Jirachi|Jirachi, M|340/340'
  const start = begun(JIRACHI_IN, JIRACHI, ZOROARK, DRAGONITE)
  const HURT_IN = '|switch|p2a: Dragonite|Dragonite, M|200/310'
  const log = part(DRAGONITE_IN, JIRACHI_IN, HURT_IN, JIRACHI_IN, '|turn|5')
  const hurt = { ...DRAGONITE, condition: '200/310' }
  const { truth } = after(start, `${log}\n`, asksMove(JIRACHI, ZOROARK, hurt))
  expect(truth.sendIns).toEqual([0, 2, 0, 2, 0])
})
