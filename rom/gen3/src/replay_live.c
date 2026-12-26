#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "battle_gimmick.h"
#include "battle_interface.h"
#include "battle_main.h"
#include "main.h"
#include "palette.h"
#include "party_menu.h"
#include "pokemon.h"
#include "replay_interpreter.h"
#include "replay_live.h"
#include "replay_ops.h"
#include "replay_stream.h"
#include "constants/abilities.h"
#include "constants/battle.h"
#include "constants/party_menu.h"
#include "constants/pokemon.h"

// Live play in Emerald (#191): CHOOSE opens a near battler's own menus for the player, as the game
// opens them for a trainer: the action menu, the move menu and the party list, each by the player
// controller's own command. The pick comes back in gReplayLive (replay_live.h). The validator checks
// the operands and the order (replay_stream_check.c).
//
// A double asks each near battler with a CHOOSE of its own (#251), and the move command says that it
// is one, so the controller opens its target pick behind the move: the cursor on one battler, or the
// battlers that a spread or a field move hits, which one more A confirms. B goes back to the moves.
//
// A revival's CHOOSE (#231) opens the list as Revival Blessing does (BS_TryRevivalBlessing in
// battle_script_commands.c). That list takes a fainted mon alone, beeps at an able one and refuses B.
//
// The op runs on after each menu's answer, in its own phase (sLive.phase): the interpreter's step
// counter is a u8 and would wrap after many rounds of B and back. The page may close a menu by
// writing its number into gReplayLive.close; Replay_LiveAtFrame sees it on each frame, also while
// the party list is up, because the battle's main function runs under the party menu too.

// Frames between two presses of B that leave the party list, quiet frames as the key script of
// the tests counts them (REPLAY_TEST_KEY_GAP): with fewer the list lost keys.
#define CLOSE_KEY_GAP 16
#define CLOSE_MIN_AGE REPLAY_LIVE_CLOSE_MIN_AGE

enum LivePhase
{
    PHASE_ACTION,
    PHASE_MOVE, // the move menu, and in a double the target pick behind it
    PHASE_LIST,
};

struct LiveState
{
    u8 battler;   // whose menu is open
    u8 phase;     // enum LivePhase
    u8 trapped;
    u8 taken;     // the party slot the other near battler picked, or REPLAY_CHOOSE_TAKEN_NONE
    bool8 back;   // B leaves the first menu or the list for the other battler's
    bool8 gigantamax; // the move menu's Max Moves are the mon's G-Max ones
    bool8 forced; // a switch's list, which stands with no action menu behind it
    u8 quiet;     // quiet frames since the last press of B that closes the list
    u8 age;       // frames the menu's command has been out, up to CLOSE_MIN_AGE
    bool8 reviving; // the list is a revival's
    bool8 closing; // the page asked to close it: the menu ends as closed
    MainCallback lastCallback2;
    struct ChooseMoveStruct moves;
    u8 order[3];
    bool8 movesLent; // the party mon holds the menu's moves, and ownMoves and ownPp its own
    u8 ownPp[MAX_MON_MOVES];
    u16 ownMoves[MAX_MON_MOVES];
};

EWRAM_DATA struct ReplayLive gReplayLive = {0};
static EWRAM_DATA struct LiveState sLive = {0};

// The target pick reads the move under the cursor from the party mon (HandleInputChooseTarget), whose
// own moves are SET's or none (CreateReplayMon). So the party mon has the menu's while the move menu is
// up, and the summary behind the party list shows its own (#258). A single opens no target pick.
static void LendMovesToPartyMon(u32 battler)
{
    struct Pokemon *mon = GetBattlerMon(battler);
    u32 i;

    if (!IsDoubleBattle())
        return;
    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        sLive.ownMoves[i] = GetMonData(mon, MON_DATA_MOVE1 + i);
        sLive.ownPp[i] = GetMonData(mon, MON_DATA_PP1 + i);
        SetMonData(mon, MON_DATA_MOVE1 + i, &sLive.moves.moves[i]);
        SetMonData(mon, MON_DATA_PP1 + i, &sLive.moves.currentPP[i]);
    }
    sLive.movesLent = TRUE;
}

// Called on the op's step behind each menu, whatever ended it.
static void TakeMovesBack(u32 battler)
{
    struct Pokemon *mon = GetBattlerMon(battler);
    u32 i;

    if (!sLive.movesLent)
        return;
    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        SetMonData(mon, MON_DATA_MOVE1 + i, &sLive.ownMoves[i]);
        SetMonData(mon, MON_DATA_PP1 + i, &sLive.ownPp[i]);
    }
    sLive.movesLent = FALSE;
}

static void EmitAction(u32 battler)
{
    sLive.phase = PHASE_ACTION;
    sLive.age = 0;
    BtlController_EmitChooseAction(battler, B_COMM_TO_CONTROLLER, 0, 0);
    MarkBattlerForControllerExec(battler);
}

// The menu's cursor stands where the battler's last menu left it. A mon locked into one move has no
// move at the later places, and A there would answer one that the menu does not show.
static void EmitMove(u32 battler)
{
    sLive.phase = PHASE_MOVE;
    sLive.age = 0;
    Replay_ShowGigantamax(battler, sLive.gigantamax);
    if (sLive.moves.moves[gMoveSelectionCursor[battler]] == MOVE_NONE)
        gMoveSelectionCursor[battler] = 0;
    LendMovesToPartyMon(battler);
    BtlController_EmitChooseMove(battler, B_COMM_TO_CONTROLLER, IsDoubleBattle(), FALSE, &sLive.moves);
    MarkBattlerForControllerExec(battler);
}

static void EmitList(u32 battler, u32 action)
{
    sLive.phase = PHASE_LIST;
    sLive.age = 0;
    BtlController_EmitChoosePokemon(battler, B_COMM_TO_CONTROLLER, action, sLive.taken, ABILITY_NONE, 0, sLive.order);
    MarkBattlerForControllerExec(battler);
}

// The list of a switch refuses B, unless B leads to the other battler's list: back to the left one's,
// or on to the right one's with the left place empty (#261). Then it is the list of a plain choice,
// which B closes.
static void EmitForcedList(u32 battler)
{
    EmitList(battler, sLive.back ? PARTY_ACTION_CHOOSE_MON : PARTY_ACTION_SEND_OUT);
}

// The list of a revival. Its pick comes in gSelectedMonPartyId, which the engine sets to PARTY_SIZE
// before it opens the list.
static void EmitRevivalList(u32 battler)
{
    gSelectedMonPartyId = PARTY_SIZE;
    EmitList(battler, PARTY_ACTION_CHOOSE_FAINTED_MON);
}

// The command's move struct as the engine fills it for the player's menu (battle_main.c), with the
// moves and PP of the operands in place of the battle mon's.
static void ReadMoves(u32 battler, const volatile u8 *operands)
{
    const volatile u8 *place;
    u32 i;

    memset(&sLive.moves, 0, sizeof(sLive.moves));
    for (i = 0; i < REPLAY_CHOOSE_MOVE_COUNT; i++)
    {
        place = operands + REPLAY_CHOOSE_OFFSET_MOVES + i * REPLAY_CHOOSE_MOVE_SIZE;
        sLive.moves.moves[i] = Replay_ReadU16(place + REPLAY_CHOOSE_MOVE_OFFSET_MOVE);
        sLive.moves.currentPP[i] = place[REPLAY_CHOOSE_MOVE_OFFSET_PP];
        sLive.moves.maxPP[i] = place[REPLAY_CHOOSE_MOVE_OFFSET_MAX_PP];
    }
    sLive.moves.species = gBattleMons[battler].species;
    sLive.moves.monTypes[0] = gBattleMons[battler].types[0];
    sLive.moves.monTypes[1] = gBattleMons[battler].types[1];
    sLive.moves.monTypes[2] = gBattleMons[battler].types[2];
    sLive.moves.zmove = gBattleStruct->zmove;
}

// The list shows row r with the party slot order[r]; the engine packs two rows into a byte.
static void PackOrder(const volatile u8 *order)
{
    u32 i;

    for (i = 0; i < ARRAY_COUNT(sLive.order); i++)
        sLive.order[i] = (order[2 * i] << 4) | order[2 * i + 1];
}

static void Start(u32 battler, const volatile u8 *operands)
{
    memset(&sLive, 0, sizeof(sLive));
    sLive.battler = battler;
    sLive.trapped = operands[REPLAY_CHOOSE_OFFSET_TRAPPED];
    sLive.taken = operands[REPLAY_CHOOSE_OFFSET_TAKEN];
    sLive.back = operands[REPLAY_CHOOSE_OFFSET_BACK];
    sLive.gigantamax = operands[REPLAY_CHOOSE_OFFSET_GIGANTAMAX];
    sLive.forced = (operands[REPLAY_CHOOSE_OFFSET_MENU] == REPLAY_CHOOSE_MENU_SWITCH);
    sLive.reviving = (operands[REPLAY_CHOOSE_OFFSET_MENU] == REPLAY_CHOOSE_MENU_REVIVE);
    sLive.lastCallback2 = gMain.callback2;
    ReadMoves(battler, operands);
    PackOrder(operands + REPLAY_CHOOSE_OFFSET_ORDER);
    Replay_OfferGimmick(battler, operands, &sLive.moves);
    gReplayLive.menu++;
    gReplayLive.end = REPLAY_LIVE_END_NONE;
    gReplayLive.slot = 0;
    gReplayLive.gimmick = FALSE;
    gReplayLive.target = 0;
    gReplayLive.state = REPLAY_LIVE_STATE_OPEN;
    SetControllerToPlayer(battler);
    if (sLive.reviving)
        EmitRevivalList(battler);
    else if (sLive.forced)
        EmitForcedList(battler);
    else
        EmitAction(battler);
}

// The pick first, then the state, so a reader that sees ENDED sees the pick. The mon and its
// healthbox stop the bounce the action menu started, as the engine's CONTROLLER_ENDBOUNCE stops it
// once every battler chose: a mon that still bounced would never finish its faint slide (#192). The
// controller goes back to the recorded one, and the text box the menus left up is emptied (D10).
static bool32 End(u32 battler, u32 end, u32 slot)
{
    gReplayLive.end = end;
    gReplayLive.slot = slot;
    EndBounceEffect(battler, BOUNCE_HEALTHBOX);
    EndBounceEffect(battler, BOUNCE_MON);
    Replay_WithdrawGimmick(battler);
    SetControllerToRecordedPlayer(battler);
    Replay_FlushTextBox();
    gReplayLive.state = REPLAY_LIVE_STATE_ENDED;
    return TRUE;
}

// B in the right battler's action menu answers B_ACTION_CANCEL_PARTNER while the left one stands.
// Without a way back, as after a left mon that takes no pick, the menu opens again.
static bool32 AnswerAction(u32 battler, const u8 *answer)
{
    switch (answer[1])
    {
    case B_ACTION_USE_MOVE:
        EmitMove(battler);
        return FALSE;
    case B_ACTION_SWITCH:
        EmitList(battler, sLive.trapped ? PARTY_ACTION_CANT_SWITCH : PARTY_ACTION_CHOOSE_MON);
        return FALSE;
    case B_ACTION_USE_ITEM:
        return End(battler, REPLAY_LIVE_END_BAG, 0);
    case B_ACTION_RUN:
        return End(battler, REPLAY_LIVE_END_RUN, 0);
    case B_ACTION_CANCEL_PARTNER:
        if (sLive.back)
            return End(battler, REPLAY_LIVE_END_BACK, 0);
        break;
    }
    EmitAction(battler);
    return FALSE;
}

// B in the move menu answers 0xFFFF and goes back to the action menu. A pick's high byte is the
// battler it aims at, the target cursor's or the one the controller took for a move without a pick.
static bool32 AnswerMove(u32 battler, const u8 *answer)
{
    u32 value = answer[2] | (answer[3] << 8);

    if (value == 0xFFFF)
    {
        EmitAction(battler);
        return FALSE;
    }
    gReplayLive.gimmick = (value & RET_GIMMICK) != 0;
    gReplayLive.target = GetBattlerPosition(answer[3]);
    return End(battler, REPLAY_LIVE_END_MOVE, value & 3);
}

// A pick is the party slot behind the row. B answers PARTY_SIZE and goes back to the action menu, or
// from a switch's list to the other battler's; without a way back that list takes no B.
static bool32 AnswerList(u32 battler, const u8 *answer)
{
    if (answer[1] < PARTY_SIZE)
        return End(battler, REPLAY_LIVE_END_SWITCH, answer[1]);
    if (sLive.forced && sLive.back)
        return End(battler, REPLAY_LIVE_END_BACK, 0);
    EmitAction(battler);
    return FALSE;
}

// A revival's pick, read where BS_TryRevivalBlessing reads it. The controller's answer does not hold
// it: this list never sets gPartyMenuUseExitCallback, so WaitForMonSelection answers by the mark an
// older list left, PARTY_SIZE after a list that B closed. A list that ended with no pick opens again.
static bool32 AnswerRevival(u32 battler)
{
    u32 slot = gSelectedMonPartyId;

    if (slot >= PARTY_SIZE)
    {
        EmitRevivalList(battler);
        return FALSE;
    }
    gSelectedMonPartyId = PARTY_SIZE;
    return End(battler, REPLAY_LIVE_END_SWITCH, slot);
}

bool32 Replay_OpChoose(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[REPLAY_CHOOSE_OFFSET_POSITION]);
    const u8 *answer = gBattleResources->bufferB[battler];

    if (step == 0)
    {
        Start(battler, operands);
        return FALSE;
    }
    Replay_ShowGigantamax(battler, FALSE);
    TakeMovesBack(battler);
    if (sLive.closing)
        return End(battler, REPLAY_LIVE_END_CLOSED, 0);
    switch (sLive.phase)
    {
    case PHASE_ACTION:
        return AnswerAction(battler, answer);
    case PHASE_MOVE:
        return AnswerMove(battler, answer);
    default:
        return sLive.reviving ? AnswerRevival(battler) : AnswerList(battler, answer);
    }
}

static void PressB(void)
{
    gMain.newKeys |= B_BUTTON;
    gMain.newAndRepeatedKeys |= B_BUTTON;
    gMain.heldKeys |= B_BUTTON;
}

// The move menu's description (L) is a submenu of the controller's input: its window, its category
// icon and its mark go down in HandleInputChooseMove alone, on a new press of L, A or B. L is
// pressed on the game's behalf, since it does nothing else there. The controller takes it later in
// the same frame; a press of the player's on the cross comes first there, and then the next frame
// presses again (#194).
static bool32 CloseDescription(void)
{
    if (!gBattleStruct->descriptionSubmenu)
        return FALSE;
    gMain.newKeys |= B_MOVE_DESCRIPTION_BUTTON;
    return TRUE;
}

// The target pick behind the move menu, in which a mon blinks and its healthbox bounces, or several
// do for a spread or a field move. The controller's own B stops them and goes back to the moves; it is
// pressed on the game's behalf, and the next frame takes the move menu down. An A of the player's in
// the same frame comes first there, and the menu ends with that pick.
static bool32 CloseTargetPick(u32 battler)
{
    if (gBattlerControllerFuncs[battler] != HandleInputChooseTarget
     && gBattlerControllerFuncs[battler] != HandleInputShowTargets
     && gBattlerControllerFuncs[battler] != HandleInputShowEntireFieldTargets)
        return FALSE;
    PressB();
    return TRUE;
}

// The party list answers no command of ours, so B leaves it as the player's would: it is pressed
// on the game's behalf, each CLOSE_KEY_GAP quiet frames, until the list is gone. The list after a
// faint and a revival's refuse B, so their action turns to a plain choice first.
static void CloseList(void)
{
    if (gPaletteFade.active || gMain.callback2 != sLive.lastCallback2)
    {
        sLive.lastCallback2 = gMain.callback2;
        sLive.quiet = 0;
        return;
    }
    if (++sLive.quiet < CLOSE_KEY_GAP)
        return;
    sLive.quiet = 0;
    if (gPartyMenu.action == PARTY_ACTION_SEND_OUT || gPartyMenu.action == PARTY_ACTION_CHOOSE_FAINTED_MON)
        gPartyMenu.action = PARTY_ACTION_CHOOSE_MON;
    PressB();
}

// The action and the move menu are taken down with the calls their own B press makes, and the
// command is completed with no answer.
static void CloseMenu(u32 battler)
{
    u32 i;

    if (sLive.phase == PHASE_ACTION)
    {
        for (i = 0; i < 4; i++)
            ActionSelectionDestroyCursorAt(i);
    }
    else
    {
        for (i = 0; i < MAX_MON_MOVES; i++)
            MoveSelectionDestroyCursorAt(i);
        HideGimmickTriggerSprite();
        TryToHideMoveInfoWindow();
        gBattleStruct->gimmick.playerSelect = FALSE;
    }
    BtlController_Complete(battler);
}

// Called on each frame the interpreter runs the battle, before it waits for a busy controller. The
// move menu gets what it needs of us (replay_live_gimmick.c) before the controller takes the keys. A
// close word for the open menu closes it; one for another menu does nothing.
void Replay_LiveAtFrame(void)
{
    u32 battler = sLive.battler;

    if (gReplayLive.state != REPLAY_LIVE_STATE_OPEN)
        return;
    if (sLive.phase == PHASE_MOVE && IsBattleControllerActiveOnLocal(battler))
        Replay_TendMoveMenu(battler);
    if (sLive.age < CLOSE_MIN_AGE)
        sLive.age++;
    if (gReplayLive.close != gReplayLive.menu || sLive.age < CLOSE_MIN_AGE)
        return;
    if (!IsBattleControllerActiveOnLocal(battler))
        return; // the menu has answered: the op reads its pick
    if (sLive.phase == PHASE_LIST)
    {
        if (!sLive.closing && gMain.callback2 == BattleMainCB2)
            return; // the list's command has not opened it yet
        sLive.closing = TRUE;
        CloseList();
        return;
    }
    if (!sLive.closing)
    {
        if (sLive.phase == PHASE_MOVE && (CloseDescription() || CloseTargetPick(battler)))
            return;
        sLive.closing = TRUE;
        CloseMenu(battler);
    }
}
