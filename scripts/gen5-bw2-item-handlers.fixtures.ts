// The invented C of pokebw2's item handlers that the line check's specs hand to it: the handlers
// that put the backend's lines, in an order of their own, each reduced to the shape the reader
// accepts, with message IDs that match the lines of TEXT_INPUT (gen5-bw2-text.fixtures.ts).
// HANDLER_INPUT (gen5-bw2-handlers.fixtures.ts) holds it as its `itemsC`, and
// scripts/gen5-fixtures-real.test.ts compares the message IDs the line check reads from it with
// the generated ones. Moved out of gen5-bw2-handlers.fixtures.ts to keep that module under the
// file ceiling (#202).
export const ITEM_HANDLERS_C = `// Invented
static void HandlerLeftoversUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work);

static void HandlerLifeOrbReaction(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 21);
}

static void HandlerLeftoversUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 5, 3);
    BattleHandler_StrSetup(&param->string, BTL_HANDLER_STRING_SET, 2);
}

static void HandlerAirBalloonDamageReaction(BattleEventItem *item, BtlServerFlow *flow, u8 monId) {
    BattleHandler_StrSetup(&param->string, 6, 12);
}

static void HandlerToxicOrb(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 25);
}

static void HandlerCustapBerryUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, BTL_HANDLER_STRING_SET, 30);
}

static void HandlerAirBalloonMemberIn(BattleEventItem *item, BtlServerFlow *flow, u8 monId) {
    BattleHandler_StrSetup(&param->string, 6, 50);
}

static void HandlerSitrusBerryUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 44);
}

static void HandlerRockyHelmet(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 58);
}

static void HandlerRedCard(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&noteParam->string, 5, 12);
    BattleHandler_StrSetup(&consumeParam->string, 6, 79);
    switchParam->effect = 0x2bd;
}

static void HandlerEjectButtonUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&messageParam->string, 6, 168);
}

static void HandlerBlackSludge(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&recoverParam->string, 6, 2);
    BattleHandler_StrSetup(&damageParam->string, 6, 13);
}

static void HandlerFlameOrb(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 138);
}

static void CommonGemDecide(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 5, 40);
}

static void HandlerCommonResistBerryDamageAfter(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 139);
}

static void HandlerFocusBandUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 140);
}

static void HandlerFocusSashUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 140);
}

static void HandlerOranBerryUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 44);
}

static void CommonPinchBerry(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 44);
}
`
