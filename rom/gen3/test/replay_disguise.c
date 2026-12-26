#include "global.h"
#include "battle.h"
#include "battle_gimmick.h"
#include "battle_terastal.h"
#include "battle_util.h"
#include "graphics.h"
#include "palette.h"
#include "pokemon.h"
#include "test/replay_test.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/rgb.h"
#include "constants/species.h"

// DISGUISE (#258): the player's own Zoroark. The player sees its real slot, HP and moves in the
// menus, so it plays by its own party slot, and the mon it copies shows by the game's own Illusion
// state, which the op sets for the entry right after it. A foe's disguise plays by the copied slot
// (test/replay_illusion.c). The disguise goes with ILLUSION_OFF, a faint or a withdrawal.

#define NEAR REPLAY_POSITION_NEAR
#define NEAR_RIGHT REPLAY_POSITION_NEAR_RIGHT
#define FAR REPLAY_POSITION_FAR
#define SLOT(slot) (&gParties[B_TRAINER_PLAYER][slot])

#define ZOROARK_HP 219
#define LATIOS_HP  301
// The copied mon's level differs from Zoroark's, so that a box drawn from its slot shows.
#define LATIOS_LEVEL 80

// Zoroark, Latios and Starmie.
static void WriteParty(void)
{
    ReplayStream_HpNumbers();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_ZOROARK, ZOROARK_HP);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_LATIOS, LATIOS_HP);
    ReplayStream_SetU8(ReplayStream_MonOffset(REPLAY_SIDE_NEAR, 1) + REPLAY_MON_OFFSET_LEVEL, LATIOS_LEVEL);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 2, SPECIES_STARMIE, 261);
}

// The same party and the foe's lead, before the near one's.
static void WriteTeam(void)
{
    WriteParty();
    ReplayStream_Intro();
    ReplayStream_SendOut(FAR, 0, 100, REPLAY_STATUS_NONE);
}

// Zoroark leads as Latios. The op behind this is number DISGUISED_OPS.
#define DISGUISED_OPS 4
static void StartDisguised(void)
{
    WriteTeam();
    ReplayStream_Disguise(NEAR, 1);
    ReplayStream_SendOut(NEAR, 0, ZOROARK_HP, REPLAY_STATUS_NONE);
}

static void End(void)
{
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
}

// The battler plays by slot 0, Zoroark's, and shows the mon of slot.
static void ExpectDisguisedAs(u32 battler, u32 slot)
{
    EXPECT_EQ(gBattlerPartyIndexes[battler], 0);
    EXPECT_EQ(gBattleMons[battler].species, SPECIES_ZOROARK);
    EXPECT_EQ(gBattleStruct->illusion[battler].state, ILLUSION_ON);
    EXPECT(GetIllusionMonPtr(battler) == SLOT(slot));
    EXPECT(ReplayTest_IsPaletteOfMon(battler, SLOT(slot), 0, 0));
    EXPECT(ReplayTest_IsHealthboxCurrent(GetBattlerPosition(battler)));
}

static void ExpectNoDisguise(u32 battler, u32 slot)
{
    EXPECT_EQ(gBattlerPartyIndexes[battler], slot);
    EXPECT_EQ(gBattleStruct->illusion[battler].state, ILLUSION_OFF);
    EXPECT(GetIllusionMonPtr(battler) == NULL);
    EXPECT(ReplayTest_IsPaletteOfMon(battler, SLOT(slot), 0, 0));
    EXPECT(ReplayTest_IsHealthboxCurrent(GetBattlerPosition(battler)));
}

// The party slot is Zoroark's own again after an animation that drew the copied mon.
static void ExpectZoroarksSlot(u32 hp, u32 maxHp)
{
    u8 nickname[POKEMON_NAME_LENGTH + 1];

    GetMonData(SLOT(0), MON_DATA_NICKNAME, nickname);
    EXPECT_EQ(nickname[0], GetSpeciesName(SPECIES_ZOROARK)[0]);
    EXPECT_EQ(GetMonData(SLOT(0), MON_DATA_SPECIES), SPECIES_ZOROARK);
    EXPECT_NE(GetMonData(SLOT(0), MON_DATA_PERSONALITY), GetMonData(SLOT(1), MON_DATA_PERSONALITY));
    EXPECT_EQ(GetMonData(SLOT(0), MON_DATA_HP), hp);
    EXPECT_EQ(GetMonData(SLOT(0), MON_DATA_MAX_HP), maxHp);
    EXPECT_EQ(GetMonData(SLOT(0), MON_DATA_LEVEL), MAX_LEVEL);
    EXPECT_EQ(GetMonData(SLOT(1), MON_DATA_SPECIES), SPECIES_LATIOS);
    EXPECT_EQ(GetMonData(SLOT(1), MON_DATA_HP), LATIOS_HP);
}

REPLAY_TEST("DISGUISE before SEND_OUT shows the copied mon at Zoroark's own slot")
{
    STREAM
    {
        StartDisguised();
        End();
    }
    THEN { ExpectDisguisedAs(NEAR, 1); }
}

REPLAY_TEST("DISGUISE before SWITCH_IN shows the copied mon at Zoroark's own slot")
{
    STREAM
    {
        WriteTeam();
        ReplayStream_SendOut(NEAR, 2, 261, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(NEAR);
        ReplayStream_Disguise(NEAR, 1);
        ReplayStream_SwitchIn(NEAR, 0, ZOROARK_HP, REPLAY_STATUS_NONE);
        End();
    }
    THEN { ExpectDisguisedAs(NEAR, 1); }
}

REPLAY_TEST("HP and STATUS under a DISGUISE go to Zoroark's slot")
{
    STREAM
    {
        StartDisguised();
        ReplayStream_Hp(NEAR, 100);
        ReplayStream_Status(NEAR, 0, REPLAY_STATUS_BRN);
        End();
    }
    THEN
    {
        ExpectDisguisedAs(NEAR, 1);
        EXPECT_EQ(nearMon->hp, 100);
        EXPECT_EQ(nearMon->maxHP, ZOROARK_HP);
        ExpectZoroarksSlot(100, ZOROARK_HP);
        EXPECT_EQ(GetMonData(SLOT(0), MON_DATA_STATUS), STATUS1_BURN);
        EXPECT_EQ(GetMonData(SLOT(1), MON_DATA_STATUS), 0);
    }
}

REPLAY_TEST("ILLUSION_OFF with Zoroark's own slot ends a DISGUISE in place")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartDisguised();
        ReplayStream_Hp(NEAR, 100);
        ReplayStream_IllusionOff(NEAR, 0);
        End();
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ILLUSION_OFF, nearMon); }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT_EQ(ReplayTest_DisguiseAtOpStart(DISGUISED_OPS + 1, NEAR), SPECIES_LATIOS);
        ExpectNoDisguise(NEAR, 0);
        ExpectZoroarksSlot(100, ZOROARK_HP);
        EXPECT_EQ(gBattleSpritesDataPtr->battlerData[NEAR].transformSpecies, SPECIES_ZOROARK);
    }
}

REPLAY_TEST("ILLUSION_OFF ends a DISGUISE behind a substitute, and the doll comes back")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartDisguised();
        ReplayStream_Volatile(NEAR, REPLAY_VOLATILE_SUBSTITUTE, TRUE);
        ReplayStream_IllusionOff(NEAR, 0);
        End();
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_SWAP_FROM_SUBSTITUTE, nearMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ILLUSION_OFF, nearMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_SWAP_TO_SUBSTITUTE, nearMon);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT_EQ(ReplayTest_DisguiseAtOpStart(DISGUISED_OPS + 1, NEAR), SPECIES_LATIOS);
        EXPECT_EQ(gBattleStruct->illusion[NEAR].state, ILLUSION_OFF);
        EXPECT(ReplayTest_IsHealthboxCurrent(NEAR));
        for (u32 i = 0; i < 16; i++)
            EXPECT_EQ(gPlttBufferUnfaded[OBJ_PLTT_ID(NEAR) + i], gBattleAnimSpritePal_Substitute[i]);
    }
}

// The copied mon keeps its HP, and it comes in as itself.
REPLAY_TEST("A faint under a DISGUISE takes Zoroark's HP and ends the disguise")
{
    STREAM
    {
        StartDisguised();
        ReplayStream_Hp(NEAR, 0);
        ReplayStream_Faint(NEAR);
        ReplayStream_SwitchIn(NEAR, 1, LATIOS_HP, REPLAY_STATUS_NONE);
        End();
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_DisguiseAtOpStart(DISGUISED_OPS + 1, NEAR), SPECIES_LATIOS);
        EXPECT_EQ(ReplayTest_DisguiseAtOpStart(DISGUISED_OPS + 2, NEAR), SPECIES_NONE);
        ExpectNoDisguise(NEAR, 1);
        ExpectZoroarksSlot(0, ZOROARK_HP);
    }
}

REPLAY_TEST("A WITHDRAW ends a DISGUISE, and Zoroark comes back without one")
{
    STREAM
    {
        StartDisguised();
        ReplayStream_Withdraw(NEAR);
        ReplayStream_SwitchIn(NEAR, 2, 261, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(NEAR);
        ReplayStream_SwitchIn(NEAR, 0, ZOROARK_HP, REPLAY_STATUS_NONE);
        End();
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_DisguiseAtOpStart(DISGUISED_OPS, NEAR), SPECIES_LATIOS);
        EXPECT_EQ(ReplayTest_DisguiseAtOpStart(DISGUISED_OPS + 1, NEAR), SPECIES_NONE);
        ExpectNoDisguise(NEAR, 0);
    }
}

REPLAY_TEST("A later DISGUISE copies another mon")
{
    STREAM
    {
        StartDisguised();
        ReplayStream_Withdraw(NEAR);
        ReplayStream_Disguise(NEAR, 2);
        ReplayStream_SwitchIn(NEAR, 0, ZOROARK_HP, REPLAY_STATUS_NONE);
        End();
    }
    THEN { ExpectDisguisedAs(NEAR, 2); }
}

// The left SEND_OUT throws both balls, so both mons show then.
REPLAY_TEST("Double: DISGUISE of the right mon's SEND_OUT, and Ally Switch takes it along")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        ReplayStream_Double();
        ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
        WriteParty();
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_Disguise(NEAR_RIGHT, 1);
        ReplayStream_SendOut(NEAR_RIGHT, 0, ZOROARK_HP, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(NEAR, 2, 261, REPLAY_STATUS_NONE);
        ReplayStream_Move(NEAR, NEAR, MOVE_ALLY_SWITCH);
        End();
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT_EQ(ReplayTest_DisguiseAtOpStart(6, NEAR_RIGHT), SPECIES_LATIOS);
        EXPECT_EQ(ReplayTest_DisguiseAtOpStart(6, NEAR), SPECIES_NONE);
        ExpectDisguisedAs(NEAR, 1);
        ExpectNoDisguise(NEAR_RIGHT, 2);
    }
}

REPLAY_TEST("Double: a DISGUISE is for the entry right behind it, and the left mon with Illusion has none")
{
    STREAM
    {
        ReplayStream_Double();
        ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
        WriteParty();
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 3, SPECIES_ZORUA, 100);
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 4, SPECIES_WYNAUT, 100);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_Disguise(NEAR_RIGHT, 1);
        ReplayStream_SendOut(NEAR_RIGHT, 0, ZOROARK_HP, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(NEAR, 3, 100, REPLAY_STATUS_NONE);
        // The balls' colour fade runs on for a few frames after the last send-out.
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
        End();
    }
    THEN
    {
        ExpectDisguisedAs(NEAR_RIGHT, 1);
        ExpectNoDisguise(NEAR, 3);
    }
}

// The battle's sprites and boxes load again when the party list closes (ReshowBattleScreenAfterMenu),
// and the list has moved the party's mons about in the meantime (OpenPartyMenuInBattle).
REPLAY_TEST("DISGUISE stands after the party list closes over it")
{
    static const u16 keys[] = {
        DPAD_DOWN, A_BUTTON, REPLAY_TEST_KEY_LOOK(0), B_BUTTON, REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_CLOSE(1),
    };
    struct ReplayStreamChoose choose = { .menu = REPLAY_CHOOSE_MENU_TURN, .moves = { { MOVE_TACKLE, 35, 35 } }, .order = { 0, 2, 1, 3, 4, 5 }, .taken = REPLAY_CHOOSE_TAKEN_NONE };

    STREAM
    {
        StartDisguised();
        ReplayStream_Choose(NEAR, &choose);
        End();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->partySpecies[1], SPECIES_STARMIE);
        EXPECT_EQ(gReplayLive.end, REPLAY_LIVE_END_CLOSED);
        ExpectDisguisedAs(NEAR, 1);
    }
}

// Every load of the sprite and the box asks for the disguise, and the game would pick Starmie.
REPLAY_TEST("Zoroark without a DISGUISE gets none when the party list closes over it")
{
    static const u16 keys[] = {
        DPAD_DOWN, A_BUTTON, REPLAY_TEST_KEY_LOOK(0), B_BUTTON, REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_CLOSE(1),
    };
    struct ReplayStreamChoose choose = { .menu = REPLAY_CHOOSE_MENU_TURN, .moves = { { MOVE_TACKLE, 35, 35 } }, .order = { 0, 2, 1, 3, 4, 5 }, .taken = REPLAY_CHOOSE_TAKEN_NONE };

    STREAM
    {
        WriteTeam();
        ReplayStream_SendOut(NEAR, 0, ZOROARK_HP, REPLAY_STATUS_NONE);
        ReplayStream_Choose(NEAR, &choose);
        End();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->partySpecies[1], SPECIES_STARMIE);
        EXPECT_EQ(gReplayLive.end, REPLAY_LIVE_END_CLOSED);
        ExpectNoDisguise(NEAR, 0);
    }
}

// B_ANIM_TERA_ACTIVATE draws the battler's party mon (AnimTask_HideSwapSprite), and Showdown keeps the
// disguise through a Terastallization.
REPLAY_TEST("TERA under a DISGUISE tints the copied mon and stays with Zoroark's slot")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartDisguised();
        ReplayStream_Hp(NEAR, 100);
        ReplayStream_Tera(NEAR, TYPE_FAIRY);
        End();
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(GetIllusionMonPtr(NEAR) == SLOT(1));
        EXPECT(ReplayTest_IsPaletteOfMon(NEAR, SLOT(1), 8, GetTeraTypeRGB(TYPE_FAIRY)));
        EXPECT(ReplayTest_IsHealthboxCurrent(NEAR)); // Zoroark's level, not the copied mon's
        ExpectZoroarksSlot(100, ZOROARK_HP);
        EXPECT_EQ(GetMonData(SLOT(0), MON_DATA_TERA_TYPE), TYPE_FAIRY);
        EXPECT_EQ(GetActiveGimmick(NEAR), GIMMICK_TERA);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[REPLAY_SIDE_NEAR][1], GIMMICK_NONE);
    }
}

REPLAY_TEST("ILLUSION_OFF after a TERA under a DISGUISE leaves Zoroark tinted")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartDisguised();
        ReplayStream_Tera(NEAR, TYPE_FAIRY);
        ReplayStream_IllusionOff(NEAR, 0);
        End();
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT_EQ(ReplayTest_DisguiseAtOpStart(DISGUISED_OPS + 1, NEAR), SPECIES_LATIOS);
        EXPECT_EQ(gBattleStruct->illusion[NEAR].state, ILLUSION_OFF);
        EXPECT(ReplayTest_IsPaletteOfMon(NEAR, SLOT(0), 8, GetTeraTypeRGB(TYPE_FAIRY)));
        EXPECT_EQ(GetActiveGimmick(NEAR), GIMMICK_TERA);
        EXPECT_EQ(GetMonData(SLOT(0), MON_DATA_TERA_TYPE), TYPE_FAIRY);
    }
}

// B_ANIM_FORM_CHANGE, the look of a Dynamax's end, draws the battler's party mon too.
REPLAY_TEST("DYNAMAX_END under a DISGUISE shows the copied mon again")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartDisguised();
        ReplayStream_MaxHp(NEAR, 0, 2 * ZOROARK_HP, 200);
        ReplayStream_Dynamax(NEAR);
        ReplayStream_MaxHp(NEAR, 0, ZOROARK_HP, 100);
        ReplayStream_DynamaxEnd(NEAR);
        End();
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        ExpectDisguisedAs(NEAR, 1);
        ExpectZoroarksSlot(100, ZOROARK_HP);
        EXPECT_EQ(GetActiveGimmick(NEAR), GIMMICK_NONE);
    }
}
