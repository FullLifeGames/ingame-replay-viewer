#ifndef GUARD_REPLAY_TEST_H
#define GUARD_REPLAY_TEST_H

#include "test/battle.h"
#include "battle_controllers.h"
#include "replay_interpreter.h"
#include "replay_stream.h"

// Tests of the ROM interpreter (#7) in the expansion's make check. A REPLAY_TEST writes an
// instruction stream in its STREAM block, queues the events it expects in SCENE with upstream's
// matchers (MESSAGE, HP_BAR, ANIMATION, ABILITY_POPUP, STATUS_ICON, EFFECTIVENESS_SE, NOT), and
// checks the battle in THEN after the stream has played, while the battle is still up:
//
//     REPLAY_TEST("TURN sets the turn")
//     {
//         STREAM { ReplayStream_Turn(3); ReplayStream_End(REPLAY_OUTCOME_NEAR_WON); }
//         THEN { EXPECT_EQ(gReplayProgress.turn, 3); }
//     }
//
// nearMon and farMon are the battle mons at the near and far position; a double's right ones are
// &gBattleMons[REPLAY_POSITION_NEAR_RIGHT] and &gBattleMons[REPLAY_POSITION_FAR_RIGHT]. Test names
// start with "Replay: ", so `npm run rom:check` runs them all with TESTS=Replay.

extern const struct TestRunner gReplayTestRunner;
extern bool8 gReplayTestRunStream;

#define REPLAY_TEST(_name) \
    static void CAT(Test, __LINE__)(void *, const u32, struct BattlePokemon *, struct BattlePokemon *); \
    __attribute__((section(".tests"), used)) static const struct Test CAT(sTest, __LINE__) = \
    { \
        .name = "Replay: " _name, \
        .filename = __FILE__, \
        .runner = &gReplayTestRunner, \
        .sourceLine = __LINE__, \
        .data = (void *)&(const struct BattleTest) \
        { \
            .type = BATTLE_TEST_SINGLES, \
            .function = { .singles = CAT(Test, __LINE__) }, \
        }, \
    }; \
    static void CAT(Test, __LINE__)(void *results, const u32 i, struct BattlePokemon *nearMon, struct BattlePokemon *farMon)

#define STREAM for (; gReplayTestRunStream; gReplayTestRunStream = FALSE)

// The KO animation counter (gBattleStruct->battlerKOAnimsRunning) when the interpreter started
// op number op of the stream, counted from 0. Recorded for the first REPLAY_TEST_RECORDED_OPS ops;
// a later op fails the test.
#define REPLAY_TEST_RECORDED_OPS 32
u32 ReplayTest_KOAnimsAtOpStart(u32 op);

// The frame on which the interpreter started op number op, counted by the battle's main function
// from the first frame the interpreter runs, recorded as the KO animation counter is. The frames
// between two ops are the second's start minus the first's.
u32 ReplayTest_FrameAtOpStart(u32 op);

// The trainer sprite of a side when the interpreter started op number op, recorded as the KO
// animation counter is. A SEND_OUT's ball throw frees the sprite, so a test reads it at the start
// of the first SEND_OUT, after INTRO drew both trainers.
struct ReplayTestTrainerSprite
{
    const struct SpriteFrameImage *images;
    u16 affineParam; // a front pic's trainer pic (BtlController_HandleDrawTrainerPic)
    u16 paletteTag;  // the tag of the palette the sprite draws with
    bool8 inUse;
};
const struct ReplayTestTrainerSprite *ReplayTest_TrainerSpriteAtOpStart(u32 op, u32 side);

// The balls in a side's row (the party summary, its empty circles not counted) when the interpreter
// started op number op, recorded as the KO animation counter is; 0 with no row on the screen.
u32 ReplayTest_BallsAtOpStart(u32 op, u32 side);

// The animation turn of the last move animation (gAnimMoveTurn) when the interpreter started op
// number op, recorded as the KO animation counter is. At the start of the op after a MOVE it is
// the turn that MOVE's animation read.
u32 ReplayTest_AnimMoveTurnAtOpStart(u32 op);

// The type the move animations read (gBattleStruct->dynamicMoveType, TYPE_NONE for the move's
// own) when the interpreter started op number op, recorded as the KO animation counter is.
u32 ReplayTest_MoveTypeAtOpStart(u32 op);

// Whether the gimmick indicator of a side (REPLAY_SIDE_*), Tera's type, the Mega mark or the
// Dynamax mark, was visible when the interpreter started op number op, recorded as the KO
// animation counter is.
bool32 ReplayTest_IndicatorShownAtOpStart(u32 op, u32 side);

// Whether the battler's sprite palette is its mon's own, blended coeff sixteenths of the way to
// color, as the game tints a Terastallized mon by 8 toward its type's color and a Dynamaxed mon by
// 4 toward red. Coeff 0 is the mon's own palette.
bool32 ReplayTest_IsPaletteBlended(u32 battler, u32 coeff, u16 color);

// The same with the palette of any mon, such as the one a disguise copies.
bool32 ReplayTest_IsPaletteOfMon(u32 battler, struct Pokemon *mon, u32 coeff, u16 color);

// Whether the battler's sprite draws the picture of species, the front one on the far side and the
// back one on the near side, in either of its two frames.
bool32 ReplayTest_ShowsPictureOf(u32 battler, u32 species);

// The species a position's battler was disguised as by the game's Illusion state (SPECIES_NONE with
// the state off) when the interpreter started op number op, recorded as the KO animation counter is.
u32 ReplayTest_DisguiseAtOpStart(u32 op, u32 position);

// Whether the battler's healthbox shows a gimmick's indicator in place of "Lv", drawn with the
// palette of paletteTag: Tera's type, the Mega mark or the mark that Alpha, Omega and Dynamax
// share.
bool32 ReplayTest_ShowsIndicator(u32 battler, u32 paletteTag);

// Whether the game held every ability pop-up in place (gBattleScripting.fixedPopup) when the
// interpreter started op number op, recorded as the KO animation counter is. A held pop-up's
// timer stops, so it stays until it is hidden.
bool32 ReplayTest_PopUpHeldAtOpStart(u32 op);

// The frames the PRINT at op number op waited after its text: B_WAIT_TIME_LONG, or what the
// PRINT_WAIT before it set. Recorded as the KO animation counter is, and 0 for an op that is no
// PRINT. Headless tests print no text and wait none, so this is the wait a PRINT takes on screen.
u32 ReplayTest_PrintWait(u32 op);

// The type the first move animation of the stream reads (GetBattleMoveType(gCurrentMove)), taken
// on the first frame it is active, before its script runs. TYPE_NONE if no move animation played.
// Headless tests skip move animations, so a test that reads it calls FORCE_MOVE_ANIM(TRUE) in
// STREAM.
u32 ReplayTest_MoveTypeAtMoveAnim(void);

// Called in STREAM: the interpreter plays the outro after END (REPLAY_OUTRO_THEN_EXIT), and THEN
// runs once the outro has faded the screen to black.
void ReplayTest_PlayOutro(void);

// The progress on the outro's first frame, the frame after END. All zero if no outro started.
const struct ReplayProgress *ReplayTest_ProgressAtOutroStart(void);

// Whether the low-HP beep (SE_LOW_HEALTH) plays now, and whether it played on the outro's first
// frame. The second is FALSE if no outro started.
bool32 ReplayTest_PlaysLowHpBeep(void);
bool32 ReplayTest_LowHpBeepAtOutroStart(void);

// Whether the mon at a position (REPLAY_POSITION_*) was visible when the outro sent it back into
// its ball, and whether no other mon was still on its way then. FALSE if no outro sent it back.
bool32 ReplayTest_VisibleAtReturn(u32 position);
bool32 ReplayTest_AloneAtReturn(u32 position);

// Called in STREAM: B is held on every frame the interpreter runs the battle, from the frame it
// takes over the battle to END, as a player who holds B through the whole replay.
void ReplayTest_HoldB(void);

// Called in STREAM: the runner watches the healthbox of each side's left mon (each side's one mon
// in a single) on every frame the interpreter runs. On each frame it marks a few pixels of the
// box's name row, which UpdateNickInHealthbox clears and prints into the sprite's tiles, and notes
// whether the frame's OAM shows the box. A mark gone by the next frame means the game wrote the
// name row: while the screen showed the box, so that frame could show half a name, or while it
// was hidden (#146).
void ReplayTest_WatchHealthboxes(void);

// Whether the watched healthbox of a side (REPLAY_SIDE_*) had its name row written on a frame that
// showed it while the interpreter ran op number op. FALSE for every op of a test that does not call
// ReplayTest_WatchHealthboxes; an op past REPLAY_TEST_RECORDED_OPS fails the test.
bool32 ReplayTest_HealthboxDrawnWhileShown(u32 op, u32 side);

// The same for a frame whose OAM left the box out.
bool32 ReplayTest_HealthboxDrawnWhileHidden(u32 op, u32 side);

// Called in STREAM: hides the healthbox of a side (REPLAY_SIDE_*) as op number op starts, so the op
// meets a box that is hidden already.
void ReplayTest_HideHealthboxAtOp(u32 op, u32 side);

// The frames of op number op whose OAM left the watched healthbox of a side out.
u32 ReplayTest_HealthboxHiddenFrames(u32 op, u32 side);

// How often the watched healthbox of a side went from shown to hidden while op number op ran: a box
// that comes back for a moment and goes again counts twice.
u32 ReplayTest_HealthboxHides(u32 op, u32 side);

// Called in STREAM: the runner watches on every frame whether the tiles of an animation's sprite
// (ANIM_TAG_*) are loaded. An animation script loads them as it creates the sprite and frees them
// at its end, so they tell which picture a script with a branch drew. A test watches
// REPLAY_TEST_SPRITE_TAGS tags at most, each under its own number n.
#define REPLAY_TEST_SPRITE_TAGS 3
void ReplayTest_WatchSpriteTag(u32 n, u32 tag);

// Whether the tiles of tag n were loaded on any frame. Headless tests skip the animations, so a
// test that reads it calls FORCE_MOVE_ANIM(TRUE) in STREAM.
bool32 ReplayTest_SpriteTagSeen(u32 n);

// Called in THEN, in a test that does not call ReplayTest_WatchHealthboxes: whether the healthbox at
// a position (REPLAY_POSITION_*) shows its party mon as it is now. It redraws the whole box and
// compares its tiles before and after, so a box that kept an old name or level answers FALSE.
bool32 ReplayTest_IsHealthboxCurrent(u32 position);

// The key script of live play's tests (#191). Called in STREAM: the runner takes the next key of
// keys, one for each REPLAY_TEST_KEY_GAP frames in which a CHOOSE menu is open and nothing changes
// on the screen (no palette fade, no new callback, the player's controller waiting), and presses
// it for one frame. A token is not a key:
//   REPLAY_TEST_KEY_CLOSE(menu): the page's close word, gReplayLive.close = menu.
//   REPLAY_TEST_KEY_WAIT: no key, one gap of waiting, for a text that prints and returns by itself.
//   REPLAY_TEST_KEY_LOOK(n): records what the open menu shows in ReplayTest_Look(n).
//   REPLAY_TEST_KEY_AT_ONCE(menu): the close word as above, after one quiet frame in place of a
//     whole gap, for a test of the first frames of a menu.
// The gap is the one at which the party list kept every key in the probe of #191: with 2 frames
// it lost some.
#define REPLAY_TEST_KEY_GAP 16
#define REPLAY_TEST_KEY_CLOSE(menu) (0x4000 | (menu))
#define REPLAY_TEST_KEY_WAIT 0x1000
#define REPLAY_TEST_KEY_AT_ONCE(menu) (0x8000 | (menu))
#define REPLAY_TEST_KEY_LOOK(n) (0x2000 | (n))
#define REPLAY_TEST_LOOKS 4
void ReplayTest_PressKeys(const u16 *keys, u32 count);

// The frame (counted from the first the interpreter ran) on which the key script took its key n,
// or 0 before that; the frame on which a CHOOSE's state was first seen ENDED, or 0; and the
// callback2 of that frame.
#define REPLAY_TEST_KEYS 8
u32 ReplayTest_KeyFrame(u32 n);
u32 ReplayTest_EndedFrame(void);
MainCallback ReplayTest_Callback2AtEnded(void);

// What the move menu showed at a REPLAY_TEST_KEY_LOOK: the command's ChooseMoveStruct as the menu
// read it, the count of moves it offers, the asked mon's own moves, Tera's trigger sprite (0xFF for
// none) with whether it was visible, and the move description that L opens (#194): the menu's own
// mark for it, and its category icon (0xFF for none).
struct ReplayTestLook
{
    bool8 taken;
    u8 movesToChoose;
    struct ChooseMoveStruct info;
    u16 ownMoves[MAX_MON_MOVES];
    u16 partySpecies[PARTY_SIZE]; // gPlayerParty in row order: what the party list draws
    u16 partyHp[PARTY_SIZE];
    u32 partyStatus[PARTY_SIZE];
    u8 triggerSpriteId;
    bool8 triggerVisible;
    bool8 descriptionOpen;
    u8 categoryIconSpriteId;
    u8 position;      // REPLAY_POSITION_*: whose menu is open (#251)
    bool8 picksTarget; // the cursor of the target pick is up, not the show of a spread's or a field's targets
    u8 target;        // the position the controller's target cursor holds
    u8 blinking;      // ReplayTest_BlinkingTargets
    u8 bouncing;      // ReplayTest_BouncingBattlers
    u8 moveCursor;    // the move menu's cursor
    bool8 triggerPressed; // the trigger's picture of a gimmick that is on (#252)
    bool8 gimmickOn;  // the player's START, which the pick then carries
    bool8 zMoveViable; // the move under the cursor has a Z-Move
    bool8 zMoveViewed; // the menu shows that Z-Move in place of the four moves
    bool8 gigantamaxFactor; // the asked mon's
    u16 maxMove;      // GetMaxMove of the move under the cursor, with the move menu up
    u16 heldItem;     // the asked battle mon's
    u8 dynamicMoveType; // the type the next move animation would read (TYPE_NONE for the move's own)
    u32 nameSums[MAX_MON_MOVES]; // with the move menu up, a sum over the pixels of each name's window
    u16 cursorTiles[MAX_MON_MOVES][2]; // with the move menu up, the two map entries of BG 0 at each move's place of the cursor (MoveSelectionCreateCursorAt)
    u8 summaryPp;     // the PP and the max PP that the summary's move page printed last, its last move's
    u8 summaryMaxPp;
};
const struct ReplayTestLook *ReplayTest_Look(u32 n);
// A bit for each REPLAY_POSITION_* whose mon blinks as a target now, and for each whose mon or
// healthbox bounces.
u32 ReplayTest_BlinkingTargets(void);
u32 ReplayTest_BouncingBattlers(void);

// The stream writer (replay_stream_writer.c), a second encoder for the tests only.
// ReplayStream_Begin starts a stream with a trainer (BRENDAN near, MAY far) and one level 100
// Wobbuffet with 100 HP on each side; each op call appends one instruction and keeps the header's
// instruction length right.
void ReplayStream_Begin(void);
// Makes the stream a double's: the ops may name the right positions too.
void ReplayStream_Double(void);
// The near side's HP are the mons' own numbers (REPLAY_STREAM_FLAG_HP_NUMBERS).
void ReplayStream_HpNumbers(void);
// The background the battle plays on (REPLAY_BACKGROUND_*); a stream has the Frontier without it.
void ReplayStream_Background(u32 background);
void ReplayStream_Trainer(u32 side, const u8 *name, u32 trainerPic);
// A level 100 male mon, not shiny, named as its species.
void ReplayStream_Mon(u32 side, u32 slot, u32 species, u32 maxHp);
void ReplayStream_End(u32 outcome);
void ReplayStream_Turn(u32 number);
// text is in the game's charset and ends with EOS, as COMPOUND_STRING("...") gives it.
void ReplayStream_Print(const u8 *text);
void ReplayStream_Intro(void);
void ReplayStream_SendOut(u32 side, u32 slot, u32 hp, u32 status);
// The MOVE has animation turn 0: the first script of a move animation that has two.
void ReplayStream_Move(u32 userSide, u32 targetSide, u32 move);
// The MOVE has the animation turn animTurn, which the game's move animation reads (gAnimMoveTurn).
void ReplayStream_MoveOnAnimTurn(u32 userSide, u32 targetSide, u32 move, u32 animTurn);
void ReplayStream_Hit(u32 side, u32 effectiveness);
void ReplayStream_Hp(u32 side, u32 hp);
void ReplayStream_Faint(u32 side);
// The party slot's new max HP and its HP; it draws nothing.
void ReplayStream_MaxHp(u32 side, u32 slot, u32 maxHp, u32 hp);
void ReplayStream_Withdraw(u32 side);
void ReplayStream_SwitchIn(u32 side, u32 slot, u32 hp, u32 status);
void ReplayStream_Status(u32 side, u32 slot, u32 status);
// stages is the change, as Showdown's -boost and -unboost give it.
void ReplayStream_Stat(u32 side, u32 stat, s32 stages, u32 arrows);
void ReplayStream_Anim(u32 side, u32 anim);
void ReplayStream_Item(u32 side, u32 slot, u32 item);
// The pop-up after the text box is emptied, and over the line that stands, as a Gem's.
void ReplayStream_ItemPopUp(u32 side, u32 item);
void ReplayStream_ItemPopUpNoFlush(u32 side, u32 item);
// move is the move that traps the side's mon.
void ReplayStream_TrapTurn(u32 side, u32 move);
void ReplayStream_FlushTextBox(void);
// species is the form the side's mon takes, such as SPECIES_CASTFORM_SUNNY, with the form change
// animation and until the mon leaves the field.
void ReplayStream_FormChange(u32 side, u32 species);
// The same with the look (REPLAY_FORM_LOOK_*) and whether the form stays with the party slot.
void ReplayStream_FormChangeAs(u32 side, u32 species, u32 look, bool32 lasting);
// The side's mon Mega Evolves into species, such as SPECIES_VENUSAUR_MEGA.
void ReplayStream_MegaEvolve(u32 side, u32 species);
// The side's mon gathers its Z-Power, as before a Z-Move.
void ReplayStream_ZPower(u32 side);
// The side's mon Dynamaxes, and its Dynamax ends.
void ReplayStream_Dynamax(u32 side);
void ReplayStream_DynamaxEnd(u32 side);
// The next count ops, all HIT or all HP, play at the same time.
void ReplayStream_Together(u32 count);
// The disguise at the side ends: the real mon from its party slot takes the position in place.
void ReplayStream_IllusionOff(u32 side, u32 slot);
// MON (#258): the slot of a side (REPLAY_SIDE_*) gets a mon as ReplayStream_Mon writes one. Returns
// the byte offset of its record, for ReplayStream_SetU8 and REPLAY_MON_OFFSET_*.
u32 ReplayStream_MonOp(u32 side, u32 slot, u32 species, u32 maxHp);
// The mon that the next op brings to the near position side looks as the party mon in slot.
void ReplayStream_Disguise(u32 side, u32 slot);
// The end of a live part that opens no menu (#265).
void ReplayStream_PartEnd(void);
// A battle script's pause of wait (REPLAY_WAIT_*) and lead frames more before the next op.
void ReplayStream_Pause(u32 wait, u32 lead);
// The wait (REPLAY_WAIT_*) after the text of the next PRINT, in place of B_WAIT_TIME_LONG.
void ReplayStream_PrintWait(u32 wait);
// Shows the side's mon again, as the game shows a hidden Fly user whose hit turn plays no move.
void ReplayStream_ShowMon(u32 side);
// The side's mon Terastallizes into teraType (TYPE_*).
void ReplayStream_Tera(u32 side, u32 teraType);
// The next MOVE's animation plays as a move of type (TYPE_*), as Ivy Cudgel's and Tera Blast's do.
void ReplayStream_MoveType(u32 type);
void ReplayStream_Weather(u32 weather);
// The terrain (REPLAY_TERRAIN_*) whose background the game keeps.
void ReplayStream_Terrain(u32 terrain);
void ReplayStream_Volatile(u32 side, u32 volatileId, bool32 on);
// show: TRUE shows the ability pop-up, FALSE hides it.
void ReplayStream_Ability(u32 side, u32 ability, bool32 show);
// CHOOSE's operands (#191), as replay_stream.h describes them, but for the position whose menu it is.
struct ReplayStreamChooseMove
{
    u16 move; // MOVE_*, MOVE_NONE for an empty place
    u8 pp;
    u8 maxPp;
};

// SET's operands (#258) behind its side (REPLAY_SIDE_*) and slot.
struct ReplayStreamSet
{
    u16 stats[5]; // in the order of REPLAY_STAT_*, from REPLAY_STAT_ATK
    struct ReplayStreamChooseMove moves[REPLAY_CHOOSE_MOVE_COUNT];
};

void ReplayStream_Set(u32 side, u32 slot, const struct ReplayStreamSet *set);

struct ReplayStreamChoose
{
    u8 menu; // REPLAY_CHOOSE_MENU_*
    struct ReplayStreamChooseMove moves[REPLAY_CHOOSE_MOVE_COUNT];
    u8 gimmick; // REPLAY_GIMMICK_*
    bool8 trapped;
    u8 order[REPLAY_STREAM_PARTY_SIZE]; // the party slot of each row of the list
    u8 taken; // the slot the other near battler picked, or REPLAY_CHOOSE_TAKEN_NONE
    bool8 back;
    u16 gimmickValue; // Tera's TYPE_*, a Z-Move's crystal, else 0
    bool8 gigantamax;
};

// side is a near position.
void ReplayStream_Choose(u32 side, const struct ReplayStreamChoose *choose);
// A live stream (#192) grows while the battle plays. ReplayStream_Live sets the header's live flag;
// ReplayStream_Part ends a part, which ends with CHOOSE, PART_END or the stream's END (order rule
// 9). The runner starts the battle with the first part held: the header's instructions length is the
// first part's end, and the room is the writer's whole buffer (ReplayStream_Room), as the boot
// gives a live stream the whole slot. Each time the interpreter waits at the held end, the runner
// raises the header's length to the next part's end, as the page writes the length after the
// part's bytes; a wait with no part left fails the test. ReplayStream_PartOfLength marks a part
// whose length the runner writes as given, and ReplayStream_PartPastRoom one past the room, for
// the lengths the interpreter must refuse. A refused part brings up the refusal screen; THEN runs
// there, and the test leaves the battle.
void ReplayStream_Live(void);
void ReplayStream_Part(void);
void ReplayStream_PartOfLength(u32 length);
void ReplayStream_PartPastRoom(void);
u32 ReplayStream_PartCount(void);
u32 ReplayStream_PartLength(u32 n);
u32 ReplayStream_Room(void);
// How often the interpreter waited at a held end and took a raise.
u32 ReplayTest_HeldEnds(void);
// Raises the length only after the interpreter waited `frames` frames at a held end, as a page
// whose next part comes late; called in STREAM. ReplayTest_HeldFrames counts every frame the
// interpreter spent at a held end, and ReplayTest_HeldStill says no op played while it waited.
void ReplayTest_DelayParts(u32 frames);
u32 ReplayTest_HeldFrames(void);
bool32 ReplayTest_HeldStill(void);

// What the screen held for a side (REPLAY_SIDE_*, its left mon) when the interpreter started op
// number op: the mon's sprite, its healthbox and the song of the music player, recorded as the KO
// animation counter is. The first op behind a held end starts with the picture of that end (#265).
bool32 ReplayTest_MonShownAtOpStart(u32 op, u32 side);
bool32 ReplayTest_HealthboxShownAtOpStart(u32 op, u32 side);
bool32 ReplayTest_PlaysSongAtOpStart(u32 op, u32 song);
// Any op with any size byte, for streams the interpreter must refuse.
void ReplayStream_Op(u32 op, u32 size, const u8 *operands);
// Overwrites stream bytes, for streams the interpreter must refuse.
void ReplayStream_SetU8(u32 offset, u32 value);
void ReplayStream_SetU16(u32 offset, u32 value);
void ReplayStream_SetU32(u32 offset, u32 value);
u32 ReplayStream_TrainerOffset(u32 side);
u32 ReplayStream_MonOffset(u32 side, u32 slot);
const u8 *ReplayStream_Data(void);
u32 ReplayStream_Length(void);

#endif // GUARD_REPLAY_TEST_H
