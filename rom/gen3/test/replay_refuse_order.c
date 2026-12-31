#include "global.h"
#include "test/test.h"
#include "test/replay_test.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// The interpreter refuses a stream that breaks the order rules (replay_stream.h, #18, #146) before a
// battle starts. src/gen3/stream/order.test.ts holds the same cases by name, with the same ops and
// the same verdict, and fails when the two lists differ.

static enum ReplayError Validate(void)
{
    return Replay_Validate(ReplayStream_Data(), ReplayStream_Length());
}

TEST("Replay: order: a MOVE before any SEND_OUT is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_POUND);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a SEND_OUT before INTRO is refused")
{
    ReplayStream_Begin();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: an INTRO after the first instruction is refused")
{
    ReplayStream_Begin();
    ReplayStream_Turn(1);
    ReplayStream_Intro();
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a second INTRO is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_Intro();
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a second SEND_OUT of the near side is refused")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a SWITCH_IN while the battler is out is refused")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a SWITCH_IN of a side never sent out is refused")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: HP of a side whose battler fainted is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_Hp(REPLAY_SIDE_FAR, 0);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a FAINT twice is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

// MOVE's target may be a position whose battler fainted (#146): the game plays Spikes there.
TEST("Replay: order: a MOVE at a fainted target passes")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_POUND);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

// The same holds for a position whose battler left by WITHDRAW and has had no SWITCH_IN since.
TEST("Replay: order: a MOVE at a target withdrawn and not yet replaced passes")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_SIDE_FAR);
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_POUND);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a MOVE by a fainted user is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_NEAR);
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_POUND);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a status ANIM after a WITHDRAW is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
    ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_STATUS_PSN);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a FORM_CHANGE after a WITHDRAW is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_SIDE_FAR);
    ReplayStream_FormChange(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a FORM_CHANGE with no look after a FAINT, then a SWITCH_IN pass")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY, REPLAY_FORM_LOOK_NONE, FALSE);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a FORM_CHANGE with a look after a FAINT is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY, REPLAY_FORM_LOOK_CHANGE, FALSE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a FORM_CHANGE with no look after a WITHDRAW is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_SIDE_FAR);
    ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY, REPLAY_FORM_LOOK_NONE, FALSE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a FORM_CHANGE with no look at a position never filled is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY, REPLAY_FORM_LOOK_NONE, FALSE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a SHOW_MON after a WITHDRAW is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
    ReplayStream_ShowMon(REPLAY_SIDE_NEAR);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: an ILLUSION_OFF after a WITHDRAW is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
    ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 0);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a TERA before any SEND_OUT is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_Tera(REPLAY_SIDE_NEAR, TYPE_FAIRY);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a TERA on a fainted side is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_Tera(REPLAY_SIDE_FAR, TYPE_FAIRY);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a MEGA_EVOLVE before any SEND_OUT is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_MegaEvolve(REPLAY_SIDE_NEAR, SPECIES_VENUSAUR_MEGA);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a MEGA_EVOLVE on a fainted side is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a Z_POWER before any SEND_OUT is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_ZPower(REPLAY_SIDE_NEAR);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a Z_POWER on a fainted side is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_ZPower(REPLAY_SIDE_FAR);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a DYNAMAX before any SEND_OUT is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a DYNAMAX_END on a fainted side is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_DynamaxEnd(REPLAY_SIDE_FAR);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

// Explosion in sand: both battlers faint, the game still plays the sandstorm at the end of the
// turn, then both sides send in their next mon.
TEST("Replay: order: a double KO in sand, the sand upkeep and both switch-ins pass")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Weather(REPLAY_WEATHER_SAND);
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_EXPLOSION);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_Faint(REPLAY_SIDE_NEAR);
    ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_SANDSTORM_CONTINUES);
    ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

// The same in Delta Stream's winds, which a third mon keeps up in a double (#227).
TEST("Replay: order: a double KO in strong winds, their upkeep and both switch-ins pass")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Weather(REPLAY_WEATHER_STRONG_WINDS);
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_EXPLOSION);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_Faint(REPLAY_SIDE_NEAR);
    ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_STRONG_WINDS);
    ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

// Explosion in Grassy Terrain: both battlers faint, and the terrain ends at the end of the turn with
// its background fade, before both sides send in their next mon (#146).
TEST("Replay: order: a double KO in a terrain, the terrain's end and both switch-ins pass")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Terrain(REPLAY_TERRAIN_GRASSY);
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_EXPLOSION);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_Faint(REPLAY_SIDE_NEAR);
    ReplayStream_Terrain(REPLAY_TERRAIN_NONE);
    ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_RESTORE_BG);
    ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a WITHDRAW, then a SWITCH_IN and a MOVE pass")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
    ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_POUND);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a FORM_CHANGE of a battler on the field passes")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_FormChange(REPLAY_SIDE_NEAR, SPECIES_CASTFORM_SUNNY);
    ReplayStream_FormChange(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a SHOW_MON of a battler on the field passes")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_ShowMon(REPLAY_SIDE_NEAR);
    ReplayStream_ShowMon(REPLAY_SIDE_FAR);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: an ILLUSION_OFF of a battler on the field passes")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 0);
    ReplayStream_IllusionOff(REPLAY_SIDE_FAR, 0);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

// STATUS and ITEM name a party slot, so they reach a benched mon too (Heal Bell).
TEST("Replay: order: a STATUS and an ITEM of a benched slot pass")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Status(REPLAY_SIDE_FAR, 1, REPLAY_STATUS_SLP);
    ReplayStream_Item(REPLAY_SIDE_FAR, 1, ITEM_MASTER_BALL);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

// A double (#160): each of the four positions keeps the rules alone.
TEST("Replay: order: a SEND_OUT at the left before the right one is refused")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a MOVE by a right mon whose partner has not been sent out is refused")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_Move(REPLAY_POSITION_NEAR_RIGHT, REPLAY_POSITION_NEAR_RIGHT, MOVE_POUND);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a MOVE at a target never sent out is refused")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_POSITION_FAR_RIGHT, MOVE_POUND);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: HP of a right mon that fainted beside its partner is refused")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_POSITION_NEAR_RIGHT);
    ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 0);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a SWITCH_IN at the left while the right mon alone fainted is refused")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_POSITION_FAR_RIGHT);
    ReplayStream_SwitchIn(REPLAY_POSITION_FAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a MOVE and a SWITCH_IN beside a mon that stays pass")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Move(REPLAY_POSITION_NEAR, REPLAY_POSITION_FAR_RIGHT, MOVE_POUND);
    ReplayStream_Faint(REPLAY_POSITION_FAR_RIGHT);
    ReplayStream_Move(REPLAY_POSITION_NEAR_RIGHT, REPLAY_POSITION_FAR, MOVE_POUND);
    ReplayStream_SwitchIn(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a TOGETHER of one HIT is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Together(1);
    ReplayStream_Hit(REPLAY_SIDE_FAR, REPLAY_EFFECTIVENESS_NORMAL);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a TOGETHER of MOVEs is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Together(2);
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_POUND);
    ReplayStream_Move(REPLAY_SIDE_FAR, REPLAY_SIDE_NEAR, MOVE_POUND);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a TOGETHER of a HIT and an HP is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Together(2);
    ReplayStream_Hit(REPLAY_SIDE_NEAR, REPLAY_EFFECTIVENESS_NORMAL);
    ReplayStream_Hp(REPLAY_SIDE_FAR, 50);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a TOGETHER past the end is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Together(3);
    ReplayStream_Hit(REPLAY_SIDE_NEAR, REPLAY_EFFECTIVENESS_NORMAL);
    ReplayStream_Hit(REPLAY_SIDE_FAR, REPLAY_EFFECTIVENESS_NORMAL);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a TOGETHER of one position twice is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Together(2);
    ReplayStream_Hp(REPLAY_SIDE_FAR, 50);
    ReplayStream_Hp(REPLAY_SIDE_FAR, 50);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a TOGETHER of HITs and one of HPs pass")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Together(2);
    ReplayStream_Hit(REPLAY_POSITION_FAR_RIGHT, REPLAY_EFFECTIVENESS_NORMAL);
    ReplayStream_Hit(REPLAY_POSITION_FAR, REPLAY_EFFECTIVENESS_NORMAL);
    ReplayStream_Together(3);
    ReplayStream_Hp(REPLAY_POSITION_FAR, 50);
    ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 50);
    ReplayStream_Hp(REPLAY_POSITION_FAR_RIGHT, 50);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a WEATHER with no INTRO passes")
{
    ReplayStream_Begin();
    ReplayStream_Weather(REPLAY_WEATHER_RAIN);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: TURN and PRINT with no INTRO pass")
{
    ReplayStream_Begin();
    ReplayStream_Turn(1);
    ReplayStream_Print(COMPOUND_STRING("Hi"));
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

// MAX_HP names a party slot, so a mon on the bench or gone from the field takes one too (#218).
TEST("Replay: order: a MAX_HP with no INTRO passes")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_MaxHp(REPLAY_SIDE_FAR, 1, 582, 400);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a MAX_HP between a FAINT and the SWITCH_IN passes")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_FAR);
    ReplayStream_MaxHp(REPLAY_SIDE_FAR, 1, 582, 400);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a TOGETHER of a MAX_HP and an HP is refused")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Together(2);
    ReplayStream_MaxHp(REPLAY_SIDE_FAR, 1, 582, 400);
    ReplayStream_Hp(REPLAY_SIDE_FAR, 50);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a PRINT_WAIT before its PRINT passes with no INTRO")
{
    ReplayStream_Begin();
    ReplayStream_PrintWait(REPLAY_WAIT_NONE);
    ReplayStream_Print(COMPOUND_STRING("Hi"));
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a PRINT_WAIT before a MOVE is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_PrintWait(REPLAY_WAIT_NONE);
    ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_POUND);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a PRINT_WAIT before END is refused")
{
    ReplayStream_Begin();
    ReplayStream_PrintWait(REPLAY_WAIT_NONE);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

// Rule 12 (#265): PART_END ends a part of a live stream, and rules 5, 7 and 11 refuse it as the op
// that their own waits for.
TEST("Replay: order: a PART_END in a replay is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_PartEnd();
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a PRINT_WAIT before PART_END is refused")
{
    ReplayStream_Begin();
    ReplayStream_PrintWait(REPLAY_WAIT_NONE);
    ReplayStream_PartEnd();
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a TOGETHER that runs into PART_END is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Together(2);
    ReplayStream_Hit(REPLAY_SIDE_NEAR, REPLAY_EFFECTIVENESS_NORMAL);
    ReplayStream_PartEnd();
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a DISGUISE before PART_END is refused")
{
    ReplayStream_Begin();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_STARMIE, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
    ReplayStream_Disguise(REPLAY_SIDE_NEAR, 1);
    ReplayStream_PartEnd();
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

// Rule 8 (#191): a CHOOSE opens its menu for the battler of a near position (#251).
static const struct ReplayStreamChoose sChooseTurn =
{
    .menu = REPLAY_CHOOSE_MENU_TURN,
    .moves = { { MOVE_TACKLE, 35, 35 }, { MOVE_EMBER, 3, 25 }, { MOVE_SURF, 15, 15 }, { MOVE_THUNDERBOLT, 0, 15 } },
    .gimmick = REPLAY_GIMMICK_TERA,
    .gimmickValue = TYPE_WATER,
    .trapped = FALSE,
    .order = { 0, 2, 1, 3, 4, 5 },
    .taken = REPLAY_CHOOSE_TAKEN_NONE,
};

static const struct ReplayStreamChoose sChooseSwitch =
{
    .menu = REPLAY_CHOOSE_MENU_SWITCH,
    .trapped = FALSE,
    .order = { 1, 0, 2, 3, 4, 5 },
    .taken = REPLAY_CHOOSE_TAKEN_NONE,
};

static const struct ReplayStreamChoose sChooseRevive =
{
    .menu = REPLAY_CHOOSE_MENU_REVIVE,
    .trapped = FALSE,
    .order = { 1, 0, 2, 3, 4, 5 },
    .taken = REPLAY_CHOOSE_TAKEN_NONE,
};

TEST("Replay: order: a CHOOSE before any SEND_OUT is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_Choose(REPLAY_SIDE_NEAR, &sChooseTurn);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a turn CHOOSE after the near battler fainted is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_NEAR);
    ReplayStream_Choose(REPLAY_SIDE_NEAR, &sChooseTurn);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a switch CHOOSE after the near battler fainted passes")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_NEAR);
    ReplayStream_Choose(REPLAY_SIDE_NEAR, &sChooseSwitch);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a switch CHOOSE before any SEND_OUT is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_Choose(REPLAY_SIDE_NEAR, &sChooseSwitch);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a switch CHOOSE with the near battler still out passes")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Choose(REPLAY_SIDE_NEAR, &sChooseSwitch);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

// A revival's list (#231) opens for the battler that uses Revival Blessing.
TEST("Replay: order: a revive CHOOSE with the near battler still out passes")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Choose(REPLAY_SIDE_NEAR, &sChooseRevive);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a revive CHOOSE after the near battler fainted is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_NEAR);
    ReplayStream_Choose(REPLAY_SIDE_NEAR, &sChooseRevive);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a revive CHOOSE before any SEND_OUT is refused")
{
    ReplayStream_Begin();
    ReplayStream_Intro();
    ReplayStream_Choose(REPLAY_SIDE_NEAR, &sChooseRevive);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a CHOOSE for each near battler of a double passes")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Choose(REPLAY_POSITION_NEAR, &sChooseTurn);
    ReplayStream_Choose(REPLAY_POSITION_NEAR_RIGHT, &sChooseTurn);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a turn CHOOSE where the near right battler fainted is refused")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_POSITION_NEAR_RIGHT);
    ReplayStream_Choose(REPLAY_POSITION_NEAR_RIGHT, &sChooseTurn);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a turn CHOOSE for the right battler after the left one fainted passes")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_POSITION_NEAR);
    ReplayStream_Choose(REPLAY_POSITION_NEAR_RIGHT, &sChooseTurn);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a switch CHOOSE for each near battler after both fainted passes")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_POSITION_NEAR);
    ReplayStream_Faint(REPLAY_POSITION_NEAR_RIGHT);
    ReplayStream_Choose(REPLAY_POSITION_NEAR, &sChooseSwitch);
    ReplayStream_Choose(REPLAY_POSITION_NEAR_RIGHT, &sChooseSwitch);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: order: a revive CHOOSE where the near right battler fainted is refused")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_POSITION_NEAR_RIGHT);
    ReplayStream_Choose(REPLAY_POSITION_NEAR_RIGHT, &sChooseRevive);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: order: a CHOOSE before the SEND_OUTs of a double is refused")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Intro();
    ReplayStream_Choose(REPLAY_POSITION_NEAR_RIGHT, &sChooseTurn);
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}
