#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "data.h"
#include "replay_interpreter.h"
#include "replay_stream.h"
#include "constants/abilities.h"
#include "constants/characters.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/species.h"
#include "constants/trainers.h"

// Checking an instruction stream (replay_stream.h) for the interpreter (#6).
// Replay_ValidateStream checks the whole stream before a battle starts: the header, the team
// tables, each instruction's size and operands, and then the order rules (ValidateOrder). A live
// stream (#192) holds its first part then, and Replay_ValidatePart checks each part the page
// appends in the same two passes, from the facts the parts before it left. What they let through,
// the interpreter can play without checks. It reads the stream through replay_stream.c.

// The kinds of operand, in the byte order of each op.
enum ReplayOperand
{
    OPERAND_NONE, // the end of an op's operands
    OPERAND_U8,
    OPERAND_U16,
    OPERAND_S8,
    OPERAND_FLAG,
    OPERAND_POSITION,
    OPERAND_TARGET, // MOVE's target: a position, which may also be one whose battler left (rule 4)
    OPERAND_SLOT, // a party slot of the last position's side, which holds a mon
    OPERAND_OUTCOME,
    OPERAND_STATUS,
    OPERAND_EFFECTIVENESS,
    OPERAND_STAT,
    OPERAND_ARROWS,
    OPERAND_ANIM,
    OPERAND_WEATHER,
    OPERAND_TERRAIN,
    OPERAND_VOLATILE,
    OPERAND_MOVE,
    OPERAND_ABILITY,
    OPERAND_ITEM,
    OPERAND_SPECIES,
    OPERAND_TYPE,
    OPERAND_WAIT,
    OPERAND_LEAD,
    OPERAND_FORM_LOOK,
    OPERAND_MAX_HP,
};

#define MAX_OPERANDS 4

// The size of an op whose size byte gives its length: PRINT.
#define SIZE_VARIABLE 0x100

struct ReplayOpFormat
{
    u16 size; // the op's size byte, or SIZE_VARIABLE
    u8 operands[MAX_OPERANDS];
};

struct ReplayOperandRange
{
    u16 min;
    u16 max;
    u8 width;
};

// Every op of the format; replay_stream.h numbers them without gaps.
static const struct ReplayOpFormat sOpFormats[] =
{
    [REPLAY_OP_END]            = { REPLAY_OP_END_SIZE,            { OPERAND_OUTCOME } },
    [REPLAY_OP_TURN]           = { REPLAY_OP_TURN_SIZE,           { OPERAND_U16 } },
    [REPLAY_OP_PRINT]          = { SIZE_VARIABLE },
    [REPLAY_OP_INTRO]          = { REPLAY_OP_INTRO_SIZE },
    [REPLAY_OP_SEND_OUT]       = { REPLAY_OP_SEND_OUT_SIZE,       { OPERAND_POSITION, OPERAND_SLOT, OPERAND_U16, OPERAND_STATUS } },
    [REPLAY_OP_WITHDRAW]       = { REPLAY_OP_WITHDRAW_SIZE,       { OPERAND_POSITION } },
    [REPLAY_OP_SWITCH_IN]      = { REPLAY_OP_SWITCH_IN_SIZE,      { OPERAND_POSITION, OPERAND_SLOT, OPERAND_U16, OPERAND_STATUS } },
    [REPLAY_OP_MOVE]           = { REPLAY_OP_MOVE_SIZE,           { OPERAND_POSITION, OPERAND_TARGET, OPERAND_MOVE, OPERAND_U8 } },
    [REPLAY_OP_HIT]            = { REPLAY_OP_HIT_SIZE,            { OPERAND_POSITION, OPERAND_EFFECTIVENESS } },
    [REPLAY_OP_HP]             = { REPLAY_OP_HP_SIZE,             { OPERAND_POSITION, OPERAND_U16 } },
    [REPLAY_OP_FAINT]          = { REPLAY_OP_FAINT_SIZE,          { OPERAND_POSITION } },
    [REPLAY_OP_STATUS]         = { REPLAY_OP_STATUS_SIZE,         { OPERAND_POSITION, OPERAND_SLOT, OPERAND_STATUS } },
    [REPLAY_OP_STAT]           = { REPLAY_OP_STAT_SIZE,           { OPERAND_POSITION, OPERAND_STAT, OPERAND_S8, OPERAND_ARROWS } },
    [REPLAY_OP_ANIM]           = { REPLAY_OP_ANIM_SIZE,           { OPERAND_POSITION, OPERAND_ANIM } },
    [REPLAY_OP_WEATHER]        = { REPLAY_OP_WEATHER_SIZE,        { OPERAND_WEATHER } },
    [REPLAY_OP_VOLATILE]       = { REPLAY_OP_VOLATILE_SIZE,       { OPERAND_POSITION, OPERAND_VOLATILE, OPERAND_FLAG } },
    [REPLAY_OP_ABILITY]        = { REPLAY_OP_ABILITY_SIZE,        { OPERAND_POSITION, OPERAND_ABILITY, OPERAND_FLAG } },
    [REPLAY_OP_ITEM]           = { REPLAY_OP_ITEM_SIZE,           { OPERAND_POSITION, OPERAND_SLOT, OPERAND_ITEM } },
    [REPLAY_OP_ITEM_POP_UP]    = { REPLAY_OP_ITEM_POP_UP_SIZE,    { OPERAND_POSITION, OPERAND_ITEM, OPERAND_FLAG } },
    [REPLAY_OP_TRAP_TURN]      = { REPLAY_OP_TRAP_TURN_SIZE,      { OPERAND_POSITION, OPERAND_MOVE } },
    [REPLAY_OP_FLUSH_TEXT_BOX] = { REPLAY_OP_FLUSH_TEXT_BOX_SIZE },
    [REPLAY_OP_FORM_CHANGE]    = { REPLAY_OP_FORM_CHANGE_SIZE,    { OPERAND_POSITION, OPERAND_SPECIES, OPERAND_FORM_LOOK, OPERAND_FLAG } },
    [REPLAY_OP_SHOW_MON]       = { REPLAY_OP_SHOW_MON_SIZE,       { OPERAND_POSITION } },
    [REPLAY_OP_TERA]           = { REPLAY_OP_TERA_SIZE,           { OPERAND_POSITION, OPERAND_TYPE } },
    [REPLAY_OP_MOVE_TYPE]      = { REPLAY_OP_MOVE_TYPE_SIZE,      { OPERAND_TYPE } },
    [REPLAY_OP_MEGA_EVOLVE]    = { REPLAY_OP_MEGA_EVOLVE_SIZE,    { OPERAND_POSITION, OPERAND_SPECIES } },
    [REPLAY_OP_Z_POWER]        = { REPLAY_OP_Z_POWER_SIZE,        { OPERAND_POSITION } },
    [REPLAY_OP_PAUSE]          = { REPLAY_OP_PAUSE_SIZE,          { OPERAND_WAIT, OPERAND_LEAD } },
    [REPLAY_OP_DYNAMAX]        = { REPLAY_OP_DYNAMAX_SIZE,        { OPERAND_POSITION } },
    [REPLAY_OP_DYNAMAX_END]    = { REPLAY_OP_DYNAMAX_END_SIZE,    { OPERAND_POSITION } },
    [REPLAY_OP_TOGETHER]       = { REPLAY_OP_TOGETHER_SIZE,       { OPERAND_U8 } },
    [REPLAY_OP_ILLUSION_OFF]   = { REPLAY_OP_ILLUSION_OFF_SIZE,   { OPERAND_POSITION, OPERAND_SLOT } },
    [REPLAY_OP_PRINT_WAIT]     = { REPLAY_OP_PRINT_WAIT_SIZE,     { OPERAND_WAIT } },
    [REPLAY_OP_TERRAIN]        = { REPLAY_OP_TERRAIN_SIZE,        { OPERAND_TERRAIN } },
    [REPLAY_OP_CHOOSE]         = { REPLAY_OP_CHOOSE_SIZE }, // ValidateChoose checks its operands
    [REPLAY_OP_MAX_HP]         = { REPLAY_OP_MAX_HP_SIZE,         { OPERAND_POSITION, OPERAND_SLOT, OPERAND_MAX_HP, OPERAND_U16 } },
    [REPLAY_OP_MON]            = { REPLAY_OP_MON_SIZE }, // ValidateMon checks its operands
    [REPLAY_OP_DISGUISE]       = { REPLAY_OP_DISGUISE_SIZE,       { OPERAND_POSITION, OPERAND_SLOT } },
    [REPLAY_OP_SET]            = { REPLAY_OP_SET_SIZE }, // ValidateSet checks its operands
    [REPLAY_OP_PART_END]       = { REPLAY_OP_PART_END_SIZE },
};

STATIC_ASSERT(ARRAY_COUNT(sOpFormats) == REPLAY_OP_PART_END + 1, ReplayOpFormatsCoverTheFormat);

// The values each kind allows. The stream's own enums are numbered without gaps. A type is one of
// the game's, TYPE_MYSTERY and TYPE_STELLAR included.
static const struct ReplayOperandRange sOperandRanges[] =
{
    [OPERAND_U8]            = { 0, 0xFF, 1 },
    [OPERAND_U16]           = { 0, 0xFFFF, 2 },
    [OPERAND_S8]            = { 0, 0xFF, 1 },
    [OPERAND_FLAG]          = { FALSE, TRUE, 1 },
    [OPERAND_POSITION]      = { REPLAY_POSITION_NEAR, REPLAY_POSITION_FAR_RIGHT, 1 },
    [OPERAND_TARGET]        = { REPLAY_POSITION_NEAR, REPLAY_POSITION_FAR_RIGHT, 1 },
    [OPERAND_SLOT]          = { 0, REPLAY_STREAM_PARTY_SIZE - 1, 1 },
    [OPERAND_OUTCOME]       = { REPLAY_OUTCOME_NEAR_WON, REPLAY_OUTCOME_UNKNOWN, 1 },
    [OPERAND_STATUS]        = { REPLAY_STATUS_NONE, REPLAY_STATUS_TOX, 1 },
    [OPERAND_EFFECTIVENESS] = { REPLAY_EFFECTIVENESS_NORMAL, REPLAY_EFFECTIVENESS_RESISTED, 1 },
    [OPERAND_STAT]          = { REPLAY_STAT_ATK, REPLAY_STAT_EVASION, 1 },
    [OPERAND_ARROWS]        = { REPLAY_ARROWS_NONE, REPLAY_ARROWS_SEVERAL, 1 },
    [OPERAND_ANIM]          = { REPLAY_ANIM_SUBSTITUTE_FADE, REPLAY_ANIM_STRONG_WINDS, 1 },
    [OPERAND_WEATHER]       = { REPLAY_WEATHER_NONE, REPLAY_WEATHER_STRONG_WINDS, 1 },
    [OPERAND_TERRAIN]       = { REPLAY_TERRAIN_NONE, REPLAY_TERRAIN_PSYCHIC, 1 },
    [OPERAND_VOLATILE]      = { REPLAY_VOLATILE_SUBSTITUTE, REPLAY_VOLATILE_SUBSTITUTE, 1 },
    [OPERAND_MOVE]          = { MOVE_NONE, MOVES_COUNT_ALL - 1, 2 },
    [OPERAND_ABILITY]       = { ABILITY_NONE, ABILITIES_COUNT - 1, 2 },
    [OPERAND_ITEM]          = { ITEM_NONE, ITEMS_COUNT - 1, 2 },
    [OPERAND_SPECIES]       = { SPECIES_NONE + 1, NUM_SPECIES - 1, 2 },
    [OPERAND_TYPE]          = { TYPE_NORMAL, NUMBER_OF_MON_TYPES - 1, 1 },
    [OPERAND_WAIT]          = { REPLAY_WAIT_SHORTEST, REPLAY_WAIT_NONE, 1 },
    [OPERAND_LEAD]          = { 0, REPLAY_PAUSE_LEAD_MAX, 1 },
    [OPERAND_FORM_LOOK]     = { REPLAY_FORM_LOOK_CHANGE, REPLAY_FORM_LOOK_POWER_CONSTRUCT, 1 },
    [OPERAND_MAX_HP]        = { 1, REPLAY_MON_MAX_HP_LIMIT - 1, 2 },
};

// A glyph the text printer draws. The bytes from CHAR_DYNAMIC up are control codes, which could
// wait for a button or read a placeholder; the backend's charset has none of them.
static bool32 IsGlyph(u32 byte)
{
    return byte < CHAR_DYNAMIC;
}

// A name field: glyphs, then EOS before the field ends.
static bool32 IsName(const volatile u8 *name, u32 length)
{
    u32 i;

    for (i = 0; i < length && name[i] != EOS; i++)
    {
        if (!IsGlyph(name[i]))
            return FALSE;
    }
    return i < length;
}

// The flags the ROM knows, a background it has, and zeros in the bytes the format keeps free.
static bool32 HasKnownMarks(const volatile u8 *stream)
{
    u32 i;

    if (stream[REPLAY_STREAM_OFFSET_FLAGS] & ~(REPLAY_STREAM_FLAG_LIVE | REPLAY_STREAM_FLAG_HP_NUMBERS))
        return FALSE;
    for (i = REPLAY_STREAM_OFFSET_RESERVED; i < REPLAY_STREAM_HEADER_SIZE; i++)
    {
        if (stream[i] != 0)
            return FALSE;
    }
    return stream[REPLAY_STREAM_OFFSET_BACKGROUND] <= REPLAY_BACKGROUND_RAYQUAZA;
}

static enum ReplayError ValidateHeader(const volatile u8 *stream, u32 length)
{
    u32 offset, span;

    if (length == 0)
        return REPLAY_ERROR_EMPTY;
    if (length < REPLAY_STREAM_HEADER_SIZE)
        return REPLAY_ERROR_HEADER;
    if (Replay_ReadU16(stream + REPLAY_STREAM_OFFSET_VERSION) != REPLAY_STREAM_VERSION)
        return REPLAY_ERROR_VERSION;
    if (Replay_ReadU16(stream + REPLAY_STREAM_OFFSET_HEADER_SIZE) != REPLAY_STREAM_HEADER_SIZE
     || stream[REPLAY_STREAM_OFFSET_TRAINER_SIZE] != REPLAY_TRAINER_SIZE
     || stream[REPLAY_STREAM_OFFSET_MON_SIZE] != REPLAY_MON_SIZE
     || stream[REPLAY_STREAM_OFFSET_BATTLE_TYPE] > REPLAY_BATTLE_TYPE_DOUBLE
     || !HasKnownMarks(stream))
        return REPLAY_ERROR_HEADER;
    offset = Replay_ReadU32(stream + REPLAY_STREAM_OFFSET_INSTRUCTIONS_OFFSET);
    span = Replay_ReadU32(stream + REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH);
    if (offset < REPLAY_STREAM_TABLES_END || offset > length || span > length - offset)
        return REPLAY_ERROR_HEADER;
    return REPLAY_ERROR_NONE;
}

// The format's limit is the pinned expansion's INSTANT_HP_BAR_DROP: an HP bar change of that value
// empties the bar at once.
STATIC_ASSERT(REPLAY_MON_MAX_HP_LIMIT == INSTANT_HP_BAR_DROP, ReplayMonMaxHpLimitIsInstantHpBarDrop);

// A mon the game can make: a species of the expansion, a level, a max HP below
// REPLAY_MON_MAX_HP_LIMIT, and gender, shininess, nickname and Gigantamax flag inside the format.
static bool32 IsMon(const volatile u8 *mon)
{
    return Replay_ReadU16(mon + REPLAY_MON_OFFSET_SPECIES) < NUM_SPECIES
        && Replay_ReadU16(mon + REPLAY_MON_OFFSET_MAX_HP) != 0
        && Replay_ReadU16(mon + REPLAY_MON_OFFSET_MAX_HP) < REPLAY_MON_MAX_HP_LIMIT
        && mon[REPLAY_MON_OFFSET_LEVEL] >= 1
        && mon[REPLAY_MON_OFFSET_LEVEL] <= MAX_LEVEL
        && mon[REPLAY_MON_OFFSET_GENDER] <= REPLAY_GENDER_NONE
        && mon[REPLAY_MON_OFFSET_SHINY] <= TRUE
        && mon[REPLAY_MON_OFFSET_GIGANTAMAX] <= TRUE
        && IsName(mon + REPLAY_MON_OFFSET_NICKNAME, REPLAY_MON_NICKNAME_LENGTH);
}

// A trainer pic the side can draw: the near side draws its back pic and the far side its front
// pic (#20). gTrainerPicInfo holds TRAINER_PIC_COUNT entries (data.h); only a few have a back
// pic, and POKEDUDE and OLD_MAN have no front pic.
static bool32 IsTrainerPicOfSide(u32 pic, u32 side)
{
    if (pic >= TRAINER_PIC_COUNT)
        return FALSE;
    if (side == REPLAY_SIDE_NEAR)
        return gTrainerPicInfo[pic].backPic != NULL;
    return gTrainerPicInfo[pic].frontPic != NULL;
}

// The party slots the tables fill are the first ones the facts hold; MON adds more.
static enum ReplayError ValidateTeams(const volatile u8 *stream, struct ReplayStreamFacts *facts)
{
    u32 side, slot;

    for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
    {
        if (!IsName(Replay_GetTrainer(stream, side) + REPLAY_TRAINER_OFFSET_NAME, REPLAY_TRAINER_NAME_LENGTH))
            return REPLAY_ERROR_TEAM;
        if (!IsTrainerPicOfSide(Replay_ReadU16(Replay_GetTrainer(stream, side) + REPLAY_TRAINER_OFFSET_TRAINER_PIC), side))
            return REPLAY_ERROR_TEAM;
        for (slot = 0; slot < REPLAY_STREAM_PARTY_SIZE; slot++)
        {
            if (!Replay_HoldsMon(stream, side, slot))
                continue;
            if (!IsMon(Replay_GetMon(stream, side, slot)))
                return REPLAY_ERROR_TEAM;
            facts->held[side] |= 1u << slot;
        }
        if (facts->held[side] == 0)
            return REPLAY_ERROR_TEAM;
    }
    return REPLAY_ERROR_NONE;
}

// A single has the left positions alone.
static bool32 HasPosition(const volatile u8 *stream, u32 position)
{
    return position <= REPLAY_POSITION_FAR || Replay_IsDouble(stream);
}

static bool32 NamesPosition(u32 kind)
{
    return kind == OPERAND_POSITION || kind == OPERAND_TARGET;
}

// A party slot that holds a mon where the instruction stands: the table's, or that of a MON before it.
static bool32 HoldsMon(const struct ReplayStreamFacts *facts, u32 side, u32 slot)
{
    return (facts->held[side] >> slot) & 1;
}

static enum ReplayError ValidateOperands(const volatile u8 *stream, const volatile u8 *operands, const u8 *kinds, const struct ReplayStreamFacts *facts)
{
    u32 i, value, side = REPLAY_SIDE_NEAR;

    for (i = 0; i < MAX_OPERANDS && kinds[i] != OPERAND_NONE; i++)
    {
        const struct ReplayOperandRange *range = &sOperandRanges[kinds[i]];

        value = (range->width == 2) ? Replay_ReadU16(operands) : operands[0];
        if (value < range->min || value > range->max)
            return REPLAY_ERROR_OPERAND;
        if (NamesPosition(kinds[i]) && !HasPosition(stream, value))
            return REPLAY_ERROR_OPERAND;
        if (NamesPosition(kinds[i]))
            side = value & BIT_SIDE;
        if (kinds[i] == OPERAND_SLOT && !HoldsMon(facts, side, value))
            return REPLAY_ERROR_OPERAND;
        operands += range->width;
    }
    return REPLAY_ERROR_NONE;
}

// PRINT's text: at least one glyph, and EOS as its last byte only.
static enum ReplayError ValidatePrint(const volatile u8 *text, u32 size)
{
    u32 i;

    if (size < REPLAY_PRINT_MIN_SIZE)
        return REPLAY_ERROR_SIZE;
    for (i = 0; i < size - 1; i++)
    {
        if (!IsGlyph(text[i]))
            return REPLAY_ERROR_OPERAND;
    }
    return text[size - 1] == EOS ? REPLAY_ERROR_NONE : REPLAY_ERROR_OPERAND;
}

// The place a CHOOSE asks (#251): a near position of the battle, the party slot the other one took or
// REPLAY_CHOOSE_TAKEN_NONE, and the way back. The left one is asked first, so it has none, but for a
// switch's list: B there leaves the left place empty (#261).
static bool32 HasChoosePlace(const volatile u8 *stream, const volatile u8 *operands)
{
    u32 position = operands[REPLAY_CHOOSE_OFFSET_POSITION];
    u32 back = operands[REPLAY_CHOOSE_OFFSET_BACK];
    u32 menu = operands[REPLAY_CHOOSE_OFFSET_MENU];

    if (position != REPLAY_POSITION_NEAR && position != REPLAY_POSITION_NEAR_RIGHT)
        return FALSE;
    return HasPosition(stream, position)
        && operands[REPLAY_CHOOSE_OFFSET_TAKEN] <= REPLAY_CHOOSE_TAKEN_NONE
        && back <= TRUE
        && !(back && position == REPLAY_POSITION_NEAR && menu != REPLAY_CHOOSE_MENU_SWITCH);
}

// A value in the range of its kind that is not the kind's none.
static bool32 HasValue(enum ReplayOperand kind, u32 value)
{
    return value != 0 && value >= sOperandRanges[kind].min && value <= sOperandRanges[kind].max;
}

// The gimmick of a turn's menu (#252): Tera has its type, a Z-Move its crystal, and any other none.
// A list offers nothing.
static bool32 HasChooseGimmick(const volatile u8 *operands)
{
    u32 gimmick = operands[REPLAY_CHOOSE_OFFSET_GIMMICK];
    u32 value = Replay_ReadU16(operands + REPLAY_CHOOSE_OFFSET_GIMMICK_VALUE);
    u32 gigantamax = operands[REPLAY_CHOOSE_OFFSET_GIGANTAMAX];

    if (gimmick > REPLAY_GIMMICK_TERA || gigantamax > TRUE)
        return FALSE;
    if (operands[REPLAY_CHOOSE_OFFSET_MENU] != REPLAY_CHOOSE_MENU_TURN && (gimmick != REPLAY_GIMMICK_NONE || gigantamax))
        return FALSE;
    switch (gimmick)
    {
    case REPLAY_GIMMICK_Z_MOVE:
        return HasValue(OPERAND_ITEM, value);
    case REPLAY_GIMMICK_TERA:
        return HasValue(OPERAND_TYPE, value);
    default:
        return value == 0;
    }
}

// Four move places, as CHOOSE and SET hold them. A place holds a move with pp at most maxPp, or
// MOVE_NONE with no PP, and no move follows an empty place.
static bool32 AreMovePlaces(const volatile u8 *places)
{
    const volatile u8 *place;
    bool32 empty = FALSE;
    u32 i, move;

    for (i = 0; i < REPLAY_CHOOSE_MOVE_COUNT; i++)
    {
        place = places + i * REPLAY_CHOOSE_MOVE_SIZE;
        move = Replay_ReadU16(place + REPLAY_CHOOSE_MOVE_OFFSET_MOVE);
        if (move > sOperandRanges[OPERAND_MOVE].max || place[REPLAY_CHOOSE_MOVE_OFFSET_PP] > place[REPLAY_CHOOSE_MOVE_OFFSET_MAX_PP])
            return FALSE;
        if ((move == MOVE_NONE && place[REPLAY_CHOOSE_MOVE_OFFSET_MAX_PP] != 0) || (move != MOVE_NONE && empty))
            return FALSE;
        empty = (move == MOVE_NONE);
    }
    return TRUE;
}

// CHOOSE's operands (#191), which hold more than MAX_OPERANDS fields: a menu kind, four move
// places (AreMovePlaces), the gimmick (HasChooseGimmick), the trapped flag, an order of the six party
// slots, and the place that is asked (HasChoosePlace). A turn's menu holds a move.
static enum ReplayError ValidateChoose(const volatile u8 *stream, const volatile u8 *operands)
{
    u32 i, slot, slots = 0;
    u32 menu = operands[REPLAY_CHOOSE_OFFSET_MENU];

    if (!HasChoosePlace(stream, operands))
        return REPLAY_ERROR_OPERAND;
    if (menu > REPLAY_CHOOSE_MENU_REVIVE || operands[REPLAY_CHOOSE_OFFSET_TRAPPED] > TRUE)
        return REPLAY_ERROR_OPERAND;
    if (!HasChooseGimmick(operands))
        return REPLAY_ERROR_OPERAND;
    if (!AreMovePlaces(operands + REPLAY_CHOOSE_OFFSET_MOVES))
        return REPLAY_ERROR_OPERAND;
    if (menu == REPLAY_CHOOSE_MENU_TURN && Replay_ReadU16(operands + REPLAY_CHOOSE_OFFSET_MOVES) == MOVE_NONE)
        return REPLAY_ERROR_OPERAND;
    for (i = 0; i < REPLAY_STREAM_PARTY_SIZE; i++)
    {
        slot = operands[REPLAY_CHOOSE_OFFSET_ORDER + i];
        if (slot >= REPLAY_STREAM_PARTY_SIZE || (slots & (1u << slot)))
            return REPLAY_ERROR_OPERAND;
        slots |= 1u << slot;
    }
    return REPLAY_ERROR_NONE;
}

// The side and the party slot that MON and SET start with.
static bool32 IsPartySlot(u32 side, u32 slot)
{
    return side < REPLAY_STREAM_SIDE_COUNT && slot < REPLAY_STREAM_PARTY_SIZE;
}

// MON's operands (#258): a party slot, which may be empty before, and the record of a mon. From here
// on the slot holds one.
static enum ReplayError ValidateMon(const volatile u8 *operands, struct ReplayStreamFacts *facts)
{
    u32 side = operands[REPLAY_MON_OP_OFFSET_SIDE];
    u32 slot = operands[REPLAY_MON_OP_OFFSET_SLOT];
    const volatile u8 *mon = operands + REPLAY_MON_OP_OFFSET_MON;

    if (!IsPartySlot(side, slot) || !IsMon(mon) || Replay_ReadU16(mon + REPLAY_MON_OFFSET_SPECIES) == SPECIES_NONE)
        return REPLAY_ERROR_OPERAND;
    facts->held[side] |= 1u << slot;
    return REPLAY_ERROR_NONE;
}

// SET's operands (#258): a party slot that holds a mon, five stats of any value, and move places.
static enum ReplayError ValidateSet(const volatile u8 *operands, const struct ReplayStreamFacts *facts)
{
    u32 side = operands[REPLAY_SET_OFFSET_SIDE];
    u32 slot = operands[REPLAY_SET_OFFSET_SLOT];

    if (!IsPartySlot(side, slot) || !HoldsMon(facts, side, slot) || !AreMovePlaces(operands + REPLAY_SET_OFFSET_MOVES))
        return REPLAY_ERROR_OPERAND;
    return REPLAY_ERROR_NONE;
}

// One instruction at instructions[at]: an op of the format, its size byte, its operands, and its
// end inside the span. A MON adds its slot to the facts.
static enum ReplayError ValidateInstruction(const volatile u8 *stream, const volatile u8 *instructions, u32 length, u32 at, struct ReplayStreamFacts *facts)
{
    const volatile u8 *operands = instructions + at + REPLAY_INSTRUCTION_HEADER_SIZE;
    const struct ReplayOpFormat *format;
    u32 op, size;

    if (length - at < REPLAY_INSTRUCTION_HEADER_SIZE)
        return REPLAY_ERROR_OVERRUN;
    op = instructions[at];
    size = instructions[at + 1];
    if (size > length - at - REPLAY_INSTRUCTION_HEADER_SIZE)
        return REPLAY_ERROR_OVERRUN;
    if (op >= ARRAY_COUNT(sOpFormats))
        return REPLAY_ERROR_OP;
    format = &sOpFormats[op];
    if (format->size == SIZE_VARIABLE)
        return ValidatePrint(operands, size);
    if (size != format->size)
        return REPLAY_ERROR_SIZE;
    switch (op)
    {
    case REPLAY_OP_CHOOSE:
        return ValidateChoose(stream, operands);
    case REPLAY_OP_MON:
        return ValidateMon(operands, facts);
    case REPLAY_OP_SET:
        return ValidateSet(operands, facts);
    default:
        return ValidateOperands(stream, operands, format->operands, facts);
    }
}

static const volatile u8 *GetInstructions(const volatile u8 *stream)
{
    return stream + Replay_ReadU32(stream + REPLAY_STREAM_OFFSET_INSTRUCTIONS_OFFSET);
}

// The first pass over the instructions from byte from to byte to. Rule 9: a replay's instructions
// end with their one END, and a live stream's, and each part of it, with CHOOSE, PART_END or that
// END.
static enum ReplayError ValidateInstructions(const volatile u8 *stream, u32 from, u32 to, struct ReplayStreamFacts *facts)
{
    const volatile u8 *instructions = GetInstructions(stream);
    enum ReplayError error;
    u32 at, last = ARRAY_COUNT(sOpFormats); // no op yet

    for (at = from; at < to; at += REPLAY_INSTRUCTION_HEADER_SIZE + instructions[at + 1])
    {
        if (facts->ended)
            return REPLAY_ERROR_NO_END;
        error = ValidateInstruction(stream, instructions, to, at, facts);
        if (error != REPLAY_ERROR_NONE)
            return error;
        last = instructions[at];
        facts->ended = (last == REPLAY_OP_END);
        facts->count++;
    }
    if (facts->ended || ((last == REPLAY_OP_CHOOSE || last == REPLAY_OP_PART_END) && Replay_IsLive(stream)))
        return REPLAY_ERROR_NONE;
    return REPLAY_ERROR_NO_END;
}

// Where a position's battler is, for the order rules (replay_stream.h).
enum ReplayPresence
{
    PRESENCE_NONE,    // no battler sent out yet
    PRESENCE_IN_BALL, // the left SEND_OUT of its side throws for it too
    PRESENCE_OUT,
    PRESENCE_WITHDRAWN,
    PRESENCE_FAINTED,
    PRESENCE_LACKING, // a right position of a single
};

// The masks hold a bit per op and per animation, and each names its ops as format.ts does. An op
// from 0x20 on is free by rule (#146, D6): IsInMask reads no bit past 31, and every op on the field
// stands below 32.
STATIC_ASSERT(REPLAY_OP_WITHDRAW < 32 && REPLAY_OP_MOVE < 32 && REPLAY_OP_HIT < 32 && REPLAY_OP_HP < 32 && REPLAY_OP_FAINT < 32 && REPLAY_OP_STAT < 32 && REPLAY_OP_ANIM < 32 && REPLAY_OP_VOLATILE < 32 && REPLAY_OP_ABILITY < 32 && REPLAY_OP_ITEM_POP_UP < 32 && REPLAY_OP_TRAP_TURN < 32 && REPLAY_OP_FORM_CHANGE < 32 && REPLAY_OP_SHOW_MON < 32 && REPLAY_OP_TERA < 32 && REPLAY_OP_MEGA_EVOLVE < 32 && REPLAY_OP_Z_POWER < 32 && REPLAY_OP_DYNAMAX < 32 && REPLAY_OP_DYNAMAX_END < 32 && REPLAY_OP_ILLUSION_OFF < 32, ReplayOrderOpsOnTheFieldFitTheMask);
STATIC_ASSERT(REPLAY_ANIM_STRONG_WINDS < 32, ReplayOrderAnimsFitTheMask);
STATIC_ASSERT(REPLAY_ORDER_ON_FIELD_OPS == ((1u << REPLAY_OP_WITHDRAW) | (1u << REPLAY_OP_MOVE) | (1u << REPLAY_OP_HIT) | (1u << REPLAY_OP_HP) | (1u << REPLAY_OP_FAINT) | (1u << REPLAY_OP_STAT) | (1u << REPLAY_OP_ANIM) | (1u << REPLAY_OP_VOLATILE) | (1u << REPLAY_OP_ABILITY) | (1u << REPLAY_OP_ITEM_POP_UP) | (1u << REPLAY_OP_TRAP_TURN) | (1u << REPLAY_OP_FORM_CHANGE) | (1u << REPLAY_OP_SHOW_MON) | (1u << REPLAY_OP_TERA) | (1u << REPLAY_OP_MEGA_EVOLVE) | (1u << REPLAY_OP_Z_POWER) | (1u << REPLAY_OP_DYNAMAX) | (1u << REPLAY_OP_DYNAMAX_END) | (1u << REPLAY_OP_ILLUSION_OFF)), ReplayOrderOnFieldOps);
STATIC_ASSERT(REPLAY_ORDER_FREE_ANIMS == ((1u << REPLAY_ANIM_RAIN_CONTINUES) | (1u << REPLAY_ANIM_SUN_CONTINUES) | (1u << REPLAY_ANIM_SANDSTORM_CONTINUES) | (1u << REPLAY_ANIM_HAIL_CONTINUES) | (1u << REPLAY_ANIM_SNOW_CONTINUES) | (1u << REPLAY_ANIM_STRONG_WINDS) | (1u << REPLAY_ANIM_RESTORE_BG)), ReplayOrderFreeAnims);

// A bit from 32 on is in no mask: a shift by 32 or more is undefined in C.
static bool32 IsInMask(u32 mask, u32 bit)
{
    return bit < 32 && ((mask >> bit) & 1);
}

static bool32 HasLeft(u32 presence)
{
    return presence == PRESENCE_WITHDRAWN || presence == PRESENCE_FAINTED;
}

// In a double the left SEND_OUT of a side throws for both battlers, so the right one comes first.
static enum ReplayError ValidateSendOut(u8 *presence, u32 position)
{
    u32 right = position | BIT_FLANK;

    if (position == right)
    {
        presence[right] = PRESENCE_IN_BALL;
        return REPLAY_ERROR_NONE;
    }
    if (presence[right] == PRESENCE_NONE)
        return REPLAY_ERROR_ORDER;
    if (presence[right] == PRESENCE_IN_BALL)
        presence[right] = PRESENCE_OUT;
    presence[position] = PRESENCE_OUT;
    return REPLAY_ERROR_NONE;
}

// SEND_OUT puts a position's first battler out, SWITCH_IN the next one after WITHDRAW or FAINT.
static enum ReplayError ValidateEntry(u8 *presence, u32 op, u32 position)
{
    if (op == REPLAY_OP_SEND_OUT)
        return (presence[position] == PRESENCE_NONE) ? ValidateSendOut(presence, position) : REPLAY_ERROR_ORDER;
    if (!HasLeft(presence[position]))
        return REPLAY_ERROR_ORDER;
    presence[position] = PRESENCE_OUT;
    return REPLAY_ERROR_NONE;
}

// A FORM_CHANGE that draws nothing (#271): the page takes the forme back of a mon that fainted in it.
static bool32 IsSilentFormChange(u32 op, const volatile u8 *operands)
{
    return op == REPLAY_OP_FORM_CHANGE && operands[3] == REPLAY_FORM_LOOK_NONE;
}

// Every position the op names has its battler out, unless the op is an ANIM of
// REPLAY_ORDER_FREE_ANIMS. A silent FORM_CHANGE may also name one whose battler fainted. MOVE's target may also name a position whose battler left and that has
// had none since: the game plays Spikes there after the foe's Explosion (#146). WITHDRAW and FAINT
// then take the battler off.
static enum ReplayError ValidateOnField(u8 *presence, u32 op, const volatile u8 *operands)
{
    const u8 *kinds = sOpFormats[op].operands;
    const volatile u8 *operand = operands;
    bool32 battlersOut = TRUE;
    u32 i;

    for (i = 0; i < MAX_OPERANDS && kinds[i] != OPERAND_NONE; i++)
    {
        if (kinds[i] == OPERAND_POSITION && presence[*operand] != PRESENCE_OUT
         && !(presence[*operand] == PRESENCE_FAINTED && IsSilentFormChange(op, operands)))
            battlersOut = FALSE;
        if (kinds[i] == OPERAND_TARGET && presence[*operand] != PRESENCE_OUT && !HasLeft(presence[*operand]))
            battlersOut = FALSE;
        if (kinds[i] == OPERAND_ANIM && IsInMask(REPLAY_ORDER_FREE_ANIMS, *operand))
            return REPLAY_ERROR_NONE;
        operand += sOperandRanges[kinds[i]].width;
    }
    if (!battlersOut)
        return REPLAY_ERROR_ORDER;
    // The position is the one operand of WITHDRAW and FAINT.
    if (op == REPLAY_OP_WITHDRAW)
        presence[operands[0]] = PRESENCE_WITHDRAWN;
    if (op == REPLAY_OP_FAINT)
        presence[operands[0]] = PRESENCE_FAINTED;
    return REPLAY_ERROR_NONE;
}

// The ops a TOGETHER plays: two or more, all HIT or all HP, each at a position of its own. END,
// CHOOSE and PART_END, which end what the stream holds (rule 9), are neither, so the walk stops
// before its end.
static enum ReplayError ValidateTogether(const volatile u8 *together)
{
    const volatile u8 *instruction = together + REPLAY_INSTRUCTION_HEADER_SIZE + REPLAY_OP_TOGETHER_SIZE;
    u32 count = together[REPLAY_INSTRUCTION_HEADER_SIZE];
    u32 op = instruction[0];
    u32 i, position, positions = 0;

    if (count < 2 || (op != REPLAY_OP_HIT && op != REPLAY_OP_HP))
        return REPLAY_ERROR_ORDER;
    for (i = 0; i < count; i++)
    {
        // The position is the first operand of HIT and HP.
        position = instruction[REPLAY_INSTRUCTION_HEADER_SIZE];
        if (instruction[0] != op || IsInMask(positions, position))
            return REPLAY_ERROR_ORDER;
        positions |= 1u << position;
        instruction += REPLAY_INSTRUCTION_HEADER_SIZE + instruction[1];
    }
    return REPLAY_ERROR_NONE;
}

// Rule 8 (#191): CHOOSE opens its menu for the battler of a near position. A turn's menu needs that
// battler out, and so does a revival's list, whose move that battler uses (#231); a switch's list
// comes for one out (U-turn, before its WITHDRAW) or gone by WITHDRAW or FAINT.
static enum ReplayError ValidateChooseOrder(const u8 *presence, const volatile u8 *operands)
{
    u32 menu = operands[REPLAY_CHOOSE_OFFSET_MENU];
    u32 asked = presence[operands[REPLAY_CHOOSE_OFFSET_POSITION]];

    if (asked == PRESENCE_OUT || (menu == REPLAY_CHOOSE_MENU_SWITCH && HasLeft(asked)))
        return REPLAY_ERROR_NONE;
    return REPLAY_ERROR_ORDER;
}

// Rule 10 (#258): MON fills a party slot of a live stream that nothing on the field came from yet.
static enum ReplayError ValidateMonOrder(const struct ReplayStreamFacts *facts, const volatile u8 *operands, bool32 live)
{
    u32 shown = facts->shown[operands[REPLAY_MON_OP_OFFSET_SIDE]];

    if (!live || IsInMask(shown, operands[REPLAY_MON_OP_OFFSET_SLOT]))
        return REPLAY_ERROR_ORDER;
    return REPLAY_ERROR_NONE;
}

// Rule 11 (#258): DISGUISE is for the entry right after it, of its near position and of another slot.
// Rule 9 puts an instruction after it.
static enum ReplayError ValidateDisguise(const volatile u8 *operands)
{
    const volatile u8 *next = operands + REPLAY_OP_DISGUISE_SIZE;
    const volatile u8 *entry = next + REPLAY_INSTRUCTION_HEADER_SIZE;

    if ((operands[0] & BIT_SIDE) != REPLAY_SIDE_NEAR)
        return REPLAY_ERROR_ORDER;
    if (next[0] != REPLAY_OP_SEND_OUT && next[0] != REPLAY_OP_SWITCH_IN)
        return REPLAY_ERROR_ORDER;
    // The position and the slot are the first operands of DISGUISE, SEND_OUT and SWITCH_IN.
    return (entry[0] == operands[0] && entry[1] != operands[1]) ? REPLAY_ERROR_NONE : REPLAY_ERROR_ORDER;
}

// The party slots that came to the field, for rule 10: the position and the slot are the first
// operands of each op that brings one.
static void NoteShown(struct ReplayStreamFacts *facts, u32 op, const volatile u8 *operands)
{
    if (op == REPLAY_OP_SEND_OUT || op == REPLAY_OP_SWITCH_IN || op == REPLAY_OP_ILLUSION_OFF)
        facts->shown[operands[0] & BIT_SIDE] |= 1u << operands[1];
}

// One instruction at byte at of the instructions, under the order rules.
static enum ReplayError ValidateOrderOf(struct ReplayStreamFacts *facts, const volatile u8 *instruction, u32 at, bool32 live)
{
    u8 *presence = facts->presence;
    u32 op = instruction[0];
    const volatile u8 *operands = instruction + REPLAY_INSTRUCTION_HEADER_SIZE;

    if (op == REPLAY_OP_INTRO)
        return (at == 0) ? REPLAY_ERROR_NONE : REPLAY_ERROR_ORDER;
    if (op == REPLAY_OP_SEND_OUT && !facts->introduced)
        return REPLAY_ERROR_ORDER;
    if (op == REPLAY_OP_TOGETHER)
        return ValidateTogether(instruction);
    if (op == REPLAY_OP_CHOOSE)
        return ValidateChooseOrder(presence, operands);
    if (op == REPLAY_OP_MON)
        return ValidateMonOrder(facts, operands, live);
    if (op == REPLAY_OP_DISGUISE)
        return ValidateDisguise(operands);
    // Rule 12 (#265).
    if (op == REPLAY_OP_PART_END)
        return live ? REPLAY_ERROR_NONE : REPLAY_ERROR_ORDER;
    // Rule 7. Rule 9 puts an instruction after every PRINT_WAIT.
    if (op == REPLAY_OP_PRINT_WAIT)
        return (operands[REPLAY_OP_PRINT_WAIT_SIZE] == REPLAY_OP_PRINT) ? REPLAY_ERROR_NONE : REPLAY_ERROR_ORDER;
    NoteShown(facts, op, operands);
    // The position is the first operand of SEND_OUT and SWITCH_IN.
    if (op == REPLAY_OP_SEND_OUT || op == REPLAY_OP_SWITCH_IN)
        return ValidateEntry(presence, op, operands[0]);
    if (IsInMask(REPLAY_ORDER_ON_FIELD_OPS, op))
        return ValidateOnField(presence, op, operands);
    return REPLAY_ERROR_NONE;
}

STATIC_ASSERT(sizeof(((struct ReplayStreamFacts *)NULL)->presence) == MAX_BATTLERS_COUNT, ReplayStreamFactsHoldEachPosition);
STATIC_ASSERT(sizeof(((struct ReplayStreamFacts *)NULL)->held) == REPLAY_STREAM_SIDE_COUNT, ReplayStreamFactsHoldEachSide);
STATIC_ASSERT(sizeof(((struct ReplayStreamFacts *)NULL)->shown) == REPLAY_STREAM_SIDE_COUNT, ReplayStreamFactsShowEachSide);

// The second pass, over instructions the first pass let through: each one keeps the order rules
// of replay_stream.h, from the facts the instructions before them left. The presence after the
// pass gives the positions whose battler is out after the last instruction, at END once it came.
static enum ReplayError ValidateOrder(const volatile u8 *stream, u32 from, u32 to, struct ReplayStreamFacts *facts)
{
    const volatile u8 *instructions = GetInstructions(stream);
    enum ReplayError error = REPLAY_ERROR_NONE;
    bool32 live = Replay_IsLive(stream);
    u32 at, position;

    if (from == 0)
        facts->introduced = (instructions[0] == REPLAY_OP_INTRO);
    for (at = from; at < to && error == REPLAY_ERROR_NONE; at += REPLAY_INSTRUCTION_HEADER_SIZE + instructions[at + 1])
        error = ValidateOrderOf(facts, instructions + at, at, live);
    facts->positionsOutAtEnd = 0;
    for (position = 0; position < ARRAY_COUNT(facts->presence); position++)
    {
        if (facts->presence[position] == PRESENCE_OUT)
            facts->positionsOutAtEnd |= 1u << position;
    }
    return error;
}

enum ReplayError Replay_ValidatePart(const volatile u8 *stream, u32 from, u32 to, struct ReplayStreamFacts *facts)
{
    enum ReplayError error = ValidateInstructions(stream, from, to, facts);

    if (error == REPLAY_ERROR_NONE)
        error = ValidateOrder(stream, from, to, facts);
    return error;
}

enum ReplayError Replay_ValidateStream(const volatile u8 *stream, u32 length, struct ReplayStreamFacts *facts)
{
    enum ReplayError error = ValidateHeader(stream, length);

    memset(facts, 0, sizeof(*facts));
    if (error == REPLAY_ERROR_NONE)
        error = ValidateTeams(stream, facts);
    if (error != REPLAY_ERROR_NONE)
        return error;
    // A single lacks its right positions; a double's have had no battler out yet.
    if (!Replay_IsDouble(stream))
    {
        facts->presence[REPLAY_POSITION_NEAR_RIGHT] = PRESENCE_LACKING;
        facts->presence[REPLAY_POSITION_FAR_RIGHT] = PRESENCE_LACKING;
    }
    return Replay_ValidatePart(stream, 0, Replay_ReadU32(stream + REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH), facts);
}

enum ReplayError Replay_Validate(const volatile u8 *stream, u32 length)
{
    struct ReplayStreamFacts facts;
    return Replay_ValidateStream(stream, length, &facts);
}
