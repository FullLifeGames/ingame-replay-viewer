// Open team sheets for the specs of the team list (#168): invented sets in Showdown's packed shape
// for the twelve of the doubles test replay gen9vgc2026regf-2630713962, which logs no sheet. Its
// near side is p1. Krookodile holds no item, so its set line leaves the item out.

/** The doubles test replay the sheets fit, by its file name in `test/fixtures/replays/doubles/`. */
export const SHEET_REPLAY = 'gen9vgc2026regf-2630713962'

const NEAR_SHEET = [
  'Torkoal||Charcoal|Drought|Eruption,HeatWave,EarthPower,Protect|Quiet||M|||50|,,,,,Fire',
  'Lilligant-Hisui||FocusSash|Chlorophyll|CloseCombat,LeafBlade,AfterYou,SleepPowder|Jolly||F|||50|,,,,,Fighting',
  'Typhlosion-Hisui||ChoiceSpecs|Blaze|Eruption,ShadowBall,HeatWave,Overheat|Modest||M|||50|,,,,,Fire',
  'Krookodile|||Intimidate|KnockOff,HighHorsepower,RockSlide,Protect|Jolly||F|||50|,,,,,Dark',
  'Maushold||WideLens|Technician|PopulationBomb,FollowMe,Protect,Taunt|Jolly|||||50|,,,,,Normal',
  'Jumpluff||CovertCloak|Chlorophyll|Tailwind,SleepPowder,Encore,Acrobatics|Timid||M|||50|,,,,,Ghost',
].join(']')

const FAR_SHEET = [
  'Gothitelle||SitrusBerry|ShadowTag|TrickRoom,Psychic,FakeOut,HelpingHand|Quiet||F|||50|,,,,,Water',
  'Ursaluna-Bloodmoon||LifeOrb|MindsEye|BloodMoon,EarthPower,HyperVoice,Protect|Modest||M|||50|,,,,,Normal',
  'Skeledirge||ThroatSpray|Unaware|TorchSong,ShadowBall,SlackOff,Protect|Modest||M|||50|,,,,,Fairy',
  'Blissey||Leftovers|NaturalCure|SoftBoiled,SeismicToss,HelpingHand,Protect|Bold||F|||50|,,,,,Fairy',
  'Serperior||ChoiceScarf|Contrary|LeafStorm,DragonPulse,Glare,Substitute|Timid||F|||50|,,,,,Stellar',
  'Annihilape||SafetyGoggles|Defiant|RageFist,DrainPunch,BulkUp,Protect|Adamant||F|||50|,,,,,Water',
].join(']')

const TEAM_PREVIEW = '\n|teampreview|4\n'

/** `log` with both sheets right after Team Preview, where Showdown writes them. */
export function withSheets(log: string): string {
  if (!log.includes(TEAM_PREVIEW)) throw new Error('the log has no Team Preview for the sheets')
  return log.replace(
    TEAM_PREVIEW,
    `${TEAM_PREVIEW}|showteam|p1|${NEAR_SHEET}\n|showteam|p2|${FAR_SHEET}\n`,
  )
}
