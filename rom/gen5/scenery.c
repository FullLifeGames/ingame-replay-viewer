// The change of the scenery in a running battle (README.md): a command of our own that the page
// hands to the battle's client in place of the one it runs. It fades the backdrop and the
// ground to black, takes them out of the draw, puts others in their place with the game's own
// functions, fades them in and hands the client back. A menu that stood open goes on where it stood. For a picture of a place it
// leaves the fade out and holds the new scenery alone on the screen for a few frames.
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
// block and waits for STAGE_DONE, or first for STAGE_POSED where it asked for a pose.
#define STAGE_NONE 0
#define STAGE_FADING_OUT 1
#define STAGE_FADING_IN 2
#define STAGE_DONE 3
#define STAGE_POSED 4
// The frames around the swap: the old scenery out of the draw, and the new one loaded
#define STAGE_CLEARED 5
#define STAGE_SWAPPED 6

// The levels of the DS's own colour blend: the picture as it is, and one colour alone
#define SHOWN 0
#define COVERED 16
#define BLACK 0

// The bits of a halfword: the light's colour is the upper half of its second word
#define HALFWORD 16

// Frames that a held move of the camera still waits: more than the one the game counts down before
// the routine sets them again
#define CAMERA_HELD 2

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
    u32 setVanish;
    // What the fade covers (BTLV_EFFECT_FADE_STAGE_FIELD), and the bit that takes memory from a
    // heap's end (HEAPID_TAIL_BIT)
    u32 fadeTarget;
    u32 heapTail;
    // The backdrop and the ground as the call that hides them names each (BTLV_EFFECT_VANISH_*)
    u32 vanishStage;
    u32 vanishField;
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
    // Whether the change goes without the fade, and the frames of the pose still to come: a picture
    // of the scenery alone
    u32 quick;
    u32 pose;
    // The places of BtlvEffect's mcss and camera, of BtlvMcss's mcssSys and of MCSSSystem's count:
    // the draw of the Pokémon and their shadows loops to it. Last BtlvCamera's wait, the frames until
    // the next step of a move
    u32 mcssOffset;
    u32 mcssSysOffset;
    u32 countOffset;
    u32 cameraOffset;
    u32 waitOffset;
    // The plane that shows the 3D scene (GX_PLANEMASK_BG0)
    u32 scenePlane;
    // Call addresses of the pose, each with the Thumb bit set
    u32 getPlanes;
    u32 setPlanes;
    u32 getCamera;
    u32 defaultCamera;
    u32 setCamera;
    // Set by the routine alone: what the pose takes away. The camera's position and its target are
    // three words each
    u32 savedCount;
    u32 savedPlanes;
    u32 savedWait;
    u32 savedPosX;
    u32 savedPosY;
    u32 savedPosZ;
    u32 savedTargetX;
    u32 savedTargetY;
    u32 savedTargetZ;
} SceneryBlock;

typedef void (*StartFadeFunc)(u32 target, u8 level, u8 targetLevel, u8 wait, u16 color);
typedef BOOL (*IsFadingFunc)(u32 target);
typedef void (*SetVanishFunc)(u32 target, BOOL hide);
typedef BOOL (*FreeTextureFunc)(void *resource);
typedef void (*DeleteFunc)(void *work);
typedef void *(*StageCreateFunc)(u32 battleStyle, u32 stageId, u8 variant, HeapID heapId, u32 studioMode);
typedef void *(*FieldCreateFunc)(BOOL unused, u8 fieldId, u8 variant, HeapID heapId, u32 studioMode, s32 fieldParam,
                                 BOOL alternateFieldVariant);
typedef void *(*ReadFileFunc)(u32 archive, u32 file, HeapID heapId);
typedef void (*ZoneLightFunc)(u32 zoneId, u32 hour, u32 minute, u32 weather, u32 season, u16 *colors, HeapID heapId);
typedef void (*SetLightFunc)(u8 light, const u32 *value);
typedef u32 (*GetPlanesFunc)(void);
typedef void (*SetPlanesFunc)(u32 planes);
typedef void (*GetCameraFunc)(void *camera, u32 *pos, u32 *target);
typedef void (*DefaultCameraFunc)(u32 *pos, u32 *target);
typedef void (*SetCameraFunc)(void *camera, const u32 *pos, const u32 *target);

// Takes the scenery that stands out of the draw, for the frames that load the next one. The calls
// that create it write its textures and colours to video memory at once, and they read files for
// longer than a frame, in which the console draws the last frame's scene again. With the old
// scenery still in that scene, the new colours would show on it at full light. The next scenery
// comes with no such mark.
static inline void HideScenery(const SceneryBlock *order) {
    ((SetVanishFunc)order->setVanish)(order->vanishStage, TRUE);
    ((SetVanishFunc)order->setVanish)(order->vanishField, TRUE);
}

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

// The swap in one call, with no scenery in the draw, by the steps of the game's own start of the view. The table's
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

// The count of the sprites that the battle's view draws: the Pokémon and their shadows
static inline u32 *SpriteCount(const SceneryBlock *order) {
    u32 mcss = *(u32 *)(*(u32 *)order->effectAt + order->mcssOffset);
    return (u32 *)(*(u32 *)(mcss + order->mcssSysOffset) + order->countOffset);
}

static inline void *Camera(const SceneryBlock *order) {
    return *(void **)(*(u32 *)order->effectAt + order->cameraOffset);
}

// Leaves the 3D scene's plane alone on the screen, in each frame of the pose: the game may show
// another one meanwhile, such as the text's, which the routine keeps for the time after the pose
static inline void HidePlanes(SceneryBlock *order) {
    order->savedPlanes |= ((GetPlanesFunc)order->getPlanes)();
    ((SetPlanesFunc)order->setPlanes)(order->scenePlane);
}

static inline u32 *CameraWait(const SceneryBlock *order) {
    return (u32 *)((u32)Camera(order) + order->waitOffset);
}

// Puts the camera to its place at rest and holds it there, in each frame of the pose: a move of the
// game's waits for its next step, and goes on after the pose where it stood
static inline void RestCamera(const SceneryBlock *order) {
    u32 pos[3];
    u32 target[3];

    ((DefaultCameraFunc)order->defaultCamera)(pos, target);
    ((SetCameraFunc)order->setCamera)(Camera(order), pos, target);
    *CameraWait(order) = CAMERA_HELD;
}

// Leaves the scenery alone on the screen, seen from the camera's place at rest: no Pokémon, and of
// the planes the 3D scene's alone, so no HP box and no text
static inline void Pose(SceneryBlock *order) {
    u32 *count = SpriteCount(order);

    order->savedCount = *count;
    *count = 0;
    HidePlanes(order);
    order->savedWait = *CameraWait(order);
    ((GetCameraFunc)order->getCamera)(Camera(order), &order->savedPosX, &order->savedTargetX);
    RestCamera(order);
}

// Gives back what the pose took
static inline void Unpose(SceneryBlock *order) {
    *SpriteCount(order) = order->savedCount;
    ((SetPlanesFunc)order->setPlanes)(order->savedPlanes);
    ((SetCameraFunc)order->setCamera)(Camera(order), &order->savedPosX, &order->savedTargetX);
    *CameraWait(order) = order->savedWait;
}

// The new scenery, in the pose from its first frame on where the page asked for one
static inline void ShowScenery(SceneryBlock *order) {
    SwapScenery(order);
    if (order->pose) {
        Pose(order);
    }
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
        order->stage = STAGE_FADING_OUT;
        if (!order->quick) {
            ((StartFadeFunc)order->startFade)(order->fadeTarget, SHOWN, COVERED, 0, BLACK);
            return FALSE;
        }
    }
    if (order->stage == STAGE_FADING_OUT) {
        if (((IsFadingFunc)order->isFading)(order->fadeTarget)) {
            return FALSE;
        }
        HideScenery(order);
        order->stage = STAGE_CLEARED;
        return FALSE;
    }
    if (order->stage == STAGE_CLEARED) {
        ShowScenery(order);
        if (!order->quick) {
            ((StartFadeFunc)order->startFade)(order->fadeTarget, COVERED, SHOWN, 0, BLACK);
        }
        order->stage = STAGE_SWAPPED;
        return FALSE;
    }
    // The pose stands from the swap on, so also while the scenery fades in
    if (order->pose) {
        HidePlanes(order);
        RestCamera(order);
    }
    // The swap's own picture comes on the screen with this frame, so no change ends before it
    if (order->stage == STAGE_SWAPPED) {
        order->stage = STAGE_FADING_IN;
        return FALSE;
    }
    if (((IsFadingFunc)order->isFading)(order->fadeTarget)) {
        return FALSE;
    }
    if (order->pose) {
        order->stage = STAGE_POSED;
        if (--order->pose) {
            return FALSE;
        }
        Unpose(order);
    }
    HandBack(order, seq);
    order->stage = STAGE_DONE;
    return FALSE;
}
