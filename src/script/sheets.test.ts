import { describe, expect, it } from 'vitest'

import { buildBattleScript } from './build'
import { sheetDetail } from './details'

// Open team sheets (#168): once both players agree, Showdown writes each team as a packed team
// (`|showteam|p1|…`) after Team Preview. The lines stay `preview` drops; the script keeps the sets
// with @pkmn's names. The sets here are invented in the shape of such lines.
const NEAR_SHEET = [
  'Incineroar||SitrusBerry|Intimidate|FakeOut,PartingShot,FlareBlitz,KnockOff|Careful||M|||50|,,,,,Ghost',
  'Gnasher|Garchomp|ClearAmulet|RoughSkin|Earthquake,DragonClaw,RockSlide,Protect|Jolly||M|||50|,,,,,Steel',
  'Gholdengo||ChoiceSpecs|GoodasGold|MakeItRain,ShadowBall,Trick,NastyPlot|Modest|||||50|,,,,,Steel',
  'Amoonguss||RockyHelmet|Regenerator|Spore,RagePowder,PollenPuff,Protect|Relaxed||F|||50|,,,,,Water',
  'Rillaboom||ChoiceBand|GrassySurge|FakeOut,GrassyGlide,WoodHammer,UTurn|Adamant||M|||50|,,,,,Fire',
  'Tornadus||FocusSash|Prankster|Tailwind,BleakwindStorm,Taunt,Protect|Timid||M|||50|,,,,,Ghost',
].join(']')

// Champions' sheets carry the nature and no Tera type.
const FAR_SHEET = [
  'Charizard||CharizarditeY|Blaze|HeatWave,SolarBeam,Protect,Overheat|Modest||M|||50|',
  'Tatsugiri||Tatsugirinite|Commander|MuddyWater,DracoMeteor,Protect,Endure|Bold||F|||50|',
  'Sneasler||PsychicSeed|Unburden|CloseCombat,DireClaw,Protect,RockSlide|Adamant||F|||50|',
  'Kingambit||BlackGlasses|Defiant|KowtowCleave,Protect,SuckerPunch,SwordsDance|Adamant||M|||50|',
  'Floette-Eternal||Floettite|FlowerVeil|Moonblast,DrainingKiss,CalmMind,Protect|Modest||F|||50|',
  'Whimsicott||FocusSash|Prankster|Tailwind,Moonblast,Encore,Protect|Timid||M|||50|',
].join(']')

const POKES = [
  ...['Incineroar', 'Garchomp', 'Gholdengo', 'Amoonguss', 'Rillaboom', 'Tornadus'],
  ...['Charizard', 'Tatsugiri', 'Sneasler', 'Kingambit', 'Floette-Eternal', 'Whimsicott'],
].map((species, index) => `|poke|p${index < 6 ? '1' : '2'}|${species}, L50|`)

const INTRO = [
  '|gametype|doubles',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|gen|9',
  '|tier|[Gen 9 Champions] VGC 2026 Reg M-C (Bo3)',
  '|clearpoke',
  ...POKES,
  '|teampreview|4',
]

const START = [
  '|teamsize|p1|4',
  '|teamsize|p2|4',
  '|start',
  '|switch|p1a: Incineroar|Incineroar, L50, M|100/100',
  '|switch|p1b: Gnasher|Garchomp, L50, M|100/100',
  '|switch|p2a: Charizard|Charizard, L50, M|100/100',
  '|switch|p2b: Tatsugiri|Tatsugiri, L50, F|100/100',
]

const logOf = (...sheets: string[]): string => `${[...INTRO, ...sheets, ...START].join('\n')}\n`

const SHOWTEAM = [`|showteam|p1|${NEAR_SHEET}`, `|showteam|p2|${FAR_SHEET}`]

describe('an open team sheet', () => {
  it('gives the six sets of each side, with the names of @pkmn', () => {
    const { sheets } = buildBattleScript(logOf(...SHOWTEAM))

    expect(sheets?.near?.map(({ species }) => species)).toEqual([
      'Incineroar',
      'Garchomp',
      'Gholdengo',
      'Amoonguss',
      'Rillaboom',
      'Tornadus',
    ])
    expect(sheets?.near?.[2]).toEqual({
      species: 'Gholdengo',
      item: 'Choice Specs',
      ability: 'Good as Gold',
      moves: ['Make It Rain', 'Shadow Ball', 'Trick', 'Nasty Plot'],
      nature: 'Modest',
      teraType: 'Steel',
    })
    expect(sheets?.far).toHaveLength(6)
    expect(sheets?.far?.[3]).toEqual({
      species: 'Kingambit',
      item: 'Black Glasses',
      ability: 'Defiant',
      moves: ['Kowtow Cleave', 'Protect', 'Sucker Punch', 'Swords Dance'],
      nature: 'Adamant',
    })
  })

  it('names the species of a set, not its nickname', () => {
    const { sheets } = buildBattleScript(logOf(...SHOWTEAM))

    expect(sheets?.near?.[1]).toMatchObject({ species: 'Garchomp', item: 'Clear Amulet' })
  })

  it('gives the sets by side, so a replay seen from p2 has them the other way round', () => {
    const { sheets } = buildBattleScript(logOf(...SHOWTEAM), 'p2')

    expect(sheets?.near?.[0]).toMatchObject({ species: 'Charizard', item: 'Charizardite Y' })
    expect(sheets?.far?.[0]).toMatchObject({ species: 'Incineroar', teraType: 'Ghost' })
  })

  it('keeps each line a preview drop', () => {
    const script = buildBattleScript(logOf(...SHOWTEAM))

    expect(script.dropped.filter(({ text }) => text.startsWith('|showteam|'))).toEqual(
      SHOWTEAM.map((text, index) => ({ line: INTRO.length + index, text, reason: 'preview' })),
    )
  })

  it('gives the sides that showed a sheet, and none without a sheet', () => {
    expect(buildBattleScript(logOf(SHOWTEAM[1] ?? '')).sheets).toEqual({
      far: expect.any(Array) as unknown,
    })
    expect(buildBattleScript(logOf())).not.toHaveProperty('sheets')
  })

  it('keeps a sheet it cannot read unsupported, by its reason', () => {
    const text = '|showteam|p1|Incineroar'
    const script = buildBattleScript(logOf(text))

    expect(script).not.toHaveProperty('sheets')
    expect(script.dropped.filter((dropped) => dropped.text === text)).toEqual([
      { line: INTRO.length, text, reason: 'unsupported', detail: sheetDetail() },
    ])
  })
})
