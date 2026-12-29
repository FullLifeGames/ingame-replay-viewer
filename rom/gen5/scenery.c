// The change of the scenery in a running battle (README.md): a command of our own that the page
// hands to the battle's client in place of the one it runs. It fades the backdrop and the
// ground to black, puts others in their place with the game's own functions, fades them in and
// hands the client back. A menu that stood open goes on where it stood.
//
// The file holds no address, offset, size or constant of the game. Every one of them reaches the
// routine at run time through the order block, whose address the page writes into the client's
// step. The types below are ours, declared from the calls' signatures.

typedef unsigned char u8;
typedef unsigned short u16;
typedef unsigned int u32;
typedef int s32;
typedef int BOOL;
typedef u16 HeapID;

#define TRUE 1
#define FALSE 0
#define NULL ((void *)0)

// The routine's stages in the order block's word `stage`. The page writes STAGE_NONE with the
// block and waits for STAGE_DONE.
#define STAGE_NONE 0
#define STAGE_FADING_OUT 1
#define STAGE_FADING_IN 2
#define STAGE_DONE 3

// The levels of the DS's own colour blend: the picture as it is, and one colour alone
#define SHOWN 0
#define COVERED 16
#define BLACK 0

// The bits of a halfword: the light's colour is the upper half of its second word
#define HALFWORD 16

// The background table is its archive's first file, and the battle has one light
#define BACKGROUND_TABLE 0
#define BATTLE_LIGHT 0

// No film of the game's studio runs, and the light knows no weather
#define NO_STUDIO 0
#define NO_WEATHER 0
#define FULL_HOUR 0

// The order block. Every member is one word, so the page and the compiler agree on each member's
// place with no padding. src/gen5/scenery-order.ts lists the same members in the same order, and a
// spec holds the two lists equal.
typedef struct SceneryBlock {
    // Set by the routine alone: one of the stages above
    volatile u32 stage;
    // What the client held: its command, that command's step and its own step, copied here by the
    // page in the write that replaces them
    u32 savedCmdProc;
    u32 savedCmdSeq;
    u32 savedMainSeq;
    // Where the client keeps its command and its own step, a byte
    u32 cmdProcAt;
    u32 mainSeqAt;
    // The effect work's pointer (sBtlvEffect), the places of BtlvEffect's stage, field and heapId,
    // and of the textures' resource inside the stage and the field
    u32 effectAt;
    u32 stageOffset;
    u32 fieldOffset;
    u32 heapIdOffset;
    u32 stageModelOffset;
    u32 fieldModelOffset;
    // Call addresses, each with the Thumb bit set
    u32 startFade;
    u32 isFading;
    u32 freeTexture;
    u32 stageDelete;
    u32 stageCreate;
    u32 fieldDelete;
    u32 fieldCreate;
    u32 readFile;
    u32 freeHeap;
    u32 zoneLight;
    u32 setLight;
    // What the fade covers (BTLV_EFFECT_FADE_STAGE_FIELD), and the bit that takes memory from a
    // heap's end (HEAPID_TAIL_BIT)
    u32 fadeTarget;
    u32 heapTail;
    // The background table's archive, a row's size and the places of its members
    u32 archive;
    u32 rowSize;
    u32 lightOffset;
    u32 seasonalOffset;
    u32 fieldIdsOffset;
    u32 stageIdsOffset;
    // The battle's style and the new scenery: its row, terrain, season, zone, hour and variant
    u32 battleStyle;
    u32 bgType;
    u32 terrain;
    u32 season;
    u32 zoneId;
    u32 hour;
    u32 alternateFieldVariant;
    // The light of a row without one, whole, and that of a lit row, whose colour the zone gives:
    // the direction's x and y, then its z and the colour
    u32 defaultLightXY;
    u32 defaultLightZColor;
    u32 litLightXY;
    u32 litLightZ;
    // Room for the zone's colours, which the page reserves by the size of BtlvEffectLightColors
    u32 lightColors;
} SceneryBlock;

typedef void (*StartFadeFunc)(u32 target, u8 level, u8 targetLevel, u8 wait, u16 color);
typedef BOOL (*IsFadingFunc)(u32 target);
typedef BOOL (*FreeTextureFunc)(void *resource);
typedef void (*DeleteFunc)(void *work);
typedef void *(*StageCreateFunc)(u32 battleStyle, u32 stageId, u8 variant, HeapID heapId, u32 studioMode);
typedef void *(*FieldCreateFunc)(BOOL unused, u8 fieldId, u8 variant, HeapID heapId, u32 studioMode, s32 fieldParam,
                                 BOOL alternateFieldVariant);
typedef void *(*ReadFileFunc)(u32 archive, u32 file, HeapID heapId);
typedef void (*ZoneLightFunc)(u32 zoneId, u32 hour, u32 minute, u32 weather, u32 season, u16 *colors, HeapID heapId);
typedef void (*SetLightFunc)(u8 light, const u32 *value);

// Frees the scenery that stands. The game's own reload of a field frees the textures by a call of
// its own, beside the work.
static inline void FreeScenery(const SceneryBlock *order, void *stage, void *field) {
    ((FreeTextureFunc)order->freeTexture)(*(void **)((u32)stage + order->stageModelOffset));
    ((DeleteFunc)order->stageDelete)(stage);
    ((FreeTextureFunc)order->freeTexture)(*(void **)((u32)field + order->fieldModelOffset));
    ((DeleteFunc)order->fieldDelete)(field);
}

// The light of the row: the zone's at the order's hour, or the game's default for a row without
// one, since a lit row before it leaves its colour behind
static inline void SetSceneryLight(const SceneryBlock *order, BOOL lit, HeapID heapId) {
    u16 *colors = (u16 *)order->lightColors;
    u32 light[2];

    if (lit) {
        ((ZoneLightFunc)order->zoneLight)(order->zoneId, order->hour, FULL_HOUR, NO_WEATHER, order->season, colors, heapId);
        light[0] = order->litLightXY;
        light[1] = order->litLightZ | ((u32)colors[0] << HALFWORD);
    } else {
        light[0] = order->defaultLightXY;
        light[1] = order->defaultLightZColor;
    }
    ((SetLightFunc)order->setLight)(BATTLE_LIGHT, light);
}

// The swap in one frame, under black, by the steps of the game's own start of the view. The table's
// row and column can lie past their ends: a film set's do, and the game reads them the same way.
static inline void SwapScenery(const SceneryBlock *order) {
    u32 work = *(u32 *)order->effectAt;
    void **stage = (void **)(work + order->stageOffset);
    void **field = (void **)(work + order->fieldOffset);
    HeapID heapId = *(HeapID *)(work + order->heapIdOffset);
    u8 season = 0;
    u8 *table;
    u8 *row;

    FreeScenery(order, *stage, *field);
    table = ((ReadFileFunc)order->readFile)(order->archive, BACKGROUND_TABLE, (HeapID)(heapId | order->heapTail));
    row = table + order->bgType * order->rowSize;
    if (row[order->seasonalOffset]) {
        season = (u8)order->season;
    }
    *stage = ((StageCreateFunc)order->stageCreate)(order->battleStyle, row[order->stageIdsOffset + order->terrain],
                                                   season, heapId, NO_STUDIO);
    *field = ((FieldCreateFunc)order->fieldCreate)(FALSE, row[order->fieldIdsOffset + order->terrain], season, heapId,
                                                   NO_STUDIO, 0, (BOOL)order->alternateFieldVariant);
    SetSceneryLight(order, row[order->lightOffset], heapId);
    ((DeleteFunc)order->freeHeap)(table);
}

// Hands the client back: its command, the command's step and its own step, a byte. The client reads
// all three again in its next frame.
static inline void HandBack(const SceneryBlock *order, s32 *seq) {
    *(volatile u32 *)order->cmdProcAt = order->savedCmdProc;
    *seq = (s32)order->savedCmdSeq;
    *(volatile u8 *)order->mainSeqAt = (u8)order->savedMainSeq;
}

// The client calls this once a frame as its command. It returns FALSE to the end: TRUE would tell
// the client that its command is over, and the menu would close.
BOOL Scenery_Run(void *client, s32 *seq) {
    SceneryBlock *order = (SceneryBlock *)*seq;

    (void)client;
    if (order->stage == STAGE_NONE) {
        ((StartFadeFunc)order->startFade)(order->fadeTarget, SHOWN, COVERED, 0, BLACK);
        order->stage = STAGE_FADING_OUT;
        return FALSE;
    }
    if (((IsFadingFunc)order->isFading)(order->fadeTarget)) {
        return FALSE;
    }
    if (order->stage == STAGE_FADING_OUT) {
        SwapScenery(order);
        ((StartFadeFunc)order->startFade)(order->fadeTarget, COVERED, SHOWN, 0, BLACK);
        order->stage = STAGE_FADING_IN;
        return FALSE;
    }
    HandBack(order, seq);
    order->stage = STAGE_DONE;
    return FALSE;
}
