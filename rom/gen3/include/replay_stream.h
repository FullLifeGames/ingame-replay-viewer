#ifndef GUARD_REPLAY_STREAM_H
#define GUARD_REPLAY_STREAM_H

// The instruction stream, version 22: the Gen 3 game backend writes it into the replay slot's
// stream (replay_slot.h) and the ROM interpreter plays it. src/gen3/stream/format.ts holds the same
// numbers; its spec checks that both files define the same REPLAY_* names with the same values.
// Keep each value a plain number.
//
// All little-endian. The stream header and the team tables sit at even offsets, so the structs
// below can read them. The instructions after the tables are byte-packed: read them byte by byte.
// The interpreter refuses a version it does not know, an unknown op, and an op with a fixed size
// whose size byte differs.
//
// The order rules (#18), which the interpreter's validator and the decoder hold alike:
// 1. INTRO comes at most once, as the first instruction.
// 2. SEND_OUT needs INTRO before it and a position that has had no battler out yet.
//    In a double a side's right SEND_OUT comes before its left one, whose throw brings both
//    battlers out. Until then the right position has no battler out.
// 3. SWITCH_IN needs a position whose battler left by WITHDRAW or FAINT.
// 4. Each position that an op in REPLAY_ORDER_ON_FIELD_OPS names has a battler out;
//    WITHDRAW and FAINT take it off. An ANIM of REPLAY_ORDER_FREE_ANIMS is free: the game plays
//    the weather animations and a terrain's background fade with no battler out, after a double KO.
//    MOVE's target may also name a position whose battler left and that has had none since: the
//    game plays Spikes after the foe's Explosion at the empty place (#146).
//    A FORM_CHANGE of REPLAY_FORM_LOOK_NONE, which draws nothing, may also name a position whose
//    battler fainted and that has had none since: the mon takes its own species back (#271).
// 5. TOGETHER plays the next ops at the same time (#160): two or more, all HIT or all HP, each at a
//    position of its own.
// 6. Every other op is free: PRINT, TURN, WEATHER, END, FLUSH_TEXT_BOX, MOVE_TYPE, PAUSE,
//    PRINT_WAIT, TERRAIN, and STATUS, ITEM, MAX_HP and SET, which name a party slot (Heal Bell
//    reaches the whole party, and a benched mon comes back with another maximum).
//    An op from 0x20 on is free by rule (#146): the masks hold a bit for ops below 32 alone.
// 7. PRINT_WAIT stands right before a PRINT (#146).
// 8. CHOOSE (#191) opens its menu for the battler of a near position (#251), the right one in a
//    double alone: a turn's CHOOSE and a revival's (#231) need that battler out, a switch's CHOOSE
//    needs it out (U-turn, before its WITHDRAW) or gone by WITHDRAW or FAINT.
// 9. A replay holds one END, last. A live stream (#192) grows by parts, and the instructions it
//    holds end with CHOOSE, with PART_END (#265) or with its one END, as each part the page appends
//    does. So every op but those three has an op after it, which PRINT, TOGETHER and rules 7 and 11
//    read.
// 10. MON (#258) comes in a live stream alone, for a party slot that no SEND_OUT, SWITCH_IN or
//    ILLUSION_OFF has named yet. From there on an operand may name its slot, as one that holds a mon.
// 11. DISGUISE (#258) stands right before the SEND_OUT or the SWITCH_IN of its position, a near one,
//    and names another party slot than that entry.
// 12. PART_END (#265) comes in a live stream alone: it ends a part that opens no menu, such as the
//     turn's lines up to a foe's faint while the foe picks.

#define REPLAY_STREAM_VERSION        22
#define REPLAY_STREAM_HEADER_SIZE    0x14
#define REPLAY_STREAM_SIDE_COUNT     2
#define REPLAY_STREAM_PARTY_SIZE     6
#define REPLAY_STREAM_TRAINERS_OFFSET 0x14
#define REPLAY_STREAM_MONS_OFFSET    0x44
#define REPLAY_STREAM_TABLES_END     0x164

// The header's flags byte (#192). A live stream grows while the battle plays: it may end with
// CHOOSE. HP_NUMBERS (#218) says that the near side's HP are the mons' own numbers, so its healthbox
// prints them (Replay_HidesHpNumbers). A bit not named here is refused.
#define REPLAY_STREAM_FLAG_LIVE       0x01
#define REPLAY_STREAM_FLAG_HP_NUMBERS 0x02

// Byte offsets of the stream header's fields. The three bytes from RESERVED on are 0.
#define REPLAY_STREAM_OFFSET_VERSION             0x00
#define REPLAY_STREAM_OFFSET_HEADER_SIZE         0x02
#define REPLAY_STREAM_OFFSET_TRAINER_SIZE        0x04
#define REPLAY_STREAM_OFFSET_MON_SIZE            0x05
#define REPLAY_STREAM_OFFSET_BATTLE_TYPE         0x06
#define REPLAY_STREAM_OFFSET_FLAGS               0x07
#define REPLAY_STREAM_OFFSET_INSTRUCTIONS_OFFSET 0x08
#define REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH 0x0C
#define REPLAY_STREAM_OFFSET_BACKGROUND          0x10
#define REPLAY_STREAM_OFFSET_RESERVED            0x11

// A trainer of the trainer table, near side first. The name is in the game's charset, padded
// with EOS, and holds at least one EOS.
#define REPLAY_TRAINER_SIZE               24
#define REPLAY_TRAINER_NAME_LENGTH        20
#define REPLAY_TRAINER_OFFSET_NAME        0
#define REPLAY_TRAINER_OFFSET_TRAINER_PIC 20
#define REPLAY_TRAINER_OFFSET_TEAM_SIZE   22
#define REPLAY_TRAINER_OFFSET_REVEALED    23

// A mon of a party table, indexed by side and party slot. A slot whose species is 0 is empty,
// whatever its other bytes (Replay_HoldsMon); the backend writes an empty slot as all zero. MON
// (#258) fills one while a live battle plays, with the same record.
#define REPLAY_MON_SIZE                 24
#define REPLAY_MON_NICKNAME_LENGTH      13
#define REPLAY_MON_OFFSET_SPECIES       0
#define REPLAY_MON_OFFSET_MAX_HP        2
#define REPLAY_MON_OFFSET_LEVEL         4
#define REPLAY_MON_OFFSET_GENDER        5
#define REPLAY_MON_OFFSET_SHINY         6
#define REPLAY_MON_OFFSET_RESERVED      7
#define REPLAY_MON_OFFSET_NICKNAME      8
#define REPLAY_MON_OFFSET_GIGANTAMAX    21
#define REPLAY_MON_OFFSET_RESERVED_TAIL 22

// The lowest max HP a mon may not have: the expansion's INSTANT_HP_BAR_DROP
// (battle_controllers.h), which the health bar reads as "empty the bar at once".
#define REPLAY_MON_MAX_HP_LIMIT 0x7FFF

// An instruction: u8 op, u8 size, then size bytes of operands. In the operands, side is a
// battler's position (REPLAY_POSITION_*; a single has the two left ones alone) but in MON and SET, slot an index in
// the party of that position's side, and HP is on the battle log's scale (maxHp of its mon, or the last MAX_HP of its slot).
#define REPLAY_INSTRUCTION_HEADER_SIZE 2

#define REPLAY_OP_END            0x00 // outcome u8 (REPLAY_OUTCOME_*); the last instruction (rule 9)
#define REPLAY_OP_TURN           0x01 // number u16; ends a MOVE_TYPE and a Z-Move's gimmick that no MOVE took
#define REPLAY_OP_PRINT          0x02 // text in the game's charset, ends with EOS; no line breaks
#define REPLAY_OP_INTRO          0x03 // no operands
#define REPLAY_OP_SEND_OUT       0x04 // side u8, slot u8, hp u16, status u8 (REPLAY_STATUS_*)
#define REPLAY_OP_WITHDRAW       0x05 // side u8
#define REPLAY_OP_SWITCH_IN      0x06 // side u8, slot u8, hp u16, status u8 (REPLAY_STATUS_*)
#define REPLAY_OP_MOVE           0x07 // user side u8, target side u8, move u16 (MOVE_*), animTurn u8: the turn the move animation reads (gAnimMoveTurn)
#define REPLAY_OP_HIT            0x08 // side u8, effectiveness u8 (REPLAY_EFFECTIVENESS_*)
#define REPLAY_OP_HP             0x09 // side u8, hp u16
#define REPLAY_OP_FAINT          0x0A // side u8
#define REPLAY_OP_STATUS         0x0B // side u8, slot u8, status u8 (REPLAY_STATUS_*)
#define REPLAY_OP_STAT           0x0C // side u8, stat u8 (REPLAY_STAT_*), stages s8, arrows u8 (REPLAY_ARROWS_*)
#define REPLAY_OP_ANIM           0x0D // side u8, anim u8 (REPLAY_ANIM_*)
#define REPLAY_OP_WEATHER        0x0E // weather u8 (REPLAY_WEATHER_*)
#define REPLAY_OP_VOLATILE       0x0F // side u8, volatile u8 (REPLAY_VOLATILE_*), on u8
#define REPLAY_OP_ABILITY        0x10 // side u8, ability u16 (ABILITY_*), show u8
#define REPLAY_OP_ITEM           0x11 // side u8, slot u8, item u16 (ITEM_*)
#define REPLAY_OP_ITEM_POP_UP    0x12 // side u8, item u16 (ITEM_*), flush u8: the pop-up of a held item that takes effect; flush empties the text box first
#define REPLAY_OP_TRAP_TURN      0x13 // side u8, move u16 (MOVE_*): the trapping move
#define REPLAY_OP_FLUSH_TEXT_BOX 0x14 // no operands: empties the text box, as flushtextbox does
#define REPLAY_OP_FORM_CHANGE    0x15 // side u8, species u16 (SPECIES_*, not SPECIES_NONE), look u8 (REPLAY_FORM_LOOK_*), lasting u8: the mon's form until it leaves the field, or with its party slot when lasting
#define REPLAY_OP_SHOW_MON       0x16 // side u8: shows the mon's sprite again, with no animation
#define REPLAY_OP_TERA           0x17 // side u8, teraType u8 (TYPE_*, TYPE_NORMAL to NUMBER_OF_MON_TYPES - 1): the mon Terastallizes
#define REPLAY_OP_MOVE_TYPE      0x18 // type u8 (TYPE_*, TYPE_NORMAL to NUMBER_OF_MON_TYPES - 1): the type the next MOVE's animation reads
#define REPLAY_OP_MEGA_EVOLVE    0x19 // side u8, species u16 (SPECIES_*, not SPECIES_NONE): the mon Mega Evolves; the form and the mark stay with its party slot
#define REPLAY_OP_Z_POWER        0x1A // side u8: the mon's Z-Power: Z-Move as its gimmick and the activation; the Z-Move's MOVE ends the gimmick, or TURN
#define REPLAY_OP_PAUSE          0x1B // wait u8 (REPLAY_WAIT_*), lead u8 (0 to REPLAY_PAUSE_LEAD_MAX): a battle script's pause before what follows, and lead frames more
#define REPLAY_OP_DYNAMAX        0x1C // side u8: the mon Dynamaxes: Dynamax as its party slot's gimmick, the return and switch-in of BattleScript_DynamaxBegins, the mark and B_ANIM_DYNAMAX_GROWTH
#define REPLAY_OP_DYNAMAX_END    0x1D // side u8: the mon's Dynamax ends: no gimmick, "Lv" back and B_ANIM_FORM_CHANGE
#define REPLAY_OP_TOGETHER       0x1E // count u8: the next count ops, all HIT or all HP, play at the same time
#define REPLAY_OP_ILLUSION_OFF   0x1F // side u8, slot u8: the real mon behind a disguise takes the position from its party slot, with B_ANIM_ILLUSION_OFF in place of a switch
#define REPLAY_OP_PRINT_WAIT     0x20 // wait u8 (REPLAY_WAIT_*): the wait after the text of the PRINT right after it, in place of B_WAIT_TIME_LONG
#define REPLAY_OP_TERRAIN        0x21 // terrain u8 (REPLAY_TERRAIN_*): the terrain whose background the game keeps and fades to
#define REPLAY_OP_CHOOSE         0x22 // menu u8 (REPLAY_CHOOSE_MENU_*), four moves, gimmick u8 (REPLAY_GIMMICK_*), trapped u8, order of six u8, position u8, taken u8, back u8, gimmickValue u16, gigantamax u8: a near battler's menu opens for the player (REPLAY_CHOOSE_OFFSET_*)
#define REPLAY_OP_MAX_HP         0x23 // side u8, slot u8, maxHp u16 (1 to REPLAY_MON_MAX_HP_LIMIT - 1), hp u16: the party slot's new max HP and its HP, at most that; draws nothing, the op after it does
#define REPLAY_OP_MON            0x24 // side u8 (REPLAY_SIDE_*), slot u8, a mon's record of REPLAY_MON_SIZE bytes (REPLAY_MON_OP_OFFSET_*): the mon of a party slot that has not been on the field, in place of the table's; draws nothing
#define REPLAY_OP_DISGUISE       0x25 // side u8, slot u8: the mon that the next op brings to this near position looks as the party mon in slot, the game's own Illusion, until ILLUSION_OFF or until it leaves
#define REPLAY_OP_SET            0x26 // side u8 (REPLAY_SIDE_*), slot u8, atk, def, spe, spa, spd u16 each, four moves (REPLAY_SET_OFFSET_*): what a party mon's summary shows; draws nothing
#define REPLAY_OP_PART_END       0x27 // no operands: the end of a live part that opens no menu; draws nothing, and the interpreter waits there for the next part

// The size byte of each op but PRINT.
#define REPLAY_OP_END_SIZE            1
#define REPLAY_OP_TURN_SIZE           2
#define REPLAY_OP_INTRO_SIZE          0
#define REPLAY_OP_SEND_OUT_SIZE       5
#define REPLAY_OP_WITHDRAW_SIZE       1
#define REPLAY_OP_SWITCH_IN_SIZE      5
#define REPLAY_OP_MOVE_SIZE           5
#define REPLAY_OP_HIT_SIZE            2
#define REPLAY_OP_HP_SIZE             3
#define REPLAY_OP_FAINT_SIZE          1
#define REPLAY_OP_STATUS_SIZE         3
#define REPLAY_OP_STAT_SIZE           4
#define REPLAY_OP_ANIM_SIZE           2
#define REPLAY_OP_WEATHER_SIZE        1
#define REPLAY_OP_VOLATILE_SIZE       3
#define REPLAY_OP_ABILITY_SIZE        4
#define REPLAY_OP_ITEM_SIZE           4
#define REPLAY_OP_ITEM_POP_UP_SIZE    4
#define REPLAY_OP_TRAP_TURN_SIZE      3
#define REPLAY_OP_FLUSH_TEXT_BOX_SIZE 0
#define REPLAY_OP_FORM_CHANGE_SIZE    5
#define REPLAY_OP_SHOW_MON_SIZE       1
#define REPLAY_OP_TERA_SIZE           2
#define REPLAY_OP_MOVE_TYPE_SIZE      1
#define REPLAY_OP_MEGA_EVOLVE_SIZE    3
#define REPLAY_OP_Z_POWER_SIZE        1
#define REPLAY_OP_PAUSE_SIZE          2
#define REPLAY_OP_DYNAMAX_SIZE        1
#define REPLAY_OP_DYNAMAX_END_SIZE    1
#define REPLAY_OP_TOGETHER_SIZE       1
#define REPLAY_OP_ILLUSION_OFF_SIZE   2
#define REPLAY_OP_PRINT_WAIT_SIZE     1
#define REPLAY_OP_TERRAIN_SIZE        1
#define REPLAY_OP_CHOOSE_SIZE         31
#define REPLAY_OP_MAX_HP_SIZE         6
#define REPLAY_OP_MON_SIZE            26
#define REPLAY_OP_DISGUISE_SIZE       2
#define REPLAY_OP_SET_SIZE            28
#define REPLAY_OP_PART_END_SIZE       0

// PRINT's size byte: one glyph and EOS at least.
#define REPLAY_PRINT_MIN_SIZE 2
#define REPLAY_PRINT_MAX_SIZE 255

// CHOOSE's operands (#191), byte-packed as every op's.
// menu: REPLAY_CHOOSE_MENU_TURN opens the action menu first; REPLAY_CHOOSE_MENU_SWITCH opens the
// party list at once (after a faint, after U-turn); REPLAY_CHOOSE_MENU_REVIVE opens it at once for
// Revival Blessing: it takes a fainted mon alone and refuses B (#231).
// moves: REPLAY_CHOOSE_MOVE_COUNT places of REPLAY_CHOOSE_MOVE_SIZE bytes, each move u16 (MOVE_*),
// pp u8 and maxPp u8 at its REPLAY_CHOOSE_MOVE_OFFSET_*, pp at most maxPp. An empty place is
// MOVE_NONE with pp and maxPp 0, and no move follows it. A turn's CHOOSE holds a move.
// gimmick: what START switches on in the turn's move menu (#252). A list has REPLAY_GIMMICK_NONE.
// trapped: a flag; the list then refuses a switch, as the game's own trapped list does.
// order: the party slot each row of the list shows, row 0 first, an order of the six slots.
// position: REPLAY_POSITION_NEAR or REPLAY_POSITION_NEAR_RIGHT, the battler whose menu opens (#251).
// A double asks each near battler with a CHOOSE of its own, the left one first.
// taken: the party slot that the other near battler's pick sends in, which the list then refuses, or
// REPLAY_CHOOSE_TAKEN_NONE.
// back: a flag: B in the turn's action menu or in the switch's list ends the menu with
// REPLAY_LIVE_END_BACK. Without it B picks nothing there. At the left position a switch's list alone
// has it: B there leaves the left place empty for the right one (#261).
// gimmickValue: Tera's type, TYPE_NORMAL to NUMBER_OF_MON_TYPES - 1, or the Z-Move's crystal, ITEM_*
// but ITEM_NONE; 0 for every other gimmick.
// gigantamax: a flag, on a turn's menu alone: where the menu shows Max Moves, the Pokémon has its
// G-Max Move.
#define REPLAY_CHOOSE_MENU_TURN      0
#define REPLAY_CHOOSE_MENU_SWITCH    1
#define REPLAY_CHOOSE_MENU_REVIVE    2
#define REPLAY_CHOOSE_MOVE_COUNT     4
#define REPLAY_CHOOSE_MOVE_SIZE      4
#define REPLAY_CHOOSE_TAKEN_NONE     6
#define REPLAY_CHOOSE_MOVE_OFFSET_MOVE   0
#define REPLAY_CHOOSE_MOVE_OFFSET_PP     2
#define REPLAY_CHOOSE_MOVE_OFFSET_MAX_PP 3
#define REPLAY_CHOOSE_OFFSET_MENU      0
#define REPLAY_CHOOSE_OFFSET_MOVES     1
#define REPLAY_CHOOSE_OFFSET_GIMMICK   17
#define REPLAY_CHOOSE_OFFSET_TRAPPED   18
#define REPLAY_CHOOSE_OFFSET_ORDER     19
#define REPLAY_CHOOSE_OFFSET_POSITION  25
#define REPLAY_CHOOSE_OFFSET_TAKEN     26
#define REPLAY_CHOOSE_OFFSET_BACK      27
#define REPLAY_CHOOSE_OFFSET_GIMMICK_VALUE 28
#define REPLAY_CHOOSE_OFFSET_GIGANTAMAX    30

// MON's operands (#258): a side, not a position, a party slot and a record as in the party tables.
#define REPLAY_MON_OP_OFFSET_SIDE 0
#define REPLAY_MON_OP_OFFSET_SLOT 1
#define REPLAY_MON_OP_OFFSET_MON  2

// SET's operands (#258): a side, not a position, a party slot, the five stats in the order of
// REPLAY_STAT_*, u16 each, and four move places as CHOOSE's, which may all be empty.
#define REPLAY_SET_OFFSET_SIDE  0
#define REPLAY_SET_OFFSET_SLOT  1
#define REPLAY_SET_OFFSET_STATS 2
#define REPLAY_SET_OFFSET_MOVES 12

// CHOOSE's gimmicks, numbered as the expansion's GIMMICK_* (replay_live_gimmick.c checks it).
#define REPLAY_GIMMICK_NONE        0
#define REPLAY_GIMMICK_MEGA        1
#define REPLAY_GIMMICK_ULTRA_BURST 2
#define REPLAY_GIMMICK_Z_MOVE      3
#define REPLAY_GIMMICK_DYNAMAX     4
#define REPLAY_GIMMICK_TERA        5

// The stream's own enums. Species, moves, abilities, items and trainer pics are the expansion's
// numbers; the interpreter maps these to the game's own.
#define REPLAY_SIDE_NEAR 0
#define REPLAY_SIDE_FAR  1

// A single or a double, in the header.
#define REPLAY_BATTLE_TYPE_SINGLE 0
#define REPLAY_BATTLE_TYPE_DOUBLE 1

// The background the battle plays on (#219), in the header, numbered as BATTLE_ENVIRONMENT_* up to
// the last one with a picture of its own (replay_setup.c asserts each). FRONTIER is the one a
// recorded link battle has in the game.
#define REPLAY_BACKGROUND_GRASS      0
#define REPLAY_BACKGROUND_LONG_GRASS 1
#define REPLAY_BACKGROUND_SAND       2
#define REPLAY_BACKGROUND_UNDERWATER 3
#define REPLAY_BACKGROUND_WATER      4
#define REPLAY_BACKGROUND_POND       5
#define REPLAY_BACKGROUND_MOUNTAIN   6
#define REPLAY_BACKGROUND_CAVE       7
#define REPLAY_BACKGROUND_BUILDING   8
#define REPLAY_BACKGROUND_PLAIN      9
#define REPLAY_BACKGROUND_FRONTIER   10
#define REPLAY_BACKGROUND_GYM        11
#define REPLAY_BACKGROUND_LEADER     12
#define REPLAY_BACKGROUND_MAGMA      13
#define REPLAY_BACKGROUND_AQUA       14
#define REPLAY_BACKGROUND_SIDNEY     15
#define REPLAY_BACKGROUND_PHOEBE     16
#define REPLAY_BACKGROUND_GLACIA     17
#define REPLAY_BACKGROUND_DRAKE      18
#define REPLAY_BACKGROUND_CHAMPION   19
#define REPLAY_BACKGROUND_GROUDON    20
#define REPLAY_BACKGROUND_KYOGRE     21
#define REPLAY_BACKGROUND_RAYQUAZA   22

// Where a battler stands, numbered as B_POSITION_*: the left positions first, each with its side's
// REPLAY_SIDE_* number. A single has the two left ones alone.
#define REPLAY_POSITION_NEAR       0
#define REPLAY_POSITION_FAR        1
#define REPLAY_POSITION_NEAR_RIGHT 2
#define REPLAY_POSITION_FAR_RIGHT  3

#define REPLAY_GENDER_MALE   0
#define REPLAY_GENDER_FEMALE 1
#define REPLAY_GENDER_NONE   2

#define REPLAY_OUTCOME_NEAR_WON 0
#define REPLAY_OUTCOME_FAR_WON  1
#define REPLAY_OUTCOME_TIE      2
#define REPLAY_OUTCOME_UNKNOWN  3

#define REPLAY_STATUS_NONE 0
#define REPLAY_STATUS_SLP  1
#define REPLAY_STATUS_PSN  2
#define REPLAY_STATUS_BRN  3
#define REPLAY_STATUS_FRZ  4
#define REPLAY_STATUS_PAR  5
#define REPLAY_STATUS_TOX  6

// The weathers; the interpreter's table maps each to a B_WEATHER_*. The last three are the primal
// ones (#227), which last while a mon with their ability is out: Primordial Sea's heavy rain,
// Desolate Land's harsh sunlight and Delta Stream's strong winds.
#define REPLAY_WEATHER_NONE         0
#define REPLAY_WEATHER_RAIN         1
#define REPLAY_WEATHER_SUN          2
#define REPLAY_WEATHER_SAND         3
#define REPLAY_WEATHER_HAIL         4
#define REPLAY_WEATHER_SNOW         5
#define REPLAY_WEATHER_HEAVY_RAIN   6
#define REPLAY_WEATHER_HARSH_SUN    7
#define REPLAY_WEATHER_STRONG_WINDS 8

// The terrain whose background the game keeps while it lasts (#146); the interpreter's table maps
// each to an enum BattleTerrain.
#define REPLAY_TERRAIN_NONE     0
#define REPLAY_TERRAIN_ELECTRIC 1
#define REPLAY_TERRAIN_GRASSY   2
#define REPLAY_TERRAIN_MISTY    3
#define REPLAY_TERRAIN_PSYCHIC  4

// The order of enum Stat.
#define REPLAY_STAT_ATK      1
#define REPLAY_STAT_DEF      2
#define REPLAY_STAT_SPE      3
#define REPLAY_STAT_SPA      4
#define REPLAY_STAT_SPD      5
#define REPLAY_STAT_ACCURACY 6
#define REPLAY_STAT_EVASION  7

// Which stat arrows a STAT shows: none, those of one stat, or those of several.
#define REPLAY_ARROWS_NONE    0
#define REPLAY_ARROWS_ONE     1
#define REPLAY_ARROWS_SEVERAL 2

#define REPLAY_EFFECTIVENESS_NORMAL   0 // SE_EFFECTIVE
#define REPLAY_EFFECTIVENESS_SUPER    1 // SE_SUPER_EFFECTIVE
#define REPLAY_EFFECTIVENESS_RESISTED 2 // SE_NOT_EFFECTIVE

#define REPLAY_VOLATILE_SUBSTITUTE 1

// General, status and volatile animations; the interpreter's table maps each to a B_ANIM_*, a
// status animation or a volatile animation id.
#define REPLAY_ANIM_SUBSTITUTE_FADE     1
#define REPLAY_ANIM_HELD_ITEM_EFFECT    2
#define REPLAY_ANIM_HELD_ITEM_BERRY     3
#define REPLAY_ANIM_RAIN_CONTINUES      4
#define REPLAY_ANIM_SUN_CONTINUES       5
#define REPLAY_ANIM_SANDSTORM_CONTINUES 6
#define REPLAY_ANIM_HAIL_CONTINUES      7
#define REPLAY_ANIM_LEECH_SEED_DRAIN    8
#define REPLAY_ANIM_FOCUS_PUNCH_SETUP   9
#define REPLAY_ANIM_WISH_HEAL           10
#define REPLAY_ANIM_ITEM_STEAL          11
#define REPLAY_ANIM_STATUS_PSN          12
#define REPLAY_ANIM_STATUS_BRN          13
#define REPLAY_ANIM_STATUS_SLP          14
#define REPLAY_ANIM_STATUS_PRZ          15
#define REPLAY_ANIM_STATUS_FRZ          16
#define REPLAY_ANIM_SIMPLE_HEAL         17
#define REPLAY_ANIM_SNOW_CONTINUES      18
#define REPLAY_ANIM_HANGED_ON           19
#define REPLAY_ANIM_RESTORE_BG          20
#define REPLAY_ANIM_INFATUATION         21
#define REPLAY_ANIM_CONFUSION           22
#define REPLAY_ANIM_PROTECTED_ITSELF    23
#define REPLAY_ANIM_STRONG_WINDS        24

// The pauses of the battle scripts; the interpreter's table maps each to a B_WAIT_TIME_*,
// REPLAY_WAIT_FIVE to the 5 frames of the scripts that write `pause 5` (#172), and
// REPLAY_WAIT_NONE to no frame: the wait after a line whose script shows its next thing with no
// waitmessage (#146).
#define REPLAY_WAIT_SHORTEST 0
#define REPLAY_WAIT_SHORT    1
#define REPLAY_WAIT_MED      2
#define REPLAY_WAIT_LONG     3
#define REPLAY_WAIT_FIVE     4
#define REPLAY_WAIT_NONE     5

// What a FORM_CHANGE shows (#171): B_ANIM_FORM_CHANGE, B_ANIM_FORM_CHANGE_DISGUISE (Mimikyu's
// disguise breaking), or nothing, as the game changes a form at a switch-out (Palafin's Zero to Hero).
// Then the animations that hide every healthbox (#203): B_ANIM_PRIMAL_REVERSION, whose picture
// follows the orb the mon holds, so an ITEM comes before it; B_ANIM_ULTRA_BURST;
// B_ANIM_POWER_CONSTRUCT.
#define REPLAY_FORM_LOOK_CHANGE          0
#define REPLAY_FORM_LOOK_DISGUISE        1
#define REPLAY_FORM_LOOK_NONE            2
#define REPLAY_FORM_LOOK_PRIMAL          3
#define REPLAY_FORM_LOOK_ULTRA_BURST     4
#define REPLAY_FORM_LOOK_POWER_CONSTRUCT 5

// PAUSE's lead: the frames the interpreter waits past the wait, one less than the commands the
// game's script runs between its pause and its pop-up, one a frame (#172). Trace's and the form
// changes' scripts run four.
#define REPLAY_PAUSE_LEAD_MAX 3

// The masks of the order rules, a bit per REPLAY_OP_* and REPLAY_ANIM_* number:
// WITHDRAW, MOVE, HIT, HP, FAINT, STAT, ANIM, VOLATILE, ABILITY, ITEM_POP_UP, TRAP_TURN,
// FORM_CHANGE, SHOW_MON, TERA, MEGA_EVOLVE, Z_POWER, DYNAMAX, DYNAMAX_END and ILLUSION_OFF, whose
// operands name positions with a battler out, and the six weather animations and the background
// fade, which need none.
// replay_stream_check.c asserts each against the names with 1u shifts, so ops up to 0x1F fit, and
// ILLUSION_OFF takes the last bit. An op from 0x20 on is free by rule, and the validator reads a
// bit below 32 alone (#146).
#define REPLAY_ORDER_ON_FIELD_OPS 0xB6EDB7A0
#define REPLAY_ORDER_FREE_ANIMS   0x11400F0

struct ReplayStreamHeader
{
    u16 version; // REPLAY_STREAM_VERSION
    u16 headerSize;
    u8 trainerSize;
    u8 monSize;
    u8 battleType; // REPLAY_BATTLE_TYPE_*
    u8 flags; // REPLAY_STREAM_FLAG_*
    u32 instructionsOffset; // from the start of the stream
    u32 instructionsLength;
    u8 background; // REPLAY_BACKGROUND_*
    u8 reserved[REPLAY_STREAM_HEADER_SIZE - REPLAY_STREAM_OFFSET_RESERVED]; // 0
};

struct ReplayTrainer
{
    u8 name[REPLAY_TRAINER_NAME_LENGTH];
    u16 trainerPic; // enum TrainerPicID
    u8 teamSize;
    u8 revealed;
};

struct ReplayMon
{
    u16 species; // SPECIES_*; SPECIES_NONE for an empty slot
    u16 maxHp;
    u8 level;
    u8 gender; // REPLAY_GENDER_*
    u8 shiny;
    u8 reserved;
    u8 nickname[REPLAY_MON_NICKNAME_LENGTH]; // POKEMON_NAME_LENGTH glyphs and EOS, padded with EOS
    u8 gigantamax; // a flag
    u8 reservedTail[REPLAY_MON_SIZE - REPLAY_MON_OFFSET_RESERVED_TAIL];
};

// The start of the stream, before its instructions.
struct ReplayStreamTables
{
    struct ReplayStreamHeader header;
    struct ReplayTrainer trainers[REPLAY_STREAM_SIDE_COUNT];
    struct ReplayMon mons[REPLAY_STREAM_SIDE_COUNT][REPLAY_STREAM_PARTY_SIZE];
};

STATIC_ASSERT(offsetof(struct ReplayStreamHeader, version) == REPLAY_STREAM_OFFSET_VERSION, ReplayStreamVersionOffset);
STATIC_ASSERT(offsetof(struct ReplayStreamHeader, headerSize) == REPLAY_STREAM_OFFSET_HEADER_SIZE, ReplayStreamHeaderSizeOffset);
STATIC_ASSERT(offsetof(struct ReplayStreamHeader, trainerSize) == REPLAY_STREAM_OFFSET_TRAINER_SIZE, ReplayStreamTrainerSizeOffset);
STATIC_ASSERT(offsetof(struct ReplayStreamHeader, monSize) == REPLAY_STREAM_OFFSET_MON_SIZE, ReplayStreamMonSizeOffset);
STATIC_ASSERT(offsetof(struct ReplayStreamHeader, battleType) == REPLAY_STREAM_OFFSET_BATTLE_TYPE, ReplayStreamBattleTypeOffset);
STATIC_ASSERT(offsetof(struct ReplayStreamHeader, flags) == REPLAY_STREAM_OFFSET_FLAGS, ReplayStreamFlagsOffset);
STATIC_ASSERT(offsetof(struct ReplayStreamHeader, instructionsOffset) == REPLAY_STREAM_OFFSET_INSTRUCTIONS_OFFSET, ReplayStreamInstructionsOffsetOffset);
STATIC_ASSERT(offsetof(struct ReplayStreamHeader, instructionsLength) == REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH, ReplayStreamInstructionsLengthOffset);
STATIC_ASSERT(offsetof(struct ReplayStreamHeader, background) == REPLAY_STREAM_OFFSET_BACKGROUND, ReplayStreamBackgroundOffset);
STATIC_ASSERT(offsetof(struct ReplayStreamHeader, reserved) == REPLAY_STREAM_OFFSET_RESERVED, ReplayStreamReservedOffset);
STATIC_ASSERT(sizeof(struct ReplayStreamHeader) == REPLAY_STREAM_HEADER_SIZE, ReplayStreamHeaderSize);

STATIC_ASSERT(offsetof(struct ReplayTrainer, name) == REPLAY_TRAINER_OFFSET_NAME, ReplayTrainerNameOffset);
STATIC_ASSERT(offsetof(struct ReplayTrainer, trainerPic) == REPLAY_TRAINER_OFFSET_TRAINER_PIC, ReplayTrainerPicOffset);
STATIC_ASSERT(offsetof(struct ReplayTrainer, teamSize) == REPLAY_TRAINER_OFFSET_TEAM_SIZE, ReplayTrainerTeamSizeOffset);
STATIC_ASSERT(offsetof(struct ReplayTrainer, revealed) == REPLAY_TRAINER_OFFSET_REVEALED, ReplayTrainerRevealedOffset);
STATIC_ASSERT(sizeof(struct ReplayTrainer) == REPLAY_TRAINER_SIZE, ReplayTrainerSize);

STATIC_ASSERT(offsetof(struct ReplayMon, species) == REPLAY_MON_OFFSET_SPECIES, ReplayMonSpeciesOffset);
STATIC_ASSERT(offsetof(struct ReplayMon, maxHp) == REPLAY_MON_OFFSET_MAX_HP, ReplayMonMaxHpOffset);
STATIC_ASSERT(offsetof(struct ReplayMon, level) == REPLAY_MON_OFFSET_LEVEL, ReplayMonLevelOffset);
STATIC_ASSERT(offsetof(struct ReplayMon, gender) == REPLAY_MON_OFFSET_GENDER, ReplayMonGenderOffset);
STATIC_ASSERT(offsetof(struct ReplayMon, shiny) == REPLAY_MON_OFFSET_SHINY, ReplayMonShinyOffset);
STATIC_ASSERT(offsetof(struct ReplayMon, reserved) == REPLAY_MON_OFFSET_RESERVED, ReplayMonReservedOffset);
STATIC_ASSERT(offsetof(struct ReplayMon, nickname) == REPLAY_MON_OFFSET_NICKNAME, ReplayMonNicknameOffset);
STATIC_ASSERT(offsetof(struct ReplayMon, gigantamax) == REPLAY_MON_OFFSET_GIGANTAMAX, ReplayMonGigantamaxOffset);
STATIC_ASSERT(offsetof(struct ReplayMon, reservedTail) == REPLAY_MON_OFFSET_RESERVED_TAIL, ReplayMonReservedTailOffset);
STATIC_ASSERT(sizeof(struct ReplayMon) == REPLAY_MON_SIZE, ReplayMonSize);
STATIC_ASSERT(REPLAY_MON_NICKNAME_LENGTH == POKEMON_NAME_LENGTH + 1, ReplayMonNicknameLength);

STATIC_ASSERT(offsetof(struct ReplayStreamTables, trainers) == REPLAY_STREAM_TRAINERS_OFFSET, ReplayStreamTrainersOffset);
STATIC_ASSERT(offsetof(struct ReplayStreamTables, mons) == REPLAY_STREAM_MONS_OFFSET, ReplayStreamMonsOffset);
STATIC_ASSERT(sizeof(struct ReplayStreamTables) == REPLAY_STREAM_TABLES_END, ReplayStreamTablesEnd);
STATIC_ASSERT(REPLAY_STREAM_PARTY_SIZE == PARTY_SIZE, ReplayStreamPartySize);

// CHOOSE's operands follow one another with no gap.
STATIC_ASSERT(0 == REPLAY_CHOOSE_MOVE_OFFSET_MOVE, ReplayChooseMoveOffsetMove);
STATIC_ASSERT(REPLAY_CHOOSE_MOVE_OFFSET_MOVE + 2 == REPLAY_CHOOSE_MOVE_OFFSET_PP, ReplayChooseMoveOffsetPp);
STATIC_ASSERT(REPLAY_CHOOSE_MOVE_OFFSET_PP + 1 == REPLAY_CHOOSE_MOVE_OFFSET_MAX_PP, ReplayChooseMoveOffsetMaxPp);
STATIC_ASSERT(REPLAY_CHOOSE_MOVE_OFFSET_MAX_PP + 1 == REPLAY_CHOOSE_MOVE_SIZE, ReplayChooseMoveSize);
STATIC_ASSERT(0 == REPLAY_CHOOSE_OFFSET_MENU, ReplayChooseOffsetMenu);
STATIC_ASSERT(REPLAY_CHOOSE_OFFSET_MENU + 1 == REPLAY_CHOOSE_OFFSET_MOVES, ReplayChooseOffsetMoves);
STATIC_ASSERT(REPLAY_CHOOSE_OFFSET_MOVES + REPLAY_CHOOSE_MOVE_COUNT * REPLAY_CHOOSE_MOVE_SIZE == REPLAY_CHOOSE_OFFSET_GIMMICK, ReplayChooseOffsetGimmick);
STATIC_ASSERT(REPLAY_CHOOSE_OFFSET_GIMMICK + 1 == REPLAY_CHOOSE_OFFSET_TRAPPED, ReplayChooseOffsetTrapped);
STATIC_ASSERT(REPLAY_CHOOSE_OFFSET_TRAPPED + 1 == REPLAY_CHOOSE_OFFSET_ORDER, ReplayChooseOffsetOrder);
STATIC_ASSERT(REPLAY_CHOOSE_OFFSET_ORDER + REPLAY_STREAM_PARTY_SIZE == REPLAY_CHOOSE_OFFSET_POSITION, ReplayChooseOffsetPosition);
STATIC_ASSERT(REPLAY_CHOOSE_OFFSET_POSITION + 1 == REPLAY_CHOOSE_OFFSET_TAKEN, ReplayChooseOffsetTaken);
STATIC_ASSERT(REPLAY_CHOOSE_OFFSET_TAKEN + 1 == REPLAY_CHOOSE_OFFSET_BACK, ReplayChooseOffsetBack);
STATIC_ASSERT(REPLAY_CHOOSE_OFFSET_BACK + 1 == REPLAY_CHOOSE_OFFSET_GIMMICK_VALUE, ReplayChooseOffsetGimmickValue);
STATIC_ASSERT(REPLAY_CHOOSE_OFFSET_GIMMICK_VALUE + 2 == REPLAY_CHOOSE_OFFSET_GIGANTAMAX, ReplayChooseOffsetGigantamax);
STATIC_ASSERT(REPLAY_CHOOSE_OFFSET_GIGANTAMAX + 1 == REPLAY_OP_CHOOSE_SIZE, ReplayOpChooseSize);
STATIC_ASSERT(REPLAY_CHOOSE_TAKEN_NONE == PARTY_SIZE, ReplayChooseTakenNone);
STATIC_ASSERT(REPLAY_CHOOSE_MOVE_COUNT == MAX_MON_MOVES, ReplayChooseMoveCount);

// MON's and SET's operands follow one another with no gap.
STATIC_ASSERT(0 == REPLAY_MON_OP_OFFSET_SIDE, ReplayMonOpOffsetSide);
STATIC_ASSERT(REPLAY_MON_OP_OFFSET_SIDE + 1 == REPLAY_MON_OP_OFFSET_SLOT, ReplayMonOpOffsetSlot);
STATIC_ASSERT(REPLAY_MON_OP_OFFSET_SLOT + 1 == REPLAY_MON_OP_OFFSET_MON, ReplayMonOpOffsetMon);
STATIC_ASSERT(REPLAY_MON_OP_OFFSET_MON + REPLAY_MON_SIZE == REPLAY_OP_MON_SIZE, ReplayOpMonSize);
STATIC_ASSERT(0 == REPLAY_SET_OFFSET_SIDE, ReplaySetOffsetSide);
STATIC_ASSERT(REPLAY_SET_OFFSET_SIDE + 1 == REPLAY_SET_OFFSET_SLOT, ReplaySetOffsetSlot);
STATIC_ASSERT(REPLAY_SET_OFFSET_SLOT + 1 == REPLAY_SET_OFFSET_STATS, ReplaySetOffsetStats);
STATIC_ASSERT(REPLAY_SET_OFFSET_STATS + 5 * 2 == REPLAY_SET_OFFSET_MOVES, ReplaySetOffsetMoves);
STATIC_ASSERT(REPLAY_SET_OFFSET_MOVES + REPLAY_CHOOSE_MOVE_COUNT * REPLAY_CHOOSE_MOVE_SIZE == REPLAY_OP_SET_SIZE, ReplayOpSetSize);

#endif // GUARD_REPLAY_STREAM_H
