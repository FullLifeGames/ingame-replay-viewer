// Invented sources for scripts/gen5-bw2-clients.test.ts (#93, #167), moved out of the spec for the
// fixtures' guard (#195): pokebw2's function and parameter names, with parameters, clients,
// indices and orders of their own. The prototype puts `isAI` before `clientId`, so a reader that
// took the arguments by place fails.
export const CLIENT_H = `BOOL BattleClient_IsGameTimeUp(BtlClient *client);
BtlClient *BattleClient_Create(BtlMainModule *mainModule, u8 isAI, BtlPokeCon *pokeCon,
                               u16 clientId, u32 extra, HeapID heapId);
void BattleClient_Delete(BtlClient *client);`

export const SINGLE = 'BtlMain_SetupAloneSingle'
export const DOUBLE = 'BtlMain_SetupAloneDouble'

// The opponent's client comes first; the double battle's setup after it is a decoy for the
// single's and holds clients of its own.
export const MAIN_C = `BOOL BtlMain_SetupAloneSingle(u32 *state, BtlMainModule *mainModule) {
    mainModule->clientCount = 3;
    // mainModule->clients[6] = BattleClient_Create(mainModule, 0, con, 6, 0, heap);
    mainModule->clients[4] =
        BattleClient_Create(mainModule, 5, &mainModule->pokeCons[2], 4, Mix(1, 2), mainModule->heapId);
    mainModule->clients[2] = BattleClient_Create(mainModule, 0, &mainModule->pokeCons[2], 2, 9, mainModule->heapId);
    return TRUE;
}
BOOL BtlMain_SetupAloneDouble(u32 *state, BtlMainModule *mainModule) {
    mainModule->clients[2] = BattleClient_Create(mainModule, 0, &mainModule->pokeCons[0], 2, 4, heap);
    mainModule->clients[3] = BattleClient_Create(mainModule, 2, &mainModule->pokeCons[0], 3, 4, heap);
}`

// The trainer's loader takes `party` before `client`; the setup puts the player at 2 and the
// trainer at 3.
export const SETUP_C = `static void BtlSetup_LoadTrainer(BtlSetup *setup, PokeParty **party, int trainerId, u32 client,
                                 HeapID heapId);
static void BtlSetup_LoadTrainer(BtlSetup *setup, PokeParty **party, int trainerId, u32 client,
                                 HeapID heapId) {
    if (setup->trainers[client] == NULL) {
        setup->trainers[client] = Create(heapId);
    }
}
static void BtlSetup_LoadPlayerParty(BtlSetup *setup, GameData *gameData, HeapID heapId) {
    setup->party[2] = PokeParty_Create(heapId);
    PokeParty_Copy(GameData_GetParty(gameData), setup->party[2]);
}
static void BtlSetup_LoadGameData(BtlSetup *setup, GameData *gameData, BtlFieldStatus *status) {
    setup->fieldSituation.playerClientId = 2;
    for (i = 0; i < 6; i++) {
        setup->playerInfo[i] = NULL;
    }
    setup->playerInfo[2] = GetGameDataPlayerInfo(gameData);
}
void BtlSetup_SetTrainer1v1Single(BtlSetup *setup, GameData *gameData, BtlFieldStatus *status, u32 trainerId,
                                  HeapID heapId) {
    BtlSetup_LoadTrainerBase(setup, gameData, 4, status, heapId);
    BtlSetup_LoadTrainer(setup, &setup->party[3], trainerId, 3, heapId);
}`
