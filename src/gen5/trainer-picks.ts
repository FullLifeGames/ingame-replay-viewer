// The avatars that Black 2 ties to a trainer class by hand (#232). pokebw2 leaves some classes
// without a name; those with a picture of their own stand in pairs, a man and a woman, in class
// order (`ownPicturePairs` in trainer-class.ts). A tie names its pair and sex and never the class,
// whose name holds a number of the game. A key is an avatar's name in lowercase letters and digits
// (`keyOf` in src/script/avatar-names.ts). The user named the six pictures on 24.12.2026 (#243).
// An avatar without a tie keeps what its name spells, or the stand-in.

/** A class of the pictures' pairs: the pair's place in class order, and the sex. */
export interface TrainerPick {
  readonly pair: 1 | 2 | 3
  readonly sex: 'man' | 'woman'
}

export type TrainerPicks = Readonly<Record<string, TrainerPick>>

// Pairs 1 and 3 show the Wonder Launcher. The plain Nate and Rosa are other pictures. Showdown's
// client draws an old `-dueldisk` avatar as the `-wonderlauncher` one, so both names are tied.
export const TRAINER_PICKS: TrainerPicks = {
  natewonderlauncher: { pair: 1, sex: 'man' },
  natedueldisk: { pair: 1, sex: 'man' },
  rosawonderlauncher: { pair: 1, sex: 'woman' },
  rosadueldisk: { pair: 1, sex: 'woman' },
  hilbert: { pair: 2, sex: 'man' },
  hilda: { pair: 2, sex: 'woman' },
  hilbertwonderlauncher: { pair: 3, sex: 'man' },
  hilbertdueldisk: { pair: 3, sex: 'man' },
  hildawonderlauncher: { pair: 3, sex: 'woman' },
  hildadueldisk: { pair: 3, sex: 'woman' },
}
