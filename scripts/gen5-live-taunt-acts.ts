// What both players do in the live run of Taunt's words and the PP under Struggle (#272, `--taunt`),
// one step a turn, as `--transform` takes its steps (gen5-live-transform-acts.ts). A far Sableye
// with Prankster brings Magic Room and Taunt. A near Mew with a Choice Scarf uses Psychic in the
// room, so that no lock holds as the room ends, picks Splash, and the Taunt stops it: the game must
// refuse Splash in Taunt's words. A turn later, after Psychic locked the Mew, it must refuse Splash
// in the Scarf's. A near Blissey is taunted before its Splash, and the menu where Showdown lists
// Struggle alone keeps the PP of that Splash. Pure: loaded with gen5-live-taunt-battle.ts through
// Vite's module runner.
import type { Step } from './gen5-live-transform-acts.ts'

/** Every scene the run must show: the refusal of Splash after Taunt, the refusal under the lock, the
 * two in different words on their frames, and the game's Struggle with the taunted Splash's PP. */
export const TAUNT_SCENES = ['tauntWords', 'lockWords', 'wordsDiffer', 'struggle'] as const

export type TauntScene = (typeof TAUNT_SCENES)[number]

export const STEPS: readonly Step<TauntScene>[] = [
  { far: 'Magic Room', near: 'Splash' },
  { far: 'Splash', near: 'switch:Mew' },
  // The second Magic Room ends the room.
  { far: 'Magic Room', near: 'Psychic' },
  { far: 'Taunt', near: 'Splash' },
  { far: 'Splash', near: 'Psychic', refuse: [['Splash', 'tauntWords']] },
  {
    far: 'Splash',
    near: 'switch:Blissey',
    refuse: [['Splash', 'lockWords']],
    words: ['tauntWords', 'lockWords', 'wordsDiffer'],
  },
  { far: 'Splash', near: 'Splash' },
  { far: 'Taunt', near: 'Splash' },
  { far: 'Splash', near: 'struggle', scenes: ['struggle'] },
]
