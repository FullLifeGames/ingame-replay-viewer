// The seeds of the module's Gen 9 OU battles (scripts/wasm-live.ts, #194), each with every scene
// of its run: `near` is won by the side that plays by keys, `far` by the other one, and `revive`
// plays the team with Revival Blessing (#231). A seed gives the simulator's rolls and both sides'
// picks; wasm-live.test.ts pins what they hold. `doubles-near` and `doubles-far` are Doubles OU
// battles that the near and the far side win, and `vgc` is a VGC battle (#251), each with every
// scene of a double; in `vgc` the foe's Urshifu, whose forme Team Preview hides, comes in after
// the leads. wasm-live-doubles.test.ts pins them. `natdex-*` are National Dex battles that the near
// and the far side win, and `dynamax` is a Gen 8 battle (#252), each with every gimmick scene of its
// run (wasm-live-gimmick-setups.ts). wasm-live-gimmicks.test.ts pins them.
export const LIVE_SEEDS = {
  near: 86,
  far: 35,
  revive: 133,
  'doubles-near': 10,
  'doubles-far': 34,
  vgc: 118,
  'natdex-near': 62,
  'natdex-far': 84,
  'natdex-doubles-near': 37,
  'natdex-doubles-far': 42,
  dynamax: 4,
} as const
