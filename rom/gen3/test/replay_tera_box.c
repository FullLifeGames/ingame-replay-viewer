#include "global.h"
#include "battle.h"
#include "battle_interface.h"
#include "battle_terastal.h"
#include "sprite.h"
#include "test/replay_test.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// The healthbox at a Terastallization (#228). ApplyBattlerVisualsForTeraAnim redraws the mon's box
// between TERA_CHARGE, which shows the boxes again at its end, and TERA_ACTIVATE. A redraw on a
// frame that shows the box can show half a name (replay_forms.c), so TERA hides it for that frame.

#define TERA_OP 3        // in a single
#define DOUBLE_TERA_OP 6 // after INTRO, four SEND_OUTs and the PAUSE

static void StartSingle(void)
{
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

static void ExpectBoxRedrawnHidden(u32 op, u32 side)
{
    EXPECT(!ReplayTest_HealthboxDrawnWhileShown(op, side));
    EXPECT(ReplayTest_HealthboxDrawnWhileHidden(op, side));
    EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(op, side), 1);
    EXPECT_EQ(ReplayTest_HealthboxHides(op, side), 1);
}

static void ExpectBoxWithIndicator(u32 battler)
{
    EXPECT(!gSprites[gHealthboxSpriteIds[battler]].invisible);
    EXPECT(ReplayTest_ShowsIndicator(battler, TAG_TERA_INDICATOR_PAL));
}

REPLAY_TEST("TERA redraws the healthbox on a frame that hides it, on either side")
{
    STREAM
    {
        ReplayTest_WatchHealthboxes();
        StartSingle();
        ReplayStream_Tera(REPLAY_SIDE_NEAR, TYPE_FAIRY);
        ReplayStream_Tera(REPLAY_SIDE_FAR, TYPE_WATER);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectBoxRedrawnHidden(TERA_OP, REPLAY_SIDE_NEAR);
        ExpectBoxRedrawnHidden(TERA_OP + 1, REPLAY_SIDE_FAR);
        // The other side's box stays as it is.
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(TERA_OP, REPLAY_SIDE_FAR), 0);
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(TERA_OP + 1, REPLAY_SIDE_NEAR), 0);
        ExpectBoxWithIndicator(GetBattlerAtPosition(B_POSITION_PLAYER_LEFT));
        ExpectBoxWithIndicator(GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT));
    }
}

REPLAY_TEST("TERA in a double redraws the healthbox on a frame that hides it")
{
    STREAM
    {
        ReplayTest_WatchHealthboxes();
        ReplayStream_Double();
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
        ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0); // the last ball's fade task ends by itself
        ReplayStream_Tera(REPLAY_POSITION_NEAR, TYPE_FAIRY);
        ReplayStream_Tera(REPLAY_POSITION_FAR, TYPE_WATER);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectBoxRedrawnHidden(DOUBLE_TERA_OP, REPLAY_SIDE_NEAR);
        ExpectBoxRedrawnHidden(DOUBLE_TERA_OP + 1, REPLAY_SIDE_FAR);
        ExpectBoxWithIndicator(GetBattlerAtPosition(B_POSITION_PLAYER_LEFT));
        ExpectBoxWithIndicator(GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT));
    }
}

// With both animations played no frame shows the box while it is redrawn either.
REPLAY_TEST("TERA with its animations redraws the healthbox while it is hidden alone")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        ReplayTest_WatchHealthboxes();
        StartSingle();
        ReplayStream_Tera(REPLAY_SIDE_NEAR, TYPE_FAIRY);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(TERA_OP, REPLAY_SIDE_NEAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(TERA_OP, REPLAY_SIDE_NEAR));
        ExpectBoxWithIndicator(GetBattlerAtPosition(B_POSITION_PLAYER_LEFT));
    }
}

// The redraw shows a gimmick's indicator, so the op hides the box again with it.
REPLAY_TEST("TERA redraws a healthbox that is hidden already and leaves it hidden with its indicator")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    STREAM
    {
        ReplayTest_WatchHealthboxes();
        ReplayTest_HideHealthboxAtOp(TERA_OP, REPLAY_SIDE_NEAR);
        StartSingle();
        ReplayStream_Tera(REPLAY_SIDE_NEAR, TYPE_FAIRY);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(TERA_OP, REPLAY_SIDE_NEAR));
        EXPECT(gSprites[gHealthboxSpriteIds[battler]].invisible);
        EXPECT(gSprites[gBattleStruct->gimmick.indicatorSpriteId[battler]].invisible);
    }
}
