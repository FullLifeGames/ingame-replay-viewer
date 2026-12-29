// The seeds of the module's Gen 9 OU battles (scripts/wasm-live.ts, #194), each with every scene
// of its run: `near` is won by the side that plays by keys, `far` by the other one, and `revive`
// plays the team with Revival Blessing (#231). A seed gives the simulator's rolls and both sides'
// picks; wasm-live.test.ts pins what they hold. `doubles-near` and `doubles-far` are Doubles OU
// battles that the near and the far side win, and `vgc` is a VGC battle (#251), each with every
// scene of a double; in `vgc` the foe's Urshifu, whose forme Team Preview hides, comes in after
// the leads. `doubles-last` is a Doubles OU battle in which the near side leaves the left place empty
// for its last Pokémon (#261). wasm-live-doubles.test.ts pins them. `natdex-*` are National Dex battles that the near
// and the far side win, and `dynamax` is a Gen 8 battle (#252), each with every gimmick scene of its
// run (wasm-live-gimmick-setups.ts). wasm-live-gimmicks.test.ts pins them. `random-*` are Gen 9
// Random Battles and Random Doubles (#258), `near` and `far` by the winner: in `random-fox` the
// near side's own Zoroark hides, is hit out of its disguise and faints, and in `random-foe-fox` the
// foe's Zoroark does. wasm-live-random.test.ts pins them. `random8-*` are Gen 8 Random Battles
// (#259), which share out the scenes of Dynamax: wasm-live-random8.test.ts pins them. `random-forme`
// is a Gen 9 Random Battle of a Morpeko (#259), which leaves in its Hangry forme and faints in it:
// wasm-live-forme.test.ts pins it. `late` and `late8` start at a turn past the first (#260), and
// wasm-live-late.test.ts pins them. `held`, `held-doubles` and `late-held` keep the other side's
// pick back while it picks alone (#265), and wasm-live-held.test.ts pins them.
export const LIVE_SEEDS = {
  near: 86,
  far: 35,
  revive: 133,
  'doubles-near': 10,
  'doubles-far': 34,
  vgc: 118,
  'doubles-last': 99,
  'natdex-near': 62,
  'natdex-far': 84,
  'natdex-doubles-near': 37,
  'natdex-doubles-far': 42,
  dynamax: 4,
  'random-near': 6,
  'random-far': 13,
  'random-doubles-near': 1,
  'random-doubles-far': 2,
  'random-fox': 5,
  'random-foe-fox': 2,
  'random8-near': 201,
  'random8-far': 480,
  'random8-types': 6,
  'random8-fox': 43,
  'random-forme': 91,
  late: 5,
  late8: 3,
  held: 1,
  'held-doubles': 12,
  'late-held': 1,
} as const
