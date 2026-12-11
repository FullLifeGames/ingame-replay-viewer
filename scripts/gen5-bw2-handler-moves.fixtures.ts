// The invented C of pokebw2's handlers that name moves (#142), which the readers of
// gen5-bw2-handler-moves.ts take by shape: in the move handlers, a move table and a set of
// handlers at BTL_EVENT_GET_MOVE_PARAM, three that rewrite the move's type and a decoy that
// rewrites another value, beside a decoy that rewrites the type at another event, and the moves
// of HandlerSpiderWeb's adder; in the ability handlers, HandlerStickyHoldNoEffect. Each in an order of its own. EFFECTS_INPUT
// (gen5-bw2-effects.fixtures.ts) joins them to its own C, and scripts/gen5-fixtures-real.test.ts
// compares what the readers compute from them with the generated file.
import type { EffectInput } from './gen5-bw2-effects.ts'

export const HANDLER_MOVES_INPUT: Pick<EffectInput, 'movesC' | 'abilitiesC'> = {
  movesC: `static void HandlerJudgement(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work);

static const MoveEventAddEntry sMoveEventAddTable[] = {
    { MOVE_WATER_PLEDGE, EventAddWaterPledge },
    { MOVE_BLOCK, EventAddTrapping },
    { MOVE_JUDGMENT, EventAddJudgement },
    { MOVE_CURSE, EventAddCurse },
    { MOVE_SPIDER_WEB, EventAddTrapping },
    { MOVE_HIDDEN_POWER, EventAddHiddenPower },
    { MOVE_WEATHER_BALL, EventAddWeatherBall },
    { MOVE_MEAN_LOOK, EventAddTrapping },
};

static const BattleEventHandlerEntry *EventAddTrapping(u32 *count) {
    *count = NELEMS(sHandlersTrapping);
    return sHandlersTrapping;
}

static const BattleEventHandlerEntry sHandlersHiddenPower[] = {
    { BTL_EVENT_MOVE_BASE_POWER, HandlerHiddenPowerPower },
    { BTL_EVENT_GET_MOVE_PARAM, HandlerHiddenPowerType },
};

static const BattleEventHandlerEntry *EventAddHiddenPower(u32 *priority) {
    *priority = NELEMS(sHandlersHiddenPower);
    return sHandlersHiddenPower;
}

static void HandlerCurseMoveParam(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (BattleEventVar_GetValue(BTL_EVAR_MON) == monId) {
        BattleEventVar_RewriteValue(BTL_EVAR_TARGET_TYPE, target);
    }
}

static const BattleEventHandlerEntry *EventAddJudgement(u32 *priority) {
    *priority = NELEMS(sHandlersJudgement);
    return sHandlersJudgement;
}

static void HandlerWeatherBallType(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (BattleEventVar_GetValue(BTL_EVAR_MON) == monId) {
        type = WeatherType(BtlServerFlow_GetWeather(flow));
        BattleEventVar_RewriteValue(BTL_EVAR_MOVE_TYPE,
            type);
    }
}

static const BattleEventHandlerEntry sHandlersCurse[] = {
    { BTL_EVENT_GET_MOVE_PARAM, HandlerCurseMoveParam },
};

static void HandlerHiddenPowerType(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleEventVar_RewriteValue(BTL_EVAR_MOVE_TYPE, HiddenPowerType(GetBattleMon(flow, monId)));
}

static const BattleEventHandlerEntry *EventAddWeatherBall(u32 *priority) {
    *priority = NELEMS(sHandlersWeatherBall);
    return sHandlersWeatherBall;
}

static void HandlerWaterPledgeCheck(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleEventVar_RewriteValue(BTL_EVAR_MOVE_TYPE, pledged);
}

static const BattleEventHandlerEntry sHandlersWeatherBall[] = {
    { BTL_EVENT_GET_MOVE_PARAM, HandlerWeatherBallType },
};

static const BattleEventHandlerEntry *EventAddCurse(u32 *priority) {
    *priority = NELEMS(sHandlersCurse);
    return sHandlersCurse;
}

static void HandlerJudgement(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (BattleEventVar_GetValue(BTL_EVAR_MON) == monId) {
        BattleEventVar_RewriteValue(BTL_EVAR_MOVE_TYPE, PlateType(held));
    }
}

static const BattleEventHandlerEntry sHandlersWaterPledge[] = {
    { BTL_EVENT_REWRITE_MOVE_TYPE, HandlerWaterPledgeCheck },
};

static const BattleEventHandlerEntry *EventAddWaterPledge(u32 *priority) {
    *priority = NELEMS(sHandlersWaterPledge);
    return sHandlersWaterPledge;
}

static const BattleEventHandlerEntry sHandlersJudgement[] = {
    { BTL_EVENT_GET_MOVE_PARAM, HandlerJudgement },
};

static const BattleEventHandlerEntry sHandlersTrapping[] = {
    { BTL_EVENT_INVENTED_TRAP, HandlerSpiderWeb },
};
`,
  abilitiesC: `void HandlerStickyHoldNoEffect(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    u16 used;

    used = BattleEventVar_GetValue(BTL_EVAR_MOVE);
    if (BattleEventVar_GetValue(BTL_EVAR_DEFENDER) == monId && (used == MOVE_SWITCHEROO || used == MOVE_TRICK)) {
        BattleHandler_PushRun(flow, BTL_HANDLER_ABILITY_POPUP_ADD, monId);
    }
}
`,
}
