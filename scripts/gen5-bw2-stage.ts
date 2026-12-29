// The battle view's 3D stage (#182), from pokebw2 at its pin: the pale disc under each Pokémon in a
// film set is a ground of BtlvStage (btlv_stage.c), which the page finds from the effect work's
// root sBtlvEffect (btlv_effect.c) through BtlvEffect.stage, all by name. Each ground's scale is
// a VecFx32 inside its SRTMatrix (include/gfl/g3d.h, nitro/fx.h); BtlvStage_Create sets it to
// FX32_ONE for a single, and one write per ground puts it to zero. The layout stops after `srt`.
// Part of build/gen5/bw2.json; the errors name places and show no number of pokebw2.
import { inMainRam } from '../src/gen5/main-ram.ts'
import type { StageNumbers } from '../src/gen5/bw2-stage-numbers.ts'
import { WORD } from '../src/gen5/setup-chain.ts'
import { literal, stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { commentOffset, effectSymbol, GAUGE_SOURCES } from './gen5-bw2-gauge.ts'
import { checkedLayout } from './gen5-bw2-struct.ts'

/** The files of the stage, by role; the effect work's three are the gauge's. */
export const STAGE_SOURCES = {
  effectSymbols: GAUGE_SOURCES.effectSymbols,
  effectC: GAUGE_SOURCES.effectC,
  fxH: GAUGE_SOURCES.fxH,
  stageC: 'src/battle/graphic/btlv_stage.c',
  g3dH: 'include/gfl/g3d.h',
}

/** The texts of STAGE_SOURCES by role. */
export type StageInput = Record<keyof typeof STAGE_SOURCES, string>

/** The grounds BtlvStage_Draw draws, one SRTMatrix each. */
const GROUNDS = 2

const SCALE = ['scale', 'scale.x', 'scale.y', 'scale.z']

/** The value of `#define name ((type)literal)`; throws by name without one. */
export function castDefine(source: string, name: string): number {
  const cast = new RegExp(
    `^\\s*#define\\s+${name}\\s+\\(\\s*\\(\\s*\\w+\\s*\\)\\s*(\\w+)\\s*\\)\\s*$`,
    'm',
  )
  const match = cast.exec(stripComments(source))
  const value = match?.[1] === undefined ? undefined : literal(match[1])
  if (value === undefined) throw bw2Error(`no #define ${name} as a cast of a plain number`)
  return value
}

/** The stage's places by name; throws by name on a struct, member, symbol or value it lacks. */
export function stageNumbers(input: StageInput): StageNumbers {
  const types = [input.fxH, input.g3dH].join('\n')
  return {
    effect: effectSymbol(input.effectSymbols),
    layouts: {
      BtlvEffect: checkedLayout(input.effectC, 'BtlvEffect', ['stage'], 'stage'),
      BtlvStage: checkedLayout([types, input.stageC].join('\n'), 'BtlvStage', ['srt'], 'srt'),
      SRTMatrix: checkedLayout(types, 'SRTMatrix', SCALE),
    },
    constants: { FX32_ONE: castDefine(input.fxH, 'FX32_ONE') },
  }
}

/** The relations the stage's numbers must hold, by name. */
function relations(stage: StageNumbers, sources: Pick<StageInput, 'effectC' | 'stageC'>) {
  const { BtlvEffect, BtlvStage, SRTMatrix } = stage.layouts
  const scaleX = SRTMatrix.fields['scale.x']?.size ?? 0
  return {
    "BtlvEffect.stage at its comment's offset":
      BtlvEffect.fields.stage?.offset === commentOffset(sources.effectC, 'stage'),
    "BtlvStage.srt at its comment's offset":
      BtlvStage.fields.srt?.offset === commentOffset(sources.stageC, 'srt'),
    'srt holds two grounds': BtlvStage.fields.srt?.size === GROUNDS * SRTMatrix.size,
    'scale three words of one width': SRTMatrix.fields.scale?.size === 3 * scaleX,
    'FX32_ONE fits a scale word': stage.constants.FX32_ONE < 2 ** (8 * scaleX),
    'sBtlvEffect in main RAM': inMainRam(stage.effect.address, WORD),
  }
}

/** The names of the relations the numbers break; the real spec holds the generated ones to none.
 * A name shows no number, as CI's log is public. */
export const stageRelations = (
  stage: StageNumbers,
  sources: Pick<StageInput, 'effectC' | 'stageC'>,
): string[] =>
  Object.entries(relations(stage, sources))
    .filter(([, holds]) => !holds)
    .map(([name]) => name)
