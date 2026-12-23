#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "battle_bg.h"
#include "battle_environment.h"
#include "decompress.h"
#include "malloc.h"
#include "palette.h"
#include "test/battle.h"
#include "test/replay_test.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/moves.h"
#include "constants/species.h"

// The background of a replay (#219): the header names one of the 23 that have a picture of their
// own, and the battle plays on it from its first frame (patch 0005). FRONTIER is the one a recorded
// link battle has in the game, with the Building's entry. The tests read the tiles, the map and the
// palette that the battle put into VRAM. A headless test leaves the opening's drawing out
// (CB2_InitBattleInternal), so they call DrawBattleEntryBackground themselves.

// Whether the data at vram is what the compressed data gives.
static bool32 HoldsData(const void *vram, const void *compressed)
{
    u32 size = GetDecompressedDataSize(compressed);
    void *expected = Alloc(size);
    bool32 holds;

    DecompressDataWithHeaderWram(compressed, expected);
    holds = (memcmp(vram, expected, size) == 0);
    Free(expected);
    return holds;
}

// Where LoadBattleEnvironmentGfx and LoadBattleEnvironmentEntryGfx (battle_bg.c) put a background
// and its entry.
static bool32 ShowsBackground(const struct BattleBackground *background, const void *palette)
{
    return HoldsData((const void *)BG_CHAR_ADDR(2), background->tileset)
        && HoldsData((const void *)BG_SCREEN_ADDR(26), background->tilemap)
        && memcmp(&gPlttBufferUnfaded[BG_PLTT_ID(2)], palette, 3 * PLTT_SIZE_4BPP) == 0;
}

static bool32 ShowsEnvironment(u32 environment)
{
    return ShowsBackground(&gBattleEnvironmentInfo[environment].background, gBattleEnvironmentInfo[environment].palette);
}

static bool32 ShowsEntry(const struct BattleBackgroundEntry *entry)
{
    return HoldsData((const void *)BG_CHAR_ADDR(1), entry->tileset)
        && HoldsData((const void *)BG_SCREEN_ADDR(28), entry->tilemap);
}

static void PlayOn(u32 background)
{
    ReplayStream_Background(background);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
}

#define BACKGROUND_TEST(_name) \
    REPLAY_TEST("The battle plays on the background " #_name) \
    { \
        STREAM { PlayOn(REPLAY_BACKGROUND_##_name); } \
        THEN \
        { \
            EXPECT_EQ(gBattleEnvironment, BATTLE_ENVIRONMENT_##_name); \
            EXPECT(ShowsEnvironment(BATTLE_ENVIRONMENT_##_name)); \
            DrawBattleEntryBackground(); \
            EXPECT(ShowsEntry(&gBattleEnvironmentInfo[BATTLE_ENVIRONMENT_##_name].entry)); \
            EXPECT(ShowsEnvironment(BATTLE_ENVIRONMENT_##_name)); \
        } \
    }

BACKGROUND_TEST(GRASS)
BACKGROUND_TEST(LONG_GRASS)
BACKGROUND_TEST(SAND)
BACKGROUND_TEST(UNDERWATER)
BACKGROUND_TEST(WATER)
BACKGROUND_TEST(POND)
BACKGROUND_TEST(MOUNTAIN)
BACKGROUND_TEST(CAVE)
BACKGROUND_TEST(BUILDING)
BACKGROUND_TEST(PLAIN)
BACKGROUND_TEST(FRONTIER)
BACKGROUND_TEST(GYM)
BACKGROUND_TEST(LEADER)
BACKGROUND_TEST(MAGMA)
BACKGROUND_TEST(AQUA)
BACKGROUND_TEST(SIDNEY)
BACKGROUND_TEST(PHOEBE)
BACKGROUND_TEST(GLACIA)
BACKGROUND_TEST(DRAKE)
BACKGROUND_TEST(CHAMPION)
BACKGROUND_TEST(GROUDON)
BACKGROUND_TEST(KYOGRE)
BACKGROUND_TEST(RAYQUAZA)

// What a recorded link battle draws with no word from us (GetBattleEnvironmentOverride and
// DrawBattleEntryBackground): the Frontier's picture and the Building's entry. The Frontier's row
// also has the Building's opening slide, so a stream that names no other background looks as every
// stream before version 15 did.
REPLAY_TEST("The Frontier has the Building's entry and slide, as a recorded link battle does")
{
    STREAM { PlayOn(REPLAY_BACKGROUND_FRONTIER); }
    THEN
    {
        EXPECT(ShowsEnvironment(BATTLE_ENVIRONMENT_FRONTIER));
        DrawBattleEntryBackground();
        EXPECT(ShowsEntry(&gBattleEnvironmentInfo[BATTLE_ENVIRONMENT_BUILDING].entry));
        EXPECT(gBattleEnvironmentInfo[BATTLE_ENVIRONMENT_FRONTIER].battleIntroSlide == gBattleEnvironmentInfo[BATTLE_ENVIRONMENT_BUILDING].battleIntroSlide);
    }
}

// A terrain draws its own background over the replay's (B_TERRAIN_BG_CHANGE), and the fade after
// its end brings the replay's back. Headless tests skip the fade unless FORCE_MOVE_ANIM is set.
static void PlayTerrainOnGrass(bool32 ends)
{
    ReplayStream_Background(REPLAY_BACKGROUND_GRASS);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Terrain(REPLAY_TERRAIN_PSYCHIC);
    ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_RESTORE_BG);
    if (ends)
    {
        ReplayStream_Terrain(REPLAY_TERRAIN_NONE);
        ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_RESTORE_BG);
    }
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
}

REPLAY_TEST("A terrain's background covers the replay's while it lasts")
{
    STREAM { FORCE_MOVE_ANIM(TRUE); PlayTerrainOnGrass(FALSE); }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(!ShowsEnvironment(BATTLE_ENVIRONMENT_GRASS));
        EXPECT(!ShowsEnvironment(BATTLE_ENVIRONMENT_FRONTIER));
    }
}

REPLAY_TEST("The fade after a terrain's end brings the replay's background back")
{
    STREAM { FORCE_MOVE_ANIM(TRUE); PlayTerrainOnGrass(TRUE); }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(ShowsEnvironment(BATTLE_ENVIRONMENT_GRASS));
    }
}

// Delta Stream's animation (#227) blends its picture in on BG1, the text box's neighbour, with the
// sandstorm's tiles, so the background it plays over is the replay's before and after.
REPLAY_TEST("The strong winds leave the replay's background as it was")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        ReplayStream_Background(REPLAY_BACKGROUND_DRAKE);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_Weather(REPLAY_WEATHER_STRONG_WINDS);
        ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_STRONG_WINDS);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_STRONG_WINDS, nearMon); }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT_GT(ReplayTest_FrameAtOpStart(5) - ReplayTest_FrameAtOpStart(4), 100);
        EXPECT(ShowsEnvironment(BATTLE_ENVIRONMENT_DRAKE));
        EXPECT_EQ(gBattle_BG1_X, 0);
        EXPECT_EQ(gBattle_BG1_Y, 0);
    }
}

SINGLE_BATTLE_TEST("Replay: an upstream battle keeps the environment its test asks for")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(SPECIES_WOBBUFFET);
        Environment(BATTLE_ENVIRONMENT_CAVE);
    }
    WHEN { TURN { MOVE(player, MOVE_CELEBRATE); } }
    THEN
    {
        EXPECT_EQ(Replay_GetForcedEnvironment(), BATTLE_ENVIRONMENT_CAVE + 1);
        EXPECT_EQ(gBattleEnvironment, BATTLE_ENVIRONMENT_CAVE);
        EXPECT(ShowsEnvironment(BATTLE_ENVIRONMENT_CAVE));
    }
}

SINGLE_BATTLE_TEST("Replay: an upstream battle that asks for no environment gets none from us")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(SPECIES_WOBBUFFET);
    }
    WHEN { TURN { MOVE(player, MOVE_CELEBRATE); } }
    THEN
    {
        EXPECT_EQ(Replay_GetForcedEnvironment(), 0);
        EXPECT(gBattleEnvironment != BATTLE_ENVIRONMENT_FRONTIER);
    }
}
