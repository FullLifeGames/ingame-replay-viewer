// The places of the running battle that the change of the scenery reads and writes (#273), from
// pokebw2 by scripts/gen5-bw2-scenery.ts into the key `scenery` of build/gen5/bw2.json.
// Bw2Numbers in bw2-numbers.ts holds it.
import type { Bw2Symbol, EntryFunction, StructLayout } from './bw2-numbers.ts'

/** A light of the battle: its direction in the game's fixed point, and its colour. */
export interface SceneryLight {
  x: number
  y: number
  z: number
  color: number
}

/** The structs of the change, by pokebw2's names, each with the members it reads alone. */
type SceneryStruct =
  | 'BtlClient'
  | 'BtlvEffect'
  | 'BtlvEffectBgData'
  | 'BtlvEffectLightColors'
  | 'BtlvStage'
  | 'BtlvField'
  | 'BtlvMcss'
  | 'BtlvCamera'
  | 'MCSSSystem'

/** The constants of the change, by pokebw2's names. */
type SceneryConstant =
  | 'CLIENT_MAIN_SEQ_RUN_CMD'
  | 'BTLV_EFFECT_FADE_STAGE_FIELD'
  | 'BTLV_EFFECT_VANISH_STAGE'
  | 'BTLV_EFFECT_VANISH_FIELD'
  | 'HEAPID_TAIL_BIT'
  | 'ARCID_BATTLE_BG_DATA'
  | 'GX_PLANEMASK_BG0'

/** What the change of the scenery reads and writes of the client and of the battle's view. */
export interface SceneryNumbers {
  /** The functions that the routine calls (SCENERY_CALLS in scenery-order.ts), by name. */
  functions: Record<string, EntryFunction>
  /** sBtlvEffect, which points to the effect work. */
  effect: Bw2Symbol
  layouts: Record<SceneryStruct, StructLayout>
  constants: Record<SceneryConstant, number>
  lights: {
    /** DEFAULT_GX_LIGHT, which a battle on a row without a light keeps. */
    unlit: SceneryLight
    /** The direction of a lit row's light; the zone gives its colour. */
    lit: Omit<SceneryLight, 'color'>
  }
}
