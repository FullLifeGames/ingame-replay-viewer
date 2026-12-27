#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "battle_gimmick.h"
#include "battle_main.h"
#include "battle_terastal.h"
#include "move.h"
#include "palette.h"
#include "util.h"
#include "replay_interpreter.h"
#include "replay_ops.h"
#include "replay_stream.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/battle_move_effects.h"
#include "constants/moves.h"

// The ops of a switch (#6): WITHDRAW and SWITCH_IN, as a battle script switches a mon
// (returntoball, then switchindataupdate and switchinanim in BattleScript_EffectBatonPass and the
// switch scripts). After a faint the stream has no WITHDRAW: the faint animation has taken the mon
// off the field.

void Replay_ReturnMonToBall(u32 position)
{
    u32 battler = Replay_GetBattler(position);

    BtlController_EmitReturnMonToBall(battler, B_COMM_TO_CONTROLLER, FALSE);
    MarkBattlerForControllerExec(battler);
}

// The stream plays the battle log's disguise by its party slot, and the end of the disguise as
// ILLUSION_OFF. The game's own Illusion would pick a disguise of its own, the last alive party
// member (SetIllusionMon), the first time a sprite, a healthbox or a message asks for it
// (GetIllusionMonPtr). So the mon that enters has it off before its animation reads it, as after
// B_ANIM_ILLUSION_OFF. The player's own Zoroark alone comes in with the state on (DISGUISE).
void Replay_KeepIllusionOff(u32 battler)
{
    gBattleStruct->illusion[battler].state = ILLUSION_OFF;
}

// The state alone does not tell a DISGUISE from a pick of the game's own. Before a lead's SEND_OUT
// its battler points at party slot 0, and the intro asks for that mon's look, so a mon with Illusion
// there has the state on already. A DISGUISE stands right before the entry it is for (order rule 11).
void Replay_KeepDisguiseAlone(u32 battler)
{
    if (!Replay_FollowsDisguise())
        Replay_KeepIllusionOff(battler);
}

// WITHDRAW: the mon goes back into its ball. A party slot it shared is the partner's from then on.
// Its disguise goes last, as a substitute's end loads the mon's sprite before the ball takes it.
bool32 Replay_OpWithdraw(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);

    if (step != 0)
    {
        Replay_GiveSlotToPartner(battler, gBattlerPartyIndexes[battler]);
        Replay_KeepIllusionOff(battler);
        return TRUE;
    }
    Replay_ReturnMonToBall(operands[0]);
    return FALSE;
}

// SWITCH_IN: the party mon takes the field, the engine clears what a mon that enters loses
// (SwitchInClearSetData: stat stages, volatiles, notOnField after a faint), and the ball releases
// it. After Baton Pass the stages and the substitute stay, as Cmd_switchindataupdate and
// switchinanim keep them; SwitchInClearSetData carries the volatiles over from the old copy. After
// Shed Tail the substitute stays and the stages go (BattleScript_EffectShedTail, #240):
// SwitchInClearSetData gives the mon the substitute, and switchinanim keeps the doll.
// Either move counts only for the switch of its user, and only once: the engine clears gCurrentMove
// when the action ends (HandleAction_ActionFinished), and so does this op, before
// SwitchInClearSetData reads it for any other switch and after it for theirs. SwitchInClearSetData
// clears the Illusion state too, so a DISGUISE's is put back after it.
bool32 Replay_OpSwitchIn(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    u32 slot = operands[1];
    bool32 isUser = (battler == gBattlerAttacker);
    bool32 batonPass = (isUser && GetMoveEffect(gCurrentMove) == EFFECT_BATON_PASS);
    bool32 keepsDoll = (batonPass || (isUser && GetMoveEffect(gCurrentMove) == EFFECT_SHED_TAIL));
    struct BattlePokemon old;
    struct Illusion disguise = gBattleStruct->illusion[battler];

    if (step != 0)
        return TRUE;
    old = gBattleMons[battler];
    Replay_PutMonOnField(battler, slot, Replay_ReadU16(operands + 2), operands[4]);
    if (batonPass)
        memcpy(gBattleMons[battler].statStages, old.statStages, sizeof(old.statStages));
    if (!keepsDoll)
        gCurrentMove = MOVE_NONE;
    SwitchInClearSetData(battler, &old.volatiles);
    gCurrentMove = MOVE_NONE;
    gBattleStruct->illusion[battler] = disguise;
    Replay_KeepDisguiseAlone(battler);
    BtlController_EmitSwitchInAnim(battler, B_COMM_TO_CONTROLLER, slot, FALSE, keepsDoll);
    MarkBattlerForControllerExec(battler);
    return FALSE;
}

// DISGUISE (#258): the player's own Zoroark comes in as the party mon in the slot. The menus show its
// real slot, HP and moves, so the entry behind this op names that slot, and the look alone is the
// copied mon's, by the game's own Illusion state: the name and the ball, the sprite, the cry of the
// entry and each later load of the sprite read it (GetIllusionMonPtr).
bool32 Replay_OpDisguise(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);

    gBattleStruct->illusion[battler].mon = &GetBattlerParty(battler)[operands[1]];
    gBattleStruct->illusion[battler].state = ILLUSION_ON;
    return TRUE;
}

// B_ANIM_TERA_ACTIVATE and B_ANIM_FORM_CHANGE draw the battler's party mon and read no Illusion state
// (HandleSpeciesGfxDataChange): the game ends a disguise before either plays. Showdown keeps it, so
// the slot holds the copied mon while the animation runs. Its HP, status and Tera type stay the
// slot's own.
static EWRAM_DATA struct Pokemon sDisguisedMon = {0};
static EWRAM_DATA bool8 sDisguiseLent = FALSE;

void Replay_LendDisguise(u32 battler)
{
    struct Pokemon *mon = GetBattlerMon(battler);
    struct Pokemon *copied = GetIllusionMonPtr(battler);
    u32 teraType;

    sDisguiseLent = (copied != NULL);
    if (!sDisguiseLent)
        return;
    sDisguisedMon = *mon;
    *mon = *copied;
    Replay_GiveSlotStateOfBattler(battler);
    teraType = GetMonData(&sDisguisedMon, MON_DATA_TERA_TYPE);
    SetMonData(mon, MON_DATA_TERA_TYPE, &teraType);
}

void Replay_TakeDisguiseBack(u32 battler)
{
    if (sDisguiseLent)
        *GetBattlerMon(battler) = sDisguisedMon;
    sDisguiseLent = FALSE;
}

// The real mon behind a disguise takes the position from its party slot, as Replay_PutMonOnField
// puts a mon there. It keeps the HP, the status, the stat stages and the volatiles of the
// disguise: in the game the two are one battle mon, and the battle log's client copies HP and
// status over too. A Dynamax or a Tera that it took in the disguise goes with it from the copied
// mon's slot, the Tera with its type: Showdown keeps a disguise through both. One that the copied mon
// took itself, beside it or on an earlier visit, stays with that slot. A slot that both shared is the
// partner's from then on. The player's own Zoroark (DISGUISE) keeps its slot, and all of this gives
// it back what it has.
static void TakeOffDisguise(u32 battler, u32 slot)
{
    struct BattlePokemon disguise = gBattleMons[battler];
    u32 copiedSlot = gBattlerPartyIndexes[battler];
    u32 gimmick = Replay_GetTakenGimmick(battler);
    u32 teraType = GetMonData(GetBattlerMon(battler), MON_DATA_TERA_TYPE);

    if (gimmick != GIMMICK_NONE)
        Replay_GiveGimmick(battler, GIMMICK_NONE);
    Replay_PutMonOnField(battler, slot, disguise.hp, REPLAY_STATUS_NONE);
    SetMonData(GetBattlerMon(battler), MON_DATA_STATUS, &disguise.status1);
    gBattleMons[battler].status1 = disguise.status1;
    memcpy(gBattleMons[battler].statStages, disguise.statStages, sizeof(disguise.statStages));
    gBattleMons[battler].volatiles = disguise.volatiles;
    if (gimmick != GIMMICK_NONE)
        Replay_GiveGimmick(battler, gimmick);
    if (gimmick == GIMMICK_TERA)
        SetMonData(GetBattlerMon(battler), MON_DATA_TERA_TYPE, &teraType);
    Replay_GiveSlotToPartner(battler, copiedSlot);
}

// The animations of BattleScript_IllusionOff: the morph, with a substitute swapped away before it
// and back after it.
static const u16 sIllusionOffAnims[] =
{
    B_ANIM_SWAP_FROM_SUBSTITUTE,
    B_ANIM_ILLUSION_OFF,
    B_ANIM_SWAP_TO_SUBSTITUTE,
};

// The morph leaves out the Tera tint for a disguise's end (HandleSpeciesGfxDataChange), since the
// game ends a disguise before its mon can Terastallize. Showdown keeps the disguise, so the real mon
// gets the tint here, as ApplyBattlerVisualsForTeraAnim blends it, without that function's white.
static void TintTeraMon(u32 battler)
{
    u32 palette = OBJ_PLTT_ID(battler);

    BlendPalette(palette, 16, 8, GetTeraTypeRGB(GetBattlerTeraType(battler)));
    CpuCopy32(gPlttBufferFaded + palette, gPlttBufferUnfaded + palette, PLTT_SIZEOF(16));
}

// ILLUSION_OFF: the disguise ends in place, as BattleScript_IllusionOff plays it before
// STRINGID_ILLUSIONWOREOFF, which comes as PRINT. B_ANIM_ILLUSION_OFF's AnimTask_TransformMon
// draws the species of the battler's party mon (HandleSpeciesGfxDataChange) and reads no Illusion
// state. A DISGUISE's state goes off right before it, as the game turns it off there, and a foe's
// is off all along; a substitute that is swapped away first still shows the disguise. A mon behind
// a substitute swaps it away first and back after, and a Terastallized one gets its tint between
// the morph and that, so the doll keeps its own colors. Then the healthbox shows the real mon: the
// game's updatenick redraws the name alone, as its level and HP were the real mon's all along, and
// the stream's were the disguise's, so the whole healthbox is redrawn (Replay_RedrawHealthbox).
bool32 Replay_OpIllusionOff(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    bool32 substitute = gBattleMons[battler].volatiles.substitute;
    // Without a substitute the two swaps, the first and the last animation, are left out.
    u32 first = substitute ? 0 : 1;
    u32 end = substitute ? ARRAY_COUNT(sIllusionOffAnims) : ARRAY_COUNT(sIllusionOffAnims) - 1;

    if (step == 0)
        TakeOffDisguise(battler, operands[1]);
    if (first + step == 1)
        Replay_KeepIllusionOff(battler);
    // The step behind the morph, which is the second of sIllusionOffAnims.
    if (first + step == 2 && GetActiveGimmick(battler) == GIMMICK_TERA)
        TintTeraMon(battler);
    if (first + step < end)
    {
        BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, sIllusionOffAnims[first + step], 0);
        MarkBattlerForControllerExec(battler);
        return FALSE;
    }
    return Replay_RedrawHealthbox(battler, first + step - end);
}
