#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "battle_gfx_sfx_util.h"
#include "battle_gimmick.h"
#include "replay_ops.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"

// The ops of a Dynamax (#136): DYNAMAX and DYNAMAX_END. The game's start runs
// TryActivateGimmick, then ActivateDynamax (battle_dynamax.c) and BattleScript_DynamaxBegins; its
// end runs UndoDynamax and BattleScript_DynamaxEnds after the third turn (HandleEndTurnDynamax),
// or BattleScript_DynamaxEnds_Ret through undodynamax before a switch's return and before a faint.
// The lines of both scripts come as PRINT and FLUSH_TEXT_BOX, _Ret's pause as PAUSE.
//
// Both ops set the gimmick of the mon's party slot and leave HP and stats alone.
// ActivateDynamax's once-per-battle flag and turn count serve the move menu, the AI and the
// turn-end handler, and the stream brings the end itself. BS_UpdateDynamax's RecalcBattlerStats
// and UndoDynamax rescale HP from the species' base stats, where the stream keeps every mon on
// the battle log's scale; the ops keep its healthbox redraw alone.
//
// What lasts on screen reads the gimmick. BattleLoadMonSpriteGfx tints the sprite of a Dynamaxed
// mon red at every load, and UpdateLvlInHealthbox shows the mark of gGimmicksInfo[GIMMICK_DYNAMAX]
// in place of "Lv", with the palette TAG_MISC_INDICATOR_PAL. Behind a substitute the animations
// play nothing, as in the game (TryHandleLaunchBattleTableAnimation); ActivateDynamax clears the
// substitute first, and Showdown ends it with a line of its own.

// DYNAMAX: the side's mon Dynamaxes, as BattleScript_DynamaxBegins plays it after "Time to
// Dynamax!". Its party slot gets Dynamax as its gimmick, as ActivateDynamax sets it, and the
// indicator palettes load, which the game loads at the first turn's events
// (LoadIndicatorSpritesGfx). Then come returnatktoball, pause B_WAIT_TIME_SHORT, returntoball with
// no animation, switchinanim of the mon on the field, whose sprite load draws the tint,
// updatedynamax's healthbox redraw, which shows the mark, and B_ANIM_DYNAMAX_GROWTH. A battler has
// one bufferA, so each step emits one controller command. The ROM leaves updatedynamax's redraw out
// (#198): the switch-in drew the same box while it was hidden (BtlController_HandleSwitchInShowHealthbox,
// battle_controllers.c), with the mark, since the gimmick is set before it, and a second redraw of a
// box on the screen can show half a name (Replay_RedrawHealthbox).
bool32 Replay_OpDynamax(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);

    switch (step)
    {
    case 0:
        Replay_GiveGimmick(battler, GIMMICK_DYNAMAX);
        LoadIndicatorSpritesGfx();
        BtlController_EmitReturnMonToBall(battler, B_COMM_TO_CONTROLLER, FALSE);
        MarkBattlerForControllerExec(battler);
        Replay_Wait(B_WAIT_TIME_SHORT);
        return FALSE;
    case 1:
        BtlController_EmitReturnMonToBall(battler, B_COMM_TO_CONTROLLER, TRUE);
        MarkBattlerForControllerExec(battler);
        return FALSE;
    case 2:
        Replay_GiveSlotStateOfBattler(battler); // SwitchInAnim draws the box from the slot
        BtlController_EmitSwitchInAnim(battler, B_COMM_TO_CONTROLLER, gBattlerPartyIndexes[battler], TRUE, TRUE);
        MarkBattlerForControllerExec(battler);
        return FALSE;
    case 3:
#ifdef IRV_WASM
        Replay_RedrawHealthbox(battler, 0);
#endif
        BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, B_ANIM_DYNAMAX_GROWTH, 0);
        MarkBattlerForControllerExec(battler);
        return FALSE;
    default:
        return TRUE;
    }
}

// DYNAMAX_END: the side's mon's Dynamax ends, as BattleScript_DynamaxEnds plays it after its
// flushtextbox. Its party slot loses the gimmick, as UndoDynamax clears it; updatedynamax's
// healthbox redraw (Replay_RedrawHealthbox) puts "Lv" back, and B_ANIM_FORM_CHANGE, which starts
// with the redraw's last step, reloads the sprite with no tint (HandleSpeciesGfxDataChange), from the
// party slot, which holds the copied mon meanwhile under a DISGUISE (Replay_LendDisguise).
// Last, a far mon gets the shadow of its species again, as a form change gives it (ShowFormSprite):
// the switch-in of Gengar's or Garbodor's Gigantamax form turned it off (suppressEnemyShadow), and
// the game's script leaves it off (#259). The species is the one the animation drew
// (transformSpecies), or the battle mon's where none played. The disguise's slot is not read, and a
// DISGUISE is a near mon's. The callback hides the shadow while the mon's sprite is hidden or a
// substitute stands, and turns itself off once the mon is off the field (SpriteCB_EnemyShadow).
bool32 Replay_OpDynamaxEnd(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);

    if (step == REPLAY_REDRAW_STEPS)
    {
        Replay_TakeDisguiseBack(battler);
        if (!IsOnPlayerSide(battler))
            SetBattlerShadowSpriteCallback(battler, gBattleMons[battler].species);
        return TRUE;
    }
    if (step == 0)
        Replay_GiveGimmick(battler, GIMMICK_NONE);
    if (!Replay_RedrawHealthbox(battler, step))
        return FALSE;
    Replay_LendDisguise(battler);
    BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, B_ANIM_FORM_CHANGE, 0);
    MarkBattlerForControllerExec(battler);
    return FALSE;
}
