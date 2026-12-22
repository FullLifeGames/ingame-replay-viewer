// The invented C of btl_server_flow.c that the flow reader's specs hand to it (#107, #108) and the
// line check's specs (#109, #141): the functions it reads and the flow's functions that put or pick
// the backend's lines, in an order of their own, each reduced to the shape the reader accepts, with
// numbers of our own and each callee's parameters in an order of their own. The message IDs match
// the lines of TEXT_INPUT (gen5-bw2-text.fixtures.ts), and some functions also put a message of the
// other command or kind as a decoy. The handler files' C lives in gen5-bw2-handlers.fixtures.ts.
// The reader keeps the damage kinds, the heal effect, the recall effects, the faint's flag and the
// charge's release index (#110), so scripts/gen5-fixtures-real.test.ts compares those with the
// generated ones.
import type { FlowInput } from './gen5-bw2-flow.ts'
import { HANDLER_INPUT } from './gen5-bw2-handlers.fixtures.ts'

export const FLOW_INPUT: FlowInput = {
  flowC: `// Invented
enum {
    BTL_HANDLER_STRING_SET = 6,
    BTL_HANDLER_STRING_STANDARD = 5,
};

void ServerDisplay_CriticalHitMessage(BtlServerFlow *flow, BOOL multipleTargets) {
    if (multipleTargets) {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 123, monId, SC_MSG_ARG_END);
    } else {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, 1, SC_MSG_ARG_END);
    }
}

void ServerControl_RecoverHPCore(BtlServerFlow *flow, BattleMon *mon, u16 amount) {
    if (pos != BTL_POS_NONE) {
        BtlServerCmdQueue_Put(flow->queue, SC_EFFECT_BY_POS, pos, 0x9c);
    }
}

void ServerDisplay_FaintPokemon(u32 flag, BtlServerFlow *flow, BattleMon *mon) {
    BtlServerCmdQueue_Put(flow->queue, SC_FAINT_HP_GAUGE, GetMonID(mon), flag);
}

BOOL ServerControl_SwitchOut(BtlServerFlow *handler, BattleMon *mon) {
    if (!IsFainted(mon)) {
        ServerControl_SwitchOutCore(handler, 0x6e5, mon);
    }
    return TRUE;
}

BOOL ServerControl_CheckFainted(BtlServerFlow *flow, BattleMon *mon) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, 5, SC_MSG_ARG_END);
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 7, monId, SC_MSG_ARG_END);
    return TRUE;
}

void ServerDisplay_DoesntAffect(BtlServerFlow *flow, BattleMon *mon) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 0, GetMonID(mon), SC_MSG_ARG_END);
}

void ServerDisplay_Damage(BtlServerFlow *flow, u32 count, BattleMon **mons) {
    u32 kind;
    if (superEffective) {
        kind = 7;
    } else if (notVeryEffective) {
        kind = 4;
    } else {
        kind = 5;
    }
    BtlServerCmdQueue_Put(flow->queue, SC_DAMAGE_PLURAL, (u8)count, (u8)kind, move);
}

void ServerControl_ForceSwitch(BtlServerFlow *flow, BattleMon *mon, BtlMonSet *targets) {
    while ((target = BtlMonSet_GetNext(targets)) != NULL) {
        if (ServerControl_ForceSwitchCore(flow, &failed, 0x6eb, target)) {
            flow->result = 1;
        }
    }
}

void ServerControl_SwitchOutCore(BtlServerFlow *flow, u32 effect, BattleMon *mon) {
    BtlServerCmdQueue_Put(flow->queue, SC_RECALL, pos, effect);
}

void ServerDisplay_MoveFailed(BtlServerFlow *flow, BattleMon *mon, u16 move) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, 4, SC_MSG_ARG_END);
}

void ServerDisplay_EffectivenessMessageMulti(BtlServerFlow *flow, BOOL multipleTargets) {
    if (multipleTargets) {
        switch (superEffective) {
        case BTL_EFFECTIVENESS_MON_COUNT_1:
            BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 118, monIds[0], SC_MSG_ARG_END);
            break;
        case BTL_EFFECTIVENESS_MON_COUNT_2:
            BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 124, monIds[0], monIds[1], SC_MSG_ARG_END);
            break;
        case BTL_EFFECTIVENESS_MON_COUNT_3:
            BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 121, monIds[0], monIds[1], monIds[2],
                                     SC_MSG_ARG_END);
            break;
        }
        switch (notVeryEffective) {
        case BTL_EFFECTIVENESS_MON_COUNT_1:
            BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 125, monIds[0], SC_MSG_ARG_END);
            break;
        case BTL_EFFECTIVENESS_MON_COUNT_2:
            BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 116, monIds[0], monIds[1], SC_MSG_ARG_END);
            break;
        case BTL_EFFECTIVENESS_MON_COUNT_3:
            BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 120, monIds[0], monIds[1], monIds[2],
                                     SC_MSG_ARG_END);
            break;
        }
    } else if (superEffective) {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, 6, SC_MSG_ARG_END);
    } else if (notVeryEffective) {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, 3, SC_MSG_ARG_END);
    }
}

BOOL ServerControl_ForceSwitchCore(BtlServerFlow *flow, BOOL *failed, u16 effect,
                                   BattleMon *target) {
    ServerControl_SwitchOutCore(flow, effect, target);
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 5, newMonId, SC_MSG_ARG_END);
    return TRUE;
}

void ServerControl_FaintPokemon(BtlServerFlow *flow, BattleMon *mon) {
    ServerDisplay_FaintPokemon(2, flow, mon);
}

void ServerDisplay_MoveAvoided(BtlServerFlow *flow, BattleMon *mon, u16 move) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, 2, SC_MSG_ARG_END);
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 3, GetMonID(mon), SC_MSG_ARG_END);
}

void ServerControl_BreakSubstitute(BtlServerFlow *flow, BattleMon *mon) {
    ServerDisplay_SkyDropTargetAppear(flow, mon, 40);
}

void ServerDisplay_StatChangeLimit(BtlServerFlow *flow, BattleMon *mon, int change) {
    if (change > 0) {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 45, monId, stat, SC_MSG_ARG_END);
    } else {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 24, monId, stat, SC_MSG_ARG_END);
    }
}

void ServerControl_CureStatus(BtlServerFlow *flow, BattleMon *mon, u32 status) {
    switch (status) {
    case CONDITION_FREEZE:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 22, monId, SC_MSG_ARG_END);
        break;
    case CONDITION_SLEEP:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 36, monId, SC_MSG_ARG_END);
        break;
    default:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 54, monId, SC_MSG_ARG_END);
    }
}

void ServerDisplay_SideEffectEnd(BtlServerFlow *flow, u32 effect, u32 side) {
    s32 message = -1;
    if (effect == SIDE_CONDITION_STEALTH_ROCK) {
        message = 8;
    } else if (effect == SIDE_CONDITION_SPIKES) {
        message = 11;
    } else if (effect == SIDE_CONDITION_REFLECT) {
        message = 18;
    } else if (effect == SIDE_CONDITION_SAFEGUARD) {
        message = 23;
    } else if (effect == SIDE_CONDITION_LIGHT_SCREEN) {
        message = 29;
    } else if (effect == SIDE_CONDITION_TAILWIND) {
        message = 31;
    }
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, message, side, SC_MSG_ARG_END);
}

void ServerControl_FieldEffectEnd(BtlServerFlow *flow, u32 effect) {
    s32 message = -1;

    switch (effect) {
    case FIELD_CONDITION_TRICK_ROOM:
        message = 33;
        break;
    case FIELD_CONDITION_GRAVITY:
        message = 35;
        break;
    case FIELD_CONDITION_WONDER_ROOM:
        message = 37;
        break;
    case FIELD_CONDITION_MAGIC_ROOM:
        message = 39;
        break;
    }
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, message, SC_MSG_ARG_END);
}

void ServerControl_Substitute(BtlServerFlow *flow, BattleMon *mon) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 26, GetMonID(mon), SC_MSG_ARG_END);
    ServerDisplay_SkyDropTargetAppear(flow, mon, 9);
}

void ServerControl_WeatherDamage(BtlServerFlow *flow, BattleMon *mon, u8 weather) {
    if (weather == BTL_WEATHER_HAIL) {
        BattleHandler_StrSetup(&flow->message, 6, 37);
    } else {
        BattleHandler_StrSetup(&flow->message, 6, 51);
    }
    ServerControl_ViewEffect(flow, 12, pos, 13, 0, 0);
}

void ServerDisplay_MoveFailMessage(BtlServerFlow *flow, BattleMon *mon, u16 move, u32 cause) {
    switch (cause) {
    case 7:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 52, monId, SC_MSG_ARG_END);
        break;
    case 3:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 32, monId, SC_MSG_ARG_END);
        break;
    case 9:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 14, monId, SC_MSG_ARG_END);
        break;
    case 2:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 42, monId, SC_MSG_ARG_END);
        break;
    case 5:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, 15, monId, SC_MSG_ARG_END);
        break;
    case 6:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 134, monId, move, SC_MSG_ARG_END);
        break;
    case 11:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 176, monId, move, SC_MSG_ARG_END);
        break;
    case 13:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 177, monId, move, SC_MSG_ARG_END);
        break;
    case 14:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 178, monId, move, SC_MSG_ARG_END);
        break;
    case 16:
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 179, monId, move, SC_MSG_ARG_END);
    }
}

void ServerControl_DamageDrain(BtlServerFlow *flow, BattleMon *attacker, BattleMon *target) {
    ServerDisplay_SkyDropTargetAppear(flow, target, 29);
}

void ServerDisplay_StatChange(BtlServerFlow *flow, BattleMon *mon, int change, int context) {
    if (change < 0) {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 15, monId, stat, actual, SC_MSG_ARG_END);
    } else if (context == 0) {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 34, monId, stat, actual, SC_MSG_ARG_END);
    } else {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 93, monId, context, stat, actual, SC_MSG_ARG_END);
    }
}

void ServerControl_Endure(BtlServerFlow *flow, u32 cause, BattleMon *mon) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 141, monId, SC_MSG_ARG_END);
}

void AddConditionCheckFailStandard(BtlServerFlow *flow, BattleMon *mon, u32 cause, u32 condition) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 144, monId, SC_MSG_ARG_END);
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 145, monId, SC_MSG_ARG_END);
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 146, monId, SC_MSG_ARG_END);
}

void ServerControl_DamageMultiHit(BtlServerFlow *flow, BattleMon *attacker, BattleMon *target) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, 27, hits, SC_MSG_ARG_END);
}

void ServerDisplay_ConfusionDamage(BtlServerFlow *flow, BattleMon *mon, u32 damage) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, 19, monId, SC_MSG_ARG_END);
}

void ServerDisplay_Confused(BtlServerFlow *flow, BattleMon *mon) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 97, GetMonID(mon), SC_MSG_ARG_END);
}

void ServerControl_CheckConfusion(BtlServerFlow *flow, BattleMon *mon) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 148, GetMonID(mon), SC_MSG_ARG_END);
}

void ServerControl_RemoveNoEffectTargets(BtlServerFlow *flow, BattleMon *mon) {
    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 17, GetMonID(target), SC_MSG_ARG_END);
}

u32 ServerControl_CheckChargeTurn(BtlServerFlow *flow, u16 move, BtlMonSet *targets,
                                  BattleMon *mon) {
    u32 result;
    flow->moveEffect->index = 0x13;
    result = ServerEvent_ChargeRelease(flow, mon, targets, move);
    return result ? BTL_CHARGE_RELEASED : BTL_CHARGE_RELEASE_FAILED;
}

void ServerControl_CalcRecoil(BtlServerFlow *flow, u32 damage, BattleMon *mon) {
    BattleHandler_StrSetup(&flow->message, 6, 60);
}

void ServerControl_SimpleRecover(BtlServerFlow *flow, BtlMonSet *targets, BattleMon *mon, u16 move) {
    if (IsMonFullHP(target)) {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, 7, SC_MSG_ARG_END);
    } else {
        BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_SET, 62, targetId, SC_MSG_ARG_END);
    }
}

u16 ServerControl_DamageSubstitute(BtlServerFlow *flow, BattleMon *target, u16 damage) {
    ServerDisplay_EffectivenessMessageMulti(flow, 1, &effectiveness, &target, FALSE);
    ServerDisplay_SkyDropTargetAppear(flow, target, 8);
    return damage;
}

void ServerControl_SkyDropCheckRelease(BtlServerFlow *flow, BattleMon *mon, BOOL flag) {
    ServerDisplay_SkyDropTargetAppear(flow, target, 166);
}

u8 BattleHandler_GravityCheck(BtlServerFlow *handler, BattleHandlerGravityCheckParam *param) {
    BtlServerCmdQueue_PutMsg(handler->queue, SC_MSG_SET, 167, monIds[i], SC_MSG_ARG_END);
}
`,
  ...HANDLER_INPUT,
}
