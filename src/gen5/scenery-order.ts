// The order block of the scenery's routine (#273, rom/gen5/scenery.c): the words the page writes for
// the change of the scenery and the one it reads back. Pure: src/gen5/scenery.ts fills them from
// pokebw2's numbers. rom/gen5/scenery.c declares the same members in the same order; a spec holds
// the two equal, and no third place names them.

/** The block's members, one 32-bit word each, in the order of the C struct `SceneryBlock`. */
export const SCENERY_MEMBERS = [
  // The routine's stage
  'stage',
  // What the client held, copied by the page before it writes over them
  'savedCmdProc',
  'savedCmdSeq',
  'savedMainSeq',
  // The addresses of the client's cmdProc and mainSeq
  'cmdProcAt',
  'mainSeqAt',
  // sBtlvEffect, the offsets of BtlvEffect's stage, field and heapId, and of the resource with the
  // textures in BtlvStage and BtlvField
  'effectAt',
  'stageOffset',
  'fieldOffset',
  'heapIdOffset',
  'stageModelOffset',
  'fieldModelOffset',
  // Call addresses with the Thumb bit: SCENERY_CALLS names each one's function
  'startFade',
  'isFading',
  'freeTexture',
  'stageDelete',
  'stageCreate',
  'fieldDelete',
  'fieldCreate',
  'readFile',
  'freeHeap',
  'zoneLight',
  'setLight',
  'setVanish',
  // BTLV_EFFECT_FADE_STAGE_FIELD and HEAPID_TAIL_BIT
  'fadeTarget',
  'heapTail',
  // BTLV_EFFECT_VANISH_STAGE and BTLV_EFFECT_VANISH_FIELD
  'vanishStage',
  'vanishField',
  // ARCID_BATTLE_BG_DATA, the size of BtlvEffectBgData and the offsets of its members
  'archive',
  'rowSize',
  'lightOffset',
  'seasonalOffset',
  'fieldIdsOffset',
  'stageIdsOffset',
  // The battle's style and the background's record
  'battleStyle',
  'bgType',
  'terrain',
  'season',
  'zoneId',
  'hour',
  'alternateFieldVariant',
  // The two words of each light: x and y, then z and the colour
  'defaultLightXY',
  'defaultLightZColor',
  'litLightXY',
  'litLightZ',
  // The room for the zone's colours
  'lightColors',
  // Whether the change goes without the fade, and the frames of the pose still to come
  'quick',
  'pose',
  // The offsets of BtlvEffect's mcss and camera, of BtlvMcss's mcssSys, of MCSSSystem's count and of
  // BtlvCamera's wait
  'mcssOffset',
  'mcssSysOffset',
  'countOffset',
  'cameraOffset',
  'waitOffset',
  // GX_PLANEMASK_BG0, the plane that shows the 3D scene
  'scenePlane',
  // Call addresses of the pose, as above
  'getPlanes',
  'setPlanes',
  'getCamera',
  'defaultCamera',
  'setCamera',
  // What the pose takes away, kept by the routine alone: the count of the sprites, the planes,
  // and the camera's wait, position and target
  'savedCount',
  'savedPlanes',
  'savedWait',
  'savedPosX',
  'savedPosY',
  'savedPosZ',
  'savedTargetX',
  'savedTargetY',
  'savedTargetZ',
] as const

export type SceneryMember = (typeof SCENERY_MEMBERS)[number]

/** The game's function behind each call of the block, by pokebw2's name. */
export const SCENERY_CALLS = {
  startFade: 'BtlvEffect_StartPaletteFade',
  isFading: 'BtlvEffect_IsPaletteFading',
  freeTexture: 'GFL_G3DResFreeTexData',
  stageDelete: 'BtlvStage_Delete',
  stageCreate: 'BtlvStage_Create',
  fieldDelete: 'BtlvField_Delete',
  fieldCreate: 'BtlvField_Create',
  readFile: 'GFL_ArcSysReadHeapNew',
  freeHeap: 'GFL_HeapFree',
  zoneLight: 'FieldLightStatus_Get',
  setLight: 'GFL_G3DSysLightSet',
  setVanish: 'BtlvEffect_SetVanish',
  getPlanes: 'GFL_BGSysGetEnabledBGsA',
  setPlanes: 'GFL_BGSysSetEnabledBGsA',
  getCamera: 'BtlvCamera_GetPosTarget',
  defaultCamera: 'BtlvCamera_GetDefaultPosTarget',
  setCamera: 'BtlvCamera_SetPosTarget',
} as const satisfies Partial<Record<SceneryMember, string>>

/** The routine's stages in the word `stage`, as the C file's `STAGE_*` defines name them. */
export const SCENERY_STAGES = {
  /** What the page writes with the block, before the routine runs. */
  none: 0,
  fadingOut: 1,
  fadingIn: 2,
  /** The new scenery stands, and the client holds its own command again. */
  done: 3,
  /** The new scenery stands alone on the screen, for the frames of the pose; then comes `done`. */
  posed: 4,
  /** The old scenery is out of the draw, for the frames that load the new one. */
  cleared: 5,
  /** The new scenery is loaded, and comes on the screen in the next frame. */
  swapped: 6,
} as const

/** What scripts/gen5-routine.ts builds from rom/gen5/scenery.c, under `scenery` in
 * build/gen5/routine.json. */
export interface SceneryBuild {
  /** The code's bytes, from the start of its one section. */
  bytes: number[]
  size: number
  /** The byte offset of Scenery_Run in the code; the page adds the Thumb bit to its address. */
  run: number
  /** The order members the build was checked against. */
  order: string[]
  /** The SHA-256 of the bytes, in hex. */
  sha256: string
}
