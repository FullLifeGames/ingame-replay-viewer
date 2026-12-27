#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "battle_controllers.h"
#include "battle_gfx_sfx_util.h"
#include "battle_gimmick.h"
#include "battle_interface.h"
#include "battle_terastal.h"
#include "pokemon.h"
#include "replay_interpreter.h"
#include "replay_ops.h"
#include "replay_stream.h"
#include "sprite.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/pokemon.h"

// The ops of a mon's state (#6, #19, #65, #89, #126, #132, #218): STATUS, STAT, MAX_HP, ITEM,
// ITEM_POP_UP, FORM_CHANGE, TERA, MEGA_EVOLVE and Z_POWER. Both parties are local in a recorded
// battle, so each writes the party mon itself; the battle mon changes only while that party mon is
// on the field.

#ifndef IRV_WASM
static EWRAM_DATA bool8 sRedrawHidBox = FALSE; // whether HideHealthboxForRedraw hid the box
#endif

static bool32 IsOnField(u32 battler, u32 slot)
{
    return slot == gBattlerPartyIndexes[battler] && !gBattleStruct->battlerState[battler].notOnField;
}

// STATUS: the party status first, because the status icon reads it from the party
// (BtlController_HandleStatusIconUpdate), then status1 and the icon of a mon on the field. A
// benched mon gets no icon.
bool32 Replay_OpStatus(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    u32 slot = operands[1];
    u32 status1 = Replay_GetStatus1(operands[2]);

    if (step != 0)
        return TRUE;
    SetMonData(&GetBattlerParty(battler)[slot], MON_DATA_STATUS, &status1);
    if (!IsOnField(battler, slot))
        return TRUE;
    gBattleMons[battler].status1 = status1;
    BtlController_EmitStatusIconUpdate(battler, B_COMM_TO_CONTROLLER, status1);
    MarkBattlerForControllerExec(battler);
    return FALSE;
}

// The argument of B_ANIM_STATS_CHANGE, as TryPlayStatChangeAnimation builds it: the stat's own
// arrows, or the grey ones of several stats, for one stage or for two and more.
static u32 GetStatAnimId(u32 stat, s32 stages, u32 arrows)
{
    bool32 byTwo = (abs(stages) > 1);

    if (stages < 0 && arrows == REPLAY_ARROWS_SEVERAL)
        return byTwo ? STAT_ANIM_MULTIPLE_MINUS2 : STAT_ANIM_MULTIPLE_MINUS1;
    if (stages < 0)
        return stat + (byTwo ? STAT_ANIM_MINUS2 : STAT_ANIM_MINUS1);
    if (arrows == REPLAY_ARROWS_SEVERAL)
        return byTwo ? STAT_ANIM_MULTIPLE_PLUS2 : STAT_ANIM_MULTIPLE_PLUS1;
    return stat + (byTwo ? STAT_ANIM_PLUS2 : STAT_ANIM_PLUS1);
}

// The format's stats stand for enum Stat (constants/pokemon.h), so STAT indexes statStages and
// builds the arrows' id with them as they are.
STATIC_ASSERT(REPLAY_STAT_ATK == STAT_ATK, ReplayStatAtkIsStatAtk);
STATIC_ASSERT(REPLAY_STAT_DEF == STAT_DEF, ReplayStatDefIsStatDef);
STATIC_ASSERT(REPLAY_STAT_SPE == STAT_SPEED, ReplayStatSpeIsStatSpeed);
STATIC_ASSERT(REPLAY_STAT_SPA == STAT_SPATK, ReplayStatSpaIsStatSpatk);
STATIC_ASSERT(REPLAY_STAT_SPD == STAT_SPDEF, ReplayStatSpdIsStatSpdef);
STATIC_ASSERT(REPLAY_STAT_ACCURACY == STAT_ACC, ReplayStatAccuracyIsStatAcc);
STATIC_ASSERT(REPLAY_STAT_EVASION == STAT_EVASION, ReplayStatEvasionIsStatEvasion);

// STAT: the stage changes by the stream's stages, kept to MIN_STAT_STAGE..MAX_STAT_STAGE. The
// first STAT of a run plays the arrows for the whole run, as the engine plays one animation per
// stat change; the others come with REPLAY_ARROWS_NONE. A change of 0 plays none: the engine
// shows no arrows for a stat that cannot rise or fall further.
bool32 Replay_OpStat(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    u32 stat = operands[1];
    s32 stages = (s8)operands[2];
    u32 arrows = operands[3];
    s32 stage = gBattleMons[battler].statStages[stat] + stages;

    if (step != 0)
        return TRUE;
    gBattleMons[battler].statStages[stat] = min(max(stage, MIN_STAT_STAGE), MAX_STAT_STAGE);
    if (arrows == REPLAY_ARROWS_NONE || stages == 0)
        return TRUE;
    BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, B_ANIM_STATS_CHANGE, GetStatAnimId(stat, stages, arrows));
    MarkBattlerForControllerExec(battler);
    return FALSE;
}

// MAX_HP: the slot's new max HP and its HP, at most that. The maximum goes first, because the
// party mon keeps the HP it has lost below its maximum (SetMonData). The battle mon follows while
// the slot is on the field; after a faint it keeps its 0 HP (Replay_OpFaint), so a revival writes
// the bench alone. The op draws nothing and leaves the low-HP beep as it is: the redraw of DYNAMAX,
// DYNAMAX_END, FORM_CHANGE or ILLUSION_OFF, or the bar of the next HP, shows both numbers.
bool32 Replay_OpMaxHp(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    u32 slot = operands[1];
    u32 maxHp = Replay_ReadU16(operands + 2);
    u32 hp = min(Replay_ReadU16(operands + 4), maxHp);
    struct Pokemon *mon = &GetBattlerParty(battler)[slot];

    SetMonData(mon, MON_DATA_MAX_HP, &maxHp);
    SetMonData(mon, MON_DATA_HP, &hp);
    if (IsOnField(battler, slot))
    {
        gBattleMons[battler].maxHP = maxHp;
        gBattleMons[battler].hp = hp;
    }
    return TRUE;
}

// ITEM: the held item, as an item is taken, used or revealed.
bool32 Replay_OpItem(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    u32 slot = operands[1];
    u32 item = Replay_ReadU16(operands + 2);

    SetMonData(&GetBattlerParty(battler)[slot], MON_DATA_HELD_ITEM, &item);
    if (IsOnField(battler, slot))
        gBattleMons[battler].item = item;
    return TRUE;
}

// ITEM_POP_UP: the pop-up of the side's held item, as BattleScript_ItemPopUp_Scripting shows it.
// flushtextbox empties the text box first, showitempopup draws the pop-up with gLastUsedItem's
// name, and after B_WAIT_TIME_LONG frames destroyitempopup waits until it has slid out by itself.
// Without flush the op starts at showitempopup, as BattleScript_ItemPopUp_AttackerNoFlush does for
// a Gem: the pop-up opens on the op's first frame, over the line that stands (#228).
// Only this battler's pop-up holds the op, so an ability pop-up still up on the other side does
// not; the graphics go with the last pop-up, as in BS_DestroyItemPopup.
bool32 Replay_OpItemPopUp(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    bool32 flush = operands[3];

    switch (flush ? step : step + 1)
    {
    case 0:
        Replay_FlushTextBox();
        return FALSE;
    case 1:
        gLastUsedItem = Replay_ReadU16(operands + 1);
        CreateItemPopUp(battler);
        Replay_Wait(B_WAIT_TIME_LONG);
        return FALSE;
    default:
        if (gBattleStruct->battlerState[battler].activeAbilityPopUps)
            return FALSE;
        if (!IsAnyAbilityPopUpActive())
            FreeAbilityPopUpGfx();
        return TRUE;
    }
}

// The first half of a form change: the party mon and the battle mon take the species before the
// animation, as in the engine (TryBattleFormChange, then BS_HandleFormChange's
// REQUEST_SPECIES_BATTLE), because B_ANIM_FORM_CHANGE and B_ANIM_MEGA_EVOLUTION draw the party
// mon's species (AnimTask_TransformMon, AnimTask_HideSwapSprite, HandleSpeciesGfxDataChange).
static void SetFormSpecies(u32 battler, u32 species)
{
    SetMonData(GetBattlerMon(battler), MON_DATA_SPECIES, &species);
    gBattleMons[battler].species = species;
}

// The second half, after the animation: the far mon's shadow follows the species, as
// BS_HandleFormChange's second case does. transformSpecies is set as HandleSpeciesGfxDataChange
// leaves it, also where a headless test skips the animation.
static void ShowFormSprite(u32 battler, u32 species)
{
    gBattleSpritesDataPtr->battlerData[battler].transformSpecies = species;
    if (!IsOnPlayerSide(battler))
        SetBattlerShadowSpriteCallback(battler, species);
}

// The healthbox redraw of FORM_CHANGE (#146), ILLUSION_OFF, DYNAMAX_END and MEGA_EVOLVE (#198). The
// redraw clears the name row and prints it into the box's tiles (UpdateNickInHealthbox). On a GBA
// the main loop runs while the screen is drawn, so a box on the screen can show half a name for a
// frame, as Ash-Greninja's near box did in mGBA. In the ROM, step 0 hides the box and the OAM of
// the next frame leaves it out; on step 1 the redraw runs and the box shows again: one frame shows
// no box where the game's redraw in place may show half a name. A box hidden already stays hidden.
// The module (IRV_WASM) runs the main loop between two frames and draws each frame whole
// (IrvLayer_RunFrame in irv_frame.c), so a redraw there never meets the screen halfway: it redraws
// in place in one step, as the game does.
//
// The redraw reads the HP and the status from the party slot, which holds those of whichever mon
// changed last when a disguised Zoroark and the mon it copies are both out (Replay_OpHp), so the slot
// gets the battler's own first (#231, #240).
#ifndef IRV_WASM
static void HideHealthboxForRedraw(u32 battler)
{
    u32 healthboxSpriteId = gHealthboxSpriteIds[battler];

    sRedrawHidBox = !gSprites[healthboxSpriteId].invisible;
    if (sRedrawHidBox)
        SetHealthboxSpriteInvisible(healthboxSpriteId);
}

static void ShowHealthboxAfterRedraw(u32 battler)
{
    if (sRedrawHidBox)
        SetHealthboxSpriteVisible(gHealthboxSpriteIds[battler]);
    else
        SetHealthboxSpriteInvisible(gHealthboxSpriteIds[battler]); // the redraw shows a gimmick's mark
}
#endif

bool32 Replay_RedrawHealthbox(u32 battler, u32 step)
{
#ifndef IRV_WASM
    if (step == 0)
    {
        HideHealthboxForRedraw(battler);
        return FALSE;
    }
#endif
    Replay_GiveSlotStateOfBattler(battler);
    UpdateHealthboxAttribute(gHealthboxSpriteIds[battler], GetBattlerMon(battler), HEALTHBOX_ALL);
#ifndef IRV_WASM
    ShowHealthboxAfterRedraw(battler);
#endif
    return TRUE;
}

// The rest of a change whose animation hides every healthbox and shows them at its end
// (LaunchBattleAnimation, Cmd_end in battle_anim.c): the Mega Evolution, and the Primal Reversion,
// Ultra Burst and Power Construct (#203). The caller sets the species on step 0. The ROM redraws
// the box before the animation (#198): the frame that redraws it is the one that hides them all,
// and they come back with the new form's box drawn. A redraw that hides the box for a frame after
// the animation would show the old box first. The module redraws in place after the animation, as
// the game does.
static bool32 ChangeWithBoxesHidden(u32 battler, u32 species, u32 anim, u32 step)
{
    if (step < REPLAY_REDRAW_STEPS)
    {
#ifndef IRV_WASM
        if (!Replay_RedrawHealthbox(battler, step))
            return FALSE;
#endif
        BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, anim, 0);
        MarkBattlerForControllerExec(battler);
        return FALSE;
    }
    ShowFormSprite(battler, species);
#ifdef IRV_WASM
    Replay_RedrawHealthbox(battler, 0);
#endif
    return TRUE;
}

// The animation of each FORM_CHANGE look but REPLAY_FORM_LOOK_NONE, and whether it hides the boxes.
static const struct { u8 anim; bool8 hidesBoxes; } sFormChangeLooks[] =
{
    [REPLAY_FORM_LOOK_CHANGE]          = { B_ANIM_FORM_CHANGE,          FALSE },
    [REPLAY_FORM_LOOK_DISGUISE]        = { B_ANIM_FORM_CHANGE_DISGUISE, FALSE },
    [REPLAY_FORM_LOOK_PRIMAL]          = { B_ANIM_PRIMAL_REVERSION,     TRUE },
    [REPLAY_FORM_LOOK_ULTRA_BURST]     = { B_ANIM_ULTRA_BURST,          TRUE },
    [REPLAY_FORM_LOOK_POWER_CONSTRUCT] = { B_ANIM_POWER_CONSTRUCT,      TRUE },
};

STATIC_ASSERT(ARRAY_COUNT(sFormChangeLooks) == REPLAY_FORM_LOOK_POWER_CONSTRUCT + 1, ReplayFormLooksCoverTheFormat);

// FORM_CHANGE: the side's mon takes another form, as BattleScript_BattlerFormChangeWithString
// changes it between the ability pop-up and STRINGID_PKMNTRANSFORMED, which come as ABILITY and
// PRINT, with the look's animation between the two halves: B_ANIM_FORM_CHANGE, or
// B_ANIM_FORM_CHANGE_DISGUISE as BattleScript_BattlerFormChangeDisguise plays it. A change with no
// look sets the species alone and draws nothing, as TryBattleFormChange does at a switch-out
// (Palafin's Zero to Hero). A switch brings the form of the team table back
// (Replay_PutMonOnField), unless the change is lasting (#171): then the party slot keeps it. The
// healthbox follows the animation, in the ROM a frame later and redrawn while it is hidden.
// The Primal Reversion, Ultra Burst and Power Construct (#203) take the healthbox as MEGA_EVOLVE
// does. A Primal's box shows Omega or Alpha in place of "Lv" for its species alone
// (IsBattlerPrimalReverted), with a palette the game loads at the first turn's events, so the look
// loads it as TERA does. Ultra Burst's orb starts at gBattlerAttacker and not at the animation's
// battler (AnimSuperpowerOrb), so the look sets it as TryActivateGimmick does.
bool32 Replay_OpFormChange(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    u32 species = Replay_ReadU16(operands + 1);
    u32 look = operands[3];

    if (step == 0)
    {
        SetFormSpecies(battler, species);
        if (operands[4])
            Replay_KeepForm(battler, species);
        if (look == REPLAY_FORM_LOOK_NONE)
            return TRUE;
        if (look == REPLAY_FORM_LOOK_PRIMAL)
            LoadIndicatorSpritesGfx();
        if (look == REPLAY_FORM_LOOK_ULTRA_BURST)
            gBattlerAttacker = battler;
    }
    if (sFormChangeLooks[look].hidesBoxes)
        return ChangeWithBoxesHidden(battler, species, sFormChangeLooks[look].anim, step);
    if (step == 0)
    {
        BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, sFormChangeLooks[look].anim, 0);
        MarkBattlerForControllerExec(battler);
        return FALSE;
    }
    if (step == 1)
        ShowFormSprite(battler, species);
    return Replay_RedrawHealthbox(battler, step - 1);
}

// TERA: the side's mon Terastallizes, as BattleScript_Terastallization plays it between
// STRINGID_PKMNSTORINGENERGY and STRINGID_PKMNTERASTALLIZEDINTO, which come as PRINT. The party mon
// takes the Tera type and its party slot the gimmick, the state ActivateTera sets before its battle
// script; ActivateTera itself would run that script and spend the Tera Orb. A sprite load tints a
// mon whose slot is Terastallized and the healthbox shows its type's indicator in place of "Lv",
// so both stay with the mon when it switches out and back. The game loads the indicator palettes
// at the first turn's events (LoadIndicatorSpritesGfx), which a replay never reaches, so TERA
// loads them; LoadSpritePalette keeps a palette that is loaded already. Then come
// B_ANIM_TERA_CHARGE, applyterastallization's tint and indicator
// (ApplyBattlerVisualsForTeraAnim) and B_ANIM_TERA_ACTIVATE. Behind a substitute both animations
// play nothing, as in the game (TryHandleLaunchBattleTableAnimation). TERA_CHARGE shows the
// healthboxes at its end and ApplyBattlerVisualsForTeraAnim redraws the mon's, so the ROM hides that
// box for the frame of the redraw, as Replay_RedrawHealthbox does (#228). TERA_ACTIVATE draws the
// party mon again, so a DISGUISE's slot holds the copied mon while it plays (Replay_LendDisguise).
bool32 Replay_OpTera(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    u32 teraType = operands[1];

    switch (step)
    {
    case 0:
        SetMonData(GetBattlerMon(battler), MON_DATA_TERA_TYPE, &teraType);
        Replay_GiveGimmick(battler, GIMMICK_TERA);
        LoadIndicatorSpritesGfx();
        BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, B_ANIM_TERA_CHARGE, 0);
        MarkBattlerForControllerExec(battler);
        return FALSE;
#ifndef IRV_WASM
    case 1:
        HideHealthboxForRedraw(battler);
        return FALSE;
#endif
    case REPLAY_REDRAW_STEPS:
        Replay_GiveSlotStateOfBattler(battler); // the box is redrawn from the slot, as above
        ApplyBattlerVisualsForTeraAnim(battler);
#ifndef IRV_WASM
        ShowHealthboxAfterRedraw(battler);
#endif
        Replay_LendDisguise(battler);
        BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, B_ANIM_TERA_ACTIVATE, 0);
        MarkBattlerForControllerExec(battler);
        return FALSE;
    default:
        Replay_TakeDisguiseBack(battler);
        return TRUE;
    }
}

// MEGA_EVOLVE: the side's mon Mega Evolves, as BattleScript_MegaEvolution plays it between
// STRINGID_MEGAEVOREACTING and STRINGID_MEGAEVOEVOLVED, which come as PRINT. The mon takes the Mega
// species and its party slot the gimmick, the state ActivateMegaEvolution sets before its battle
// script; ActivateMegaEvolution itself needs the held stone and a running battle script. The game
// loads the indicator palettes at the first turn's events (LoadIndicatorSpritesGfx), so
// MEGA_EVOLVE loads them as TERA does. Then come B_ANIM_MEGA_EVOLUTION, between the two halves of
// a form change, and the healthbox redraw, which shows the Mega mark in place of "Lv"
// (UpdateLvlInHealthbox). Behind a substitute the animation plays nothing, as in the game
// (TryHandleLaunchBattleTableAnimation). The ROM redraws the box before the animation
// (ChangeWithBoxesHidden).
bool32 Replay_OpMegaEvolve(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    u32 species = Replay_ReadU16(operands + 1);

    if (step == 0)
    {
        SetFormSpecies(battler, species);
        SetActiveGimmick(battler, GIMMICK_MEGA);
        LoadIndicatorSpritesGfx();
    }
    return ChangeWithBoxesHidden(battler, species, B_ANIM_MEGA_EVOLUTION, step);
}

// Z_POWER: the side's mon gathers its Z-Power. ActivateZMove (battle_z_move.c) gives its party slot
// Z-Move as its gimmick, as TryActivateGimmick calls it at the start of the turn, and the Z-Move's
// MOVE ends it, or TURN when no MOVE played (Replay_EndZMoves). CancelerZMoves (battle_move_resolution.c) then runs
// BattleScript_ZMoveActivateDamaging or BattleScript_ZMoveActivateStatus, whose playanimation plays
// B_ANIM_ZMOVE_ACTIVATE between STRINGID_ZPOWERSURROUNDS and the next line, which come as PRINT;
// CancelerZMoves needs a running battle script, and its once-per-battle flag serves the move menu.
// Z-Move's GimmickInfo (gimmicks.h) names no indicator, so the healthbox keeps "Lv". Behind a
// substitute the animation plays nothing, as in the game (TryHandleLaunchBattleTableAnimation).
bool32 Replay_OpZPower(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);

    if (step != 0)
        return TRUE;
    SetActiveGimmick(battler, GIMMICK_Z_MOVE);
    BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, B_ANIM_ZMOVE_ACTIVATE, 0);
    MarkBattlerForControllerExec(battler);
    return FALSE;
}

// TURN ends the gimmick of a Z-Move that played no MOVE: after its Z-Power line the move missed,
// failed, found no target, met an immunity or was blocked, and the mon may have gone back since.
// The game ends it at the move's end (MoveEndClearBits), which a move that missed or failed
// reaches too, or as the mon switches out (Cmd_switchoutabilities), so no Z-Move gimmick lasts
// into the next turn. The gimmick stays with
// the party slot, so every slot of every party is cleared; a Mega's or a Dynamax's stays.
void Replay_EndZMoves(void)
{
    u32 trainer, slot;

    for (trainer = 0; trainer < MAX_BATTLE_TRAINERS; trainer++)
    {
        for (slot = 0; slot < PARTY_SIZE; slot++)
        {
            if (gBattleStruct->gimmick.activeGimmick[trainer][slot] == GIMMICK_Z_MOVE)
                gBattleStruct->gimmick.activeGimmick[trainer][slot] = GIMMICK_NONE;
        }
    }
}
