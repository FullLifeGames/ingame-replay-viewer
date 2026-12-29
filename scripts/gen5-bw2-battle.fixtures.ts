// The invented sources that the battle's spec hands to the reader (#77, #93): every number is made
// up for it, and none is copied from pokebw2. scripts/gen5-fixtures-real.test.ts holds that what
// the reader computes from them shows no number of build/gen5/bw2.json under the same name.
import type { BattleSources } from './gen5-bw2-battle.ts'

/** The battle spec's sources: the struct and member names the reader looks up, among members,
 * orders and sizes of their own. */
export const BATTLE_SOURCES: BattleSources = {
  serverC: 'enum { STEP_ZERO, STEP_ONE = 4, BTL_SERVER_ACTION_SEQ_WAIT_SELECT, STEP_LAST };',
  serverH: `typedef BOOL (*Turn)(int *n);
struct BtlServer { u8 open; u16 round; Turn turn; void *pokeCon; Mystery tail[COUNT]; };`,
  mainH: `struct BattleParty { u8 count; void *mons[3]; };
struct BtlPokeCon { BOOL forServer; u16 round; BattleParty parties[2]; void *mainModule; };
struct BtlMainModule { u16 id; void *server; Mystery rest[COUNT]; };`,
  // The setup puts the clients out of order, so a reader that assumed client = position fails, and
  // gives the battle two clients that no create call makes, the created ones at the last slots.
  // The double's setup after it puts each client at two positions, out of order too, and creates
  // its own clients the other way round. The multi battle's setup before it,
  // with an invented count, is a decoy for the reader. The first mon IDs of the three clients do
  // not start at 0 and are out of order, and each client holds eight mon IDs.
  mainC: `static const u8 sClientFirstMonIds[3] = { 14, 2, 26 };
static BOOL BtlMain_SetupMulti(u32 *state, BtlMainModule *m) { m->clientCount = 5; }
BOOL BtlMain_SetupAloneSingle(u32 *state, BtlMainModule *mainModule) {
    switch (*state) {
    case 0:
        mainModule->clientCount = 4; // four clients
        mainModule->posClientIds[0] = 1;
        mainModule->posClientIds[1] = 2;
        mainModule->posClientIds[2] = 0;
        mainModule->posClientIds[3] = 3;
        mainModule->clients[3] = BattleClient_Create(mainModule, 6, 3);
        mainModule->clients[2] = BattleClient_Create(mainModule, 0, 2);
        break;
    }
    return FALSE;
}
BOOL BtlMain_SetupAloneDouble(u32 *state, BtlMainModule *mainModule) {
    mainModule->clientCount = 4;
    mainModule->posClientIds[0] = 1;
    mainModule->posClientIds[1] = 2;
    mainModule->posClientIds[2] = 3;
    mainModule->posClientIds[3] = 0;
    mainModule->posClientIds[4] = 2;
    mainModule->posClientIds[5] = 0;
    mainModule->posClientIds[6] = 1;
    mainModule->posClientIds[7] = 3;
    mainModule->clients[3] = BattleClient_Create(mainModule, 0, 3);
    mainModule->clients[2] = BattleClient_Create(mainModule, 7, 2);
    return TRUE;
}
u8 MonIDToClientID(u8 id) {
    u8 k;
    u8 low;
    u8 high;

    for (k = 0; k < 3; k++) {
        low = sClientFirstMonIds[k];
        high = low + 7;
        if (id >= low && id <= high) {
            return k;
        }
    }
    return 0;
}
u8 GetClientIDFromMonID(u8 id) {
    return MonIDToClientID(id);
}`,
  // The prototype puts `isAI` before `clientId`; in the single, client 2 is the player's and
  // client 3 the AI's.
  clientH: 'BtlClient *BattleClient_Create(BtlMainModule *mainModule, u8 isAI, u16 clientId);',
  // The weathers, the Pokémon's conditions, its stats and a type effectiveness out of order, beside
  // a side's and a field's condition that the anchored prefix leaves out.
  battleH: `#define BTL_STYLE_SINGLE 3
#define BTL_WEATHER_RAIN 0x21
#define BTL_WEATHER_NONE 0x20
#define SIDE_CONDITION_SPIKES 40
#define BTL_WEATHER_SUN 0x24
#define FIELD_CONDITION_TRICK_ROOM 41
#define TYPE_EFFECTIVENESS_DOUBLE 0x2a
#define CONDITION_BURN 17 // burnt
#define CONDITION_SLEEP 9
#define CONDITION_NONE 12
#define BATTLEMON_SPEED_STAGE 30
#define BATTLEMON_HP 26
#define BATTLEMON_ATTACK 27u`,
  // The position of no Pokémon, beside a define the reader leaves alone.
  posH: `#define BTL_POSPOKE_NUM_POS 9
#define BTL_POS_NONE 11
`,
  // A move slot whose surface comes before its truth, each with a word of PP beside its bytes, in a
  // Pokémon that holds three of them. The members that a foe's join writes (#269) stand in orders
  // and widths of their own, the form in the middle of a word that it shares.
  pokeparamH: `typedef struct { u16 hp; u32 seen; u16 species; u8 monId; u8 more[3];
    u16 baseAttack; u16 level; u16 maxHP; u16 baseAbility; u16 heldItem; u32 illusion : 9;
    u32 baseForm : 6; u32 appeared : 1; u32 exp; PartyPkm *src; } BattleMonCore;
struct BattleMoveCore { u32 id; u32 uses; union { struct { u32 maxPP; u32 pp; }; u32 ppPair; };
    u32 ppUp; };
struct BattleMoveWork { u16 linked; BattleMoveCore surface; BattleMoveCore truth; };
struct BattleMon { BattleMonCore core; s8 boost; BattleMoveWork moves[3]; u16 ability;
    u16 sex; u16 weight; u16 type2; u16 type1; u32 speed; u32 spDefense; u32 spAttack; u32 defense;
    u32 attack; u32 moveCount; u16 form; Mystery last[COUNT]; };`,
}
