#ifndef GUARD_REPLAY_OPS_H
#define GUARD_REPLAY_OPS_H

// The step functions of the ROM interpreter's ops (replay_interpreter.c) that live in files of
// their own, and what they share with it. A step function plays one step of its op and returns
// TRUE when the op is done; the interpreter calls the next step once no controller is busy and no
// wait runs.

typedef bool32 (*ReplayOpFunc)(const volatile u8 *operands, u32 step);

// The battler at a REPLAY_POSITION_*. A REPLAY_SIDE_* gives the battler at its side's left.
u32 Replay_GetBattler(u32 position);

// A battler's healthbox redrawn whole, over REPLAY_REDRAW_STEPS steps of the op that calls it: step
// counts from 0 and the last one returns TRUE (#146, #198; replay_ops_state.c says why).
#ifdef IRV_WASM
#define REPLAY_REDRAW_STEPS 1
#else
#define REPLAY_REDRAW_STEPS 2
#endif
bool32 Replay_RedrawHealthbox(u32 battler, u32 step);

// The battler's party slot gets the max HP, HP and status of its battle mon. A disguised Zoroark and
// the mon it copies share a slot in a double, so whatever draws a healthbox from the slot calls this
// first.
void Replay_GiveSlotStateOfBattler(u32 battler);

// The party slot that the battler left goes to its partner, if the partner stands on it (as above).
void Replay_GiveSlotToPartner(u32 battler, u32 slot);

// Waits this many frames before the op's next step.
void Replay_Wait(u32 frames);

// A party mon takes the field: its party slot gets the species and the shininess of its record, the
// team table's or a MON's, the HP, at most its max HP, and the status (REPLAY_STATUS_*), and the battler's battle
// mon is made from it. A Mega keeps its species, and a slot with a lasting form gets that form.
void Replay_PutMonOnField(u32 battler, u32 slot, u32 hp, u32 status);

// The party slot's mon is that of record from now on, in place of the team table's (MON).
// It forgets the max PP that a SET gave the slot's old mon.
void Replay_KeepRecord(u32 side, u32 slot, const volatile u8 *record);

// The max PP of the move at place (0 to 3) of the party slot, for the summary (SET).
void Replay_KeepMaxPp(u32 side, u32 slot, u32 place, u32 maxPp);

// replay_setup.c: builds the mon of a MON's record.
struct Pokemon;
void Replay_CreateMonOfSlot(struct Pokemon *mon, const volatile u8 *record, u32 side, u32 slot);

// The battler's party slot keeps species as its lasting form (FORM_CHANGE's lasting mark, #171)
// until the replay ends: Replay_PutMonOnField brings the mon back in it.
void Replay_KeepForm(u32 battler, u32 species);

// The battler takes a Dynamax or a Tera, or loses it (GIMMICK_NONE): its party slot gets it as its
// gimmick, and the battler is noted as the one that took it, until the next mon enters there.
void Replay_GiveGimmick(u32 battler, u32 gimmick);
// The gimmick the battler took since it entered, or GIMMICK_NONE.
u32 Replay_GetTakenGimmick(u32 battler);
// Ally Switch: the notes go with the two battlers.
void Replay_SwapTakenGimmicks(u32 battler1, u32 battler2);

// The status1 of a REPLAY_STATUS_*.
u32 Replay_GetStatus1(u32 status);

// Puts text (EOS-terminated, in the game's charset) into the text box, as a battle script's
// printstring does, and waits until it is printed and then this many frames, as waitmessage does.
// Returns FALSE when a headless test draws nothing and waits for nothing.
bool32 Replay_PrintText(const volatile u8 *text, u32 frames);

// Empties the text box as a battle script's flushtextbox does: printstring STRINGID_EMPTYSTRING3,
// then waitmessage 1. FLUSH_TEXT_BOX and ITEM_POP_UP share it. Returns as Replay_PrintText.
bool32 Replay_FlushTextBox(void);

// The op that ended last is a DISGUISE, so the entry that asks is the one it stands for.
bool32 Replay_FollowsDisguise(void);

// replay_ops_damage.c
bool32 Replay_OpMove(const volatile u8 *operands, u32 step);
bool32 Replay_OpHit(const volatile u8 *operands, u32 step);
bool32 Replay_OpHp(const volatile u8 *operands, u32 step);
bool32 Replay_OpFaint(const volatile u8 *operands, u32 step);
bool32 Replay_OpShowMon(const volatile u8 *operands, u32 step);
bool32 Replay_OpMoveType(const volatile u8 *operands, u32 step);

// replay_ops_switch.c
bool32 Replay_OpWithdraw(const volatile u8 *operands, u32 step);
// The position's mon goes back into its ball, for WITHDRAW and the outro.
void Replay_ReturnMonToBall(u32 position);
bool32 Replay_OpSwitchIn(const volatile u8 *operands, u32 step);
// The game's own Illusion is off for the battler.
void Replay_KeepIllusionOff(u32 battler);
// The same for a mon that SEND_OUT or SWITCH_IN puts on the field, unless the op follows a DISGUISE.
void Replay_KeepDisguiseAlone(u32 battler);
// Under a DISGUISE the battler's party slot holds the copied mon, for an animation that draws the
// party mon, until the mon comes back. Without one both do nothing.
void Replay_LendDisguise(u32 battler);
void Replay_TakeDisguiseBack(u32 battler);
bool32 Replay_OpDisguise(const volatile u8 *operands, u32 step);
bool32 Replay_OpIllusionOff(const volatile u8 *operands, u32 step);

// replay_ops_party.c
bool32 Replay_OpMon(const volatile u8 *operands, u32 step);
bool32 Replay_OpSet(const volatile u8 *operands, u32 step);

// replay_ops_state.c
bool32 Replay_OpStatus(const volatile u8 *operands, u32 step);
bool32 Replay_OpStat(const volatile u8 *operands, u32 step);
bool32 Replay_OpMaxHp(const volatile u8 *operands, u32 step);
bool32 Replay_OpItem(const volatile u8 *operands, u32 step);
bool32 Replay_OpItemPopUp(const volatile u8 *operands, u32 step);
bool32 Replay_OpFormChange(const volatile u8 *operands, u32 step);
bool32 Replay_OpTera(const volatile u8 *operands, u32 step);
bool32 Replay_OpMegaEvolve(const volatile u8 *operands, u32 step);
bool32 Replay_OpZPower(const volatile u8 *operands, u32 step);
// TURN calls it: no Z-Move gimmick outlasts its turn.
void Replay_EndZMoves(void);

// replay_ops_dynamax.c
bool32 Replay_OpDynamax(const volatile u8 *operands, u32 step);
bool32 Replay_OpDynamaxEnd(const volatile u8 *operands, u32 step);

// replay_anims.c
bool32 Replay_OpAnim(const volatile u8 *operands, u32 step);
bool32 Replay_OpTrapTurn(const volatile u8 *operands, u32 step);

// replay_ops_field.c
bool32 Replay_OpWeather(const volatile u8 *operands, u32 step);
bool32 Replay_OpTerrain(const volatile u8 *operands, u32 step);
bool32 Replay_OpVolatile(const volatile u8 *operands, u32 step);
bool32 Replay_OpAbility(const volatile u8 *operands, u32 step);

// replay_live.c, live play (#191): CHOOSE, the near left battler's own menus for the player.
bool32 Replay_OpChoose(const volatile u8 *operands, u32 step);
// Called on each frame the interpreter runs the battle: closes the open menu when the page asked.
void Replay_LiveAtFrame(void);

// replay_live_gimmick.c, the gimmick of CHOOSE's move menu (#252). ChooseMoveStruct is the move
// menu's command (battle_controllers.h).
struct ChooseMoveStruct;
// The battler's move menu offers the operands' gimmick, and moves holds the operands' moves.
void Replay_OfferGimmick(u32 battler, const volatile u8 *operands, const struct ChooseMoveStruct *moves);
// The menu ended: no gimmick on offer, and the battle holds what it held before the menu.
void Replay_WithdrawGimmick(u32 battler);
// While the move menu is up the party mon has the Gigantamax factor of the operands.
void Replay_ShowGigantamax(u32 battler, bool32 shown);
// Called on each frame the move menu is up, before the controller reads the keys.
void Replay_TendMoveMenu(u32 battler);

// replay_outro.c, the end of a replay (#20).
// Called by the PRINT right before END with END's outcome (REPLAY_OUTCOME_*): a win of either side
// starts the victory music.
void Replay_StartVictoryMusic(u32 outcome);
// Called by END: from the next frame the outro is gBattleMainFunc. positionsOut has
// a bit for each REPLAY_POSITION_* whose battler is out.
void Replay_StartOutro(u32 outcome, u32 positionsOut, bool32 live);
// For the outro, once the screen is black: the interpreter holds it or leaves the battle, as
// Replay_Load's end says.
void Replay_EndOutro(void);

#endif // GUARD_REPLAY_OPS_H
