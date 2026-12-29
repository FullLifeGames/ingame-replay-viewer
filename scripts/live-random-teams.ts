// Teams of Gen 9 Random Battles and Random Doubles (#258) and of Gen 8 (#259) and Gen 5 Random
// Battles (#269) for the specs and the module's runs of live play. The pinned Showdown server made
// each one: `Teams.generate(format, { seed })` with the seed that stands beside it, packed by its
// `Teams.pack`. They stay as they are here, since the generator's sets move with each update.
import { Teams } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'

const SINGLE = 'gen9randombattle'
const DOUBLE = 'gen9randomdoublesbattle'
const DYNAMAX = 'gen8randombattle'
const BLACK2 = 'gen5randombattle'

interface Pair {
  readonly format: string
  /** The generator's seeds of the player's team and the foe's. */
  readonly seeds: readonly [near: string, far: string]
  /** The packed teams, a Pokémon a line. */
  readonly teams: readonly [near: string, far: string]
}

const PAIRS = {
  /** Nothing out of the ordinary, in a single. */
  plain: {
    format: SINGLE,
    seeds: ['1,2,3,4', '2,2,3,4'],
    teams: [
      `
    Orthworm||ChestoBerry|EarthEater|irontail,rest,bodypress,coil||85,85,85,85,85,85|F|||88|,,,,,Fighting
    Moltres||HeavyDutyBoots|FlameBody|fireblast,bravebird,roost,scorchingsands||85,85,85,85,85,85|N|||81|,,,,,Steel
    Dragapult||ChoiceSpecs|Infiltrator|uturn,dracometeor,fireblast,shadowball||85,85,85,85,85,85|M|||77|,,,,,Ghost
    Cinccino||LoadedDice|Technician|tailslap,tidyup,tripleaxel,bulletseed||85,85,85,85,85,85|F|||83|,,,,,Normal
    Infernape||LifeOrb|Blaze|flareblitz,closecombat,swordsdance,knockoff||85,85,85,85,85,85|M|||82|,,,,,Dark
    Greedent||SitrusBerry|CheekPouch|swordsdance,knockoff,bodyslam,earthquake||85,85,85,85,85,85|F|||86|,,,,,Ground`,
      `
    Sudowoodo||Leftovers|RockHead|headsmash,woodhammer,stealthrock,suckerpunch||85,85,85,85,85,85|F|||94|,,,,,Grass
    Slowbro|SlowbroGalar|AssaultVest|Regenerator|psychic,shellsidearm,earthquake,surf||85,85,85,85,85,85|M|||87|,,,,,Ground
    Regieleki||Magnet|Transistor|terablast,voltswitch,thunderbolt,rapidspin||85,85,85,85,85,85|N|||79|,,,,,Ice
    Noivern||ChoiceSpecs|Infiltrator|boomburst,dracometeor,uturn,hurricane||85,85,85,85,85,85|F|||82|,,,,,Normal
    Rillaboom||LifeOrb|GrassySurge|swordsdance,woodhammer,grassyglide,highhorsepower||85,85,85,85,85,85|F|||79|,,,,,Grass
    Blissey||Leftovers|NaturalCure|softboiled,thunderwave,healbell,seismictoss||85,,85,85,85,85|F|,0,,,,||85|,,,,,Ghost`,
    ],
  },
  /** Nothing out of the ordinary, in a double. */
  plainDouble: {
    format: DOUBLE,
    seeds: ['4,2,3,4', '5,2,3,4'],
    teams: [
      `
    Entei||ChoiceBand|InnerFocus|sacredfire,extremespeed,flareblitz,stompingtantrum||85,85,85,85,85,85|N|||77|,,,,,Normal
    Crabominable||LifeOrb|IronFist|drainpunch,knockoff,icehammer,protect||85,85,85,85,85,85|M|||89|,,,,,Fire
    Volcanion||SitrusBerry|WaterAbsorb|protect,heatwave,steameruption,earthpower||85,,85,85,85,85|N|,0,,,,||75|,,,,,Ground
    Flygon||SitrusBerry|Levitate|protect,breakingswipe,tailwind,earthpower||85,85,85,85,85,85|M|||84|,,,,,Steel
    Dedenne||SitrusBerry|CheekPouch|thunderbolt,dazzlinggleam,nuzzle,helpinghand||85,85,85,85,85,85|M|||85|,,,,,Electric
    Abomasnow||LightClay|SnowWarning|iceshard,blizzard,auroraveil,woodhammer||85,85,85,85,85,85|F|||81|,,,,,Ice`,
      `
    Noctowl||LifeOrb|TintedLens|hurricane,protect,hypervoice,tailwind||85,,85,85,85,85|M|,0,,,,||91|,,,,,Normal
    Brute Bonnet||RockyHelmet|Protosynthesis|spore,ragepowder,suckerpunch,seedbomb||85,85,85,85,85,85|N|||80|,,,,,Poison
    Ting-Lu||SitrusBerry|VesselofRuin|throatchop,whirlwind,stealthrock,stompingtantrum||85,85,85,85,85,85|N|||82|,,,,,Poison
    Zangoose||ToxicOrb|ToxicBoost|knockoff,feint,protect,facade||85,85,85,85,85,85|F|||87|,,,,,Normal
    Ampharos||AssaultVest|Static|dragontail,focusblast,thunderbolt,electroweb||85,85,85,85,85,85|F|||86|,,,,,Flying
    Reuniclus||LifeOrb|MagicGuard|psychic,protect,focusblast,trickroom||85,,85,85,85,|F|,0,,,,0||84|,,,,,Fighting`,
    ],
  },
  /** The player's own lead is a Zoroark. */
  ownZoroark: {
    format: SINGLE,
    seeds: ['54,2,3,4', '2,2,3,4'],
    teams: [
      `
    Zoroark||LifeOrb|Illusion|darkpulse,encore,nastyplot,sludgebomb||85,,85,85,85,85|M|,0,,,,||83|,,,,,Poison
    Exeggutor||SitrusBerry|Harvest|gigadrain,calmmind,substitute,psyshock||77,,85,85,85,85|M|,0,,,,||89|,,,,,Steel
    Iron Thorns||BoosterEnergy|QuarkDrive|dragondance,earthquake,stoneedge,wildcharge||85,85,85,85,85,85|N|||80|,,,,,Rock
    Flygon||LumBerry|Levitate|outrage,earthquake,dragondance,stoneedge||85,85,85,85,85,85|M|||82|,,,,,Ground
    Iron Treads||Leftovers|QuarkDrive|stealthrock,earthquake,ironhead,rapidspin||85,85,85,85,85,85|N|||77|,,,,,Dragon
    Munkidori||ChoiceSpecs|ToxicChain|focusblast,psyshock,sludgewave,uturn||85,85,85,85,85,85|M|||79|,,,,,Poison`,
      `
    Sudowoodo||Leftovers|RockHead|headsmash,woodhammer,stealthrock,suckerpunch||85,85,85,85,85,85|F|||94|,,,,,Grass
    Slowbro|SlowbroGalar|AssaultVest|Regenerator|psychic,shellsidearm,earthquake,surf||85,85,85,85,85,85|M|||87|,,,,,Ground
    Regieleki||Magnet|Transistor|terablast,voltswitch,thunderbolt,rapidspin||85,85,85,85,85,85|N|||79|,,,,,Ice
    Noivern||ChoiceSpecs|Infiltrator|boomburst,dracometeor,uturn,hurricane||85,85,85,85,85,85|F|||82|,,,,,Normal
    Rillaboom||LifeOrb|GrassySurge|swordsdance,woodhammer,grassyglide,highhorsepower||85,85,85,85,85,85|F|||79|,,,,,Grass
    Blissey||Leftovers|NaturalCure|softboiled,thunderwave,healbell,seismictoss||85,,85,85,85,85|F|,0,,,,||85|,,,,,Ghost`,
    ],
  },
  /** The player's lead Morpeko turns Hangry; the foe's lead is a Zoroark. */
  morpeko: {
    format: SINGLE,
    seeds: ['55,2,3,4', '54,2,3,4'],
    teams: [
      `
    Morpeko||HeavyDutyBoots|HungerSwitch|aurawheel,partingshot,rapidspin,protect||85,85,85,85,85,85|F|||88|,,,,,Electric
    Charizard||HeavyDutyBoots|Blaze|flamethrower,hurricane,willowisp,focusblast||85,,85,85,85,85|M|,0,,,,||85|,,,,,Fire
    Rillaboom||LifeOrb|GrassySurge|swordsdance,highhorsepower,woodhammer,grassyglide||85,85,85,85,85,85|F|||79|,,,,,Grass
    Coalossal||HeavyDutyBoots|FlameBody|overheat,spikes,stoneedge,stealthrock||85,85,85,85,85,85|F|||89|,,,,,Grass
    Illumise||HeavyDutyBoots|Prankster|encore,thunderwave,roost,bugbuzz||85,,85,85,85,85|F|,0,,,,||91|,,,,,Water
    Crawdaunt||ChoiceBand|Adaptability|aquajet,closecombat,crabhammer,knockoff||85,85,85,85,85,85|M|||84|,,,,,Fighting`,
      `
    Zoroark||LifeOrb|Illusion|darkpulse,encore,nastyplot,sludgebomb||85,,85,85,85,85|M|,0,,,,||83|,,,,,Poison
    Exeggutor||SitrusBerry|Harvest|gigadrain,calmmind,substitute,psyshock||77,,85,85,85,85|M|,0,,,,||89|,,,,,Steel
    Iron Thorns||BoosterEnergy|QuarkDrive|dragondance,earthquake,stoneedge,wildcharge||85,85,85,85,85,85|N|||80|,,,,,Rock
    Flygon||LumBerry|Levitate|outrage,earthquake,dragondance,stoneedge||85,85,85,85,85,85|M|||82|,,,,,Ground
    Iron Treads||Leftovers|QuarkDrive|stealthrock,earthquake,ironhead,rapidspin||85,85,85,85,85,85|N|||77|,,,,,Dragon
    Munkidori||ChoiceSpecs|ToxicChain|focusblast,psyshock,sludgewave,uturn||85,85,85,85,85,85|M|||79|,,,,,Poison`,
    ],
  },
  /** The player's lead Terapagos turns Stellar; the foe's lead is a Morpeko. */
  terapagos: {
    format: SINGLE,
    seeds: ['363,2,3,4', '55,2,3,4'],
    teams: [
      `
    Terapagos||ChestoBerry|TeraShift|terastarstorm,rest,calmmind,earthpower||85,,85,85,85,85|M|,0,,,,||77|,,,,,Stellar
    Iron Crown||Leftovers|QuarkDrive|calmmind,tachyoncutter,focusblast,psyshock||85,,85,85,85,85|N|,0,,,,||78|,,,,,Steel
    Tentacruel||Leftovers|LiquidOoze|rapidspin,toxic,surf,sludgebomb||85,85,85,85,85,85|M|||84|,,,,,Grass
    Dachsbun||Leftovers|WellBakedBody|playrough,wish,protect,bodypress||85,85,85,85,85,85|F|||92|,,,,,Steel
    Raikou||Leftovers|Pressure|calmmind,scald,thunderbolt,substitute||85,,85,85,85,85|N|,0,,,,||82|,,,,,Grass
    Gogoat||Leftovers|SapSipper|hornleech,earthquake,bulkup,milkdrink||85,85,85,85,85,85|F|||88|,,,,,Water`,
      `
    Morpeko||HeavyDutyBoots|HungerSwitch|aurawheel,partingshot,rapidspin,protect||85,85,85,85,85,85|F|||88|,,,,,Electric
    Charizard||HeavyDutyBoots|Blaze|flamethrower,hurricane,willowisp,focusblast||85,,85,85,85,85|M|,0,,,,||85|,,,,,Fire
    Rillaboom||LifeOrb|GrassySurge|swordsdance,highhorsepower,woodhammer,grassyglide||85,85,85,85,85,85|F|||79|,,,,,Grass
    Coalossal||HeavyDutyBoots|FlameBody|overheat,spikes,stoneedge,stealthrock||85,85,85,85,85,85|F|||89|,,,,,Grass
    Illumise||HeavyDutyBoots|Prankster|encore,thunderwave,roost,bugbuzz||85,,85,85,85,85|F|,0,,,,||91|,,,,,Water
    Crawdaunt||ChoiceBand|Adaptability|aquajet,closecombat,crabhammer,knockoff||85,85,85,85,85,85|M|||84|,,,,,Fighting`,
    ],
  },
  /** The same two in a double. */
  terapagosDouble: {
    format: DOUBLE,
    seeds: ['363,2,3,4', '20,2,3,4'],
    teams: [
      `
    Quaquaval||LifeOrb|Moxie|tripleaxel,aquastep,protect,closecombat||85,85,85,85,85,85|M|||82|,,,,,Water
    Terapagos||PowerHerb|TeraShift|darkpulse,meteorbeam,terastarstorm,protect||85,,85,85,85,85|M|,0,,,,||73|,,,,,Stellar
    Camerupt||SitrusBerry|SolidRock|earthpower,willowisp,heatwave,protect||85,,85,85,85,85|M|,0,,,,||88|,,,,,Water
    Mewtwo||Leftovers|Unnerve|aurasphere,psystrike,nastyplot,recover||85,,85,85,85,85|N|,0,,,,||74|,,,,,Fighting
    Donphan||AssaultVest|Sturdy|highhorsepower,rapidspin,iceshard,stoneedge||85,85,85,85,85,85|F|||87|,,,,,Dragon
    Milotic||SitrusBerry|Competitive|dragontail,icywind,recover,scald||85,85,85,85,85,85|M|||81|,,,,,Grass`,
      `
    Basculin||ChoiceBand|Adaptability|flipturn,psychicfangs,wavecrash,aquajet||85,85,85,85,85,85|F|||87|,,,,,Water
    Morpeko||SitrusBerry|HungerSwitch|electroweb,knockoff,protect,aurawheel||85,85,85,85,85,85|F|||88|,,,,,Electric
    Shiftry||LifeOrb|WindRider|protect,leafblade,tailwind,knockoff||85,85,85,85,85,85|M|||82|,,,,,Ghost
    Necrozma|NecrozmaDawnWings|LifeOrb|PrismArmor|moongeistbeam,trickroom,photongeyser,terablast||85,,85,85,85,|N|,0,,,,0||74|,,,,,Fighting
    Miraidon||ChoiceSpecs|HadronEngine|voltswitch,overheat,dracometeor,electrodrift||85,,85,85,85,85|N|,0,,,,||65|,,,,,Electric
    Phione||Leftovers|Hydration|scald,icebeam,takeheart,protect||85,,85,85,85,85|N|,0,,,,||90|,,,,,Grass`,
    ],
  },
  /** The player's Zoroark in a double. */
  ownZoroarkDouble: {
    format: DOUBLE,
    seeds: ['4081,42305,2612,37209', '33525,15389,2612,15261'],
    teams: [
      `
    Pelipper||SitrusBerry|Drizzle|protect,tailwind,hurricane,weatherball||85,,85,85,85,85|F|,0,,,,||83|,,,,,Steel
    Mienshao||ChoiceBand|InnerFocus|tripleaxel,uturn,closecombat,knockoff||85,85,85,85,85,85|F|||84|,,,,,Steel
    Banette||LifeOrb|Frisk|poltergeist,gunkshot,shadowsneak,protect||85,85,85,85,85,85|F|||94|,,,,,Poison
    Zoroark||LifeOrb|Illusion|sludgebomb,protect,nastyplot,darkpulse||85,,85,85,85,85|M|,0,,,,||84|,,,,,Poison
    Rampardos||ChoiceScarf|SheerForce|firepunch,headsmash,zenheadbutt,rockslide||85,85,85,85,85,85|M|||87|,,,,,Rock
    Breloom||FocusSash|Technician|bulletseed,spore,machpunch,closecombat||85,85,85,85,85,85|F|||83|,,,,,Fighting`,
      `
    Bronzong||Leftovers|Levitate|bodypress,trickroom,irondefense,psychicnoise||85,,85,85,85,|N|,0,,,,0||87|,,,,,Fighting
    Dusknoir||LifeOrb|Frisk|poltergeist,trickroom,leechlife,protect||85,85,85,85,85,|M|,,,,,0||89|,,,,,Dark
    Terrakion||LifeOrb|Justified|stoneedge,protect,rockslide,closecombat||85,85,85,85,85,85|N|||78|,,,,,Rock
    Cloyster||WhiteHerb|SkillLink|hydropump,shellsmash,iciclespear,protect||85,85,85,85,85,85|M|||87|,,,,,Ice
    Oricorio|OricorioSensu|SitrusBerry|Dancer|tailwind,hurricane,protect,revelationdance||85,,85,85,85,85|M|,0,,,,||87|,,,,,Ground
    Yanmega||FocusSash|TintedLens|bugbuzz,airslash,tailwind,protect||85,,85,85,85,85|F|,0,,,,|S|84|,,,,,Steel`,
    ],
  },
  /** The player's lead Pawmot has Revival Blessing. */
  revival: {
    format: DOUBLE,
    seeds: ['819,2,3,4', '1,2,3,4'],
    teams: [
      `
    Pawmot||LifeOrb|VoltAbsorb|closecombat,revivalblessing,doubleshock,protect||85,85,85,85,85,85|M|||80|,,,,,Electric
    Zangoose||ToxicOrb|ToxicBoost|closecombat,protect,knockoff,facade||85,85,85,85,85,85|M|||87|,,,,,Normal
    Rillaboom||AssaultVest|GrassySurge|woodhammer,uturn,grassyglide,fakeout||85,85,85,85,85,85|F|||81|,,,,,Steel
    Venomoth||LifeOrb|TintedLens|protect,sludgebomb,quiverdance,bugbuzz||85,,85,85,85,85|F|,0,,,,||90|,,,,,Bug
    Magnezone||SitrusBerry|Sturdy|electroweb,protect,flashcannon,thunderbolt||85,,85,85,85,85|N|,0,,,,||84|,,,,,Flying
    Honchkrow||LifeOrb|Moxie|protect,tailwind,bravebird,suckerpunch||85,85,85,85,85,85|F|||85|,,,,,Dark`,
      `
    Ho-Oh||SitrusBerry|Regenerator|bravebird,tailwind,recover,sacredfire||85,85,85,85,85,85|N|||70|,,,,,Ground
    Orthworm||Leftovers|EarthEater|protect,irondefense,bodypress,heavyslam||85,85,85,85,85,85|F|||89|,,,,,Fighting
    Camerupt||SitrusBerry|SolidRock|willowisp,earthpower,heatwave,protect||85,,85,85,85,85|F|,0,,,,||88|,,,,,Water
    Passimian||ChoiceBand|Defiant|closecombat,uturn,gunkshot,rockslide||85,85,85,85,85,85|F|||82|,,,,,Poison
    Hitmontop||SitrusBerry|Intimidate|tripleaxel,fakeout,closecombat,coaching||85,85,85,85,85,85|M|||88|,,,,,Steel
    Baxcalibur||ChoiceBand|ThermalExchange|iceshard,highhorsepower,iciclecrash,glaiverush||85,85,85,85,85,85|M|||78|,,,,,Ground`,
    ],
  },
  /** A Gigantamax on both sides, and the player’s Chansey, of more than 1,000 HP once Dynamaxed. */
  plain8: {
    format: DYNAMAX,
    seeds: ['52348,25054,2612,6612', '27758,52060,2612,102'],
    teams: [
      `
    Sudowoodo||ChoiceBand|RockHead|headsmash,suckerpunch,woodhammer,earthquake||85,85,85,85,85,85|F|||90|
    Appletun||Leftovers|ThickFat|leechseed,appleacid,dracometeor,recover||85,,85,85,85,85|M|,0,,,,||93|,,,G,,
    Mamoswine||LifeOrb|ThickFat|iciclecrash,earthquake,stealthrock,iceshard||85,85,85,85,85,85|F|||79|
    Grapploct||Leftovers|Technician|brutalswing,icepunch,bulkup,drainpunch||85,85,85,85,85,85|F|||89|
    Uxie||Leftovers|Levitate|knockoff,psychic,yawn,healbell||85,85,85,85,85,85|N|||81|
    Chansey||Eviolite|NaturalCure|thunderwave,seismictoss,softboiled,toxic||85,,85,85,85,85|F|,0,,,,||85|`,
      `
    Arctovish||ChoiceScarf|WaterAbsorb|fishiousrend,freezedry,iciclecrash,stoneedge||85,85,85,85,85,85|N|||89|
    Lilligant||LifeOrb|OwnTempo|sleeppowder,quiverdance,pollenpuff,petaldance||85,,85,85,85,85|F|,0,,,,||83|
    Grimmsnarl||Leftovers|Prankster|darkestlariat,playrough,bulkup,suckerpunch||85,85,85,85,85,85|M|||83|,,,G,,
    Lapras||HeavyDutyBoots|WaterAbsorb|sparklingaria,toxic,healbell,freezedry||85,,85,85,85,85|F|,0,,,,||84|,,,G,,
    Mandibuzz||HeavyDutyBoots|Overcoat|roost,foulplay,taunt,toxic||85,85,85,85,85,85|F|||82|
    Kartana||ChoiceBand|BeastBoost|smartstrike,sacredsword,knockoff,leafblade||85,85,85,,85,85|N|,,,0,,||73|`,
    ],
  },
  /** The player’s Silvally, whose Multi-Attack takes the type of its Memory. */
  types8: {
    format: DYNAMAX,
    seeds: ['33493,11581,2612,381', '44963,61695,2612,939'],
    teams: [
      `
    Toxicroak||LifeOrb|DrySkin|knockoff,drainpunch,swordsdance,gunkshot||85,85,85,85,85,85|M|||83|
    Farfetch’d||Leek|Defiant|bravebird,swordsdance,closecombat,knockoff||85,85,85,85,85,85|M|||91|
    Poliwrath||Leftovers|SwiftSwim|bulkup,liquidation,drainpunch,darkestlariat||85,85,85,85,85,85|F|||86|
    Galvantula||HeavyDutyBoots|CompoundEyes|stickyweb,voltswitch,thunder,bugbuzz||85,,85,85,85,85|F|,0,,,,||80|
    Silvally|SilvallyWater|WaterMemory|RKSSystem|multiattack,defog,toxic,uturn||85,85,85,85,85,85|N|||82|
    Exeggutor||SitrusBerry|Harvest|psychic,substitute,protect,leechseed||73,,85,85,85,85|M|,0,,,,||87|`,
      `
    Bewear||Leftovers|Fluffy|bulkup,doubleedge,darkestlariat,drainpunch||85,85,85,85,85,85|F|||83|
    Thievul||LifeOrb|Stakeout|psychic,burningjealousy,nastyplot,darkpulse||85,,85,85,85,85|F|,0,,,,||91|
    Alcremie||Leftovers|AromaVeil|calmmind,mysticalfire,dazzlinggleam,recover||85,,85,85,85,85|F|,0,,,,||86|,,,G,,
    Flapple||LumBerry|Hustle|gravapple,suckerpunch,outrage,dragondance||85,85,85,85,85,85|M|||85|
    Lapras||HeavyDutyBoots|WaterAbsorb|freezedry,toxic,sparklingaria,healbell||85,,85,85,85,85|F|,0,,,,||84|,,,G,,
    Entei||ChoiceBand|InnerFocus|extremespeed,flareblitz,stoneedge,sacredfire||81,85,85,85,85,85|N|||77|`,
    ],
  },
  /** The player’s own Zoroark in Gen 8. */
  ownZoroark8: {
    format: DYNAMAX,
    seeds: ['25574,37924,2612,350', '27758,52060,2612,102'],
    teams: [
      `
    Skarmory||Leftovers|Sturdy|bravebird,bodypress,roost,irondefense||85,85,85,85,85,85|F|||80|
    Braviary||HeavyDutyBoots|Defiant|closecombat,bulkup,bravebird,roost||85,85,85,85,85,85|M|||80|
    Zoroark||ChoiceSpecs|Illusion|darkpulse,trick,flamethrower,sludgebomb||85,,85,85,85,85|F|,0,,,,||82|
    Mew||Leftovers|Synchronize|knockoff,willowisp,roost,psychic||85,85,85,85,85,85|N|||79|
    Slurpuff||SitrusBerry|Unburden|playrough,drainpunch,facade,bellydrum||77,85,85,85,85,85|F|||81|
    Dunsparce||Leftovers|SereneGrace|bodyslam,coil,earthquake,roost||85,85,85,85,85,85|F|||92|`,
      `
    Arctovish||ChoiceScarf|WaterAbsorb|fishiousrend,freezedry,iciclecrash,stoneedge||85,85,85,85,85,85|N|||89|
    Lilligant||LifeOrb|OwnTempo|sleeppowder,quiverdance,pollenpuff,petaldance||85,,85,85,85,85|F|,0,,,,||83|
    Grimmsnarl||Leftovers|Prankster|darkestlariat,playrough,bulkup,suckerpunch||85,85,85,85,85,85|M|||83|,,,G,,
    Lapras||HeavyDutyBoots|WaterAbsorb|sparklingaria,toxic,healbell,freezedry||85,,85,85,85,85|F|,0,,,,||84|,,,G,,
    Mandibuzz||HeavyDutyBoots|Overcoat|roost,foulplay,taunt,toxic||85,85,85,85,85,85|F|||82|
    Kartana||ChoiceBand|BeastBoost|smartstrike,sacredsword,knockoff,leafblade||85,85,85,,85,85|N|,,,0,,||73|`,
    ],
  },
  /** Nothing out of the ordinary, in Gen 5. */
  plain5: {
    format: BLACK2,
    seeds: ['4,2,3,4', '1,2,3,4'],
    teams: [
      `
    Hippowdon||RockyHelmet|SandStream|whirlwind,slackoff,toxic,earthquake||85,85,85,85,85,85||||80|
    Aggron||ChoiceBand|RockHead|aquatail,earthquake,headsmash,heavyslam||85,85,85,85,85,85||||87|
    Arbok||BlackSludge|ShedSkin|gunkshot,coil,earthquake,rest||85,85,85,85,85,85||||90|
    Lopunny||ChoiceBand|Limber|return,healingwish,icepunch,jumpkick||81,85,85,85,85,85||||88|
    Durant||LifeOrb|Hustle|xscissor,ironhead,superpower,honeclaws||85,85,85,85,85,85||||78|
    Espeon||LifeOrb|MagicBounce|signalbeam,hiddenpowerfighting,calmmind,psyshock||85,,85,85,85,85||,3,30,30,30,30||80|`,
      `
    Swanna||Leftovers|Hydration|toxic,scald,roost,bravebird||85,85,85,85,85,85||||83|
    Golduck||Leftovers|CloudNine|icebeam,substitute,calmmind,scald||85,,85,85,85,85||,0,,,,||87|
    Maractus||Leftovers|WaterAbsorb|hiddenpowerfire,protect,gigadrain,leechseed||85,,85,85,85,85||,2,,30,,30||98|
    Primeape||ChoiceScarf|VitalSpirit|earthquake,closecombat,uturn,stoneedge||85,85,85,85,85,85||||85|
    Clefable||LifeOrb|MagicGuard|softboiled,aromatherapy,thunderwave,doubleedge||85,85,85,85,85,85||||85|
    Sceptile||Leftovers|Overgrow|leechseed,substitute,hiddenpowerfire,gigadrain||85,,85,85,85,85||,2,,30,,30||82|`,
    ],
  },
  /** The foe’s Zoroark in Gen 5, which poses as the last of its team. */
  foeZoroark5: {
    format: BLACK2,
    seeds: ['2,2,3,4', '308,2,3,4'],
    teams: [
      `
    Seaking||ExpertBelt|LightningRod|icebeam,drillrun,megahorn,waterfall||85,85,85,85,85,85||||93|
    Beheeyem||LifeOrb|Analytic|recover,signalbeam,psychic,hiddenpowerfighting||85,,85,85,85,85||,3,30,30,30,30||89|
    Raticate||ToxicOrb|Guts|uturn,facade,flamewheel,crunch||85,85,85,85,85,85||||88|
    Thundurus|ThundurusTherian|LifeOrb|VoltAbsorb|nastyplot,hiddenpowerice,focusblast,thunderbolt||85,,85,85,85,85|M|,2,30,,,||74|
    Yanmega||ChoiceSpecs|TintedLens|gigadrain,bugbuzz,airslash,uturn||85,85,85,85,85,85||||79|
    Glalie||Leftovers|InnerFocus|spikes,taunt,icebeam,earthquake||85,85,85,85,85,85||||90|`,
      `
    Darmanitan||LifeOrb|SheerForce|flareblitz,earthquake,uturn,superpower||85,85,85,85,85,85||||79|
    Bellossom||Leftovers|Chlorophyll|synthesis,sleeppowder,leafstorm,leechseed||85,,85,85,85,85||,0,,,,||95|
    Froslass||Leftovers|CursedBody|icebeam,thunderwave,spikes,shadowball||85,,85,85,85,85|F|,0,,,,||79|
    Zoroark||ChoiceSpecs|Illusion|flamethrower,uturn,focusblast,darkpulse||85,85,85,85,85,85||||81|
    Venusaur||BlackSludge|Overgrow|leafstorm,sleeppowder,synthesis,sludgebomb||85,,85,85,85,85||,0,,,,||83|
    Wailord||Leftovers|WaterVeil|protect,toxic,scald,icebeam||85,,85,85,85,85||,0,,,,||90|`,
    ],
  },
} satisfies Record<string, Pair>

/** The name of a pair of teams. */
export type RandomPair = keyof typeof PAIRS

function unpacked(lines: string): PokemonSet[] {
  const packed = lines.trim().split(/\n */)
  return Teams.unpack(packed.join(']')) ?? []
}

/** The format of a pair and its teams, the player's as p1. */
export function randomBattle(name: RandomPair): {
  format: string
  teams: Record<'p1' | 'p2', PokemonSet[]>
} {
  const { format, teams } = PAIRS[name]
  return { format, teams: { p1: unpacked(teams[0]), p2: unpacked(teams[1]) } }
}
