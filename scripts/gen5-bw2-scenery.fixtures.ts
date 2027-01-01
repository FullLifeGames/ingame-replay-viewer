// The invented C texts and symbol lists that the scenery reader's spec hands to it (#273). They
// carry pokebw2's names, as the reader finds each place by name, with members in an order and
// widths of their own, invented addresses, steps, defines and lights, and comments and names that
// give the invented places. scripts/gen5-fixtures-real.test.ts compares what the reader computes
// from them with the generated numbers.
import type { SceneryInput } from './gen5-bw2-scenery.ts'

const lines = (...list: readonly string[]) => `${list.join('\n')}\n`

const ARM9_SYMBOLS = lines(
  'GFL_BGSysGetEnabledBGsA kind:function(thumb,size=0x10) addr:0x02041734',
  'GFL_BGSysSetEnabledBGsA kind:function(thumb,size=0x24) addr:0x020416d0',
  'GFL_HeapFree kind:function(thumb,size=0x14) addr:0x02031a40',
  'GFL_G3DResFreeTexData kind:function(thumb,size=0x60) addr:0x02042b10',
  'GFL_G3DSysLightSet kind:function(thumb,size=0x48) addr:0x02042f34',
  'GFL_ArcSysReadHeapNew kind:function(arm,size=0x10) addr:0x02044c58',
  'FieldLightStatus_Get kind:function(thumb,size=0xe0) addr:0x02013a66',
)

const EFFECT_SYMBOLS = lines(
  'sBtlvEffect kind:bss addr:0x0221d0e4',
  'BtlvStage_Create kind:function(thumb,size=0x300) addr:0x021d1a20',
  'BtlvStage_Delete kind:function(thumb,size=0xc0) addr:0x021d1d44',
  'BtlvField_Create kind:function(thumb,size=0x200) addr:0x021d2a08',
  'BtlvField_Delete kind:function(thumb,size=0x34) addr:0x021d2c1a',
  'BtlvCamera_GetDefaultPosTarget kind:function(thumb,size=0x28) addr:0x021d3c12',
  'BtlvCamera_GetPosTarget kind:function(thumb,size=0x1a) addr:0x021d3b36',
  'BtlvCamera_SetPosTarget kind:function(thumb,size=0x46) addr:0x021d3a44',
  'BtlvEffect_StartPaletteFade kind:function(thumb,size=0x90) addr:0x021d4a52',
  'BtlvEffect_IsPaletteFading kind:function(thumb,size=0x70) addr:0x021d4b06',
  'BtlvEffect_SetVanish kind:function(thumb,size=0x52) addr:0x021d4b9e',
)

/** A client whose command comes behind the picks: a union, and an array of structs in place. */
const CLIENT_C = `// The steps of BattleClient_MainProcNormal
enum {
    CLIENT_MAIN_SEQ_RECV_CMD = 4,
    CLIENT_MAIN_SEQ_RETURN,
    CLIENT_MAIN_SEQ_RUN_CMD,
};

typedef BOOL (*BtlClientCmdProc)(BtlClient *client, s32 *seq);

struct BtlClient {
    u32 kites[7];
    BtlvSelectTargetParam target;
    BtlvPokeSelectParam pokeSelect;
    BtlClientIDList clientIdList;
    MATHRandContext32 rand;
    u8 lamp;
    u8 unk59; // Never read
    // The step of the main procedure
    u8 mainSeq;
    u16 hintMsgId;
    s32 cmdSeq;
    BtlClientCmdProc cmdProc;
    u8 padding68[2]; // Never read or written
    u8 turnCount;
};
`

const ACTION_H = `union BattleAction {
    u16 raw;
    struct {
        u16 action : 5;
        u16 move : 11;
    } bits;
};
`

const VIEW_H = `struct BtlvSelectTargetParam {
    struct {
        BattleMon *mon;
        u8 selectable[2];
    } mons[2];
    BattleAction action;
};
`

const CALC_H = `typedef struct {
    u8 clientIds[6];
    u16 count;
} BtlClientIDList;
`

const POKE_SELECT_H = `#define POKE_SELECT_MAX 5

struct BtlvPokeSelectParam {
    u8 position[POKE_SELECT_MAX];
    u8 count;
};
`

const MATH_H = `typedef struct {
    u32 seed;
    u32 steps[5];
} MATHRandContext32;
`

const EFFECT_C = `struct BtlvEffectSetup {
    BtlFieldEnv fieldEnv; // 0x00
    u8 multi;             // 0x08
};

// The battle effect work, 0x38 bytes
struct BtlvEffect {
    s32 idleEffectTimer;   // 0x00
    TCB *tasks[3];         // 0x04
    HeapID heapId;         // 0x10
    // 0x14
    u32 state : 3; // bits 0-2
    u32 : 29;
    BtlvField *field;      // 0x18
    BtlvEffectSetup setup; // 0x1c
    BtlvStage *stage;      // 0x28
    BtlvGauge *gauge;      // 0x2c
    BtlvCamera *camera;    // 0x30
    BtlvMcss *mcss;        // 0x34
};

// A row of the background table
typedef struct {
    u8 stageIds[6]; // 0x00
    u8 seasonal;    // 0x06
    u8 fieldIds[6]; // 0x07
    u8 light;       // 0x0d
} BtlvEffectBgData;

typedef struct {
    u32 lamps;       // 0x00
    GXRgb colors[3]; // 0x04
} BtlvEffectLightColors;

void BtlvEffect_Init(BtlvEffectSetup *setup, HeapID heapId) {
    if (bgData[setup->fieldEnv.bgType].light) {
        Light light;
        BtlvEffectLightColors colors;

        light.color = colors.colors[0];
        light.direction.x = FX16_ONE;
        light.direction.y = -FX16_ONE - 3;
        light.direction.z = 5;
        GFL_G3DSysLightSet(0, &light);
    }
}
`

const EFFECT_H = `enum {
    BTLV_EFFECT_FADE_ALL = 3,
    BTLV_EFFECT_FADE_FIELD,
    BTLV_EFFECT_FADE_STAGE_FIELD,
};

enum {
    BTLV_EFFECT_VANISH_BG3 = 4,
    BTLV_EFFECT_VANISH_FIELD = 7,
    BTLV_EFFECT_VANISH_STAGE,
};
`

const STAGE_C = `struct BtlvStage {
    u16 anmCount;           // 0x00
    G3DResource *models[3]; // 0x04
    BtlvTexPaletteFade fade;
};
`

const FIELD_C = `struct BtlvField {
    G3DModel *mdl;    // 0x00
    G3DActor *actor;  // 0x04
    G3DResource *res; // 0x08
    SRTMatrix status;
};
`

const MCSS_C = `struct BtlvMcss {
    u32 kites[3];        // 0x00
    MCSSSystem *mcssSys; // 0x0c
    BtlvMcssEntry entries[BTLV_MCSS_POS_MAX];
};
`

const CAMERA_C = `struct BtlvCamera {
    u32 lamps[2];  // 0x00
    VecFx32 kite;  // 0x08
    s32 wait;      // 0x14
    s32 waitReset; // 0x18
};
`

/** The sprites' system, whose source names no place. */
const SPRITE_C = `struct MCSSSystem {
    u32 arcId;
    MCSS **mcss;
    int count;
    NNSG2dImagePaletteProxy shadowPltt;
};

void MCSSSys_Draw(MCSSSystem *system) {
    int i;

    for (i = 0; i < system->count; i++) {
    }
}
`

const SETUP_H = `typedef struct {
    u8 weather;
    u32 zoneId;
} BtlFieldEnv;
`

const HEAP_H = `typedef u16 HeapID;

#define HEAPID_TAIL_BIT 0x4000
`

// Light is the console's own light format, so it stands here in the order and widths it has there.
const G3D_H = `typedef struct {
    VecFx16 direction;
    GXRgb color;
} Light;
`

const FX_H = `typedef s16 fx16;

#define FX16_ONE ((fx16)0x0200)

typedef struct {
    fx16 x;
    fx16 y;
    fx16 z;
} VecFx16;

typedef s32 fx32;

typedef struct {
    fx32 x;
    fx32 y;
    fx32 z;
} VecFx32;
`

const GX_H = `typedef u16 GXRgb;

#define GX_PLANEMASK_BG0 0x20

#define GX_RGB_R_SHIFT 0
#define GX_RGB_G_SHIFT 4
#define GX_RGB_B_SHIFT 8
`

/** Every source the scenery reader reads, by role. */
export const SCENERY_INPUT: SceneryInput = {
  arm9Symbols: ARM9_SYMBOLS,
  effectSymbols: EFFECT_SYMBOLS,
  effectC: EFFECT_C,
  effectH: EFFECT_H,
  stageC: STAGE_C,
  fieldC: FIELD_C,
  mcssC: MCSS_C,
  cameraC: CAMERA_C,
  spriteC: SPRITE_C,
  clientC: CLIENT_C,
  actionH: ACTION_H,
  viewH: VIEW_H,
  calcH: CALC_H,
  pokeSelectH: POKE_SELECT_H,
  mathH: MATH_H,
  setupH: SETUP_H,
  heapH: HEAP_H,
  arcH: '#define ARCID_BATTLE_BG_DATA 12 // btlv_effect.c\n',
  g3dH: G3D_H,
  g3dSystemC:
    'static const Light DEFAULT_GX_LIGHT = { { -FX16_ONE + 2, FX16_ONE, -7 }, GX_RGB(9, 10, 11) };\n',
  fxH: FX_H,
  gxH: GX_H,
}
