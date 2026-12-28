#include "global.h"
#include "pokemon.h"
#include "string_util.h"
#include "test/replay_test.h"
#include "constants/characters.h"
#include "constants/species.h"
#include "constants/trainers.h"

// The stream writer of the REPLAY_TEST bodies (#7), a second encoder for the tests only: it writes
// the format of replay_stream.h into a 4 KiB buffer, and the spec of src/gen3/stream/format.ts
// keeps the numbers equal on both sides.

#define STREAM_CAPACITY 0x1000
#define STREAM_PARTS    8

static EWRAM_DATA u8 sStream[STREAM_CAPACITY] = {0};
static EWRAM_DATA u32 sStreamLength = 0;
static EWRAM_DATA u32 sPartLengths[STREAM_PARTS] = {0};
static EWRAM_DATA u32 sPartCount = 0;

static u8 *Reserve(u32 size)
{
    u8 *at = &sStream[sStreamLength];

    if (size > STREAM_CAPACITY - sStreamLength)
        Test_ExitWithResult(TEST_RESULT_INVALID, SourceLine(0), "%s:%d: the test stream is longer than %d bytes", gTestRunnerState.test->filename, SourceLine(0), STREAM_CAPACITY);
    sStreamLength += size;
    return at;
}

void ReplayStream_SetU8(u32 offset, u32 value)
{
    sStream[offset] = value;
}

void ReplayStream_SetU16(u32 offset, u32 value)
{
    sStream[offset] = value;
    sStream[offset + 1] = value >> 8;
}

void ReplayStream_SetU32(u32 offset, u32 value)
{
    ReplayStream_SetU16(offset, value);
    ReplayStream_SetU16(offset + 2, value >> 16);
}

u32 ReplayStream_TrainerOffset(u32 side)
{
    return REPLAY_STREAM_TRAINERS_OFFSET + side * REPLAY_TRAINER_SIZE;
}

u32 ReplayStream_MonOffset(u32 side, u32 slot)
{
    return REPLAY_STREAM_MONS_OFFSET + (side * REPLAY_STREAM_PARTY_SIZE + slot) * REPLAY_MON_SIZE;
}

static void WriteName(u8 *dest, const u8 *name, u32 capacity)
{
    u32 i;

    for (i = 0; i < capacity; i++)
        dest[i] = EOS;
    for (i = 0; i + 1 < capacity && name[i] != EOS; i++)
        dest[i] = name[i];
}

void ReplayStream_Trainer(u32 side, const u8 *name, u32 trainerPic)
{
    u8 *trainer = &sStream[ReplayStream_TrainerOffset(side)];

    WriteName(trainer + REPLAY_TRAINER_OFFSET_NAME, name, REPLAY_TRAINER_NAME_LENGTH);
    ReplayStream_SetU16(ReplayStream_TrainerOffset(side) + REPLAY_TRAINER_OFFSET_TRAINER_PIC, trainerPic);
    trainer[REPLAY_TRAINER_OFFSET_TEAM_SIZE] = 1;
    trainer[REPLAY_TRAINER_OFFSET_REVEALED] = 1;
}

// A mon's record at byte at of the stream: level 100, male, not shiny, named as its species.
static void WriteRecord(u32 at, u32 species, u32 maxHp)
{
    ReplayStream_SetU16(at + REPLAY_MON_OFFSET_SPECIES, species);
    ReplayStream_SetU16(at + REPLAY_MON_OFFSET_MAX_HP, maxHp);
    sStream[at + REPLAY_MON_OFFSET_LEVEL] = MAX_LEVEL;
    sStream[at + REPLAY_MON_OFFSET_GENDER] = REPLAY_GENDER_MALE;
    sStream[at + REPLAY_MON_OFFSET_SHINY] = FALSE;
    WriteName(&sStream[at + REPLAY_MON_OFFSET_NICKNAME], GetSpeciesName(species), REPLAY_MON_NICKNAME_LENGTH);
}

void ReplayStream_Mon(u32 side, u32 slot, u32 species, u32 maxHp)
{
    WriteRecord(ReplayStream_MonOffset(side, slot), species, maxHp);
}

void ReplayStream_Begin(void)
{
    memset(sStream, 0, sizeof(sStream));
    sStreamLength = REPLAY_STREAM_TABLES_END;
    sPartCount = 0;
    ReplayStream_SetU16(REPLAY_STREAM_OFFSET_VERSION, REPLAY_STREAM_VERSION);
    ReplayStream_SetU16(REPLAY_STREAM_OFFSET_HEADER_SIZE, REPLAY_STREAM_HEADER_SIZE);
    sStream[REPLAY_STREAM_OFFSET_TRAINER_SIZE] = REPLAY_TRAINER_SIZE;
    sStream[REPLAY_STREAM_OFFSET_MON_SIZE] = REPLAY_MON_SIZE;
    ReplayStream_SetU32(REPLAY_STREAM_OFFSET_INSTRUCTIONS_OFFSET, REPLAY_STREAM_TABLES_END);
    ReplayStream_SetU32(REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH, 0);
    ReplayStream_Background(REPLAY_BACKGROUND_FRONTIER);
    ReplayStream_Trainer(REPLAY_SIDE_NEAR, COMPOUND_STRING("NEAR"), TRAINER_PIC_BRENDAN);
    ReplayStream_Trainer(REPLAY_SIDE_FAR, COMPOUND_STRING("FAR"), TRAINER_PIC_MAY);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_WOBBUFFET, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_WOBBUFFET, 100);
}

void ReplayStream_Double(void)
{
    ReplayStream_SetU8(REPLAY_STREAM_OFFSET_BATTLE_TYPE, REPLAY_BATTLE_TYPE_DOUBLE);
}

void ReplayStream_Live(void)
{
    sStream[REPLAY_STREAM_OFFSET_FLAGS] |= REPLAY_STREAM_FLAG_LIVE;
}

void ReplayStream_HpNumbers(void)
{
    sStream[REPLAY_STREAM_OFFSET_FLAGS] |= REPLAY_STREAM_FLAG_HP_NUMBERS;
}

void ReplayStream_Background(u32 background)
{
    ReplayStream_SetU8(REPLAY_STREAM_OFFSET_BACKGROUND, background);
}

// The held instructions' length after each part of a live stream, in the order the runner raises
// the header's length to them.
static void MarkPart(u32 length)
{
    if (sPartCount >= STREAM_PARTS)
        Test_ExitWithResult(TEST_RESULT_INVALID, SourceLine(0), "%s:%d: the test stream has more than %d parts", gTestRunnerState.test->filename, SourceLine(0), STREAM_PARTS);
    sPartLengths[sPartCount++] = length;
}

void ReplayStream_Part(void)
{
    MarkPart(sStreamLength - REPLAY_STREAM_TABLES_END);
}

void ReplayStream_PartOfLength(u32 length)
{
    MarkPart(length);
}

void ReplayStream_PartPastRoom(void)
{
    MarkPart(STREAM_CAPACITY - REPLAY_STREAM_TABLES_END + 1);
}

u32 ReplayStream_PartCount(void)
{
    return sPartCount;
}

u32 ReplayStream_PartLength(u32 n)
{
    return sPartLengths[n];
}

u32 ReplayStream_Room(void)
{
    return STREAM_CAPACITY;
}

void ReplayStream_Op(u32 op, u32 size, const u8 *operands)
{
    u8 *at = Reserve(REPLAY_INSTRUCTION_HEADER_SIZE + size);

    at[0] = op;
    at[1] = size;
    if (size != 0)
        memcpy(at + REPLAY_INSTRUCTION_HEADER_SIZE, operands, size);
    ReplayStream_SetU32(REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH, sStreamLength - REPLAY_STREAM_TABLES_END);
}

void ReplayStream_End(u32 outcome)
{
    const u8 operands[REPLAY_OP_END_SIZE] = { outcome };
    ReplayStream_Op(REPLAY_OP_END, REPLAY_OP_END_SIZE, operands);
}

void ReplayStream_PartEnd(void)
{
    ReplayStream_Op(REPLAY_OP_PART_END, REPLAY_OP_PART_END_SIZE, NULL);
}

void ReplayStream_Turn(u32 number)
{
    const u8 operands[REPLAY_OP_TURN_SIZE] = { number, number >> 8 };
    ReplayStream_Op(REPLAY_OP_TURN, REPLAY_OP_TURN_SIZE, operands);
}

void ReplayStream_Print(const u8 *text)
{
    u32 size = StringLength(text) + 1;

    if (size > REPLAY_PRINT_MAX_SIZE)
        Test_ExitWithResult(TEST_RESULT_INVALID, SourceLine(0), "%s:%d: a PRINT text is longer than %d bytes", gTestRunnerState.test->filename, SourceLine(0), REPLAY_PRINT_MAX_SIZE);
    ReplayStream_Op(REPLAY_OP_PRINT, size, text);
}

void ReplayStream_Intro(void)
{
    ReplayStream_Op(REPLAY_OP_INTRO, REPLAY_OP_INTRO_SIZE, NULL);
}

void ReplayStream_SendOut(u32 side, u32 slot, u32 hp, u32 status)
{
    const u8 operands[REPLAY_OP_SEND_OUT_SIZE] = { side, slot, hp, hp >> 8, status };
    ReplayStream_Op(REPLAY_OP_SEND_OUT, REPLAY_OP_SEND_OUT_SIZE, operands);
}

void ReplayStream_Move(u32 userSide, u32 targetSide, u32 move)
{
    ReplayStream_MoveOnAnimTurn(userSide, targetSide, move, 0);
}

void ReplayStream_MoveOnAnimTurn(u32 userSide, u32 targetSide, u32 move, u32 animTurn)
{
    const u8 operands[REPLAY_OP_MOVE_SIZE] = { userSide, targetSide, move, move >> 8, animTurn };
    ReplayStream_Op(REPLAY_OP_MOVE, REPLAY_OP_MOVE_SIZE, operands);
}

void ReplayStream_Hit(u32 side, u32 effectiveness)
{
    const u8 operands[REPLAY_OP_HIT_SIZE] = { side, effectiveness };
    ReplayStream_Op(REPLAY_OP_HIT, REPLAY_OP_HIT_SIZE, operands);
}

void ReplayStream_Hp(u32 side, u32 hp)
{
    const u8 operands[REPLAY_OP_HP_SIZE] = { side, hp, hp >> 8 };
    ReplayStream_Op(REPLAY_OP_HP, REPLAY_OP_HP_SIZE, operands);
}

void ReplayStream_Faint(u32 side)
{
    const u8 operands[REPLAY_OP_FAINT_SIZE] = { side };
    ReplayStream_Op(REPLAY_OP_FAINT, REPLAY_OP_FAINT_SIZE, operands);
}

void ReplayStream_MaxHp(u32 side, u32 slot, u32 maxHp, u32 hp)
{
    const u8 operands[REPLAY_OP_MAX_HP_SIZE] = { side, slot, maxHp, maxHp >> 8, hp, hp >> 8 };
    ReplayStream_Op(REPLAY_OP_MAX_HP, REPLAY_OP_MAX_HP_SIZE, operands);
}

void ReplayStream_Withdraw(u32 side)
{
    const u8 operands[REPLAY_OP_WITHDRAW_SIZE] = { side };
    ReplayStream_Op(REPLAY_OP_WITHDRAW, REPLAY_OP_WITHDRAW_SIZE, operands);
}

void ReplayStream_SwitchIn(u32 side, u32 slot, u32 hp, u32 status)
{
    const u8 operands[REPLAY_OP_SWITCH_IN_SIZE] = { side, slot, hp, hp >> 8, status };
    ReplayStream_Op(REPLAY_OP_SWITCH_IN, REPLAY_OP_SWITCH_IN_SIZE, operands);
}

void ReplayStream_Status(u32 side, u32 slot, u32 status)
{
    const u8 operands[REPLAY_OP_STATUS_SIZE] = { side, slot, status };
    ReplayStream_Op(REPLAY_OP_STATUS, REPLAY_OP_STATUS_SIZE, operands);
}

void ReplayStream_Stat(u32 side, u32 stat, s32 stages, u32 arrows)
{
    const u8 operands[REPLAY_OP_STAT_SIZE] = { side, stat, (u8)stages, arrows };
    ReplayStream_Op(REPLAY_OP_STAT, REPLAY_OP_STAT_SIZE, operands);
}

void ReplayStream_Anim(u32 side, u32 anim)
{
    const u8 operands[REPLAY_OP_ANIM_SIZE] = { side, anim };
    ReplayStream_Op(REPLAY_OP_ANIM, REPLAY_OP_ANIM_SIZE, operands);
}

void ReplayStream_Weather(u32 weather)
{
    const u8 operands[REPLAY_OP_WEATHER_SIZE] = { weather };
    ReplayStream_Op(REPLAY_OP_WEATHER, REPLAY_OP_WEATHER_SIZE, operands);
}

void ReplayStream_Terrain(u32 terrain)
{
    const u8 operands[REPLAY_OP_TERRAIN_SIZE] = { terrain };
    ReplayStream_Op(REPLAY_OP_TERRAIN, REPLAY_OP_TERRAIN_SIZE, operands);
}

void ReplayStream_Volatile(u32 side, u32 volatileId, bool32 on)
{
    const u8 operands[REPLAY_OP_VOLATILE_SIZE] = { side, volatileId, on };
    ReplayStream_Op(REPLAY_OP_VOLATILE, REPLAY_OP_VOLATILE_SIZE, operands);
}

void ReplayStream_Ability(u32 side, u32 ability, bool32 show)
{
    const u8 operands[REPLAY_OP_ABILITY_SIZE] = { side, ability, ability >> 8, show };
    ReplayStream_Op(REPLAY_OP_ABILITY, REPLAY_OP_ABILITY_SIZE, operands);
}

void ReplayStream_Item(u32 side, u32 slot, u32 item)
{
    const u8 operands[REPLAY_OP_ITEM_SIZE] = { side, slot, item, item >> 8 };
    ReplayStream_Op(REPLAY_OP_ITEM, REPLAY_OP_ITEM_SIZE, operands);
}

void ReplayStream_ItemPopUp(u32 side, u32 item)
{
    const u8 operands[REPLAY_OP_ITEM_POP_UP_SIZE] = { side, item, item >> 8, TRUE };
    ReplayStream_Op(REPLAY_OP_ITEM_POP_UP, REPLAY_OP_ITEM_POP_UP_SIZE, operands);
}

void ReplayStream_ItemPopUpNoFlush(u32 side, u32 item)
{
    const u8 operands[REPLAY_OP_ITEM_POP_UP_SIZE] = { side, item, item >> 8, FALSE };
    ReplayStream_Op(REPLAY_OP_ITEM_POP_UP, REPLAY_OP_ITEM_POP_UP_SIZE, operands);
}

void ReplayStream_TrapTurn(u32 side, u32 move)
{
    const u8 operands[REPLAY_OP_TRAP_TURN_SIZE] = { side, move, move >> 8 };
    ReplayStream_Op(REPLAY_OP_TRAP_TURN, REPLAY_OP_TRAP_TURN_SIZE, operands);
}

void ReplayStream_FlushTextBox(void)
{
    ReplayStream_Op(REPLAY_OP_FLUSH_TEXT_BOX, REPLAY_OP_FLUSH_TEXT_BOX_SIZE, NULL);
}

void ReplayStream_FormChange(u32 side, u32 species)
{
    ReplayStream_FormChangeAs(side, species, REPLAY_FORM_LOOK_CHANGE, FALSE);
}

void ReplayStream_FormChangeAs(u32 side, u32 species, u32 look, bool32 lasting)
{
    const u8 operands[REPLAY_OP_FORM_CHANGE_SIZE] = { side, species, species >> 8, look, lasting };
    ReplayStream_Op(REPLAY_OP_FORM_CHANGE, REPLAY_OP_FORM_CHANGE_SIZE, operands);
}

void ReplayStream_MegaEvolve(u32 side, u32 species)
{
    const u8 operands[REPLAY_OP_MEGA_EVOLVE_SIZE] = { side, species, species >> 8 };
    ReplayStream_Op(REPLAY_OP_MEGA_EVOLVE, REPLAY_OP_MEGA_EVOLVE_SIZE, operands);
}

void ReplayStream_ZPower(u32 side)
{
    const u8 operands[REPLAY_OP_Z_POWER_SIZE] = { side };
    ReplayStream_Op(REPLAY_OP_Z_POWER, REPLAY_OP_Z_POWER_SIZE, operands);
}

void ReplayStream_Dynamax(u32 side)
{
    const u8 operands[REPLAY_OP_DYNAMAX_SIZE] = { side };
    ReplayStream_Op(REPLAY_OP_DYNAMAX, REPLAY_OP_DYNAMAX_SIZE, operands);
}

void ReplayStream_DynamaxEnd(u32 side)
{
    const u8 operands[REPLAY_OP_DYNAMAX_END_SIZE] = { side };
    ReplayStream_Op(REPLAY_OP_DYNAMAX_END, REPLAY_OP_DYNAMAX_END_SIZE, operands);
}

void ReplayStream_Together(u32 count)
{
    const u8 operands[REPLAY_OP_TOGETHER_SIZE] = { count };
    ReplayStream_Op(REPLAY_OP_TOGETHER, REPLAY_OP_TOGETHER_SIZE, operands);
}

void ReplayStream_IllusionOff(u32 side, u32 slot)
{
    const u8 operands[REPLAY_OP_ILLUSION_OFF_SIZE] = { side, slot };
    ReplayStream_Op(REPLAY_OP_ILLUSION_OFF, REPLAY_OP_ILLUSION_OFF_SIZE, operands);
}

u32 ReplayStream_MonOp(u32 side, u32 slot, u32 species, u32 maxHp)
{
    const u8 operands[REPLAY_OP_MON_SIZE] = { side, slot };
    u32 record = sStreamLength + REPLAY_INSTRUCTION_HEADER_SIZE + REPLAY_MON_OP_OFFSET_MON;

    ReplayStream_Op(REPLAY_OP_MON, REPLAY_OP_MON_SIZE, operands);
    WriteRecord(record, species, maxHp);
    return record;
}

void ReplayStream_Disguise(u32 side, u32 slot)
{
    const u8 operands[REPLAY_OP_DISGUISE_SIZE] = { side, slot };
    ReplayStream_Op(REPLAY_OP_DISGUISE, REPLAY_OP_DISGUISE_SIZE, operands);
}

static void WriteMovePlaces(u8 *places, const struct ReplayStreamChooseMove *moves)
{
    u8 *place;
    u32 i;

    for (i = 0; i < REPLAY_CHOOSE_MOVE_COUNT; i++)
    {
        place = &places[i * REPLAY_CHOOSE_MOVE_SIZE];
        place[REPLAY_CHOOSE_MOVE_OFFSET_MOVE] = moves[i].move;
        place[REPLAY_CHOOSE_MOVE_OFFSET_MOVE + 1] = moves[i].move >> 8;
        place[REPLAY_CHOOSE_MOVE_OFFSET_PP] = moves[i].pp;
        place[REPLAY_CHOOSE_MOVE_OFFSET_MAX_PP] = moves[i].maxPp;
    }
}

void ReplayStream_Set(u32 side, u32 slot, const struct ReplayStreamSet *set)
{
    u8 operands[REPLAY_OP_SET_SIZE];
    u32 i;

    operands[REPLAY_SET_OFFSET_SIDE] = side;
    operands[REPLAY_SET_OFFSET_SLOT] = slot;
    for (i = 0; i < ARRAY_COUNT(set->stats); i++)
    {
        operands[REPLAY_SET_OFFSET_STATS + 2 * i] = set->stats[i];
        operands[REPLAY_SET_OFFSET_STATS + 2 * i + 1] = set->stats[i] >> 8;
    }
    WriteMovePlaces(&operands[REPLAY_SET_OFFSET_MOVES], set->moves);
    ReplayStream_Op(REPLAY_OP_SET, REPLAY_OP_SET_SIZE, operands);
}

void ReplayStream_Pause(u32 wait, u32 lead)
{
    const u8 operands[REPLAY_OP_PAUSE_SIZE] = { wait, lead };
    ReplayStream_Op(REPLAY_OP_PAUSE, REPLAY_OP_PAUSE_SIZE, operands);
}

void ReplayStream_PrintWait(u32 wait)
{
    const u8 operands[REPLAY_OP_PRINT_WAIT_SIZE] = { wait };
    ReplayStream_Op(REPLAY_OP_PRINT_WAIT, REPLAY_OP_PRINT_WAIT_SIZE, operands);
}

void ReplayStream_ShowMon(u32 side)
{
    const u8 operands[REPLAY_OP_SHOW_MON_SIZE] = { side };
    ReplayStream_Op(REPLAY_OP_SHOW_MON, REPLAY_OP_SHOW_MON_SIZE, operands);
}

void ReplayStream_Tera(u32 side, u32 teraType)
{
    const u8 operands[REPLAY_OP_TERA_SIZE] = { side, teraType };
    ReplayStream_Op(REPLAY_OP_TERA, REPLAY_OP_TERA_SIZE, operands);
}

void ReplayStream_MoveType(u32 type)
{
    const u8 operands[REPLAY_OP_MOVE_TYPE_SIZE] = { type };
    ReplayStream_Op(REPLAY_OP_MOVE_TYPE, REPLAY_OP_MOVE_TYPE_SIZE, operands);
}

void ReplayStream_Choose(u32 position, const struct ReplayStreamChoose *choose)
{
    u8 operands[REPLAY_OP_CHOOSE_SIZE];

    operands[REPLAY_CHOOSE_OFFSET_MENU] = choose->menu;
    WriteMovePlaces(&operands[REPLAY_CHOOSE_OFFSET_MOVES], choose->moves);
    operands[REPLAY_CHOOSE_OFFSET_GIMMICK] = choose->gimmick;
    operands[REPLAY_CHOOSE_OFFSET_TRAPPED] = choose->trapped;
    memcpy(&operands[REPLAY_CHOOSE_OFFSET_ORDER], choose->order, REPLAY_STREAM_PARTY_SIZE);
    operands[REPLAY_CHOOSE_OFFSET_POSITION] = position;
    operands[REPLAY_CHOOSE_OFFSET_TAKEN] = choose->taken;
    operands[REPLAY_CHOOSE_OFFSET_BACK] = choose->back;
    operands[REPLAY_CHOOSE_OFFSET_GIMMICK_VALUE] = choose->gimmickValue;
    operands[REPLAY_CHOOSE_OFFSET_GIMMICK_VALUE + 1] = choose->gimmickValue >> 8;
    operands[REPLAY_CHOOSE_OFFSET_GIGANTAMAX] = choose->gigantamax;
    ReplayStream_Op(REPLAY_OP_CHOOSE, REPLAY_OP_CHOOSE_SIZE, operands);
}

const u8 *ReplayStream_Data(void)
{
    return sStream;
}

u32 ReplayStream_Length(void)
{
    return sStreamLength;
}
