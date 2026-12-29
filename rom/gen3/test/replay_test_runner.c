#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "battle_controllers.h"
#include "battle_dynamax.h"
#include "battle_gfx_sfx_util.h"
#include "battle_gimmick.h"
#include "battle_interface.h"
#include "battle_main.h"
#include "battle_message.h"
#include "battle_util.h"
#include "battle_util2.h"
#include "bg.h"
#include "decompress.h"
#include "m4a.h"
#include "main.h"
#include "malloc.h"
#include "palette.h"
#include "pokemon.h"
#include "replay_ops.h"
#include "sound.h"
#include "sprite.h"
#include "string_util.h"
#include "text.h"
#include "window.h"
#include "test/replay_test.h"
#include "constants/characters.h"
#include "constants/rgb.h"
#include "constants/songs.h"

// The runner of REPLAY_TEST (#7). It borrows upstream's event queue and matchers: SCENE queues
// into gBattleTestRunnerState, and the recorders in test_runner_battle.c match each message, HP
// change, animation, ability pop-up, status icon and effectiveness sound against it. The battle
// itself is ours: Replay_Start sets it up from the stream. After END, or after the outro of a test
// that calls ReplayTest_PlayOutro, the interpreter calls ReplayTest_AtEnd, which runs THEN while
// the battle is still up, and then leaves the battle through CB2_QuitRecordedBattle into
// CB2_ReplayTest_Done.

#define STATE gBattleTestRunnerState
#define DATA gBattleTestRunnerState->data

EWRAM_DATA bool8 gReplayTestRunStream = FALSE;
static EWRAM_DATA u16 sCheckedProgress = 0;
static EWRAM_DATA u8 sKOAnimsAtOpStart[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA u32 sFrame = 0;
static EWRAM_DATA u32 sFramesAtOpStart[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA u8 sAnimMoveTurnsAtOpStart[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA u8 sMoveTypesAtOpStart[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA u16 sDisguisesAtOpStart[REPLAY_TEST_RECORDED_OPS][MAX_BATTLERS_COUNT] = {0};
static EWRAM_DATA bool8 sIndicatorsShownAtOpStart[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA bool8 sPopUpsHeldAtOpStart[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA bool8 sMonsShownAtOpStart[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA bool8 sHealthboxesShownAtOpStart[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA const struct SongHeader *sSongsAtOpStart[REPLAY_TEST_RECORDED_OPS] = {NULL};
static EWRAM_DATA u16 sPrintWaits[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA bool8 sMoveAnimRecorded = FALSE;
static EWRAM_DATA u8 sMoveTypeAtMoveAnim = TYPE_NONE;
static EWRAM_DATA struct ReplayTestTrainerSprite sTrainerSpritesAtOpStart[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA u8 sBallsAtOpStart[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA const u16 *sKeys = NULL;
static EWRAM_DATA u32 sKeyCount = 0;
static EWRAM_DATA u32 sKeyAt = 0;
static EWRAM_DATA u32 sKeyQuiet = 0;
static EWRAM_DATA MainCallback sKeyCallback2 = NULL;
static EWRAM_DATA struct ReplayTestLook sLooks[REPLAY_TEST_LOOKS] = {0};
static EWRAM_DATA u32 sKeyFrames[REPLAY_TEST_KEYS] = {0};
static EWRAM_DATA u32 sEndedFrame = 0;
static EWRAM_DATA MainCallback sCallback2AtEnded = NULL;
static EWRAM_DATA bool8 sPlayOutro = FALSE;
static EWRAM_DATA bool8 sHideBox = FALSE; // whether op sHideBoxOp starts with sHideBoxSide's healthbox hidden
static EWRAM_DATA u32 sHideBoxOp = 0;
static EWRAM_DATA u8 sHideBoxSide = 0;
static EWRAM_DATA bool8 sHoldB = FALSE;
static EWRAM_DATA struct ReplayProgress sProgressAtOutroStart = {0};
static EWRAM_DATA bool8 sLowHpBeepAtOutroStart = FALSE;
static EWRAM_DATA bool8 sVisibleAtOutroReturn[MAX_BATTLERS_COUNT] = {0};
static EWRAM_DATA bool8 sAloneAtOutroReturn[MAX_BATTLERS_COUNT] = {0};
static EWRAM_DATA bool8 sWatchHealthboxes = FALSE;
static EWRAM_DATA s16 sHealthboxMarkOps[REPLAY_STREAM_SIDE_COUNT] = {0}; // the op that ran when the mark was set, or -1
static EWRAM_DATA bool8 sHealthboxMarksShown[REPLAY_STREAM_SIDE_COUNT] = {0}; // whether the OAM showed the box then
static EWRAM_DATA bool8 sHealthboxesDrawnWhileShown[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA bool8 sHealthboxesDrawnWhileHidden[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA u16 sHealthboxHiddenFrames[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA u8 sHealthboxHides[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA bool8 sHealthboxWasShown[REPLAY_STREAM_SIDE_COUNT] = {0}; // by the OAM of the last watched frame
static EWRAM_DATA u16 sWatchedSpriteTags[REPLAY_TEST_SPRITE_TAGS] = {0}; // 0 for none
static EWRAM_DATA bool8 sSpriteTagsSeen[REPLAY_TEST_SPRITE_TAGS] = {0};
static EWRAM_DATA u32 sNextPart = 0;
static EWRAM_DATA u32 sHeldEnds = 0;
static EWRAM_DATA u32 sPartDelay = 0;
static EWRAM_DATA u32 sWaited = 0;
static EWRAM_DATA u32 sHeldFrames = 0;
static EWRAM_DATA u16 sDoneAtWait = 0;
static EWRAM_DATA bool8 sHeldMoved = FALSE;

static void CB2_ReplayTest_Done(void);

static void InvokeReplayTest(const struct BattleTest *test)
{
    test->function.singles(NULL, 0, &gBattleMons[B_POSITION_PLAYER_LEFT], &gBattleMons[B_POSITION_OPPONENT_LEFT]);
}

static void ReplayTest_SetUp(void *data)
{
    memset(STATE, 0, sizeof(*STATE));
    STATE->battlersCount = 2;
    DATA.queuedEventsFailIndex = MAX_QUEUED_EVENTS;
    sCheckedProgress = 0;
    memset(sKOAnimsAtOpStart, 0, sizeof(sKOAnimsAtOpStart));
    sFrame = 0;
    memset(sFramesAtOpStart, 0, sizeof(sFramesAtOpStart));
    memset(sAnimMoveTurnsAtOpStart, 0, sizeof(sAnimMoveTurnsAtOpStart));
    memset(sMoveTypesAtOpStart, 0, sizeof(sMoveTypesAtOpStart));
    memset(sDisguisesAtOpStart, 0, sizeof(sDisguisesAtOpStart));
    memset(sIndicatorsShownAtOpStart, 0, sizeof(sIndicatorsShownAtOpStart));
    memset(sPopUpsHeldAtOpStart, 0, sizeof(sPopUpsHeldAtOpStart));
    memset(sMonsShownAtOpStart, 0, sizeof(sMonsShownAtOpStart));
    memset(sHealthboxesShownAtOpStart, 0, sizeof(sHealthboxesShownAtOpStart));
    memset(sSongsAtOpStart, 0, sizeof(sSongsAtOpStart));
    memset(sPrintWaits, 0, sizeof(sPrintWaits));
    sMoveAnimRecorded = FALSE;
    sMoveTypeAtMoveAnim = TYPE_NONE;
    memset(sTrainerSpritesAtOpStart, 0, sizeof(sTrainerSpritesAtOpStart));
    memset(sBallsAtOpStart, 0, sizeof(sBallsAtOpStart));
    sKeys = NULL;
    sKeyCount = 0;
    sKeyAt = 0;
    sKeyQuiet = 0;
    sKeyCallback2 = NULL;
    memset(sLooks, 0, sizeof(sLooks));
    memset(sKeyFrames, 0, sizeof(sKeyFrames));
    sEndedFrame = 0;
    sCallback2AtEnded = NULL;
    sPlayOutro = FALSE;
    sHideBox = FALSE;
    sHoldB = FALSE;
    memset(&sProgressAtOutroStart, 0, sizeof(sProgressAtOutroStart));
    sLowHpBeepAtOutroStart = FALSE;
    memset(sVisibleAtOutroReturn, 0, sizeof(sVisibleAtOutroReturn));
    memset(sAloneAtOutroReturn, 0, sizeof(sAloneAtOutroReturn));
    sWatchHealthboxes = FALSE;
    memset(sHealthboxesDrawnWhileShown, 0, sizeof(sHealthboxesDrawnWhileShown));
    memset(sHealthboxesDrawnWhileHidden, 0, sizeof(sHealthboxesDrawnWhileHidden));
    memset(sHealthboxHiddenFrames, 0, sizeof(sHealthboxHiddenFrames));
    memset(sHealthboxHides, 0, sizeof(sHealthboxHides));
    memset(sHealthboxWasShown, 0, sizeof(sHealthboxWasShown));
    memset(sWatchedSpriteTags, 0, sizeof(sWatchedSpriteTags));
    memset(sSpriteTagsSeen, 0, sizeof(sSpriteTagsSeen));
    sNextPart = 0;
    sHeldEnds = 0;
    sPartDelay = 0;
    sWaited = 0;
    sHeldFrames = 0;
    sDoneAtWait = 0;
    sHeldMoved = FALSE;
    Replay_Unload();
}

// A live stream starts with its first part held, in the room of the writer's whole buffer
// (replay_test.h); a replay plays the bytes written.
static u32 HoldFirstPart(void)
{
    if (!Replay_IsLive(ReplayStream_Data()))
        return ReplayStream_Length();
    if (ReplayStream_PartCount() != 0)
        ReplayStream_SetU32(REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH, ReplayStream_PartLength(0));
    sNextPart = 1;
    return ReplayStream_Room();
}

static void ReplayTest_Run(void *data)
{
    enum ReplayError error;

    ReplayStream_Begin();
    gReplayTestRunStream = TRUE;
    STATE->runScene = TRUE;
    InvokeReplayTest(data);
    gReplayTestRunStream = FALSE;
    STATE->runScene = FALSE;
    error = Replay_Start(ReplayStream_Data(), HoldFirstPart(), sPlayOutro ? REPLAY_OUTRO_THEN_EXIT : REPLAY_EXIT_AT_END, CB2_ReplayTest_Done);
    if (error != REPLAY_ERROR_NONE)
        Test_ExitWithResult(TEST_RESULT_FAIL, SourceLine(0), "%s:%d: the interpreter refused the stream with error %d", gTestRunnerState.test->filename, SourceLine(0), error);
}

// As TestRunner_Battle_AfterLastTurn: every queued event matched, NOT groups aside.
static void CheckQueuedEvents(void)
{
    const struct QueuedEvent *event;
    u32 line;

    while (DATA.trial.queuedEvent < DATA.queuedEventsCount
        && DATA.queuedEvents[DATA.trial.queuedEvent].groupType == QUEUE_GROUP_NONE_OF)
        DATA.trial.queuedEvent += DATA.queuedEvents[DATA.trial.queuedEvent].groupSize;
    if (DATA.trial.queuedEvent == DATA.queuedEventsCount)
        return;
    event = &DATA.queuedEvents[DATA.trial.queuedEvent];
    line = SourceLine(event->sourceLineOffset);
    if (event->type == QUEUED_MESSAGE_EVENT)
        Test_ExitWithResult(TEST_RESULT_FAIL, line, "%s:%d: Unmatched MESSAGE(\"%S\")", gTestRunnerState.test->filename, line, event->as.message.pattern);
    Test_ExitWithResult(TEST_RESULT_FAIL, line, "%s:%d: Unmatched event of type %d", gTestRunnerState.test->filename, line, event->type);
}

// After END, while the battle is still up: the SCENE events, then the THEN block.
void ReplayTest_AtEnd(void)
{
    CheckQueuedEvents();
    STATE->runThen = TRUE;
    InvokeReplayTest(gTestRunnerState.test->data);
    STATE->runThen = FALSE;
}

// The page writes a part's bytes first and the length after them; the bytes are in the buffer
// already. With ReplayTest_DelayParts the length goes up only after that many frames of waiting,
// and each of them is checked to have played nothing.
void ReplayTest_AtHeldEnd(void)
{
    if (sNextPart >= ReplayStream_PartCount())
        Test_ExitWithResult(TEST_RESULT_FAIL, SourceLine(0), "%s:%d: the live stream waits after op %d with no part left", gTestRunnerState.test->filename, SourceLine(0), gReplayProgress.done);
    sHeldFrames++;
    if (sWaited == 0)
        sDoneAtWait = gReplayProgress.done;
    else if (gReplayProgress.done != sDoneAtWait)
        sHeldMoved = TRUE;
    if (sWaited++ < sPartDelay)
        return;
    sWaited = 0;
    ReplayStream_SetU32(REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH, ReplayStream_PartLength(sNextPart++));
    sHeldEnds++;
}

void ReplayTest_DelayParts(u32 frames)
{
    sPartDelay = frames;
}

u32 ReplayTest_HeldFrames(void)
{
    return sHeldFrames;
}

bool32 ReplayTest_HeldStill(void)
{
    return !sHeldMoved;
}

u32 ReplayTest_HeldEnds(void)
{
    return sHeldEnds;
}

// A refused part: THEN runs on the refusal screen, and the test leaves the battle at once, as a
// test that failed in the battle does; the tear-down frees what the battle holds.
void ReplayTest_AtRefusal(void)
{
    ReplayTest_AtEnd();
    SetMainCallback2(CB2_ReplayTest_Done);
}

static void RecordTrainerSprites(struct ReplayTestTrainerSprite *recorded)
{
    u32 side;

    for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
    {
        const struct Sprite *sprite = &gSprites[gBattleStruct->trainerSlideSpriteIds[Replay_GetBattler(side)]];

        recorded[side].images = sprite->images;
        recorded[side].affineParam = sprite->oam.affineParam;
        recorded[side].paletteTag = GetSpritePaletteTagByPaletteNum(sprite->oam.paletteNum);
        recorded[side].inUse = sprite->inUse;
    }
}

// CreatePartyStatusSummarySprites (battle_interface.c) keeps the six sprites in its task's data from
// the fourth on, and marks an empty circle in a sprite's last data.
static void RecordBalls(u8 *balls)
{
    u32 side, i;

    for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
    {
        u32 battler = Replay_GetBattler(side);

        balls[side] = 0;
        if (!gBattleSpritesDataPtr->healthBoxesData[battler].partyStatusSummaryShown)
            continue;
        for (i = 0; i < PARTY_SIZE; i++)
        {
            if (gSprites[gTasks[gBattlerStatusSummaryTaskId[battler]].data[3 + i]].data[7] == 0)
                balls[side]++;
        }
    }
}

static void RecordIndicators(bool8 *shown)
{
    u32 side;

    for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
        shown[side] = !gSprites[gBattleStruct->gimmick.indicatorSpriteId[Replay_GetBattler(side)]].invisible;
}

// The state as it stands: GetIllusionMonPtr would set one that is not set yet.
static void RecordDisguises(u16 *disguises)
{
    u32 battler;

    for (battler = 0; battler < gBattlersCount; battler++)
    {
        const struct Illusion *illusion = &gBattleStruct->illusion[battler];

        if (illusion->state == ILLUSION_ON)
            disguises[GetBattlerPosition(battler)] = GetMonData(illusion->mon, MON_DATA_SPECIES);
    }
}

// Each side's left mon and its healthbox, and the song.
static void RecordPicture(u32 op)
{
    u32 side;

    for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
    {
        u32 battler = Replay_GetBattler(side);
        const struct Sprite *mon = &gSprites[gBattlerSpriteIds[battler]];

        sMonsShownAtOpStart[op][side] = mon->inUse && !mon->invisible;
        sHealthboxesShownAtOpStart[op][side] = !gSprites[gHealthboxSpriteIds[battler]].invisible;
    }
    sSongsAtOpStart[op] = gMPlayInfo_BGM.songHeader;
}

void ReplayTest_AtOpStart(u32 op)
{
    if (sHideBox && op == sHideBoxOp)
        SetHealthboxSpriteInvisible(gHealthboxSpriteIds[Replay_GetBattler(sHideBoxSide)]);
    if (op >= REPLAY_TEST_RECORDED_OPS)
        return;
    sKOAnimsAtOpStart[op] = gBattleStruct->battlerKOAnimsRunning;
    sFramesAtOpStart[op] = sFrame;
    sAnimMoveTurnsAtOpStart[op] = gAnimMoveTurn;
    sMoveTypesAtOpStart[op] = gBattleStruct->dynamicMoveType;
    RecordDisguises(sDisguisesAtOpStart[op]);
    RecordIndicators(sIndicatorsShownAtOpStart[op]);
    sPopUpsHeldAtOpStart[op] = gBattleScripting.fixedPopup;
    RecordTrainerSprites(sTrainerSpritesAtOpStart[op]);
    RecordBalls(sBallsAtOpStart[op]);
    RecordPicture(op);
}

void ReplayTest_PlayOutro(void)
{
    sPlayOutro = TRUE;
}

void ReplayTest_HoldB(void)
{
    sHoldB = TRUE;
}

void ReplayTest_HideHealthboxAtOp(u32 op, u32 side)
{
    sHideBox = TRUE;
    sHideBoxOp = op;
    sHideBoxSide = side;
}

void ReplayTest_WatchHealthboxes(void)
{
    u32 side;

    sWatchHealthboxes = TRUE;
    for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
        sHealthboxMarkOps[side] = -1;
}

// Eight pixels of eight colors in a row, which neither a fill nor a glyph of the small font draws.
#define HEALTHBOX_MARK 0x76543210
// Pixels 24 to 31 of the box's line 8 lie inside the name row that UpdateNickInHealthbox clears
// on either side: x 16 to 70 on the near side, 8 to 62 on the far side, lines 5 to 15.
#define HEALTHBOX_MARK_X 24
#define HEALTHBOX_MARK_Y 8

// The four bytes of the mark in the box sprite's tiles, which the battle maps in one dimension.
static vu32 *GetHealthboxMark(u32 healthboxSpriteId)
{
    const struct Sprite *sprite = &gSprites[healthboxSpriteId];
    u32 tilesWide = gOamDimensions[sprite->oam.shape][sprite->oam.size].width / 8;
    u32 tile = sprite->oam.tileNum + (HEALTHBOX_MARK_Y / 8) * tilesWide + HEALTHBOX_MARK_X / 8;

    return (vu32 *)(OBJ_VRAM0 + tile * TILE_SIZE_4BPP + (HEALTHBOX_MARK_Y % 8) * sizeof(u32));
}

// Whether the OAM that the screen draws now, which the last VBlank copied from gMain.oamBuffer,
// shows a sprite with these tiles. BuildOamBuffer leaves an invisible sprite out.
static bool32 IsInOam(u32 tileNum)
{
    const struct OamData *oam = (const struct OamData *)OAM;
    u32 i;

    for (i = 0; i < OAM_SIZE / sizeof(struct OamData); i++)
    {
        if (oam[i].tileNum == tileNum && oam[i].affineMode != ST_OAM_AFFINE_ERASE)
            return TRUE;
    }
    return FALSE;
}

// The game writes a healthbox's tiles from the battle's main function and the controllers, which
// run after the VBlank, while the screen draws with the OAM that VBlank copied. A mark set on one
// frame and gone on the next was written over while the box showed, or while it was hidden, as
// that OAM had it. Replay_GetBattler names the battler at the side's left position.
static void WatchHealthboxes(void)
{
    u32 side;

    if (!sWatchHealthboxes)
        return;
    for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
    {
        u32 healthboxSpriteId = gHealthboxSpriteIds[Replay_GetBattler(side)];
        vu32 *mark = GetHealthboxMark(healthboxSpriteId);
        s32 op = sHealthboxMarkOps[side];

        if (op >= 0 && *mark != HEALTHBOX_MARK && sHealthboxMarksShown[side])
            sHealthboxesDrawnWhileShown[op][side] = TRUE;
        else if (op >= 0 && *mark != HEALTHBOX_MARK)
            sHealthboxesDrawnWhileHidden[op][side] = TRUE;
        sHealthboxMarkOps[side] = -1;
        if (gReplayProgress.done < REPLAY_TEST_RECORDED_OPS && gSprites[healthboxSpriteId].inUse)
        {
            *mark = HEALTHBOX_MARK;
            sHealthboxMarkOps[side] = gReplayProgress.done;
            sHealthboxMarksShown[side] = IsInOam(gSprites[healthboxSpriteId].oam.tileNum);
            if (!sHealthboxMarksShown[side])
                sHealthboxHiddenFrames[gReplayProgress.done][side]++;
            if (!sHealthboxMarksShown[side] && sHealthboxWasShown[side])
                sHealthboxHides[gReplayProgress.done][side]++;
            sHealthboxWasShown[side] = sHealthboxMarksShown[side];
        }
    }
}

static void CheckSpriteTag(u32 n)
{
    if (n >= REPLAY_TEST_SPRITE_TAGS)
        Test_ExitWithResult(TEST_RESULT_FAIL, SourceLine(0), "%s:%d: sprite tag %d is past the %d watched", gTestRunnerState.test->filename, SourceLine(0), n, REPLAY_TEST_SPRITE_TAGS);
}

void ReplayTest_WatchSpriteTag(u32 n, u32 tag)
{
    CheckSpriteTag(n);
    sWatchedSpriteTags[n] = tag;
}

bool32 ReplayTest_SpriteTagSeen(u32 n)
{
    CheckSpriteTag(n);
    return sSpriteTagsSeen[n];
}

static void WatchSpriteTags(void)
{
    u32 i;

    for (i = 0; i < REPLAY_TEST_SPRITE_TAGS; i++)
    {
        if (sWatchedSpriteTags[i] != 0 && GetSpriteTileStartByTag(sWatchedSpriteTags[i]) != TAG_NONE)
            sSpriteTagsSeen[i] = TRUE;
    }
}

// A healthbox sprite is 64x64 at most, two pixels to a byte.
#define HEALTHBOX_TILES_SIZE (64 * 64 / 2)

static const u8 *GetSpriteTiles(u32 spriteId)
{
    return (const u8 *)(OBJ_VRAM0 + gSprites[spriteId].oam.tileNum * TILE_SIZE_4BPP);
}

static u32 GetSpriteTilesSize(u32 spriteId)
{
    const struct OamData *oam = &gSprites[spriteId].oam;

    return gOamDimensions[oam->shape][oam->size].width * gOamDimensions[oam->shape][oam->size].height / 2;
}

bool32 ReplayTest_IsHealthboxCurrent(u32 position)
{
    u32 battler = Replay_GetBattler(position);
    // The box's left and right sprite.
    const u8 sprites[] = { gHealthboxSpriteIds[battler], gSprites[gHealthboxSpriteIds[battler]].oam.affineParam };
    u8 *shown = Alloc(ARRAY_COUNT(sprites) * HEALTHBOX_TILES_SIZE);
    bool32 current = TRUE;
    u32 i;

    for (i = 0; i < ARRAY_COUNT(sprites); i++)
        memcpy(shown + i * HEALTHBOX_TILES_SIZE, GetSpriteTiles(sprites[i]), GetSpriteTilesSize(sprites[i]));
    UpdateHealthboxAttribute(sprites[0], GetBattlerMon(battler), HEALTHBOX_ALL);
    for (i = 0; i < ARRAY_COUNT(sprites); i++)
    {
        if (memcmp(shown + i * HEALTHBOX_TILES_SIZE, GetSpriteTiles(sprites[i]), GetSpriteTilesSize(sprites[i])) != 0)
            current = FALSE;
    }
    Free(shown);
    return current;
}

// The interpreter calls ReplayTest_AtFrame from the battle's main function, which runs before the
// controllers (BattleMainCB1). Controller_DoMoveAnimation launches the animation on one frame and
// runs its script from the next, so the first frame that sees it active comes before its first
// command, and the type it reads here is the type that jumpifmovetypeequal reads.
static void RecordMoveTypeAtMoveAnim(void)
{
    if (sMoveAnimRecorded || !gAnimScriptActive || gAnimMoveIndex == MOVE_NONE)
        return;
    sMoveAnimRecorded = TRUE;
    sMoveTypeAtMoveAnim = GetBattleMoveType(gCurrentMove);
}

void ReplayTest_PressKeys(const u16 *keys, u32 count)
{
    sKeys = keys;
    sKeyCount = count;
    sKeyAt = 0;
}

u32 ReplayTest_KeyFrame(u32 n)
{
    return sKeyFrames[n];
}

u32 ReplayTest_EndedFrame(void)
{
    return sEndedFrame;
}

MainCallback ReplayTest_Callback2AtEnded(void)
{
    return sCallback2AtEnded;
}

const struct ReplayTestLook *ReplayTest_Look(u32 n)
{
    return &sLooks[n];
}

// ShouldHideBattler is the game's own question for a mon that blinks as a target.
u32 ReplayTest_BlinkingTargets(void)
{
    u32 i, positions = 0;

    for (i = 0; i < gBattlersCount; i++)
    {
        if (ShouldHideBattler(i))
            positions |= 1u << GetBattlerPosition(i);
    }
    return positions;
}

u32 ReplayTest_BouncingBattlers(void)
{
    u32 i, positions = 0;

    for (i = 0; i < gBattlersCount; i++)
    {
        if (gBattleSpritesDataPtr->healthBoxesData[i].battlerIsBouncing || gBattleSpritesDataPtr->healthBoxesData[i].healthboxIsBouncing)
            positions |= 1u << GetBattlerPosition(i);
    }
    return positions;
}

// The near battler whose menu is open: CHOOSE gives it the player's controller, one at a time (#251).
static u32 GetAskedBattler(void)
{
    u32 right = Replay_GetBattler(REPLAY_POSITION_NEAR_RIGHT);

    if (IsDoubleBattle() && gBattlerBattleController[right] == BATTLE_CONTROLLER_PLAYER)
        return right;
    return Replay_GetBattler(REPLAY_POSITION_NEAR);
}

// The Max Move the menu names for the move under the cursor. GetMaxMove leaves a type behind, which
// the look must not.
static u32 GetMenuMaxMove(u32 battler, const struct ChooseMoveStruct *info)
{
    u32 type = gBattleStruct->dynamicMoveType;
    u32 maxMove;

    gBattleStruct->dynamicMoveType = TYPE_NONE;
    maxMove = GetMaxMove(battler, info->moves[gMoveSelectionCursor[battler]]);
    gBattleStruct->dynamicMoveType = type;
    return maxMove;
}

static u32 SumWindow(u32 windowId)
{
    const u32 *pixels = (const u32 *)gWindows[windowId].tileData;
    u32 i, sum = 0;
    u32 words = gWindows[windowId].window.width * gWindows[windowId].window.height * TILE_SIZE_4BPP / sizeof(u32);

    for (i = 0; i < words; i++)
        sum = sum * 31 + pixels[i];
    return sum;
}

// The map entries where MoveSelectionCreateCursorAt puts the cursor at each move. BG 0 is 32 entries
// wide.
static void LookAtCursor(struct ReplayTestLook *look)
{
    const u16 *map = GetBgTilemapBuffer(0);
    u32 i, at;

    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        at = (55 + (i & 2)) * 32 + 9 * (i & 1) + 1;
        look->cursorTiles[i][0] = map[at];
        look->cursorTiles[i][1] = map[at + 32];
    }
}

// The number of a right-aligned text of ConvertIntToDecimalStringN, which starts with spacers.
static u32 ReadNumber(const u8 *text)
{
    u32 i, number = 0;

    for (i = 0; i < 3 && text[i] != EOS; i++)
    {
        if (text[i] >= CHAR_0 && text[i] <= CHAR_9)
            number = number * 10 + text[i] - CHAR_0;
    }
    return number;
}

// PrintMoveNameAndPP (pokemon_summary_screen.c) writes a move's PP and max PP into these two
// before it prints them, and nothing on the move page writes there after its last move.
static void LookAtSummary(struct ReplayTestLook *look)
{
    look->summaryPp = ReadNumber(gStringVar1);
    look->summaryMaxPp = ReadNumber(gStringVar2);
}

static void LookAtGimmick(struct ReplayTestLook *look, u32 battler)
{
    u32 i;

    look->triggerPressed = look->triggerVisible && gSprites[look->triggerSpriteId].animNum == 1;
    look->gimmickOn = gBattleStruct->gimmick.playerSelect;
    look->zMoveViable = gBattleStruct->zmove.viable;
    look->zMoveViewed = gBattleStruct->zmove.viewing;
    look->gigantamaxFactor = GetMonData(GetBattlerMon(battler), MON_DATA_GIGANTAMAX_FACTOR);
    look->heldItem = gBattleMons[battler].item;
    look->dynamicMoveType = gBattleStruct->dynamicMoveType;
    if (gBattleResources->bufferA[battler][0] != CONTROLLER_CHOOSEMOVE || gMain.callback2 != BattleMainCB2)
        return; // no move menu, so no moves and no names
    look->maxMove = GetMenuMaxMove(battler, &look->info);
    for (i = 0; i < MAX_MON_MOVES; i++)
        look->nameSums[i] = SumWindow(B_WIN_MOVE_NAME_1 + i);
    LookAtCursor(look);
}

static void TakeLook(u32 n)
{
    u32 battler = GetAskedBattler();
    u8 sprite = gBattleStruct->gimmick.triggerSpriteId;
    struct ReplayTestLook *look = &sLooks[n];
    u32 i;

    look->taken = TRUE;
    look->position = GetBattlerPosition(battler);
    look->picksTarget = (gBattlerControllerFuncs[battler] == HandleInputChooseTarget);
    look->target = GetBattlerPosition(gMultiUsePlayerCursor);
    look->blinking = ReplayTest_BlinkingTargets();
    look->bouncing = ReplayTest_BouncingBattlers();
    look->moveCursor = gMoveSelectionCursor[battler];
    look->movesToChoose = gNumberOfMovesToChoose;
    memcpy(&look->info, &gBattleResources->bufferA[battler][4], sizeof(look->info));
    for (i = 0; i < MAX_MON_MOVES; i++)
        look->ownMoves[i] = gBattleMons[battler].moves[i];
    for (i = 0; i < PARTY_SIZE; i++)
    {
        look->partySpecies[i] = GetMonData(&gPlayerParty[i], MON_DATA_SPECIES);
        look->partyHp[i] = GetMonData(&gPlayerParty[i], MON_DATA_HP);
        look->partyStatus[i] = GetMonData(&gPlayerParty[i], MON_DATA_STATUS);
    }
    look->triggerSpriteId = sprite;
    look->triggerVisible = sprite != 0xFF && gSprites[sprite].inUse && !gSprites[sprite].invisible;
    look->descriptionOpen = gBattleStruct->descriptionSubmenu;
    look->categoryIconSpriteId = gCategoryIconSpriteId;
    LookAtGimmick(look, battler);
    LookAtSummary(look);
}

static void PressKey(u16 key)
{
    gMain.newKeys |= key;
    gMain.newAndRepeatedKeys |= key;
    gMain.heldKeys |= key;
}

// A key goes in on a frame that follows REPLAY_TEST_KEY_GAP quiet ones, so a menu has drawn what
// the last key did before the next arrives. Only a menu that CHOOSE opened takes keys.
static void PressNextKey(void)
{
    u32 battler = GetAskedBattler();
    u16 key;

    if (sKeyAt >= sKeyCount || gReplayLive.state != REPLAY_LIVE_STATE_OPEN)
        return;
    if (gMain.callback2 != sKeyCallback2)
    {
        sKeyCallback2 = gMain.callback2;
        sKeyQuiet = 0;
        return;
    }
    if (gPaletteFade.active || !IsBattleControllerActiveOnLocal(battler))
    {
        sKeyQuiet = 0;
        return;
    }
    if (++sKeyQuiet < ((sKeys[sKeyAt] & 0xFF00) == 0x8000 ? 1 : REPLAY_TEST_KEY_GAP))
        return;
    sKeyQuiet = 0;
    if (sKeyAt < REPLAY_TEST_KEYS)
        sKeyFrames[sKeyAt] = sFrame;
    key = sKeys[sKeyAt++];
    if ((key & 0xFF00) == 0x1000)
        return; // a pause of one gap, for a text that prints and returns by itself
    if ((key & 0xFF00) == 0x4000 || (key & 0xFF00) == 0x8000)
        gReplayLive.close = key & 0xFF;
    else if ((key & 0xFF00) == 0x2000)
        TakeLook(key & 0xFF);
    else
        PressKey(key);
}

// ReadKeys sets gMain.heldKeys from KEYINPUT at the start of each frame, before callback1 runs
// the battle's main function, so a key added here is held when BattleMainCB2 reads it. A battle
// left before END (BattleMainCB2 on a held B) has CB2_QuitRecordedBattle as its callback2 while
// its fade runs, and THEN would never run.
void ReplayTest_AtFrame(void)
{
    sFrame++;
    RecordMoveTypeAtMoveAnim();
    WatchHealthboxes();
    WatchSpriteTags();
    if (gMain.callback2 == CB2_QuitRecordedBattle)
        Test_ExitWithResult(TEST_RESULT_FAIL, SourceLine(0), "%s:%d: the battle left before END, at op %d of %d", gTestRunnerState.test->filename, SourceLine(0), gReplayProgress.done, gReplayProgress.total);
    if (sHoldB)
        gMain.heldKeys |= B_BUTTON;
    if (sEndedFrame == 0 && gReplayLive.state == REPLAY_LIVE_STATE_ENDED)
    {
        sEndedFrame = sFrame;
        sCallback2AtEnded = gMain.callback2;
    }
    PressNextKey();
}

void ReplayTest_AtOutroStart(void)
{
    sProgressAtOutroStart = gReplayProgress;
    sLowHpBeepAtOutroStart = ReplayTest_PlaysLowHpBeep();
}

const struct ReplayProgress *ReplayTest_ProgressAtOutroStart(void)
{
    return &sProgressAtOutroStart;
}

// The beep plays on the music player SE3 (sound/song_table.inc) until m4aSongNumStop stops it or
// its song ends.
bool32 ReplayTest_PlaysLowHpBeep(void)
{
    return gMPlayInfo_SE3.songHeader == gSongTable[SE_LOW_HEALTH].header && IsSpecialSEPlaying();
}

bool32 ReplayTest_LowHpBeepAtOutroStart(void)
{
    return sLowHpBeepAtOutroStart;
}

void ReplayTest_AtOutroReturn(u32 position)
{
    sVisibleAtOutroReturn[position] = !gSprites[gBattlerSpriteIds[Replay_GetBattler(position)]].invisible;
    sAloneAtOutroReturn[position] = (gBattleControllerExecFlags == 0);
}

bool32 ReplayTest_VisibleAtReturn(u32 position)
{
    return sVisibleAtOutroReturn[position];
}

bool32 ReplayTest_AloneAtReturn(u32 position)
{
    return sAloneAtOutroReturn[position];
}

static void CheckRecordedOp(u32 op)
{
    if (op >= REPLAY_TEST_RECORDED_OPS)
        Test_ExitWithResult(TEST_RESULT_FAIL, SourceLine(0), "%s:%d: op %d is past the %d recorded ops", gTestRunnerState.test->filename, SourceLine(0), op, REPLAY_TEST_RECORDED_OPS);
}

u32 ReplayTest_KOAnimsAtOpStart(u32 op)
{
    CheckRecordedOp(op);
    return sKOAnimsAtOpStart[op];
}

bool32 ReplayTest_MonShownAtOpStart(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return sMonsShownAtOpStart[op][side];
}

bool32 ReplayTest_HealthboxShownAtOpStart(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return sHealthboxesShownAtOpStart[op][side];
}

bool32 ReplayTest_PlaysSongAtOpStart(u32 op, u32 song)
{
    CheckRecordedOp(op);
    return sSongsAtOpStart[op] == gSongTable[song].header;
}

u32 ReplayTest_FrameAtOpStart(u32 op)
{
    CheckRecordedOp(op);
    return sFramesAtOpStart[op];
}

u32 ReplayTest_AnimMoveTurnAtOpStart(u32 op)
{
    CheckRecordedOp(op);
    return sAnimMoveTurnsAtOpStart[op];
}

u32 ReplayTest_MoveTypeAtOpStart(u32 op)
{
    CheckRecordedOp(op);
    return sMoveTypesAtOpStart[op];
}

u32 ReplayTest_DisguiseAtOpStart(u32 op, u32 position)
{
    CheckRecordedOp(op);
    return sDisguisesAtOpStart[op][position];
}

bool32 ReplayTest_IndicatorShownAtOpStart(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return sIndicatorsShownAtOpStart[op][side];
}

bool32 ReplayTest_PopUpHeldAtOpStart(u32 op)
{
    CheckRecordedOp(op);
    return sPopUpsHeldAtOpStart[op];
}

bool32 ReplayTest_HealthboxDrawnWhileShown(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return sHealthboxesDrawnWhileShown[op][side];
}

bool32 ReplayTest_HealthboxDrawnWhileHidden(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return sHealthboxesDrawnWhileHidden[op][side];
}

u32 ReplayTest_HealthboxHiddenFrames(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return sHealthboxHiddenFrames[op][side];
}

u32 ReplayTest_HealthboxHides(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return sHealthboxHides[op][side];
}

// gReplayProgress.done is the number of the op that runs: it counts the ops that ended.
void ReplayTest_AtPrint(u32 frames)
{
    if (gReplayProgress.done < REPLAY_TEST_RECORDED_OPS)
        sPrintWaits[gReplayProgress.done] = frames;
}

u32 ReplayTest_PrintWait(u32 op)
{
    CheckRecordedOp(op);
    return sPrintWaits[op];
}

u32 ReplayTest_MoveTypeAtMoveAnim(void)
{
    return sMoveTypeAtMoveAnim;
}

u32 ReplayTest_BallsAtOpStart(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return sBallsAtOpStart[op][side];
}

const struct ReplayTestTrainerSprite *ReplayTest_TrainerSpriteAtOpStart(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return &sTrainerSpritesAtOpStart[op][side];
}

// The color BlendPalette makes of color, coeff sixteenths of the way to blendColor.
static u16 BlendColor(u16 color, u32 coeff, u16 blendColor)
{
    s32 r = GET_R(color), g = GET_G(color), b = GET_B(color);

    return RGB(r + (((GET_R(blendColor) - r) * (s32)coeff) >> 4),
               g + (((GET_G(blendColor) - g) * (s32)coeff) >> 4),
               b + (((GET_B(blendColor) - b) * (s32)coeff) >> 4));
}

bool32 ReplayTest_IsPaletteBlended(u32 battler, u32 coeff, u16 color)
{
    return ReplayTest_IsPaletteOfMon(battler, GetBattlerMon(battler), coeff, color);
}

bool32 ReplayTest_IsPaletteOfMon(u32 battler, struct Pokemon *mon, u32 coeff, u16 color)
{
    const u16 *own = GetMonFrontSpritePal(mon);
    u32 i;

    for (i = 0; i < 16; i++)
    {
        if (gPlttBufferUnfaded[OBJ_PLTT_ID(battler) + i] != BlendColor(own[i], coeff, color))
            return FALSE;
    }
    return TRUE;
}

bool32 ReplayTest_ShowsPictureOf(u32 battler, u32 species)
{
    u8 *picture = AllocZeroed(MAX_MON_PIC_FRAMES * MON_PIC_SIZE);
    const u8 *shown = GetSpriteTiles(gBattlerSpriteIds[battler]);
    bool32 shows = FALSE;
    u32 i;

    HandleLoadSpecialPokePic(!IsOnPlayerSide(battler), picture, species, GetMonData(GetBattlerMon(battler), MON_DATA_PERSONALITY));
    for (i = 0; i < MAX_MON_PIC_FRAMES; i++)
    {
        if (memcmp(shown, picture + i * MON_PIC_SIZE, MON_PIC_SIZE) == 0)
            shows = TRUE;
    }
    Free(picture);
    return shows;
}

bool32 ReplayTest_ShowsIndicator(u32 battler, u32 paletteTag)
{
    const struct Sprite *indicator = &gSprites[gBattleStruct->gimmick.indicatorSpriteId[battler]];

    return !indicator->invisible && indicator->oam.paletteNum == IndexOfSpritePaletteTag(paletteTag);
}

static void CB2_ReplayTest_Done(void)
{
    Replay_Unload();
    SetMainCallback2(CB2_TestRunner);
}

// As TearDownBattle in test_runner_battle.c, for a battle that ended or was cut short: each free
// does nothing for what is already freed. A test cut short can leave a text printing, and text.c
// keeps its printers, blocks of the heap, in a list of its own: the next test's InitHeap would
// leave that list on stale blocks, which its battle then frees (a malloc assertion).
static void ReplayTest_TearDown(void *data)
{
    u32 i;

    for (i = 0; i < MAX_BATTLE_TRAINERS; i++)
    {
        ZeroPartyMons(gParties[i]);
        gPartiesCount[i] = 0;
    }
    for (i = 0; i < MAX_BATTLERS_COUNT; i++)
    {
        gBattlerBattleController[i] = BATTLE_CONTROLLER_NONE;
        gBattlerPartyIndexes[i] = 0;
    }
    DeactivateAllTextPrinters();
    FreeMonSpritesGfx();
    FreeBattleSpritesData();
    FreeBattleResources();
    FreeAllWindowBuffers();
    gMain.inBattle = FALSE;
    Replay_Unload();
}

// Without progress for 60 seconds the runner stops the test as a timeout.
static bool32 ReplayTest_CheckProgress(void *data)
{
    bool32 madeProgress = sCheckedProgress < gReplayProgress.done;
    sCheckedProgress = gReplayProgress.done;
    return madeProgress;
}

const struct TestRunner gReplayTestRunner =
{
    .setUp = ReplayTest_SetUp,
    .run = ReplayTest_Run,
    .tearDown = ReplayTest_TearDown,
    .checkProgress = ReplayTest_CheckProgress,
};
