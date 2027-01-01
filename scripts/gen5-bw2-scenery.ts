// The change of the scenery in a running battle (#273), from pokebw2 at its pin: the client's
// command, its step and the client's own step (BtlClient, btl_client.c), the backdrop and the
// ground of the effect work (BtlvEffect, btlv_effect.c) with the resource of their textures, the
// row of the background table, the functions of the game's own start and end of both, the two
// lights of a battle, and what a picture's pose clears: the count of the Pokémon's sprites, the
// screen's planes and the camera. A write to a wrong byte of the client goes into its neighbour, so each struct
// must agree with the places that its own source names: a `// 0x…` comment behind a member, or a
// member that pokebw2 names by its place because nobody knows its use. Part of
// build/gen5/bw2.json; the errors name places and show no number of pokebw2.
import type { EntryFunction, StructLayout } from '../src/gen5/bw2-numbers.ts'
import type { SceneryLight, SceneryNumbers } from '../src/gen5/bw2-scenery-numbers.ts'
import { inMainRam } from '../src/gen5/main-ram.ts'
import { SCENERY_CALLS } from '../src/gen5/scenery-order.ts'
import { ACTION_SOURCES } from './gen5-bw2-action.ts'
import {
  bodyOf,
  defineValue,
  enumAround,
  literal,
  parseSymbols,
  pickSymbols,
  stripComments,
} from './gen5-bw2-c.ts'
import { callAddress, ENTRY_SOURCES } from './gen5-bw2-entry.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { EFFECT_OVERLAY, effectSymbol, GAUGE_SOURCES } from './gen5-bw2-gauge.ts'
import { castDefine, STAGE_SOURCES } from './gen5-bw2-stage.ts'
import { checkedLayout, structLayout } from './gen5-bw2-struct.ts'
import { TEXT_BOX_SOURCES } from './gen5-bw2-textbox.ts'

/** The files of the change, by role. */
export const SCENERY_SOURCES = {
  arm9Symbols: ENTRY_SOURCES.arm9Symbols,
  effectSymbols: GAUGE_SOURCES.effectSymbols,
  effectC: GAUGE_SOURCES.effectC,
  effectH: 'include/moveeffect/btlv_effect.h',
  stageC: STAGE_SOURCES.stageC,
  fieldC: 'src/battle/graphic/btlv_field.c',
  mcssC: 'src/battle/graphic/btlv_mcss.c',
  cameraC: 'src/battle/graphic/btlv_camera.c',
  spriteC: 'src/system/mcss.c',
  clientC: ACTION_SOURCES.clientC,
  actionH: ACTION_SOURCES.actionH,
  viewH: TEXT_BOX_SOURCES.viewH,
  calcH: 'include/battle/btl_calc.h',
  pokeSelectH: 'include/battle/select/btl_poke_select.h',
  mathH: ENTRY_SOURCES.mathH,
  setupH: ENTRY_SOURCES.setupH,
  heapH: ENTRY_SOURCES.heapH,
  arcH: 'include/constants/arc.h',
  g3dH: STAGE_SOURCES.g3dH,
  g3dSystemC: 'src/gfl/g3d_system.c',
  fxH: GAUGE_SOURCES.fxH,
  gxH: GAUGE_SOURCES.gxH,
}

type Role = keyof typeof SCENERY_SOURCES

/** The texts of SCENERY_SOURCES by role. */
export type SceneryInput = Record<Role, string>

/** Each struct of the change: the source that holds it, first, with those of its types; the
 * members read; and those the routine reads or writes as one byte. */
const STRUCTS: Readonly<
  Record<
    keyof SceneryNumbers['layouts'],
    { from: readonly [Role, ...Role[]]; members: readonly string[]; bytes?: readonly string[] }
  >
> = {
  BtlClient: {
    from: ['clientC', 'actionH', 'viewH', 'calcH', 'pokeSelectH', 'mathH'],
    members: ['cmdProc', 'cmdSeq', 'mainSeq'],
    bytes: ['mainSeq'],
  },
  BtlvEffect: {
    from: ['effectC', 'setupH', 'heapH'],
    members: ['stage', 'field', 'heapId', 'idleEffectTimer', 'mcss', 'camera'],
  },
  BtlvEffectBgData: {
    from: ['effectC'],
    members: ['light', 'seasonal', 'fieldIds', 'stageIds'],
    bytes: ['light', 'seasonal'],
  },
  BtlvEffectLightColors: { from: ['effectC', 'gxH'], members: ['colors'] },
  BtlvStage: { from: ['stageC'], members: ['models'] },
  BtlvField: { from: ['fieldC'], members: ['res'] },
  BtlvMcss: { from: ['mcssC'], members: ['mcssSys'] },
  BtlvCamera: { from: ['cameraC', 'fxH'], members: ['wait'] },
  MCSSSystem: { from: ['spriteC'], members: ['count'] },
}

/** The structs whose first members alone are read: their later ones have types of other files. */
const UP_TO: Partial<Record<keyof SceneryNumbers['layouts'], string>> = {
  BtlvStage: 'models',
  BtlvField: 'res',
  BtlvMcss: 'mcssSys',
  BtlvCamera: 'wait',
  MCSSSystem: 'count',
}

/** The struct whose source names no place of its own: the loop of the sprites' draw vouches for
 * the member read instead (`checkDraw`). */
const UNPLACED = 'MCSSSystem'

/** The struct's members as written, comments and all. */
function writtenBody(source: string, name: string): string {
  const tagged = new RegExp(`\\bstruct ${name} \\{\\n([\\s\\S]*?)\\n\\}`).exec(source)?.[1]
  const typedef = new RegExp(`\\btypedef struct \\{\\n((?:(?!\\n\\})[\\s\\S])*)\\n\\} ${name};`)
  const body = tagged ?? typedef.exec(source)?.[1]
  if (body === undefined) throw bw2Error(`no struct ${name} in the source`)
  return body
}

/** The offset that each member's source names, by member: the comment behind it, or the place in
 * the name of a member that nobody knows the use of. */
function namedPlaces(source: string, name: string): Map<string, number> {
  const places = new Map<string, number>()
  const line = /^[^;:/\n]*\b(\w+)(?:\[\w+\])*;[ \t]*(?:\/\/[ \t]*(0x[0-9a-f]+)\b)?/gim
  for (const [, member = '', comment] of writtenBody(source, name).matchAll(line)) {
    const own = /^(?:unk|padding)([0-9A-F]+)$/.exec(member)?.[1]
    if (comment !== undefined) places.set(member, Number(comment))
    else if (own !== undefined) places.set(member, parseInt(own, 16))
  }
  return places
}

/** Throws by name unless every place the source names is the layout's, and one of them lies at or
 * behind each member read. A member that a layout stops before has no place to compare. */
function checkPlaces(
  name: string,
  layout: StructLayout,
  read: readonly string[],
  places: ReadonlyMap<string, number>,
): void {
  for (const [member, place] of places) {
    const field = layout.fields[member]
    if (field !== undefined && field.offset !== place) {
      throw bw2Error(`${name}.${member} lies at another place than its source names`)
    }
  }
  const last = Math.max(...[...places.keys()].map((member) => layout.fields[member]?.offset ?? -1))
  const behind = read.find((member) => (layout.fields[member]?.offset ?? Infinity) > last)
  if (behind !== undefined) {
    throw bw2Error(`${name}'s source names no place at or behind ${behind}`)
  }
}

/** The layout of one struct, held to its source, with the members read alone. */
function layoutOf(input: SceneryInput, name: keyof typeof STRUCTS): StructLayout {
  const { from, members, bytes = [] } = STRUCTS[name]
  const source = from.map((role) => input[role]).join('\n')
  const layout = checkedLayout(source, name, members, UP_TO[name])
  const places = namedPlaces(input[from[0]], name)
  if (name !== UNPLACED || places.size > 0) checkPlaces(name, layout, members, places)
  const wide = bytes.find((member) => layout.fields[member]?.size !== 1)
  if (wide !== undefined) throw bw2Error(`${name}.${wide} is no byte`)
  const fields = Object.fromEntries(
    Object.entries(layout.fields).filter(([member]) => members.includes(member)),
  )
  return { ...layout, fields }
}

/** The functions of the change, each with the address its call takes. */
function functionsOf(input: SceneryInput): Record<string, EntryFunction> {
  const symbols = [
    ...parseSymbols(input.arm9Symbols, 'arm9'),
    ...parseSymbols(input.effectSymbols, EFFECT_OVERLAY),
  ]
  const picked = pickSymbols(symbols, Object.values(SCENERY_CALLS))
  return Object.fromEntries(
    Object.values(picked).map((symbol) => {
      const call = callAddress(symbol)
      if (!inMainRam(call)) throw bw2Error(`${symbol.name} lies outside main RAM`)
      return [symbol.name, { call, thumb: symbol.mode === 'thumb' }]
    }),
  )
}

/** The value of a sum such as `-FX16_ONE + 1`. */
function sum(fxH: string, text: string): number {
  const terms = [...text.replace(/\s+/g, '').matchAll(/([+-]?)(\w+)/g)]
  if (terms.length === 0) throw bw2Error('a direction of a light is no sum')
  return terms.reduce((total, [, sign, term = '']) => {
    const value = literal(term) ?? castDefine(fxH, term)
    return total + (sign === '-' ? -value : value)
  }, 0)
}

/** The colour `GX_RGB(r, g, b)` packs. */
function packedColor(gxH: string, parts: readonly string[]): number {
  const shifts = ['R', 'G', 'B'].map((part) => defineValue(gxH, `GX_RGB_${part}_SHIFT`))
  return parts.reduce((color, part, i) => {
    const value = literal(part)
    if (value === undefined) throw bw2Error("the default light's colour is no plain number")
    return color | (value << (shifts[i] ?? 0))
  }, 0)
}

/** DEFAULT_GX_LIGHT as g3d_system.c writes it. */
function unlit({ g3dSystemC, fxH, gxH }: SceneryInput): SceneryLight {
  const written =
    /\bLight\s+DEFAULT_GX_LIGHT\s*=\s*\{\s*\{([^{},]*),([^{},]*),([^{},]*)\}\s*,\s*GX_RGB\(([^,()]*),([^,()]*),([^,()]*)\)\s*,?\s*\}\s*;/
  const match = written.exec(stripComments(g3dSystemC))
  if (match === null) throw bw2Error('DEFAULT_GX_LIGHT is no direction with a GX_RGB')
  const [, x = '', y = '', z = '', ...color] = match
  return { x: sum(fxH, x), y: sum(fxH, y), z: sum(fxH, z), color: packedColor(gxH, color) }
}

/** The direction BtlvEffect_Init gives a lit row's light, whose colour must be the zone's first. */
function lit({ effectC, fxH }: SceneryInput): Omit<SceneryLight, 'color'> {
  const body = stripComments(bodyOf(effectC, 'BtlvEffect_Init('))
  if (!/\blight\.color = colors\.colors\[0\];/.test(body)) {
    throw bw2Error("a lit row's light takes another colour than the zone's first")
  }
  const axis = (name: string) => {
    const value = new RegExp(`\\blight\\.direction\\.${name} = ([^;]+);`).exec(body)?.[1]
    if (value === undefined) throw bw2Error(`a lit row's light has no direction ${name}`)
    return sum(fxH, value)
  }
  return { x: axis('x'), y: axis('y'), z: axis('z') }
}

/** Throws unless Light is x, y, z and the colour, four halfwords: the routine hands it over as two
 * words. It is the console's own light format, so these places are the hardware's, and the spec's
 * fixture declares them as pokebw2 does. */
function checkLight({ g3dH, fxH, gxH }: SceneryInput): void {
  const { fields, size } = structLayout([g3dH, fxH, gxH].join('\n'), 'Light')
  const order = ['direction.x', 'direction.y', 'direction.z', 'color']
  if (size !== 8 || order.some((name, i) => fields[name]?.offset !== i * 2)) {
    throw bw2Error('Light is no direction and colour in four halfwords')
  }
}

/** Throws unless the draw of the sprites loops to MCSSSystem's count, so that none shows at 0. */
function checkDraw({ spriteC }: SceneryInput): void {
  const body = stripComments(bodyOf(spriteC, 'MCSSSys_Draw('))
  if (!/\bi < system->count;/.test(body)) {
    throw bw2Error("MCSSSys_Draw's loop runs to no MCSSSystem.count")
  }
}

const named = (values: Readonly<Record<string, number>>, name: string): number => {
  const value = values[name]
  if (value === undefined) throw bw2Error(`no value for ${name}`)
  return value
}

/** The change's places by name; throws by name on a struct, member, symbol or value it lacks, and
 * on a struct that its own source places otherwise. */
export function sceneryNumbers(input: SceneryInput): SceneryNumbers {
  checkLight(input)
  checkDraw(input)
  const names = Object.keys(STRUCTS) as (keyof typeof STRUCTS)[]
  const layouts = Object.fromEntries(names.map((name) => [name, layoutOf(input, name)]))
  const constant = (source: string, name: string) => named(enumAround(source, name), name)
  return {
    functions: functionsOf(input),
    effect: effectSymbol(input.effectSymbols),
    layouts: layouts as SceneryNumbers['layouts'],
    constants: {
      CLIENT_MAIN_SEQ_RUN_CMD: constant(input.clientC, 'CLIENT_MAIN_SEQ_RUN_CMD'),
      BTLV_EFFECT_FADE_STAGE_FIELD: constant(input.effectH, 'BTLV_EFFECT_FADE_STAGE_FIELD'),
      BTLV_EFFECT_VANISH_STAGE: constant(input.effectH, 'BTLV_EFFECT_VANISH_STAGE'),
      BTLV_EFFECT_VANISH_FIELD: constant(input.effectH, 'BTLV_EFFECT_VANISH_FIELD'),
      HEAPID_TAIL_BIT: defineValue(input.heapH, 'HEAPID_TAIL_BIT'),
      ARCID_BATTLE_BG_DATA: defineValue(input.arcH, 'ARCID_BATTLE_BG_DATA'),
      GX_PLANEMASK_BG0: defineValue(input.gxH, 'GX_PLANEMASK_BG0'),
    },
    lights: { unlit: unlit(input), lit: lit(input) },
  }
}
