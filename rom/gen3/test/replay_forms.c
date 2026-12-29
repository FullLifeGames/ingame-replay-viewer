#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "battle_gimmick.h"
#include "pokemon.h"
#include "sprite.h"
#include "test/replay_test.h"
#include "constants/battle_anim.h"
#include "constants/species.h"

// Lasting form changes (#171): FORM_CHANGE's look picks what the game shows, and a lasting form
// stays with its party slot, so SWITCH_IN brings the mon back in it where a form that is not
// lasting goes back to the team table's species. Headless tests skip the animations and record
// them, so they read the order in SCENE and the species in THEN.

// The mon of the far side's slot 0 on the field against Wobbuffet, Wobbuffet behind it.
static void StartBattle(u32 species)
{
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, species, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

// The far mon leaves for slot 1 and comes back.
static void SwitchOutAndBack(void)
{
    ReplayStream_Withdraw(REPLAY_SIDE_FAR);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_SIDE_FAR);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
}

static u32 GetFarTransformSpecies(void)
{
    return gBattleSpritesDataPtr->battlerData[GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT)].transformSpecies;
}

// Battle Bond: BattleScript_BattleBondActivatesOnMoveEndAttacker changes the form with
// B_ANIM_FORM_CHANGE, and the game keeps Ash-Greninja until the battle ends.
REPLAY_TEST("A lasting FORM_CHANGE comes back after WITHDRAW and SWITCH_IN")
{
    STREAM
    {
        StartBattle(SPECIES_GRENINJA);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_GRENINJA_ASH, REPLAY_FORM_LOOK_CHANGE, TRUE);
        SwitchOutAndBack();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, farMon);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_GRENINJA_ASH);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_GRENINJA_ASH);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][1], MON_DATA_SPECIES), SPECIES_WOBBUFFET);
    }
}

// The mark stays with the party slot that changed: the mon that comes in for it takes the species
// of its own team table.
REPLAY_TEST("A lasting FORM_CHANGE stays with its party slot alone")
{
    STREAM
    {
        StartBattle(SPECIES_GRENINJA);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_GRENINJA_ASH, REPLAY_FORM_LOOK_CHANGE, TRUE);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_WOBBUFFET);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_GRENINJA_ASH);
    }
}

// Disguise: BattleScript_BattlerFormChangeDisguise plays B_ANIM_FORM_CHANGE_DISGUISE, and the busted
// form lasts.
REPLAY_TEST("The disguise look plays B_ANIM_FORM_CHANGE_DISGUISE")
{
    STREAM
    {
        StartBattle(SPECIES_MIMIKYU_DISGUISED);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_MIMIKYU_BUSTED, REPLAY_FORM_LOOK_DISGUISE, TRUE);
        SwitchOutAndBack();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE_DISGUISE, farMon);
        NOT ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, farMon);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_MIMIKYU_BUSTED);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_MIMIKYU_BUSTED);
    }
}

// BattleScript_BattlerFormChangeDisguise (#198): `pause B_WAIT_TIME_LONG`, then one command, then
// the animation. The stream's PAUSE long with lead 0 puts the change B_WAIT_TIME_LONG + 1 frames
// after the pause starts, the wait and the frame of the op's own; a lead of 1 would add a frame.
REPLAY_TEST("The disguise change starts B_WAIT_TIME_LONG + 1 frames after its PAUSE")
{
    STREAM
    {
        StartBattle(SPECIES_MIMIKYU_DISGUISED);
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_MIMIKYU_BUSTED, REPLAY_FORM_LOOK_DISGUISE, TRUE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE_DISGUISE, farMon);
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_LONG + 1);
    }
}

REPLAY_TEST("A lead of 1 on the disguise's PAUSE puts the change one frame later")
{
    STREAM
    {
        StartBattle(SPECIES_MIMIKYU_DISGUISED);
        ReplayStream_Pause(REPLAY_WAIT_LONG, 1);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_MIMIKYU_BUSTED, REPLAY_FORM_LOOK_DISGUISE, TRUE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE_DISGUISE, farMon);
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_LONG + 2);
    }
}

// Zero to Hero: the game changes Palafin's form as it switches out (TryBattleFormChange with
// FORM_CHANGE_BATTLE_SWITCH_OUT), which sets the species and draws nothing.
REPLAY_TEST("No look plays no animation and leaves the sprite and the healthbox alone")
{
    STREAM
    {
        StartBattle(SPECIES_PALAFIN_ZERO);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_PALAFIN_HERO, REPLAY_FORM_LOOK_NONE, TRUE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        NONE_OF
        {
            ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, farMon);
            ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE_DISGUISE, farMon);
        }
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_PALAFIN_HERO);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_PALAFIN_HERO);
        EXPECT_EQ(GetFarTransformSpecies(), SPECIES_NONE);
    }
}

// Palafin comes back as Hero at its next switch-in, where Zero to Hero's pop-up follows.
REPLAY_TEST("A lasting FORM_CHANGE with no look comes back at the next SWITCH_IN")
{
    STREAM
    {
        StartBattle(SPECIES_PALAFIN_ZERO);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_PALAFIN_HERO, REPLAY_FORM_LOOK_NONE, TRUE);
        SwitchOutAndBack();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_PALAFIN_HERO);
    }
}

// A Terastallized Hangry Morpeko stays hungry: Showdown ends its form changes for good (#258), so the
// stream marks the form it has on already as lasting.
REPLAY_TEST("A lasting FORM_CHANGE with no look keeps the form the mon has on, for a Tera and after it")
{
    STREAM
    {
        StartBattle(SPECIES_MORPEKO_FULL_BELLY);
        ReplayStream_FormChange(REPLAY_SIDE_FAR, SPECIES_MORPEKO_HANGRY);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_MORPEKO_HANGRY, REPLAY_FORM_LOOK_NONE, TRUE);
        ReplayStream_Tera(REPLAY_SIDE_FAR, TYPE_FAIRY);
        SwitchOutAndBack();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_MORPEKO_HANGRY);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_MORPEKO_HANGRY);
        EXPECT_EQ(GetActiveGimmick(REPLAY_POSITION_FAR), GIMMICK_TERA);
        EXPECT_EQ(ReplayTest_FrameAtOpStart(5) - ReplayTest_FrameAtOpStart(4), 1); // it draws nothing
    }
}

// A form that is not lasting still goes when the mon leaves, though the other side's slot 0 holds a
// lasting one: the mark belongs to a side's party slot.
REPLAY_TEST("A FORM_CHANGE that is not lasting goes back to the team table's species at SWITCH_IN")
{
    STREAM
    {
        StartBattle(SPECIES_CASTFORM);
        ReplayStream_FormChangeAs(REPLAY_SIDE_NEAR, SPECIES_PALAFIN_HERO, REPLAY_FORM_LOOK_NONE, TRUE);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY, REPLAY_FORM_LOOK_CHANGE, FALSE);
        SwitchOutAndBack();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_CASTFORM);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_CASTFORM);
    }
}

// D10 of #146: UpdateNickInHealthbox clears the name row and prints it into the box's tiles, so a
// redraw on a frame that shows the box can show half a name, as it did on Ash-Greninja's near box.
// In the ROM, FORM_CHANGE hides the box for one frame and redraws it then, on either side; the
// module redraws in place (IRV_WASM) and plays no test. StartBattle writes ops 0 to 2, so the two
// FORM_CHANGEs are ops 3 and 4.
REPLAY_TEST("FORM_CHANGE redraws the healthbox on a frame that hides it")
{
    STREAM
    {
        ReplayTest_WatchHealthboxes();
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_GRENINJA, 100);
        StartBattle(SPECIES_AEGISLASH_SHIELD);
        ReplayStream_FormChangeAs(REPLAY_SIDE_NEAR, SPECIES_GRENINJA_ASH, REPLAY_FORM_LOOK_CHANGE, TRUE);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_AEGISLASH_BLADE, REPLAY_FORM_LOOK_CHANGE, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(3, REPLAY_SIDE_NEAR));
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(4, REPLAY_SIDE_FAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(3, REPLAY_SIDE_NEAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(4, REPLAY_SIDE_FAR));
        EXPECT(!gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(B_POSITION_PLAYER_LEFT)]].invisible);
        EXPECT(!gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT)]].invisible);
        EXPECT_EQ(nearMon->species, SPECIES_GRENINJA_ASH);
        EXPECT_EQ(farMon->species, SPECIES_AEGISLASH_BLADE);
    }
}

// A box that is hidden already stays hidden through FORM_CHANGE, redrawn with the new form
// (Replay_RedrawHealthbox). The test hides the near box as op 3 starts.
REPLAY_TEST("FORM_CHANGE redraws a healthbox that is hidden already and leaves it hidden")
{
    STREAM
    {
        ReplayTest_HideHealthboxAtOp(3, REPLAY_SIDE_NEAR);
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_GRENINJA, 100);
        StartBattle(SPECIES_AEGISLASH_SHIELD);
        ReplayStream_FormChangeAs(REPLAY_SIDE_NEAR, SPECIES_GRENINJA_ASH, REPLAY_FORM_LOOK_CHANGE, TRUE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(nearMon->species, SPECIES_GRENINJA_ASH);
        EXPECT(gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(B_POSITION_PLAYER_LEFT)]].invisible);
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_SIDE_NEAR));
    }
}

// Showdown takes a forme of the battle back at the faint, and the page writes the request's species
// ahead of the next menu, whose list draws the party (#271). The battler is gone, so the change
// draws nothing.
static void StartNearMorpeko(void)
{
    ReplayStream_Live();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_MORPEKO, 100);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

// Rows of the list as the party stands; the look at the list, then the second mon's Shift.
static const u16 sListKeys[] = { REPLAY_TEST_KEY_LOOK(0), DPAD_DOWN, A_BUTTON, A_BUTTON };

static void ChooseReplacement(void)
{
    struct ReplayStreamChoose choose = { .menu = REPLAY_CHOOSE_MENU_SWITCH, .order = { 0, 1, 2, 3, 4, 5 }, .taken = REPLAY_CHOOSE_TAKEN_NONE };

    ReplayStream_Choose(REPLAY_POSITION_NEAR, &choose);
}

REPLAY_TEST("A FORM_CHANGE with no look after a FAINT shows the mon's own species in the party list")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    STREAM
    {
        StartNearMorpeko();
        ReplayStream_FormChange(REPLAY_SIDE_NEAR, SPECIES_MORPEKO_HANGRY);
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 0);
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        ReplayStream_FormChangeAs(REPLAY_SIDE_NEAR, SPECIES_MORPEKO, REPLAY_FORM_LOOK_NONE, FALSE); // op 6
        ChooseReplacement(); // op 7
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
        ReplayTest_PressKeys(sListKeys, ARRAY_COUNT(sListKeys));
    }
    THEN
    {
        EXPECT_EQ(gReplayProgress.error, REPLAY_ERROR_NONE);
        EXPECT_EQ(ReplayTest_Look(0)->partySpecies[0], SPECIES_MORPEKO);
        EXPECT_EQ(ReplayTest_Look(0)->partySpecies[1], SPECIES_WOBBUFFET);
        EXPECT(!ReplayTest_MonShownAtOpStart(7, REPLAY_SIDE_NEAR));
        EXPECT(!ReplayTest_HealthboxShownAtOpStart(7, REPLAY_SIDE_NEAR));
        EXPECT(gSprites[gHealthboxSpriteIds[battler]].invisible);
    }
}

// Morpeko that Terastallized Hangry keeps the forme for good, and its faint ends that too: Revival
// Blessing brings it back in its own species.
REPLAY_TEST("A lasting FORM_CHANGE with no look after a FAINT holds at the next SWITCH_IN")
{
    STREAM
    {
        StartNearMorpeko();
        ReplayStream_FormChangeAs(REPLAY_SIDE_NEAR, SPECIES_MORPEKO_HANGRY, REPLAY_FORM_LOOK_NONE, TRUE);
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 0);
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        ReplayStream_FormChangeAs(REPLAY_SIDE_NEAR, SPECIES_MORPEKO, REPLAY_FORM_LOOK_NONE, TRUE);
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, 100, 50);
        ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 0, 50, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(gReplayProgress.error, REPLAY_ERROR_NONE);
        EXPECT_EQ(nearMon->species, SPECIES_MORPEKO);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][0], MON_DATA_SPECIES), SPECIES_MORPEKO);
    }
}
