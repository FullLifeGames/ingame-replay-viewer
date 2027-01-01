// The numbers of Black 2 (USA) that the Gen 5 spike (#72) reads from a pinned pokebw2 checkout.
// scripts/gen5-bw2.ts generates them into build/gen5/bw2.json at run time (D4); nothing of pokebw2
// is committed, and the pure modules here take the numbers as input and hold none of the game's.
import type { ActionNumbers } from './bw2-action-numbers.ts'
import type { EffectNumbers, FlowNumbers } from './bw2-flow-numbers.ts'
import type { GaugeNumbers } from './bw2-gauge-numbers.ts'
import type { SceneryNumbers } from './bw2-scenery-numbers.ts'
import type { SkipNumbers } from './bw2-skip-numbers.ts'
import type { StageNumbers } from './bw2-stage-numbers.ts'

/** One symbol of the ds-decomp config: a function, data, bss or a label, at its retail address. */
export interface Bw2Symbol {
  name: string
  kind: 'function' | 'data' | 'bss' | 'label'
  address: number
  /** A function's size in bytes; data and bss lines carry none. */
  size?: number
  /** A function's or a label's instruction set, from its line; data and bss lines carry none. */
  mode?: 'thumb' | 'arm'
  /** The module whose symbols list names it: `arm9` or an overlay such as `ov167`. */
  module: string
}

/** One bitfield or whole field of a struct, at its byte offset. */
export interface FieldLayout {
  offset: number
  /** The field's bytes; for a bitfield the bytes of its container. */
  size: number
  /** For a bitfield: its lowest bit inside the container, and its width in bits. */
  bit?: number
  bits?: number
}

/** A struct as the ARM9's compiler lays it out; nested fields carry dotted paths (`sendCmd.size`). */
export interface StructLayout {
  size: number
  align: number
  fields: Record<string, FieldLayout>
  /** For a struct laid out only up to this member: then `size` ends with that member. */
  upTo?: string
}

/** Bits of one argument inside one put: `(args[arg] & mask) << shift`. */
export interface ArgField {
  arg: number
  mask: number
  shift: number
}

/** One write of the queue: `bytes` bytes, high byte first, of the fields ORed together. */
export interface ArgPut {
  bytes: number
  fields: ArgField[]
}

/** An argument format (`SC_ARGS_*`): its code, its argument count and the puts that write it. */
export interface ArgFormat {
  code: number
  argCount: number
  puts: ArgPut[]
}

/** How the queue writes a message command (BtlServerCmdQueue_PutMsg). */
export interface MessageRules {
  /** The formats whose commands the client reads as messages (BtlServerCmdQueue_Read). */
  formats: string[]
  /** The one command that carries a sound effect before its arguments. */
  soundCommand: string
  /** The word that ends a message command's arguments (SC_MSG_ARG_END). */
  argEnd: number
}

/** What the packer needs: the commands, the formats and the message rules. */
export interface ServerCmdTable {
  serverCommands: Record<string, number>
  argFormats: Record<string, ArgFormat>
  /** Each command's format name, from the table `sCmdFormats`. */
  commandFormats: Record<string, string>
  messages: MessageRules
}

/** A number of the player's side and one of the opponent's. */
export interface Sides {
  player: number
  opponent: number
}

/** A battle style's clients and the client at each battle position, as its setup assigns them.
 * A client's n-th position is the n-th position that names it (GetClientBattlePos). */
export interface BattleSetup {
  clientCount: number
  /** The client ID at each position, by position. */
  posClientIds: number[]
  /** The player's client and the opponent's: the setup creates the opponent's as the AI. */
  clients: Sides
}

/** The single battle's setup (BtlMain_SetupAloneSingle): one position a client. A type of its
 * own, so the typed-literal check finds a single's literal at the single's place alone. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- a type of its own, see above
export interface SingleBattle extends BattleSetup {}

/** The rule from a client and a party slot to a mon ID (btl_main.c): the Pokémon in party slot n
 * at the battle's start has the mon ID `firstByClient[client] + n`, and `GetClientIDFromMonID`
 * gives the client back for each of its `perClient` IDs. */
export interface MonIds {
  /** Each client's first mon ID (sClientFirstMonIds), by client. */
  firstByClient: number[]
  /** The count of mon IDs a client holds, at least a party. */
  perClient: number
}

/** The battle's structs that lead from the server to the Pokémon, some laid out only up to the
 * last member we read (`upTo`), and the server's step while it waits for the actions. */
export interface BattleNumbers {
  /** BtlServer, up to its poke container. */
  server: StructLayout
  /** BtlMainModule, up to its clients. */
  mainModule: StructLayout
  /** BtlPokeCon, whole: the main module holds two in a row, the clients' first. */
  pokeCon: StructLayout
  /** BattleParty, whole. */
  party: StructLayout
  /** BattleMonCore up to the mon ID; it is BattleMon's first member, so its offsets are hers. */
  monCore: StructLayout
  /** BattleMon up to its form: what a foe's join writes (#269, foe-join.ts), the pointer to its
   * party Pokémon (`core.src`), the move slots at `moves` (#241), each a BattleMoveWork, and
   * `moveCount`, the moves its menu shows. A slot holds its true move (`truth`), the one in use
   * (`surface`) and `linked`, set while the two are one, so that PP changes go to both. */
  mon: StructLayout
  /** BattleMoveWork, one move slot, whole: its size is the slots' stride. */
  moveWork: StructLayout
  /** BTL_SERVER_ACTION_SEQ_WAIT_SELECT. */
  waitSelectSeq: number
  /** The single battle's setup. */
  single: SingleBattle
  /** The double battle's setup (BtlMain_SetupAloneDouble): two positions a client, the left
   * first. */
  double: BattleSetup
  /** BTL_POS_NONE, the position of no Pokémon: a spread move's animation names it as its
   * target. */
  posNone: number
  /** The battle's constants by name (include/constants/battle.h): the weathers (`BTL_WEATHER_`),
   * a battle Pokémon's conditions (`CONDITION_`) and its stats and stat stages (`BATTLEMON_`). */
  constants: Record<string, number>
  /** The mon IDs of each client. */
  monIds: MonIds
}

/** A trigger of the map's events: the player steps on row `z` from column `x` on, across `width`
 * columns. */
export interface TriggerPlace {
  x: number
  z: number
  width: number
}

/** The tile an NPC of the map's events stands on. */
export interface ActorPlace {
  x: number
  z: number
}

/** The places on the route of src/gen5/route.ts, each from the event whose script shows its key's
 * line first (scripts/gen5-bw2-field.ts). `z` is the row that the player's position reads. */
export interface RoutePlaces {
  /** Hugh comes back to the player once he has his starter. */
  hughTrigger: TriggerPlace
  /** The first battle with Hugh starts. */
  battleTrigger: TriggerPlace
  /** Hugh sends the player up to the outlook. */
  outlookTrigger: TriggerPlace
  /** Bianca, who hands out the starters at the outlook. */
  bianca: ActorPlace
}

/** The addresses from `start` up to and without `end`. */
export interface Span {
  start: number
  end: number
}

/** A function the direct entry's routine calls through a register. */
export interface EntryFunction {
  /** The address to call: the symbol's, with bit 0 set for a Thumb function. */
  call: number
  thumb: boolean
}

/** One battle background of the set (src/gen5/background.ts, #144 and #161), as
 * scripts/gen5-bw2-backgrounds.ts reads it. */
export interface BackgroundNumbers {
  /** The row of the background table: the zone's `battle_bg`, or the row that the game's own setup
   * of a special battle writes. */
  bgType: number
  /** The terrain, which picks the row's backdrop and ground: the one `TILE_CLASS_BATTLE_TERRAINS`
   * gives a tile class, or the one that the game's own setup of a special battle writes. A film
   * set's lies past the end of the row's lists, and its row can lie past the table (#161). */
  terrain: number
  /** The constant of the background's zone: a lit background takes the light of its area. */
  zoneId: number
  /** The season (`SEASON_*`), which a seasonal row shows; spring where the set names none. */
  season: number
  /** Whether the battle shows its backdrop's other variant (`alternateFieldVariant`). */
  alternateFieldVariant: boolean
}

/** What the direct battle start (#97) needs, all by pokebw2's own names (scripts/gen5-bw2-entry.ts). */
export interface EntryNumbers {
  /** The functions the routine calls, in the order of ENTRY_FUNCTIONS. */
  functions: Record<string, EntryFunction>
  /** The data the page compares and hands over: the proc manager, the boot proc's tables and
   * param, the battle proc's table. */
  data: Record<string, Bw2Symbol>
  /** The heap, the overlays, the music's channels, the fast text speed, the string terminator,
   * the single and the double battle style, and the trainer track. */
  constants: Record<string, number>
  /** Every trainer class by name (generated/trainer_classes.txt): the far trainer takes one by
   * the avatar (src/gen5/trainer-class.ts). */
  trainerClasses: Record<string, number>
  /** The picture each class draws (scripts/gen5-bw2-trainer-pictures.ts), by class name. */
  trainerPictures: Record<string, string>
  /** Each background of BACKGROUNDS by name, with every number the park needs for it, so the park
   * reads one record. */
  backgrounds: Record<string, BackgroundNumbers>
  /** The structs the page and the routine write through, by struct name. */
  layouts: Record<string, StructLayout>
  /** The size of the string buffer each named function creates (GFL_StrBufCreate's first
   * argument), in characters with the terminator: the room the page may write a name into. */
  bufferSizes: Record<string, number>
  /** Each side's element of the setup's per-client arrays (party, playerInfo, trainers), as the
   * trainer battle's setup fills them. */
  setupIndices: Sides
  /** The battle overlay's span in RAM, where the routine lives until the battle loads there. */
  battleOverlay: Span
  /** The spans of the overlays GameInit loads at boot, by overlay name; the battle overlay's
   * span meets none of them. */
  bootOverlays: Record<string, Span>
}

/** The selector in the function that picks a block's place: the PID's row of the block table is
 * `(pid & mask) >>> shift`. */
export interface BlockSelector {
  mask: number
  shift: number
}

/** One step of the cipher's key: `key = key * multiplier + increment` in 32 bits, and the
 * halfword that XORs the data is `key >>> shift`. */
export interface CipherStep {
  multiplier: number
  increment: number
  shift: number
}

/** A Pokémon's data as the game stores it (#97), all by pokebw2's own names
 * (scripts/gen5-bw2-pkm.ts). */
export interface PkmNumbers {
  /** PartyPkm, PokeParty, PkmBufferChunk and the four blocks PkmBlockA to PkmBlockD. */
  layouts: Record<string, StructLayout>
  /** Each block's column in the block table, by block struct name. */
  blockColumns: Record<string, number>
  /** The block table: one row per selector value, each block's byte offset in the content
   * buffer by its column. */
  blockOffsets: number[][]
  selector: BlockSelector
  cipher: CipherStep
  /** A PID is shiny when the XOR of the halves of OT id and PID lies below this bound. */
  shinyBelow: number
  /** The party's size, the genders, the language and the version a Pokémon carries. */
  constants: Record<string, number>
  species: Record<string, number>
  moves: Record<string, number>
  items: Record<string, number>
  abilities: Record<string, number>
  natures: Record<string, number>
  /** The types by name (`TYPE_*`), for the battle's Pokémon (#269). */
  types: Record<string, number>
}

/** The characters the battle's fonts draw (scripts/gen5-bw2-font.ts): the game draws "?" for any
 * other. */
export interface FontNumbers {
  /** Every character both battle fonts draw, in the order of their codes. */
  chars: string
}

/** The labels of the battle's standard and set text banks (scripts/gen5-bw2-text.ts), each with
 * its line's index in the bank, which is the message ID the server sends (#107), and the client's
 * rule for a move's line in the move bank (#142). */
export interface TextNumbers {
  standard: Record<string, number>
  set: Record<string, number>
  /** BtlString_FormatMoveMsg loads line `move * stride + variant` of the move bank, with
   * GetMonVariant's variant for the player's Pokémon (`own`) or the foe's in a trainer battle. */
  moveMessage: { stride: number; own: number; foe: number }
}

/** The battle view's text box (#118, scripts/gen5-bw2-textbox.ts): the chain from btl_string.c's
 * static work to the string buffer the message window streams from, the buffer's layout, the
 * values that guard and end a text, the window's size, font 0's advances and the carrier line. */
export interface TextBoxNumbers {
  /** btl_string.c's static `sWork`, the chain's root. */
  stringWork: Bw2Symbol
  /** The chain's pointers by member: `BtlStringWork.mainModule`, `BtlMainModule.viewCore` and
   * `BtlvCore.strbuf`, each at its offset in its struct. */
  mainModule: number
  viewCore: number
  strbuf: number
  /** StrBuf, whole: `size`, `length`, `magic` and `chars`. */
  strBuf: StructLayout
  /** A StrBuf's magic while it is valid, the string terminator and the line break. */
  constants: { STRBUF_MAGIC: number; CHAR_EOM: number; CHAR_NEWLINE: number }
  /** The size BtlvCore_Create gives `core->strbuf`, in characters with the terminator. */
  room: number
  /** The message window's width in pixels, and the lines it shows a page. */
  windowWidth: number
  pageLines: number
  /** Font 0's advance in pixels for each character both battle fonts draw. */
  advances: Record<string, number>
  /** The label of the carrier line in the standard bank (src/gen5/text-box.ts). */
  carrier: string
}

/** Each forme of @pkmn's Gen 5 data, by @pkmn's name (`Landorus-Therian`), to its form in Black 2
 * (scripts/gen5-bw2-forms.ts, #140). A base species has no entry: its form is 0. */
export type FormNumbers = Readonly<Record<string, number>>

/** Each species' growth rate and each rate's experience by level (scripts/gen5-bw2-growth.ts,
 * #199). `rates` gives the `GROWTH_*` name of a base species by its ID (`garchomp`); a forme takes
 * its base species' rate. `exp` lists, under each rate's name, the experience that a Pokémon of
 * the rate holds at each level, from index 0. */
export interface GrowthNumbers {
  rates: Readonly<Record<string, string>>
  exp: Readonly<Record<string, readonly number[]>>
}

/** The version of build/gen5/bw2.json's shape: scripts/gen5-bw2.ts writes it, and numbersOf
 * (src/gen5/build-files.ts) refuses a file of another version or of none. Raise it whenever a key
 * joins, leaves or changes. 2 since the text box joined (#118), 3 since the gauge did (#137), 4
 * since the forms did (#140), 5 since a move's switch, the no-effect abilities and the move line's
 * rule did (#142), 6 since the trainer classes did (#143), 7 since the backgrounds did (#144), 8
 * since a background holds its season and variant (#161), 9 since the effects hold the values of
 * Rest's sleep and of confusion and Thief's look (#162), 10 since the player's action joined
 * (#175), 11 since the action holds the client's cmdLimitTime (#175), 12 since the stage did
 * (#182), 13 since the options' battle style did (#178), 14 since the values of Perish Song's and
 * Mean Look's conditions did (#162), 15 since those of Leech Seed's, Wrap's, Encore's and Taunt's
 * conditions and the effects of Leech Seed's and Wrap's damage did (#162), 16 since the battle holds
 * the double's setup and BTL_POS_NONE and the gauge both near view positions of a double (#167), 17
 * since the effects hold the moves that trap by HandlerSpiderWeb (#195), 18 since the growth
 * rates and experience tables did (#199), 19 since the effects hold what the turn check of the
 * conditions carries (#202), 20 since they hold the effects and turns of the rooms and Gravity
 * (#202), 21 since the backgrounds hold the mixes on five more grounds (#204), 22 since the effects
 * hold the values of the conditions that the menu bars (#226), 23 since the game's own skip joined
 * (#223), 24 since the trainer pictures did (#232), 25 since the battle's Pokémon holds its move slots and
 * the effects the Choice lock's condition (#241), 26 since the change of the scenery joined (#273), 27
 * since the types did and the battle's Pokémon reaches to its form (#269), 28 since the scenery holds
 * what a picture's pose clears (#273), 29 since it holds what hides the old scenery before a change
 * (#273); the files before the text box carry none. */
export const BW2_NUMBERS_VERSION = 29

/** What a block's writes into a client's adapter read (src/gen5/adapter.ts). */
export interface AdapterNumbers {
  /** The adapter commands (`BTL_ACMD_*`). */
  adapterCommands: Record<string, number>
  /** The adapter's states (`BTL_ADAPTER_STATE_*`). */
  adapterStates: Record<string, number>
  /** The client's command queue (BTL_SERVER_CMD_QUE_SIZE), into which it copies a block. */
  queueSize: number
  /** The adapter's layout. */
  adapter: StructLayout
}

/** The whole of build/gen5/bw2.json. */
export interface Bw2Numbers extends ServerCmdTable, AdapterNumbers {
  /** BW2_NUMBERS_VERSION when the file was made. */
  version: number
  pokebw2: { repository: string; commit: string }
  symbols: Record<string, Bw2Symbol>
  battle: BattleNumbers
  route: RoutePlaces
  /** The trainer the shipped save stands before (#78), Youngster Terrell on Route 20: the tile of
   * his NPC entry, found by his trainer constant (scripts/gen5-bw2-trainer.ts). He looks up along
   * his column `x`. */
  saveTrainer: ActorPlace
  entry: EntryNumbers
  pkm: PkmNumbers
  font: FontNumbers
  text: TextNumbers
  flow: FlowNumbers
  effects: EffectNumbers
  textBox: TextBoxNumbers
  gauge: GaugeNumbers
  stage: StageNumbers
  skip: SkipNumbers
  scenery: SceneryNumbers
  forms: FormNumbers
  growth: GrowthNumbers
  action: ActionNumbers
}
