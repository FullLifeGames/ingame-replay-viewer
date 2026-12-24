#include "global.h"
#include "battle.h"
#include "battle_gfx_sfx_util.h"
#include "battle_gimmick.h"
#include "battle_interface.h"
#include "battle_terastal.h"
#include "pokemon.h"
#include "sprite.h"
#include "test/replay_test.h"
#include "constants/abilities.h"
#include "constants/battle_anim.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/rgb.h"
#include "constants/species.h"

// A double (#160): a battler at each of four positions, whose numbers are the battlers' own. One
// throw brings both mons of a side out, so its right SEND_OUT comes before its left one. Headless
// tests draw no ability pop-up, so a test sees whose it is and not where it stands.

static const u16 sLeads[] =
{
    [REPLAY_POSITION_NEAR]       = SPECIES_WOBBUFFET,
    [REPLAY_POSITION_FAR]        = SPECIES_WYNAUT,
    [REPLAY_POSITION_NEAR_RIGHT] = SPECIES_DUGTRIO,
    [REPLAY_POSITION_FAR_RIGHT]  = SPECIES_MAGNETON,
};

// Slot 0 at the left, slot 1 at the right and the rest on the bench of both sides. The send-outs'
// ball effects run on for a few frames after the last one, so each test goes on past them.
static void StartDouble(void)
{
    u32 position;

    ReplayStream_Double();
    for (position = 0; position < ARRAY_COUNT(sLeads); position++)
        ReplayStream_Mon(position & BIT_SIDE, position >> 1, sLeads[position], 100);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 2, SPECIES_PIKACHU, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 2, SPECIES_EEVEE, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 3, SPECIES_SKARMORY, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 90, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 80, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 70, REPLAY_STATUS_NONE);
    ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
}

static bool32 IsShown(u32 battler)
{
    return IsBattlerSpritePresent(battler)
        && !gSprites[gBattlerSpriteIds[battler]].invisible
        && !gSprites[gHealthboxSpriteIds[battler]].invisible;
}

REPLAY_TEST("Double: SEND_OUT puts a mon at each of the four positions")
{
    u32 battler;

    STREAM { StartDouble(); ReplayStream_End(REPLAY_OUTCOME_NEAR_WON); }
    THEN
    {
        EXPECT_EQ(gBattlersCount, MAX_BATTLERS_COUNT);
        for (battler = 0; battler < MAX_BATTLERS_COUNT; battler++)
        {
            EXPECT_EQ(GetBattlerPosition(battler), battler);
            EXPECT_EQ(gBattleMons[battler].species, sLeads[battler]);
            EXPECT_EQ(gBattlerPartyIndexes[battler], battler >> 1);
            EXPECT(IsShown(battler));
        }
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].hp, 70);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR].hp, 100);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].hp, 80);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR_RIGHT].hp, 90);
    }
}

REPLAY_TEST("Double: a replacement comes in beside a mon that stays")
{
    u32 battler;

    STREAM
    {
        StartDouble();
        ReplayStream_Faint(REPLAY_POSITION_FAR_RIGHT);
        ReplayStream_Print(COMPOUND_STRING("The opposing Magneton fainted!"));
        ReplayStream_SwitchIn(REPLAY_POSITION_FAR_RIGHT, 2, 60, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(REPLAY_POSITION_NEAR);
        ReplayStream_SwitchIn(REPLAY_POSITION_NEAR, 2, 50, REPLAY_STATUS_NONE);
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].species, SPECIES_PIKACHU);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].hp, 50);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR].species, SPECIES_WYNAUT);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].species, SPECIES_DUGTRIO);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR_RIGHT].species, SPECIES_EEVEE);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR_RIGHT].hp, 60);
        for (battler = 0; battler < MAX_BATTLERS_COUNT; battler++)
            EXPECT(IsShown(battler));
    }
}

// The controllers run battler by battler on each frame, so bars that move together start in
// battler order, whatever the stream's order.
REPLAY_TEST("Double: a spread move's hits play together, then its bars, and both foes are replaced")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartDouble();
        ReplayStream_Move(REPLAY_POSITION_NEAR, REPLAY_POSITION_FAR, MOVE_EARTHQUAKE);
        ReplayStream_Together(3);
        ReplayStream_Hit(REPLAY_POSITION_FAR_RIGHT, REPLAY_EFFECTIVENESS_SUPER);
        ReplayStream_Hit(REPLAY_POSITION_NEAR_RIGHT, REPLAY_EFFECTIVENESS_SUPER);
        ReplayStream_Hit(REPLAY_POSITION_FAR, REPLAY_EFFECTIVENESS_SUPER);
        ReplayStream_Together(3);
        ReplayStream_Hp(REPLAY_POSITION_FAR_RIGHT, 0);
        ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 35);
        ReplayStream_Hp(REPLAY_POSITION_FAR, 0);
        ReplayStream_Faint(REPLAY_POSITION_FAR);
        ReplayStream_Print(COMPOUND_STRING("The opposing Wynaut fainted!"));
        ReplayStream_Faint(REPLAY_POSITION_FAR_RIGHT);
        ReplayStream_Print(COMPOUND_STRING("The opposing Magneton fainted!"));
        ReplayStream_SwitchIn(REPLAY_POSITION_FAR, 2, 60, REPLAY_STATUS_NONE);
        ReplayStream_SwitchIn(REPLAY_POSITION_FAR_RIGHT, 3, 50, REPLAY_STATUS_NONE);
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_EARTHQUAKE, &gBattleMons[REPLAY_POSITION_NEAR]);
        HP_BAR(&gBattleMons[REPLAY_POSITION_FAR], hp: 0);
        HP_BAR(&gBattleMons[REPLAY_POSITION_NEAR_RIGHT], hp: 35);
        HP_BAR(&gBattleMons[REPLAY_POSITION_FAR_RIGHT], hp: 0);
        MESSAGE("The opposing Wynaut fainted!");
        MESSAGE("The opposing Magneton fainted!");
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].hp, 35);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR].species, SPECIES_EEVEE);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR].hp, 60);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR_RIGHT].species, SPECIES_SKARMORY);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR_RIGHT].hp, 50);
        EXPECT_EQ(gReplayProgress.done, gReplayProgress.total);
    }
}

// The group's hits count as done with it, so the op after it is number 10.
REPLAY_TEST("Double: two hits of a TOGETHER take the frames of one")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartDouble();
        ReplayStream_Hit(REPLAY_POSITION_FAR, REPLAY_EFFECTIVENESS_NORMAL);
        ReplayStream_Together(2);
        ReplayStream_Hit(REPLAY_POSITION_FAR, REPLAY_EFFECTIVENESS_NORMAL);
        ReplayStream_Hit(REPLAY_POSITION_FAR_RIGHT, REPLAY_EFFECTIVENESS_NORMAL);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        u32 one = ReplayTest_FrameAtOpStart(7) - ReplayTest_FrameAtOpStart(6);

        FORCE_MOVE_ANIM(FALSE);
        EXPECT_GT(one, 32);
        EXPECT_EQ(ReplayTest_FrameAtOpStart(10) - ReplayTest_FrameAtOpStart(7), one);
    }
}

// The game's Ally Switch swaps the two battlers inside its animation, which headless tests play.
REPLAY_TEST("Double: Ally Switch swaps the two allies, and the next ops reach them where they stand")
{
    STREAM
    {
        StartDouble();
        ReplayStream_Move(REPLAY_POSITION_NEAR, REPLAY_POSITION_NEAR, MOVE_ALLY_SWITCH);
        ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 40);
        ReplayStream_Withdraw(REPLAY_POSITION_NEAR);
        ReplayStream_SwitchIn(REPLAY_POSITION_NEAR, 2, 50, REPLAY_STATUS_NONE);
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_ALLY_SWITCH, &gBattleMons[REPLAY_POSITION_NEAR]);
        HP_BAR(&gBattleMons[REPLAY_POSITION_NEAR_RIGHT], damage: 30);
    }
    THEN
    {
        EXPECT_EQ(gBattlerPartyIndexes[REPLAY_POSITION_NEAR_RIGHT], 0);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].species, SPECIES_WOBBUFFET);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].hp, 40);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].species, SPECIES_PIKACHU);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].hp, 50);
    }
}

// Ally Switch and the dolls (#240). The controller swaps the user's doll away before the animation and
// back after it, but it looks at the user's old position then, where the ally stands. MOVE puts the
// user's doll back at the position the user went to.
static void MakeSubstitute(u32 position)
{
    ReplayStream_Move(position, position, MOVE_SUBSTITUTE);
    ReplayStream_Volatile(position, REPLAY_VOLATILE_SUBSTITUTE, TRUE);
}

static bool32 StandsBehindDoll(u32 position)
{
    const struct BattleSpriteInfo *sprite = &gBattleSpritesDataPtr->battlerData[position];

    return sprite->behindSubstitute && !sprite->flag_x8;
}

REPLAY_TEST("Double: the doll of Ally Switch's user comes back where its user went")
{
    STREAM
    {
        StartDouble();
        MakeSubstitute(REPLAY_POSITION_NEAR);
        ReplayStream_Move(REPLAY_POSITION_NEAR, REPLAY_POSITION_NEAR, MOVE_ALLY_SWITCH);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_ALLY_SWITCH, &gBattleMons[REPLAY_POSITION_NEAR]);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_SWAP_TO_SUBSTITUTE, &gBattleMons[REPLAY_POSITION_NEAR_RIGHT]);
    }
    THEN
    {
        EXPECT_EQ(gBattlerPartyIndexes[REPLAY_POSITION_NEAR_RIGHT], 0);
        EXPECT(StandsBehindDoll(REPLAY_POSITION_NEAR_RIGHT));
        EXPECT(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].volatiles.substitute);
        EXPECT(!gBattleSpritesDataPtr->battlerData[REPLAY_POSITION_NEAR].behindSubstitute);
        EXPECT(!gBattleSpritesDataPtr->battlerData[REPLAY_POSITION_NEAR].flag_x8);
    }
}

REPLAY_TEST("Double: both dolls stand behind an Ally Switch of the far right mon")
{
    STREAM
    {
        StartDouble();
        MakeSubstitute(REPLAY_POSITION_FAR);
        MakeSubstitute(REPLAY_POSITION_FAR_RIGHT);
        ReplayStream_Move(REPLAY_POSITION_FAR_RIGHT, REPLAY_POSITION_FAR_RIGHT, MOVE_ALLY_SWITCH);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_ALLY_SWITCH, &gBattleMons[REPLAY_POSITION_FAR_RIGHT]);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_SWAP_TO_SUBSTITUTE, &gBattleMons[REPLAY_POSITION_FAR]);
    }
    THEN
    {
        EXPECT(StandsBehindDoll(REPLAY_POSITION_FAR));
        EXPECT(StandsBehindDoll(REPLAY_POSITION_FAR_RIGHT));
    }
}

// The controller itself puts the ally's doll up at the user's old position.
REPLAY_TEST("Double: the doll of the ally goes along with Ally Switch, with no swap of ours")
{
    STREAM
    {
        StartDouble();
        MakeSubstitute(REPLAY_POSITION_NEAR_RIGHT);
        ReplayStream_Move(REPLAY_POSITION_NEAR, REPLAY_POSITION_NEAR, MOVE_ALLY_SWITCH);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_ALLY_SWITCH, &gBattleMons[REPLAY_POSITION_NEAR]);
        NOT ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_SWAP_TO_SUBSTITUTE, &gBattleMons[REPLAY_POSITION_NEAR_RIGHT]);
    }
    THEN
    {
        EXPECT(StandsBehindDoll(REPLAY_POSITION_NEAR));
        EXPECT(!gBattleSpritesDataPtr->battlerData[REPLAY_POSITION_NEAR_RIGHT].behindSubstitute);
    }
}

// A disguised Zoroark beside the mon it copies: the stream plays the disguise by the copied mon's
// party slot, so both battlers have one slot, which holds one HP.
REPLAY_TEST("Double: each bar of two mons with one party slot starts from its own HP")
{
    STREAM
    {
        StartDouble();
        ReplayStream_Withdraw(REPLAY_POSITION_NEAR_RIGHT);
        ReplayStream_SwitchIn(REPLAY_POSITION_NEAR_RIGHT, 0, 30, REPLAY_STATUS_NONE);
        ReplayStream_Hp(REPLAY_POSITION_NEAR, 60);
        ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 25);
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        HP_BAR(&gBattleMons[REPLAY_POSITION_NEAR], damage: 10);
        HP_BAR(&gBattleMons[REPLAY_POSITION_NEAR_RIGHT], damage: 5);
    }
    THEN
    {
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].hp, 60);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].hp, 25);
    }
}

// Until the bar of the mon that stays moves again, a redraw of its healthbox reads the party's HP.
REPLAY_TEST("Double: the party slot that a fainted mon shares holds the HP of the one that stays")
{
    STREAM
    {
        StartDouble();
        ReplayStream_Withdraw(REPLAY_POSITION_NEAR_RIGHT);
        ReplayStream_SwitchIn(REPLAY_POSITION_NEAR_RIGHT, 0, 30, REPLAY_STATUS_NONE);
        ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 0);
        ReplayStream_Faint(REPLAY_POSITION_NEAR_RIGHT);
        ReplayStream_Print(COMPOUND_STRING("Wobbuffet fainted!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].hp, 0);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].hp, 70);
        EXPECT_EQ(GetMonData(GetBattlerMon(REPLAY_POSITION_NEAR), MON_DATA_HP), 70);
    }
}

static bool32 IsSpriteHidden(u32 position)
{
    return gSprites[gBattlerSpriteIds[position]].invisible;
}

// The game's animation moves "hidden" with the mon that Dig hid (AnimTask_AllySwitchAttacker), so
// the stream shows neither mon after the swap.
REPLAY_TEST("Double: Ally Switch with a hidden ally leaves the ally hidden and its user shown")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartDouble();
        ReplayStream_Move(REPLAY_POSITION_NEAR_RIGHT, REPLAY_POSITION_FAR, MOVE_DIG);
        ReplayStream_Move(REPLAY_POSITION_NEAR, REPLAY_POSITION_NEAR, MOVE_ALLY_SWITCH);
        ReplayStream_Move(REPLAY_POSITION_FAR, REPLAY_POSITION_NEAR, MOVE_FLY);
        ReplayStream_Move(REPLAY_POSITION_FAR_RIGHT, REPLAY_POSITION_FAR_RIGHT, MOVE_ALLY_SWITCH);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].species, SPECIES_DUGTRIO);
        EXPECT(IsSpriteHidden(REPLAY_POSITION_NEAR));
        EXPECT(!IsSpriteHidden(REPLAY_POSITION_NEAR_RIGHT));
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR_RIGHT].species, SPECIES_WYNAUT);
        EXPECT(IsSpriteHidden(REPLAY_POSITION_FAR_RIGHT));
        EXPECT(!IsSpriteHidden(REPLAY_POSITION_FAR));
    }
}

REPLAY_TEST("Double: each of the four mons has an ability pop-up of its own")
{
    u32 position;

    STREAM
    {
        StartDouble();
        for (position = 0; position < ARRAY_COUNT(sLeads); position++)
            ReplayStream_Ability(position, ABILITY_PRESSURE, TRUE);
        for (position = 0; position < ARRAY_COUNT(sLeads); position++)
            ReplayStream_Ability(position, ABILITY_PRESSURE, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ABILITY_POPUP(&gBattleMons[REPLAY_POSITION_NEAR], ABILITY_PRESSURE);
        ABILITY_POPUP(&gBattleMons[REPLAY_POSITION_FAR], ABILITY_PRESSURE);
        ABILITY_POPUP(&gBattleMons[REPLAY_POSITION_NEAR_RIGHT], ABILITY_PRESSURE);
        ABILITY_POPUP(&gBattleMons[REPLAY_POSITION_FAR_RIGHT], ABILITY_PRESSURE);
    }
}

// The game runs one battle animation at a time: a second mon sent back beside the first would cut
// the first one's return short.
REPLAY_TEST("Double: the outro returns both mons of each side one by one, the loser's first")
{
    u32 position;

    STREAM
    {
        ReplayTest_PlayOutro();
        StartDouble();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_OPPONENT_MON, &gBattleMons[REPLAY_POSITION_FAR]);
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_OPPONENT_MON, &gBattleMons[REPLAY_POSITION_FAR_RIGHT]);
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_PLAYER_MON, &gBattleMons[REPLAY_POSITION_NEAR]);
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_PLAYER_MON, &gBattleMons[REPLAY_POSITION_NEAR_RIGHT]);
    }
    THEN
    {
        for (position = 0; position < ARRAY_COUNT(sLeads); position++)
        {
            EXPECT(ReplayTest_VisibleAtReturn(position));
            EXPECT(ReplayTest_AloneAtReturn(position));
            EXPECT(gSprites[gHealthboxSpriteIds[position]].invisible);
        }
    }
}

// Once the substitute is off, the game shows the healthbox of every mon that counts as alive:
// LaunchBattleAnimation hides them for B_ANIM_TURN_TRAP and checks only the animation's number,
// which B_ANIM_SUBSTITUTE_TO_MON has too.
REPLAY_TEST("Double: the outro keeps the healthboxes of returned mons hidden when a substitute's mon returns")
{
    u32 position;

    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        ReplayTest_PlayOutro();
        StartDouble();
        ReplayStream_Move(REPLAY_POSITION_NEAR_RIGHT, REPLAY_POSITION_NEAR_RIGHT, MOVE_SUBSTITUTE);
        ReplayStream_Volatile(REPLAY_POSITION_NEAR_RIGHT, REPLAY_VOLATILE_SUBSTITUTE, TRUE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SUBSTITUTE_TO_MON, &gBattleMons[REPLAY_POSITION_NEAR_RIGHT]); }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        for (position = 0; position < ARRAY_COUNT(sLeads); position++)
            EXPECT(gSprites[gHealthboxSpriteIds[position]].invisible);
    }
}

REPLAY_TEST("Double: the outro shows a hidden right mon and leaves a fainted one out")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        ReplayTest_PlayOutro();
        StartDouble();
        ReplayStream_Faint(REPLAY_POSITION_FAR_RIGHT);
        ReplayStream_Print(COMPOUND_STRING("The opposing Magneton fainted!"));
        ReplayStream_Move(REPLAY_POSITION_NEAR_RIGHT, REPLAY_POSITION_FAR, MOVE_DIG);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_MOVE, MOVE_DIG, &gBattleMons[REPLAY_POSITION_NEAR_RIGHT]); }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(ReplayTest_VisibleAtReturn(REPLAY_POSITION_NEAR));
        EXPECT(ReplayTest_VisibleAtReturn(REPLAY_POSITION_NEAR_RIGHT));
        EXPECT(ReplayTest_VisibleAtReturn(REPLAY_POSITION_FAR));
        EXPECT(!ReplayTest_VisibleAtReturn(REPLAY_POSITION_FAR_RIGHT));
    }
}

// A gimmick at a right position (#168): TERA and MEGA_EVOLVE act on the battler at the op's
// position, and the other three keep their own state.
REPLAY_TEST("Double: TERA at the near right position tints that battler alone")
{
    u32 battler;

    STREAM
    {
        StartDouble();
        ReplayStream_Tera(REPLAY_POSITION_NEAR_RIGHT, TYPE_FAIRY);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_TERA_CHARGE, &gBattleMons[REPLAY_POSITION_NEAR_RIGHT]);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_TERA_ACTIVATE, &gBattleMons[REPLAY_POSITION_NEAR_RIGHT]);
    }
    THEN
    {
        EXPECT_EQ(GetMonData(GetBattlerMon(REPLAY_POSITION_NEAR_RIGHT), MON_DATA_TERA_TYPE), TYPE_FAIRY);
        EXPECT(ReplayTest_IsPaletteBlended(REPLAY_POSITION_NEAR_RIGHT, 8, GetTeraTypeRGB(TYPE_FAIRY)));
        for (battler = 0; battler < MAX_BATTLERS_COUNT; battler++)
        {
            bool32 isTera = (battler == REPLAY_POSITION_NEAR_RIGHT);

            EXPECT_EQ(GetActiveGimmick(battler), isTera ? GIMMICK_TERA : GIMMICK_NONE);
            EXPECT_EQ(ReplayTest_ShowsIndicator(battler, TAG_TERA_INDICATOR_PAL), isTera);
            if (!isTera)
                EXPECT(ReplayTest_IsPaletteBlended(battler, 0, RGB_BLACK));
        }
    }
}

// Skarmory, the far side's slot 3, comes in at the far right first: the leads have no Mega.
REPLAY_TEST("Double: MEGA_EVOLVE at the far right position changes that battler's species and mark alone")
{
    u32 battler;

    STREAM
    {
        StartDouble();
        ReplayStream_Withdraw(REPLAY_POSITION_FAR_RIGHT);
        ReplayStream_SwitchIn(REPLAY_POSITION_FAR_RIGHT, 3, 100, REPLAY_STATUS_NONE);
        ReplayStream_MegaEvolve(REPLAY_POSITION_FAR_RIGHT, SPECIES_SKARMORY_MEGA);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, &gBattleMons[REPLAY_POSITION_FAR_RIGHT]); }
    THEN
    {
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR_RIGHT].species, SPECIES_SKARMORY_MEGA);
        EXPECT_EQ(GetMonData(GetBattlerMon(REPLAY_POSITION_FAR_RIGHT), MON_DATA_SPECIES), SPECIES_SKARMORY_MEGA);
        for (battler = 0; battler < MAX_BATTLERS_COUNT; battler++)
        {
            bool32 isMega = (battler == REPLAY_POSITION_FAR_RIGHT);

            EXPECT_EQ(GetActiveGimmick(battler), isMega ? GIMMICK_MEGA : GIMMICK_NONE);
            EXPECT_EQ(ReplayTest_ShowsIndicator(battler, TAG_MEGA_INDICATOR_PAL), isMega);
            if (!isMega)
            {
                EXPECT_EQ(gBattleMons[battler].species, sLeads[battler]);
                EXPECT_EQ(GetMonData(GetBattlerMon(battler), MON_DATA_SPECIES), sLeads[battler]);
            }
        }
    }
}
