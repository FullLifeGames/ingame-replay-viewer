import { describe, expect, it } from 'vitest'

import { type Box, DARK, frame, HEIGHT, SHADOW, WHITE, WIDTH } from './gen5-live-frames-testing.ts'
import { farPopup, popupFault } from './gen5-live-popup.ts'

// Scene: a foe's ability opens a dark bar on the right of the upper screen, with the Pokémon's name
// on its first line and the ability's on its second (#272). The frames are stand-ins of the game's
// size: a light scene, the bar where one is, and white blocks for the two lines.
const bar = (from = 140): Box => ({ x: [from, WIDTH], y: [62, 75], colour: DARK })
const NAME: Box = { x: [162, 190], y: [58, 66], colour: WHITE }
const ABILITY: Box = { x: [182, 222], y: [70, 75], colour: WHITE }
/** The text casts a shadow over about a quarter of its line's row. */
const SHADOWS: Box = { x: [160, 230], y: [63, 65], colour: SHADOW }

const NAMED = frame(bar(), SHADOWS, NAME, ABILITY)
const NAMELESS = frame(bar(), NAME)
/** The pop-up of a second ability, one still being written, and one with a Pokémon's sprite over it,
 * whose light pixels are not the text's colour. */
const OTHER = frame(bar(), NAME, { x: [150, 180], y: [70, 75], colour: WHITE })
const TYPING = frame(bar(), NAME, { x: [150, 165], y: [70, 75], colour: WHITE })
const SPRITE = frame(bar(), NAME, ABILITY, { x: [224, 234], y: [68, 78], colour: [222, 222, 230] })
const EMPTY = frame()

describe('farPopup', () => {
  it('tells a bar with the ability on its second line from one without', () => {
    expect(farPopup(NAMED)).toBe('named')
    expect(farPopup(NAMELESS)).toBe('nameless')
  })

  it.each([
    ['the scene alone', EMPTY],
    ['a bar still sliding in', frame(bar(215))],
    ['a bar whose text is not written yet', frame(bar())],
    ['a screen faded to black', frame({ x: [0, WIDTH], y: [0, HEIGHT], colour: DARK })],
    ['dark rows too few for a bar', frame({ x: [140, WIDTH], y: [62, 68], colour: DARK })],
    ['a dark band of the scenery', frame({ x: [0, WIDTH], y: [36, 56], colour: [48, 48, 44] })],
    [
      'a dark band of the scenery at the right edge',
      frame({ x: [140, WIDTH], y: [36, 56], colour: [36, 32, 24] }),
    ],
  ])('sees no pop-up in %s', (_, shot) => {
    expect(farPopup(shot)).toBe('none')
  })
})

// A round in which the Ditto comes in opens two pop-ups, its Imposter's and then the copied
// ability's, so the film must show two different second lines, each standing still on two frames.
describe('popupFault', () => {
  it('passes a film that shows two pop-ups with different abilities', () => {
    const film = [EMPTY, frame(bar()), NAMED, NAMED, TYPING, OTHER, OTHER, EMPTY]
    expect(popupFault(film)).toBeUndefined()
  })

  it('takes a second line that is blank on one frame for one not written yet', () => {
    expect(popupFault([NAMED, NAMED, NAMELESS, OTHER, OTHER])).toBeUndefined()
  })

  it.each([
    ['no frame at all', [], /no frame shows the pop-up/],
    ['no pop-up on any frame', [EMPTY, EMPTY], /no frame shows the pop-up/],
    ['one pop-up alone', [OTHER, OTHER, OTHER], /two abilities/],
    ['one pop-up with a sprite over it on some frames', [NAMED, NAMED, SPRITE, SPRITE], /two ab/],
    ['a second line that never stands still', [NAMED, NAMED, TYPING], /two abilities/],
    ['a pop-up with no ability', [NAMELESS, NAMELESS], /2 of 2 frames .* no ability/],
    [
      'one without an ability beside a named one',
      [NAMELESS, NAMELESS, EMPTY, NAMED, NAMED],
      /2 of 4 frames/,
    ],
  ])('names the fault of %s', (_, film, fault) => {
    expect(popupFault(film)).toMatch(fault)
  })
})
