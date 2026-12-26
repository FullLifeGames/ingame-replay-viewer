#include "global.h"
#include "battle.h"
#include "pokemon.h"
#include "random.h"
#include "test/replay_test.h"
#include "constants/characters.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// MON (#258): the party slot of a foe that a live battle shows for the first time. A random battle
// has no Team Preview, so the slot holds one of the filler mons that stand for the unseen ones
// (FillUnrevealedTeamMembers), and Team Preview leaves out a form, a gender or a shininess. The op
// builds the slot from its record and draws nothing; the next switch-in shows the mon.

#define FAR_SLOT(slot) (&gParties[B_TRAINER_OPPONENT_A][slot])

// The far side brings six and has shown its first.
static void StartBattle(void)
{
    ReplayStream_Live();
    ReplayStream_SetU8(ReplayStream_TrainerOffset(REPLAY_SIDE_FAR) + REPLAY_TRAINER_OFFSET_TEAM_SIZE, PARTY_SIZE);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

static void SwitchTo(u32 slot, u32 hp)
{
    ReplayStream_Withdraw(REPLAY_SIDE_FAR);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, slot, hp, REPLAY_STATUS_NONE);
}

// A level 77 female shiny Urshifu of 140 HP named ABC.
static void WriteUrshifu(u32 slot)
{
    static const u8 name[] = { CHAR_A, CHAR_B, CHAR_C, EOS };
    u32 i, at = ReplayStream_MonOp(REPLAY_SIDE_FAR, slot, SPECIES_URSHIFU_RAPID_STRIKE, 140);

    ReplayStream_SetU8(at + REPLAY_MON_OFFSET_LEVEL, 77);
    ReplayStream_SetU8(at + REPLAY_MON_OFFSET_GENDER, REPLAY_GENDER_FEMALE);
    ReplayStream_SetU8(at + REPLAY_MON_OFFSET_SHINY, TRUE);
    for (i = 0; i < REPLAY_MON_NICKNAME_LENGTH; i++)
        ReplayStream_SetU8(at + REPLAY_MON_OFFSET_NICKNAME + i, i < ARRAY_COUNT(name) ? name[i] : EOS);
}

static void ExpectUrshifu(const struct BattlePokemon *farMon, u32 slot, u32 hp)
{
    struct Pokemon *mon = FAR_SLOT(slot);
    u8 nickname[POKEMON_NAME_LENGTH + 1];

    GetMonData(mon, MON_DATA_NICKNAME, nickname);
    EXPECT_EQ(nickname[0], CHAR_A);
    EXPECT_EQ(nickname[2], CHAR_C);
    EXPECT_EQ(nickname[3], EOS);
    EXPECT_EQ(GetMonData(mon, MON_DATA_SPECIES), SPECIES_URSHIFU_RAPID_STRIKE);
    EXPECT_EQ(GetMonData(mon, MON_DATA_LEVEL), 77);
    EXPECT_EQ(GetMonData(mon, MON_DATA_MAX_HP), 140);
    EXPECT_EQ(GetMonData(mon, MON_DATA_HP), hp);
    EXPECT(GetMonData(mon, MON_DATA_IS_SHINY));
    EXPECT_EQ(GetMonGender(mon), MON_FEMALE);
    EXPECT_EQ(farMon->species, SPECIES_URSHIFU_RAPID_STRIKE);
    EXPECT_EQ(farMon->level, 77);
    EXPECT_EQ(farMon->maxHP, 140);
    EXPECT_EQ(farMon->hp, hp);
    EXPECT((bool32)farMon->isShiny);
    EXPECT(ReplayTest_IsPaletteBlended(REPLAY_POSITION_FAR, 0, 0));
    EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_POSITION_FAR));
}

REPLAY_TEST("MON gives an empty slot of the table its mon, which SWITCH_IN brings to the field")
{
    STREAM
    {
        StartBattle();
        WriteUrshifu(3);
        SwitchTo(3, 90);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { ExpectUrshifu(farMon, 3, 90); }
}

REPLAY_TEST("MON replaces the mon of the table that has not been on the field")
{
    STREAM
    {
        ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_URSHIFU, 100);
        StartBattle();
        WriteUrshifu(1);
        SwitchTo(1, 90);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { ExpectUrshifu(farMon, 1, 90); }
}

// Every entry takes the species and the shininess from the slot's record (Replay_PutMonOnField).
REPLAY_TEST("The mon of a MON comes back as its record at a later SWITCH_IN")
{
    STREAM
    {
        StartBattle();
        WriteUrshifu(3);
        SwitchTo(3, 90);
        SwitchTo(0, 100);
        SwitchTo(3, 80);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { ExpectUrshifu(farMon, 3, 80); }
}

REPLAY_TEST("MON goes to the near side's party for the near side")
{
    STREAM
    {
        StartBattle();
        ReplayStream_MonOp(REPLAY_SIDE_NEAR, 2, SPECIES_SKARMORY, 271);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][2], MON_DATA_SPECIES), SPECIES_SKARMORY);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][2], MON_DATA_HP), 271);
        EXPECT_EQ(GetMonData(FAR_SLOT(2), MON_DATA_SPECIES), SPECIES_WOBBUFFET);
    }
}

// The intro's row shows six balls, by the filler mons, and the party holds six after the MON.
REPLAY_TEST("MON draws nothing, and the foe's party holds six mons before and after it")
{
    STREAM
    {
        StartBattle();
        WriteUrshifu(3);
        ReplayStream_Turn(1);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_BallsAtOpStart(1, REPLAY_SIDE_FAR), PARTY_SIZE);
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), 1);
        EXPECT_EQ(CalculatePartyCount(B_TRAINER_OPPONENT_A), PARTY_SIZE);
        EXPECT_EQ(GetMonData(FAR_SLOT(3), MON_DATA_SPECIES), SPECIES_URSHIFU_RAPID_STRIKE);
        EXPECT_EQ(farMon->species, SPECIES_WOBBUFFET);
    }
}

// The personality comes from a generator of the slot's own, as the table's come from the replay's
// (test/replay_teams.c): the ROM and the module agree, whatever the shared generator did. A species
// with no gender takes one draw.
static void WriteMagnemite(void)
{
    StartBattle();
    ReplayStream_MonOp(REPLAY_SIDE_FAR, 3, SPECIES_MAGNEMITE, 100);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
}

static void ExpectSlotPersonality(void)
{
    rng_value_t rng = LocalRandomSeed(REPLAY_PERSONALITY_SEED + 1 + REPLAY_SIDE_FAR * PARTY_SIZE + 3);
    u32 personality = LocalRandom32(&rng);

    EXPECT_EQ(GetMonData(FAR_SLOT(3), MON_DATA_PERSONALITY), personality);
}

REPLAY_TEST("MON's personality comes from its slot's generator after one state of the shared one")
{
    STREAM
    {
        gRngValue = LocalRandomSeed(1);
        WriteMagnemite();
    }
    THEN { ExpectSlotPersonality(); }
}

REPLAY_TEST("MON's personality comes from its slot's generator after another state of the shared one")
{
    STREAM
    {
        gRngValue = LocalRandomSeed(2);
        Random32();
        WriteMagnemite();
    }
    THEN { ExpectSlotPersonality(); }
}

// A foe's Zoroark is unseen until its disguise ends: MON gives a free slot its record, and
// ILLUSION_OFF names that slot (#258).
REPLAY_TEST("MON's Zoroark takes the foe's position when ILLUSION_OFF names its slot")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartBattle();
        // The balls' colour fade runs on for a few frames after the last send-out.
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
        ReplayStream_MonOp(REPLAY_SIDE_FAR, 3, SPECIES_ZOROARK, 140);
        ReplayStream_IllusionOff(REPLAY_SIDE_FAR, 3);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT_EQ(gBattlerPartyIndexes[battler], 3);
        EXPECT_EQ(farMon->species, SPECIES_ZOROARK);
        EXPECT_EQ(farMon->maxHP, 140);
        EXPECT_EQ(farMon->hp, 100);
        EXPECT_EQ(gBattleSpritesDataPtr->battlerData[battler].transformSpecies, SPECIES_ZOROARK);
        EXPECT(ReplayTest_IsPaletteOfMon(battler, FAR_SLOT(3), 0, 0));
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_POSITION_FAR));
    }
}
