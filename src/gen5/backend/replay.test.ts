import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { heldItemDetail, monNameWords, nameCutDetail } from '../../script/details-team.ts'
import { unplayedDetail } from '../../script/details.ts'
import type { BattleScript } from '../../script/events.ts'
import { replayScript } from '../../script/testing.ts'
import { backgroundOf } from '../background.ts'
import { TEAM_PKM } from '../pkm.fixtures.ts'
import { nameOfNumber } from './names.ts'
import { buildGen5Replay, GEN5_REPLAY_VERSION, type ReplayNumbers } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// Built once, outside the specs' time limit.
const SUN_RAIN = replayScript('gen5ou-2718717830')
const SAND = replayScript('smogtours-gen5ou-862240')
const NICKNAMED = replayScript('gen3ou-2717564545')

// Scene: the run takes a test replay's trainers and teams into Black 2's battle at its start.
describe('a Gen 5 replay from a battle script', () => {
  it('carries version 8, the pin, the trainers and the dropped lines', () => {
    const replay = buildGen5Replay(SUN_RAIN, NUMBERS, 'gen5ou-2718717830')
    expect(GEN5_REPLAY_VERSION).toBe(8)
    expect(replay.version).toBe(GEN5_REPLAY_VERSION)
    expect(replay.pin).toBe('c0ffee')
    expect(replay.trainers).toEqual({ player: 'isolatedstar', opponent: 'abc2158' })
    expect(replay.dropped).toBe(SUN_RAIN.dropped)
  })

  // Lane plan D5: the page writes a printed block's text through the text box the replay carries.
  it('carries the text box when a block prints, and none when no block does', () => {
    expect(buildGen5Replay(SUN_RAIN, NUMBERS, 'gen5ou-2718717830').textBox).toEqual(NUMBERS.textBox)
    const ends = new Set(['message', 'win', 'tie'])
    const events = SUN_RAIN.events.filter((event) => !ends.has(event.kind))
    const silent = buildGen5Replay({ ...SUN_RAIN, events }, NUMBERS, 'gen5ou-2718717830')
    expect(silent.blocks.filter((block) => block.print !== undefined)).toEqual([])
    expect('textBox' in silent).toBe(false)
  })

  it('writes twelve species by number, each at HP 100 of 100, its trainer as the OT', () => {
    const { parties } = buildGen5Replay(SUN_RAIN, NUMBERS, 'gen5ou-2718717830')
    const named = (side: 'player' | 'opponent') =>
      parties[side].map((mon) => nameOfNumber('species', mon.species))
    expect(named('player')).toEqual([
      'Politoed',
      'Ferrothorn',
      'Keldeo',
      'Scizor',
      'Thundurus',
      'Tentacruel',
    ])
    expect(named('opponent')).toEqual([
      'Darmanitan',
      'Blissey',
      'Ninetales',
      'Starmie',
      'Volcarona',
      'Ferrothorn',
    ])
    const all = [...parties.player, ...parties.opponent]
    expect(all.every((mon) => mon.hp === 100 && mon.maxHp === 100)).toBe(true)
    expect(new Set(parties.player.map((mon) => mon.ot.name))).toEqual(new Set(['isolatedstar']))
    expect(new Set(parties.opponent.map((mon) => mon.ot.name))).toEqual(new Set(['abc2158']))
  })

  it('names each item and ability the log reveals by number', () => {
    const { parties } = buildGen5Replay(SUN_RAIN, NUMBERS, 'gen5ou-2718717830')
    const [ninetales, ferrothorn] = [parties.opponent[2], parties.opponent[5]]
    expect(nameOfNumber('item', ninetales?.item ?? 0)).toBe('Leftovers')
    expect(nameOfNumber('ability', ninetales?.ability ?? 0)).toBe('Drought')
    expect(nameOfNumber('ability', ferrothorn?.ability ?? 0)).toBe('Iron Barbs')
    expect(ferrothorn?.item).toBe(TEAM_PKM.items.ITEM_NONE)
  })

  // Scene: both Gen 5 OU replays carry a Therian forme, which the game draws by its form (#140).
  it('writes each forme in the form the numbers give it, and lists none', () => {
    const forms = (script: BattleScript) => {
      const { parties, fallbacks } = buildGen5Replay(script, NUMBERS, 'gen5ou-1')
      expect(fallbacks.map((one) => one.kind)).not.toContain('form')
      return [...parties.player, ...parties.opponent].flatMap((mon) => (mon.form ? [mon.form] : []))
    }
    expect(forms(SUN_RAIN)).toEqual([NUMBERS.forms['Thundurus-Therian']])
    expect(forms(SAND)).toEqual([
      NUMBERS.forms['Landorus-Therian'],
      NUMBERS.forms['Landorus-Therian'],
    ])
  })

  // Scene: the far trainer's Showdown avatar names a class of Black 2's, which the park writes
  // (#143); an avatar that spells none, a custom one or none at all keeps the Youngster.
  it('gives the far trainer the class its avatar spells, else the Youngster', () => {
    const avatars = (near: string | undefined, far: string | undefined) => {
      const events = SUN_RAIN.events.map((event) => {
        if (event.kind !== 'player') return event
        const { kind, line, side, name } = event
        const avatar = side === 'far' ? far : near
        return { kind, line, side, name, ...(avatar === undefined ? {} : { avatar }) }
      })
      return buildGen5Replay({ ...SUN_RAIN, events }, NUMBERS, 'gen5ou-2718717830').opponentClass
    }
    expect(avatars('red', 'wattson-gen3')).toBe('TRAINER_CLASS_WATTSON')
    expect(avatars('red', 'elesa')).toBe('TRAINER_CLASS_LEADER_ELESA')
    expect(buildGen5Replay(SUN_RAIN, NUMBERS, 'gen5ou-2718717830').opponentClass).toBe(
      'TRAINER_CLASS_YOUNGSTER',
    )
    expect(avatars('red', '#custom')).toBe('TRAINER_CLASS_YOUNGSTER')
    expect(avatars('red', undefined)).toBe('TRAINER_CLASS_YOUNGSTER')
    expect(avatars('wattson-gen3', '#custom')).toBe('TRAINER_CLASS_YOUNGSTER')
  })

  // Scene: a replay plays on the background its format and ID give (#144, #222), and numbers that
  // lack that zone stop the build by its name.
  it('carries the background of its format and ID, and fails by name on numbers without it', () => {
    const zone = backgroundOf(SUN_RAIN, 'gen5ou-2718717830')
    expect(buildGen5Replay(SUN_RAIN, NUMBERS, 'gen5ou-2718717830').background).toBe(zone)
    expect(buildGen5Replay(SUN_RAIN, NUMBERS, 'gen5ou-2').background).toBe(
      backgroundOf(SUN_RAIN, 'gen5ou-2'),
    )
    const others = Object.fromEntries(
      Object.entries(NUMBERS.entry.backgrounds).filter(([name]) => name !== zone),
    )
    const lacking = { ...NUMBERS, entry: { ...NUMBERS.entry, backgrounds: others } }
    expect(() => buildGen5Replay(SUN_RAIN, lacking, 'gen5ou-2718717830')).toThrow(
      `the numbers list no background ${zone}`,
    )
  })

  // Scene: a trainer's name holds a character the font lacks.
  it('puts "?" for a character of a trainer’s name the font lacks and lists it', () => {
    const events = SAND.events.map((event) =>
      event.kind === 'player' && event.side === 'far' ? { ...event, name: 'Monaï' } : event,
    )
    const replay = buildGen5Replay({ ...SAND, events }, NUMBERS, 'smogtours-gen5ou-862240')
    expect(replay.trainers).toEqual({ player: 'tizio potente ao', opponent: 'Mona?' })
    expect(replay.parties.opponent[0]?.ot.name).toBe('Mona?')
    expect(replay.fallbacks.filter((one) => one.kind === 'character')).toEqual([
      { line: 4, kind: 'character', detail: `the trainer's name "Monaï" shows "?" for "ï"` },
    ])
  })

  it('fails by name on a species Gen 5 lacks and on a side with no player', () => {
    const [first, ...rest] = SUN_RAIN.teams.near
    const xerneas = { ...SUN_RAIN.teams, near: [{ ...first, species: 'Xerneas' }, ...rest] }
    expect(() =>
      buildGen5Replay(
        { ...SUN_RAIN, teams: xerneas } as BattleScript,
        NUMBERS,
        'gen5ou-2718717830',
      ),
    ).toThrow('no Gen 5 species Xerneas')
    const events = SUN_RAIN.events.filter(
      (event) => event.kind !== 'player' || event.side !== 'far',
    )
    expect(() => buildGen5Replay({ ...SUN_RAIN, events }, NUMBERS, 'gen5ou-2718717830')).toThrow(
      'the log names no player on the far side',
    )
  })

  // Scene: a run script is handed a Gen 9 replay, whose Pokémon Black 2 may lack (#139, D11).
  it('refuses a battle of a generation past Gen 5 by name', () => {
    const log = [
      '|gen|9',
      '|player|p1|Alice|1|',
      '|player|p2|Bob|2|',
      '|start',
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
      '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
      '|turn|1',
    ]
    const gen9 = buildBattleScript(`${log.join('\n')}\n`)
    expect(() => buildGen5Replay(gen9, NUMBERS, 'gen5ou-1')).toThrow(
      'Black 2 plays Gen 1 to 5 battles; this one is Gen 9',
    )
  })

  // Scene: a run script is handed a Gen 9 double; Black 2 plays doubles, so its generation is
  // what it refuses (#167).
  it('refuses a Gen 9 double by its generation', () => {
    const double = buildBattleScript('|gen|9\n|gametype|doubles\n')
    expect(() => buildGen5Replay(double, NUMBERS, 'gen9doublesou-1')).toThrow(
      'Black 2 plays Gen 1 to 5 battles; this one is Gen 9',
    )
  })

  // Scene: a Gen 2 Snorlax eats its Miracle Berry, an item Black 2 lacks (#139, D6).
  it('writes no item for an item Gen 5 lacks, lists it, and lists the berry eaten as unplayed', () => {
    const log = [
      '|gen|2',
      '|player|p1|Alice|1|',
      '|player|p2|Bob|2|',
      '|start',
      '|switch|p1a: Snorlax|Snorlax, M|100/100',
      '|switch|p2a: Raikou|Raikou|100/100',
      '|turn|1',
      '|move|p2a: Raikou|Thunder Wave|p1a: Snorlax',
      '|-status|p1a: Snorlax|par',
      '|-enditem|p1a: Snorlax|Miracle Berry|[eat]',
      '|-curestatus|p1a: Snorlax|par|[msg]',
      '|turn|2',
    ]
    const replay = buildGen5Replay(buildBattleScript(`${log.join('\n')}\n`), NUMBERS, 'gen5ou-1')
    expect(replay.parties.player[0]?.item).toBe(TEAM_PKM.items.ITEM_NONE)
    expect(replay.fallbacks.filter((one) => one.line >= 9 || one.kind === 'item')).toEqual([
      {
        line: 4,
        kind: 'item',
        detail: heldItemDetail('Snorlax', 'Miracle Berry'),
      },
      {
        line: 9,
        kind: 'unplayed',
        event: 'itemEnd',
        cause: 'no sequence',
        detail: unplayedDetail('noWay', 'Miracle Berry'),
      },
    ])
    // The cure it brings plays as any cure of the status.
    expect(replay.blocks.some((block) => block.lines.includes(10))).toBe(true)
  })

  // Scene: a log whose side shows more Pokémon than a party holds.
  it('fails by name on a party longer than the game’s PARTY_SIZE', () => {
    const constants = { ...TEAM_PKM.constants, PARTY_SIZE: 5 }
    const small = { ...NUMBERS, pkm: { ...TEAM_PKM, constants } }
    expect(() => buildGen5Replay(SUN_RAIN, small, 'gen5ou-2718717830')).toThrow(
      'the near side’s party holds 6 Pokémon, more than the game’s PARTY_SIZE',
    )
  })
})

/** A room of our own, in characters with the terminator, for each name buffer the backend
 * writes: the player's and the opponent's names, and a Pokémon's nickname. */
interface Rooms {
  readonly player: number
  readonly opponent: number
  readonly nickname: number
}

/** A room that holds every name of the test replays. */
const ROOMY = 40

/** The invented numbers with `rooms` in place of the fixtures' name buffers; a unit is two bytes. */
function withRooms(rooms: Partial<Rooms>): ReplayNumbers {
  const { player, opponent, nickname } = {
    player: ROOMY,
    opponent: ROOMY,
    nickname: ROOMY,
    ...rooms,
  }
  const { entry, pkm } = NUMBERS
  const info = entry.layouts.PlayerInfo
  const block = pkm.layouts.PkmBlockC
  if (info === undefined || block === undefined) throw new Error('the fixtures lack a layout')
  const sized = (field: { offset: number } | undefined, units: number) => ({
    offset: field?.offset ?? 0,
    size: units * 2,
  })
  return {
    ...NUMBERS,
    entry: {
      ...entry,
      bufferSizes: { ...entry.bufferSizes, TrainerBattleSetup_Create: opponent },
      layouts: {
        ...entry.layouts,
        PlayerInfo: { ...info, fields: { ...info.fields, name: sized(info.fields.name, player) } },
      },
    },
    pkm: {
      ...pkm,
      layouts: {
        ...pkm.layouts,
        PkmBlockC: {
          ...block,
          fields: { ...block.fields, nickname: sized(block.fields.nickname, nickname) },
        },
      },
    },
  }
}

const cutsOf = (script: BattleScript, rooms: Partial<Rooms>) =>
  buildGen5Replay(script, withRooms(rooms), 'gen5ou-1').fallbacks.filter(
    (one) => one.kind === 'name',
  )

// Scene: a room of the game holds fewer characters than a name of the log, so the battle shows
// the name cut short. The list names the name as the log has it and as the game shows it (#142).
describe('a name past the room the game keeps for it', () => {
  it('a trainer’s name past the game’s room lists a name fallback that names the shown name', () => {
    expect(cutsOf(SUN_RAIN, { opponent: 4 })).toEqual([
      {
        line: 5,
        kind: 'name',
        detail: `the trainer's name "abc2158" shows as "abc" in the challenge and when the trainer sends out, withdraws or takes back a Pokémon`,
      },
    ])
    expect(cutsOf(SUN_RAIN, { player: 6 })).toEqual([
      {
        line: 4,
        kind: 'name',
        detail: `the trainer's name "isolatedstar" shows as "isola" when a Pokémon goes back to the trainer`,
      },
    ])
  })

  it('a nickname past its room lists one too', () => {
    expect(cutsOf(NICKNAMED, { nickname: 14 })).toEqual([
      {
        line: 191,
        kind: 'name',
        detail: nameCutDetail(monNameWords('Heracross'), 'Come on and Slam', 'Come on and S'),
      },
    ])
  })

  // Scene: the room ends right after a space, so the game shows "Come on and " and the space
  // shows as nothing; the row names the name as a viewer reads it (#170).
  it('a name cut after a space shows without the space', () => {
    expect(cutsOf(NICKNAMED, { nickname: 13 }).map((one) => one.detail)).toEqual([
      `Heracross's name "Come on and Slam" shows as "Come on and"`,
    ])
  })

  it('a name that fits lists none', () => {
    expect(cutsOf(SUN_RAIN, {})).toEqual([])
    expect(cutsOf(NICKNAMED, {})).toEqual([])
  })
})
