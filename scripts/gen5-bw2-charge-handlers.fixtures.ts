// The invented C of the handlers that put the line of a two-turn move as it charges (#225), beside
// gen5-bw2-handlers.fixtures.ts, which joins it to the move handlers. The message IDs match the
// lines of TEXT_INPUT (gen5-bw2-text.fixtures.ts), and scripts/gen5-fixtures-real.test.ts compares
// them with the generated ones.
export const CHARGE_HANDLERS_C = `
static void HandlerFly(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msg->string, 6, 155);
}

static void HandlerDig(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msg->string, 6, 156);
}

static void HandlerDive(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msg->string, 6, 157);
}

static void HandlerBounce(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msg->string, 6, 158);
}

static void HandlerShadowForce(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msg->string, 6, 159);
}

static void HandlerRazorWindCharge(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msg->string, 6, 160);
}

static void HandlerSkyAttack(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msg->string, 6, 161);
}

static void HandlerSkullBash(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msg->string, 6, 162);
}

static void HandlerFreezeShock(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    message = BattleEventItem_GetSubID(item) == MOVE_ICE_BURN ? 164 : 163;
    BattleHandler_StrSetup(&msg->string, 6, message);
}

static void HandlerSkyDropGrab(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msg->string, 6, 165);
}
`
