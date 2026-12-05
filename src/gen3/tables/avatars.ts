// The trainer pic of each side from the player's Showdown avatar (#20, rulings U4 a, I6 a, I12 a).
// The rule of `src/script/avatar-names.ts` runs over the trainer pic constants of the pinned
// expansion and lists no name: an avatar finds the pic whose name it spells, whole or by a tail of
// the name's words. The near side shows a back pic and the far side a front pic, so each side
// takes only a pic that has one (S3-2); without a match the near side shows Brendan and the far
// side May.
import { avatarFinds, keyOf, nameIndex, type RankedKey, tailKeys } from '../../script/avatar-names'
import type { Side } from '../../script/types'
import counts from './counts.json'
import backPics from './trainer-back-pics.json'
import frontPics from './trainer-front-pics.json'
import trainerPics from './trainer-pics.json'

const FALLBACK: Readonly<Record<Side, number>> = {
  near: trainerPics.TRAINER_PIC_BRENDAN,
  far: trainerPics.TRAINER_PIC_MAY,
}

/** The view of a trainer pic each side draws. */
export const DRAWN_VIEW: Readonly<Record<Side, 'back' | 'front'>> = { near: 'back', far: 'front' }

const PICS_WITH: Readonly<Record<'back' | 'front', ReadonlySet<number>>> = {
  back: new Set(Object.values(backPics)),
  front: new Set(Object.values(frontPics)),
}

/** Whether `pic` can stand on `side`: the near side draws a back pic, the far side a front pic. */
export const fitsSide = (side: Side, pic: number): boolean => PICS_WITH[DRAWN_VIEW[side]].has(pic)

// Each pic's keys and their ranks by the shared rule: `LEADER_WATTSON` gives `leaderwattson` and
// `wattson`, `SWIMMER_M` also `swimmer`, `RS_BRENDAN` only `brendanrs`. A FRLG pic ranks one step
// below the Hoenn pic of its name.
function keysOf(constant: string): RankedKey[] {
  const name = constant.replace(/^TRAINER_PIC_/, '')
  const rs = /^RS_(.+)$/.exec(name)
  if (rs !== null) return [[`${keyOf(rs[1] ?? '')}rs`, 0]]
  const frlg = name.endsWith('_FRLG') ? 1 : 0
  const words = name.replace(/_FRLG$/, '').split('_')
  return tailKeys(words).map(([key, rank]): RankedKey => [key, frlg + rank])
}

/** The one pic a key finds; a key two pics share at one rank (`maniac`, `m`) finds none. */
const picOfKey = nameIndex(
  Object.entries(trainerPics)
    .filter(([, pic]) => pic !== trainerPics.TRAINER_PIC_NONE && pic < counts.TRAINER_PIC_COUNT)
    .map(([constant, pic]) => [pic, keysOf(constant)] as const),
)

/** The pic `avatar` finds, if `side` can draw it. */
function ownPic(side: Side, avatar: string | undefined): number | undefined {
  const pic = avatarFinds(picOfKey, avatar)
  return pic !== undefined && fitsSide(side, pic) ? pic : undefined
}

/** The trainer pic `side` shows for a player with this avatar. */
export const trainerPicOf = (side: Side, avatar: string | undefined): number =>
  ownPic(side, avatar) ?? FALLBACK[side]

/** Whether `side` draws the avatar's own trainer and no stand-in. */
export const showsAvatar = (side: Side, avatar: string): boolean =>
  ownPic(side, avatar) !== undefined
