// The invented C texts and symbol lists that the skip reader's spec hands to it (#223). They carry
// pokebw2's names, as the reader finds each place by name, with members in an order and widths of
// their own, invented addresses, steps and bits, and comments that give the invented places, so
// the relations hold on them. scripts/gen5-fixtures-real.test.ts compares what the reader computes
// from them with the generated numbers.
import type { SkipInput } from './gen5-bw2-skip.ts'

const lines = (...list: readonly string[]) => `${list.join('\n')}\n`

const SYMBOLS = lines(
  'BattleClient_MainProcRecPlay kind:function(thumb,size=0x44) addr:0x02191a10',
  'BattleClient_MainProcNormal kind:function(thumb,size=0x6c) addr:0x02191b40',
)

const EFFECT_SYMBOLS = lines(
  'sBtlvSpin kind:bss addr:0x0221c0a4',
  'sBtlvEffect kind:bss addr:0x0221d0d4',
)

/** The two procedures' steps, and a client whose recording comes behind two other members. */
const CLIENT_C = `// The steps of BattleClient_MainProcNormal
enum {
    CLIENT_MAIN_SEQ_END = 3,
    CLIENT_MAIN_SEQ_RETURN,
    CLIENT_MAIN_SEQ_RECV_CMD,
    CLIENT_MAIN_SEQ_RUN_CMD = 9,
};

// The steps of BattleClient_MainProcRecPlay
enum {
    CLIENT_SKIP_SEQ_INIT = 5,
    CLIENT_SKIP_SEQ_RUN_CMD,
    CLIENT_SKIP_SEQ_RECV_CMD = 9,
};

typedef struct {
    u16 skipCount;
    u16 kites[5];
    u8 skipping : 1;
    u8 locked : 3;
    u16 skipTarget;
} BtlClientRecPlayer;

struct BtlClient {
    u32 lamps[14];
    u8 clientId;
    BtlClientRecPlayer recPlayer;
    BOOL (*mainProc)(BtlClient *client);
    union {
        u32 raw;
    } answer;
};
`

const MAIN_H = `struct BtlMainModule {
    u32 kites[5];
    BtlSetup *setup;
    BtlClient *clients[3];
    PlayerInfo *playerInfo;
};
`

const SETUP_H = `typedef struct {
    u8 weather;
    u16 zoneId;
    u32 lamps[2];
} BtlFieldEnv;
`

const EFFECT_C = `struct BtlvEffectSetup {
    BtlFieldEnv fieldEnv; // 0x00
    u8 multi;             // 0x0c
};

// The battle effect work, 0x38 bytes
struct BtlvEffect {
    u8 spinCount;          // 0x00
    TCB *tasks[3];         // 0x04
    BtlvEffectSetup setup; // 0x10
    BOOL executing;        // 0x20
    // 0x24
    u32 state : 3;  // bits 0-2
    u32 muteSE : 1; // bit 3  nothing sounds
    u32 : 28;
    HeapID heapId; // 0x28
};
`

/** Every source the skip reader reads, by role. */
export const SKIP_INPUT: SkipInput = {
  symbols: SYMBOLS,
  effectSymbols: EFFECT_SYMBOLS,
  mainH: MAIN_H,
  clientC: CLIENT_C,
  setupH: SETUP_H,
  effectC: EFFECT_C,
}
