import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { mechanicGap } from '../fallbacks'
import { abilityOf, moveOf } from '../tables/lookup'
import { pause, plain, printWait, sceneOf, streamOfLog } from '../testing'

const popUp = (name: string, show: boolean) => ({
  op: 'ability',
  side: 'far',
  ability: abilityOf(name).number,
  show,
})

describe('weather', () => {
  it('sets the weather a move starts, then says it', () => {
    const scene = sceneOf('|move|p1a: Dugtrio|Rain Dance|p1a: Dugtrio', '|-weather|RainDance')
    expect(scene.map(plain)).toEqual([
      'Dugtrio used Rain Dance!',
      { op: 'move', user: 'near', target: 'near', move: moveOf('Rain Dance').number, animTurn: 0 },
      { op: 'weather', weather: 'rain' },
      'It started to rain!',
    ])
  })

  it('plays the rain Drizzle starts at once after its line, inside the pop-up (PRINT_WAIT none)', () => {
    const scene = sceneOf('|-weather|RainDance|[from] ability: Drizzle|[of] p2a: Tyranitar')
    expect(scene.map(plain)).toEqual([
      pause('short', 1),
      popUp('Drizzle', true),
      { op: 'weather', weather: 'rain' },
      printWait('none'),
      'It started to rain!',
      { op: 'anim', side: 'near', anim: 'rainContinues' },
      popUp('Drizzle', false),
    ])
  })

  it('plays the sunlight Drought starts at once after its line, inside the pop-up', () => {
    const scene = sceneOf('|-weather|SunnyDay|[from] ability: Drought|[of] p2a: Tyranitar')
    expect(scene.map(plain)).toEqual([
      pause('short', 1),
      popUp('Drought', true),
      { op: 'weather', weather: 'sun' },
      printWait('none'),
      'The sunlight turned harsh!',
      { op: 'anim', side: 'near', anim: 'sunContinues' },
      popUp('Drought', false),
    ])
  })

  // BattleScript_SandSpitActivates says its own line, then joins the weather script's animation;
  // BattleScript_OrichalcumPulseActivates says the sun's line and plays it as the weather script.
  it.each([
    ['Sand Spit', 'Sandstorm', 'sandstormContinues'],
    ['Orichalcum Pulse', 'SunnyDay', 'sunContinues'],
  ])('plays the weather %s starts at once after its line', (name, weather, anim) => {
    const scene = sceneOf(`|-weather|${weather}|[from] ability: ${name}|[of] p2a: Tyranitar`)
    const line = scene.findIndex((instruction) => instruction.op === 'print')
    expect(scene.slice(line - 1, line + 2).map(plain)).toMatchObject([
      printWait('none'),
      expect.any(String),
      { op: 'anim', side: 'near', anim },
    ])
  })

  it('says the sandstorm rages, plays it, then hurts with it (X10)', () => {
    const scene = sceneOf(
      '|-weather|Sandstorm',
      '|-weather|Sandstorm|[upkeep]',
      '|-damage|p1a: Dugtrio|94/100|[from] Sandstorm',
    )
    expect(scene.slice(2).map(plain)).toEqual([
      'The sandstorm is raging.',
      { op: 'anim', side: 'near', anim: 'sandstormContinues' },
      'Dugtrio is buffeted by the sandstorm!',
      { op: 'hit', side: 'near', effectiveness: 'normal' },
      { op: 'hp', side: 'near', hp: 94 },
    ])
  })

  it('plays the weather of the turn on the far side while the near slot is empty', () => {
    const scene = sceneOf(
      '|-weather|RainDance',
      '|faint|p1a: Dugtrio',
      '|-weather|RainDance|[upkeep]',
    )
    expect(scene.slice(-2).map(plain)).toEqual([
      'Rain continues to fall.',
      { op: 'anim', side: 'far', anim: 'rainContinues' },
    ])
  })

  it('clears the weather as it ends, then says so', () => {
    const scene = sceneOf('|-weather|SunnyDay', '|-weather|none')
    expect(scene.slice(2).map(plain)).toEqual([
      { op: 'weather', weather: 'none' },
      'The sunlight faded.',
    ])
  })

  // Gen 3's own weather, which the stream holds: snow's path (D12) leaves it as rain's.
  it('sets the hail a move starts, plays it each turn, and clears it as it ends', () => {
    const lines = [
      '|move|p1a: Dugtrio|Hail|p1a: Dugtrio',
      '|-weather|Hail',
      '|-weather|Hail|[upkeep]',
      '|-weather|none',
    ]
    expect(sceneOf(...lines).map(plain)).toEqual([
      'Dugtrio used Hail!',
      { op: 'move', user: 'near', target: 'near', move: moveOf('Hail').number, animTurn: 0 },
      { op: 'weather', weather: 'hail' },
      'It started to hail!',
      'The hail is crashing down.',
      { op: 'anim', side: 'near', anim: 'hailContinues' },
      { op: 'weather', weather: 'none' },
      'The hail stopped.',
    ])
    expect(streamOfLog(...lines).fallbacks.filter(({ line }) => line >= NEXT)).toEqual([])
  })

  it('says a weather the game has no words for with a line of ours and lists it', () => {
    const result = streamOfLog('|-weather|PrimordialSea', '|-weather|PrimordialSea|[upkeep]')
    expect(result.instructions.filter(({ line }) => line >= NEXT).map(({ line }) => line)).toEqual([
      NEXT,
      NEXT,
      NEXT + 1,
      NEXT + 1,
    ])
    expect(result.fallbacks.map(({ kind }) => kind).toSorted()).toEqual([
      'mechanic',
      'mechanic',
      'phrase',
      'phrase',
    ])
  })
})

// The expansion's own snow (`B_WEATHER_SNOW`), with its own words (`STRINGID_STARTEDSNOW`,
// `STRINGID_SNOWCONTINUES`, `STRINGID_SNOWSTOPPED`) and its animation of each turn
// (`B_ANIM_SNOW_CONTINUES`): the stream holds it since version 4 (#89).
describe('snow (#89)', () => {
  const snowWarning = '|-weather|Snowscape|[from] ability: Snow Warning|[of] p2a: Tyranitar'
  const gapsOf = (...lines: string[]) =>
    streamOfLog(...lines)
      .fallbacks.filter(({ line }) => line >= NEXT)
      .map(({ kind, detail }) => ({ kind, detail }))

  it('sets the snow Snow Warning starts, says it and plays it at once inside the pop-up', () => {
    expect(sceneOf(snowWarning).map(plain)).toEqual([
      pause('short', 1),
      popUp('Snow Warning', true),
      { op: 'weather', weather: 'snow' },
      printWait('none'),
      'It started to snow!',
      { op: 'anim', side: 'near', anim: 'snowContinues' },
      popUp('Snow Warning', false),
    ])
    expect(gapsOf(snowWarning)).toEqual([])
  })

  it('sets the snow Snowscape starts, then says it, as the move carries its look', () => {
    const lines = ['|move|p1a: Dugtrio|Snowscape|p1a: Dugtrio', '|-weather|Snowscape']
    expect(sceneOf(...lines).map(plain)).toEqual([
      'Dugtrio used Snowscape!',
      { op: 'move', user: 'near', target: 'near', move: moveOf('Snowscape').number, animTurn: 0 },
      { op: 'weather', weather: 'snow' },
      'It started to snow!',
    ])
    expect(gapsOf(...lines)).toEqual([])
  })

  it('says the snow of each turn, then plays it', () => {
    const lines = [snowWarning, '|-weather|Snowscape|[upkeep]']
    expect(
      sceneOf(...lines)
        .slice(7)
        .map(plain),
    ).toEqual(['Snow continues to fall.', { op: 'anim', side: 'near', anim: 'snowContinues' }])
    expect(gapsOf(...lines)).toEqual([])
  })

  it('clears the snow as it ends, then says so', () => {
    const lines = [snowWarning, '|-weather|none']
    expect(
      sceneOf(...lines)
        .slice(7)
        .map(plain),
    ).toEqual([{ op: 'weather', weather: 'none' }, 'The snow stopped.'])
    expect(gapsOf(...lines)).toEqual([])
  })
})

// A weather the stream lacks (Gen 6's and 7's Strong Winds, Harsh Sunshine and Heavy Rain) clears
// the stream's weather as it starts, so the game forgets the rain it replaced (D12), and its
// start lists the look the stream lacks.
describe('a weather the stream lacks', () => {
  const strongWinds = '|-weather|DeltaStream|[from] ability: Delta Stream|[of] p2a: Tyranitar'

  // No animation follows the line, so it keeps PRINT's own wait.
  it('clears the rain that it replaces, keeps the wait of its line and lists its look', () => {
    const scene = sceneOf('|-weather|RainDance', strongWinds)
    expect(scene.slice(2).map(plain).slice(0, 4)).toEqual([
      pause('short', 1),
      { op: 'ability', side: 'far', ability: abilityOf('Delta Stream').number, show: true },
      { op: 'weather', weather: 'none' },
      'The weather changed to Strong Winds!',
    ])
    const gaps = streamOfLog('|-weather|RainDance', strongWinds).fallbacks
    expect(gaps.filter(({ kind }) => kind === 'mechanic').map(({ detail }) => detail)).toEqual([
      mechanicGap('Strong Winds', 'start').detail,
    ])
  })
})

describe('sides and the field', () => {
  it('says the conditions set on a side and gone from it', () => {
    const scene = sceneOf(
      '|-sidestart|p2: Bob|Spikes',
      '|-sideend|p2: Bob|Spikes|[from] move: Rapid Spin|[of] p2a: Tyranitar',
      '|-sidestart|p1: Alice|Reflect',
      '|-sideend|p1: Alice|Reflect',
    )
    expect(scene.map(plain)).toEqual([
      'Spikes were scattered on the ground all around the opposing side!',
      'The opposing Tyranitar blew away Spikes!',
      'Reflect made your side stronger against physical moves!',
      "Your side's Reflect wore off!",
    ])
  })

  // `BattleScript_EffectAuroraVeil` says STRINGID_PKMNAURORAVEIL; the side's timer ends it with
  // `BattleScript_SideStatusWoreOff`, STRINGID_PKMNSXWOREOFF with the move as B_BUFF1
  // (`src/battle_end_turn.c`, SECOND_EVENT_BLOCK_AURORA_VEIL).
  it("says Aurora Veil's start and its end in the game's words", () => {
    const lines = [
      '|-sidestart|p1: Alice|move: Aurora Veil',
      '|-sideend|p1: Alice|move: Aurora Veil',
    ]
    expect(sceneOf(...lines).map(plain)).toEqual([
      'Aurora Veil made your side stronger against physical and special moves!',
      "Your side's Aurora Veil wore off!",
    ])
    expect(streamOfLog(...lines).fallbacks.filter(({ line }) => line >= NEXT)).toEqual([])
  })

  // Toxic Spikes in Gen 4 and 5 logs (#105): set, taken up by a Poison-type Pokémon that comes in
  // (`[of]` alone), set again and blown away by Rapid Spin (`[from]` and `[of]`).
  it("says Toxic Spikes set, absorbed and blown away in the game's words", () => {
    const lines = [
      '|-sidestart|p2: Bob|move: Toxic Spikes',
      '|-sideend|p2: Bob|move: Toxic Spikes|[of] p2a: Tyranitar',
      '|-sidestart|p2: Bob|move: Toxic Spikes',
      '|-sideend|p2: Bob|move: Toxic Spikes|[from] move: Rapid Spin|[of] p2a: Tyranitar',
    ]
    expect(sceneOf(...lines).map(plain)).toEqual([
      'Toxic spikes were scattered on the ground all around the opposing side!',
      'The toxic spikes disappeared from the ground around the opposing side!',
      'Toxic spikes were scattered on the ground all around the opposing side!',
      'The opposing Tyranitar blew away Toxic Spikes!',
    ])
    expect(streamOfLog(...lines).fallbacks.filter(({ line }) => line >= NEXT)).toEqual([])
  })

  // Showdown's Gen 3 Mist is a side condition (`data/moves.ts` `mist`); the game says
  // gText_PkmnShroudedInMist with the user as B_ATK (`BattleScript_EffectMist`).
  it("says Mist's start on a side by its user, as the game does", () => {
    const lines = ['|move|p2a: Tyranitar|Mist|p2a: Tyranitar', '|-sidestart|p2: Bob|Mist']
    expect(sceneOf(...lines).map(plain)[2]).toBe(
      'The opposing Tyranitar surrounds itself with a protective mist!',
    )
    expect(streamOfLog(...lines).fallbacks.filter(({ line }) => line >= NEXT)).toEqual([])
  })

  // The game breaks the screens in `BattleScript_BreakScreens`: the move's animation, then
  // STRINGID_REFLECTWOREOFF or STRINGID_LIGHTSCREENWOREOFF, then the hit; "The wall shattered!"
  // (STRINGID_THEWALLSHATTERED) is in no script. Showdown logs the `-sideend` between the move
  // and the damage (`brickbreak` `onTryHit`).
  it("says the screen Brick Break breaks after the move's animation and before the hit", () => {
    const scene = sceneOf(
      '|-sidestart|p2: Bob|Reflect',
      '|move|p1a: Dugtrio|Brick Break|p2a: Tyranitar',
      '|-sideend|p2: Bob|Reflect',
      '|-damage|p2a: Tyranitar|60/100',
    )
    expect(scene.map(plain).slice(1)).toEqual([
      'Dugtrio used Brick Break!',
      { op: 'move', user: 'near', target: 'far', move: moveOf('Brick Break').number, animTurn: 1 },
      "The opposing side's Reflect wore off!",
      { op: 'hit', side: 'far', effectiveness: 'normal' },
      { op: 'hp', side: 'far', hp: 60 },
    ])
  })

  it('says Perish Song for the whole field', () => {
    expect(sceneOf('|-fieldactivate|move: Perish Song').map(plain)).toEqual([
      'All Pokémon that heard the song will faint in three turns!',
    ])
  })
})

// Showdown's Gen 3 rules log the sports as `-start` lines (`@pkmn/sim` `data/mods/gen5/moves.js`);
// the game says `gSportsUsedStringIds` after the animation (`BattleScript_EffectMudSport`).
describe('Mud Sport and Water Sport', () => {
  it('says that electricity or fire was weakened, with no line of ours', () => {
    const mud = streamOfLog('|-start|p1a: Dugtrio|Mud Sport')
    const water = streamOfLog('|-start|p2a: Tyranitar|move: Water Sport')
    const textOf = (result: typeof mud) =>
      result.instructions
        .filter(({ line }) => line >= NEXT)
        .map(({ instruction }) => plain(instruction))
    expect(textOf(mud)).toEqual([
      "Electricity's power was weakened!",
      { op: 'end', outcome: 'unknown' },
    ])
    expect(textOf(water)).toEqual(["Fire's power was weakened!", { op: 'end', outcome: 'unknown' }])
    expect([...mud.fallbacks, ...water.fallbacks].filter(({ line }) => line >= NEXT)).toEqual([])
  })
})
