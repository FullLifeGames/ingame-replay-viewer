// The avatars that Black 2 ties to a trainer class by hand (#232). pokebw2 leaves some classes
// without a name; those with a picture of their own stand in pairs, a man and a woman, in class
// order (`ownPicturePairs` in trainer-class.ts). A tie names its pair and sex and never the class,
// whose name holds a number of the game. A key is an avatar's name in lowercase letters and digits
// (`keyOf` in src/script/avatar-names.ts). The table stays empty until the pictures are tied, and
// an avatar without a tie keeps what its name spells, or the stand-in.

/** A class of the pictures' pairs: the pair's place in class order, and the sex. */
export interface TrainerPick {
  readonly pair: 1 | 2 | 3
  readonly sex: 'man' | 'woman'
}

export type TrainerPicks = Readonly<Record<string, TrainerPick>>

export const TRAINER_PICKS: TrainerPicks = {}
