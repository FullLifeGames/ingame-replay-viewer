// The double battles of the module's live run (scripts/wasm-live.ts, #251): the practice battle's
// Doubles OU and VGC 2025 Reg I teams. The VGC run brings four of six and leaves the team's first
// member at home, so the game's party slots are not the team's indexes.
import {
  GEN9_DOUBLES_FAR,
  GEN9_DOUBLES_NEAR,
  GEN9_VGC_FAR,
  GEN9_VGC_NEAR,
} from './live-teams-gen9-doubles.ts'
import type { Setup } from './wasm-live-battle.ts'

export const DOUBLES: Setup = {
  format: 'gen9doublesou',
  teams: { p1: GEN9_DOUBLES_NEAR, p2: GEN9_DOUBLES_FAR },
}

export const VGC: Setup = {
  format: 'gen9vgc2025regi',
  teams: { p1: GEN9_VGC_NEAR, p2: GEN9_VGC_FAR },
  preview: 'team 6234',
}
