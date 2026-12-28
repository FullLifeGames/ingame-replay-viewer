// What each op of the stream leaves in the battle (#217). An effect mirrors its op's C function in
// rom/gen3/src/replay_ops_*.c, or Op_Turn and the PRINT ops of replay_interpreter.c. EFFECTS names
// every op, so an op the format gains fails the type check until it has a line here.
import { type BattlerPosition, type Op, sideOf } from '../stream/format'
import { RIGHT_OF } from '../stream/order'
import { chargeTurnNumbered } from '../tables/charge'
import { moveOf } from '../tables/lookup'
import { HIT_TURN } from '../translate/anim-turn'
import {
  type BattleState,
  type OpOf,
  placeAt,
  type PlaceState,
  slotAt,
  slotOfMon,
  type Taken,
} from './battle-state'

/** The moves whose own effect the ROM reads by number: a stream holds no names. */
export const MOVES = {
  transform: moveOf('Transform').number,
  substitute: moveOf('Substitute').number,
  shedTail: moveOf('Shed Tail').number,
  batonPass: moveOf('Baton Pass').number,
  allySwitch: moveOf('Ally Switch').number,
} as const

/** The bounds of a stage, as MIN_STAT_STAGE and MAX_STAT_STAGE keep it around the middle one. */
const MOST_STAGES = 6

/** An op that plays, waits or speaks and leaves nothing for a later turn. */
const leavesNothing = () => undefined

/** What an entry brings: Replay_PutMonOnField, then SwitchInClearSetData. */
function enter(
  state: BattleState,
  entry: Pick<OpOf<'sendOut'>, 'side' | 'slot' | 'hp' | 'status'>,
): PlaceState {
  const slot = slotAt(state, entry.side, entry.slot)
  if (slot.gimmick !== 'mega') slot.species = slot.lasting?.species ?? slot.base
  slot.hp = Math.min(entry.hp, slot.maxHp)
  slot.status = entry.status
  const place: PlaceState = {
    slot: entry.slot,
    hp: slot.hp,
    maxHp: slot.maxHp,
    status: slot.status,
    species: slot.species,
    stages: {},
    popUp: false,
    substitute: false,
    doll: false,
  }
  if (state.worn?.side === entry.side) place.disguise = state.worn.slot
  delete state.worn
  state.places[entry.side] = place
  return place
}

const partnerOf = (at: BattlerPosition): BattlerPosition => {
  const side = sideOf(at)
  return at === side ? RIGHT_OF[side] : side
}

/**
 * Replay_GiveSlotStateOfBattler: the party slot gets the position's maximum, HP and status. An HP
 * does it, and so does an op that redraws the healthbox, which the game draws from the slot.
 */
function giveSlotState(state: BattleState, side: BattlerPosition): void {
  const { slot, maxHp, hp, status } = placeAt(state, side)
  Object.assign(slotAt(state, side, slot), { maxHp, hp, status })
}

/**
 * Replay_GiveSlotToPartner: a slot that `side` shared is from then on the Pokémon's that stays,
 * which counts while it is out with HP left (IsBattlerAlive).
 */
function giveSlotToPartner(state: BattleState, side: BattlerPosition, slot: number): void {
  const other = partnerOf(side)
  const partner = state.places[other]
  if (partner?.slot === slot && partner.left === undefined && partner.hp > 0) {
    giveSlotState(state, other)
  }
}

/** Replay_GiveGimmick: the party slot gets it, and the position is noted as the one that took it. */
function giveGimmick(state: BattleState, side: BattlerPosition, gimmick: Taken | undefined): void {
  const place = placeAt(state, side)
  const slot = slotAt(state, side, place.slot)
  if (gimmick === undefined) {
    delete slot.gimmick
    delete place.took
  } else {
    slot.gimmick = place.took = gimmick
  }
}

/** The stages, the substitute and the doll that stay with the position. */
const kept = ({ stages, substitute, doll }: PlaceState) => ({ stages, substitute, doll })

/** After Baton Pass the stages and the doll stay; after Shed Tail the doll alone. */
function switchIn(state: BattleState, entry: OpOf<'switchIn'>): void {
  const old = placeAt(state, entry.side)
  const { lastMove } = state
  const by = lastMove?.user === entry.side ? lastMove.move : undefined
  const place = enter(state, entry)
  if (by === MOVES.batonPass) Object.assign(place, kept(old))
  if (by === MOVES.shedTail) Object.assign(place, { doll: old.doll, substitute: true })
  delete state.lastMove
}

/**
 * TakeOffDisguise: one battle mon in the game, so all but its slot stays, and the picture is new. A
 * gimmick the disguise took goes with it from the copied Pokémon's slot.
 */
function illusionOff(state: BattleState, { side, slot }: OpOf<'illusionOff'>): void {
  const old = placeAt(state, side)
  const { took } = old
  const { teraType } = slotAt(state, side, old.slot)
  if (took === 'tera') delete slotAt(state, side, old.slot).teraType
  if (took !== undefined) giveGimmick(state, side, undefined)
  const place = enter(state, { side, slot, hp: old.hp, status: old.status })
  Object.assign(place, kept(old), { popUp: old.popUp })
  if (old.hidden !== undefined) place.hidden = old.hidden
  if (took !== undefined) giveGimmick(state, side, took)
  if (took === 'tera' && teraType !== undefined) slotAt(state, side, slot).teraType = teraType
  giveSlotToPartner(state, side, old.slot)
  giveSlotState(state, side)
}

/** Replay_OpHp: at most the maximum of the position, whose numbers and status the slot gets. */
function setHp(state: BattleState, { side, hp }: OpOf<'hp'>): void {
  const place = placeAt(state, side)
  place.hp = Math.min(hp, place.maxHp)
  giveSlotState(state, side)
}

/** The partner that stands at its position with `side`'s party slot: a disguise beside its model. */
export function partnerInSlot(
  { places }: BattleState,
  side: BattlerPosition,
): PlaceState | undefined {
  const partner = places[partnerOf(side)]
  return partner?.slot === places[side]?.slot ? partner : undefined
}

function faint(state: BattleState, { side }: OpOf<'faint'>): void {
  const place = placeAt(state, side)
  place.left = 'faint'
  place.hp = 0
  slotAt(state, side, place.slot).hp = 0
  giveSlotToPartner(state, side, place.slot)
}

function withdraw(state: BattleState, { side }: OpOf<'withdraw'>): void {
  const place = placeAt(state, side)
  place.left = 'withdraw'
  giveSlotToPartner(state, side, place.slot)
}

function setStatus(state: BattleState, { side, slot, status }: OpOf<'status'>): void {
  slotAt(state, side, slot).status = status
  const place = state.places[side]
  if (place?.slot === slot && place.left === undefined) place.status = status
}

/**
 * MAX_HP: the party slot's maximum and HP, and the position's while that slot stands on it. After a
 * faint the position keeps its 0 HP.
 */
function setMaxHp(state: BattleState, { side, slot, maxHp, hp }: OpOf<'maxHp'>): void {
  const numbers = { maxHp, hp: Math.min(hp, maxHp) }
  Object.assign(slotAt(state, side, slot), numbers)
  const place = state.places[side]
  if (place?.slot === slot && place.left !== 'faint') Object.assign(place, numbers)
}

function changeStages(state: BattleState, { side, stat, stages }: OpOf<'stat'>): void {
  const place = placeAt(state, side)
  const sum = (place.stages[stat] ?? 0) + stages
  place.stages[stat] = Math.min(Math.max(sum, -MOST_STAGES), MOST_STAGES)
}

/** SetFormSpecies. A look draws the party's species, so it ends a copy's picture; `none` draws nothing. */
function changeForm(state: BattleState, op: OpOf<'formChange'>): void {
  const { side, species, look, lasting } = op
  const place = placeAt(state, side)
  const slot = slotAt(state, side, place.slot)
  slot.species = place.species = species
  place.look = look
  if (lasting) slot.lasting = { species, look }
  if (look === 'none') return
  delete place.copy
  giveSlotState(state, side)
}

function megaEvolve(state: BattleState, { side, species }: OpOf<'megaEvolve'>): void {
  const place = placeAt(state, side)
  const slot = slotAt(state, side, place.slot)
  slot.species = place.species = species
  slot.gimmick = 'mega'
  giveSlotState(state, side)
}

/** DYNAMAX, DYNAMAX_END and TERA: the gimmick, and then the box is redrawn. */
function redrawnWith(state: BattleState, side: BattlerPosition, gimmick?: Taken): void {
  giveGimmick(state, side, gimmick)
  giveSlotState(state, side)
}

/** The charge turn that hides, and the hit's turn whose animation shows again. */
function chargeOrHit(state: BattleState, op: OpOf<'move'>): void {
  const charge = chargeTurnNumbered(op.move)
  if (charge?.semiInvulnerable !== true) return
  const { user, target, move, animTurn } = op
  for (const side of charge.liftsTarget ? [user, target] : [user]) {
    const place = placeAt(state, side)
    if (animTurn === HIT_TURN) delete place.hidden
    else place.hidden = { user, target, move }
  }
}

/**
 * Ally Switch: the two allies change places inside the move's animation
 * (AnimTask_AllySwitchDataSwap). All that a position holds goes with its Pokémon, a hidden picture
 * among it, so a charge that names either position names the other. `lastMove` stays. Two on one
 * party slot: it holds the left one's numbers afterwards (Replay_BeforeBattlerReload).
 */
function allySwitch(state: BattleState, user: BattlerPosition): void {
  const { places } = state
  const other = partnerOf(user)
  const [one, two] = [places[user], places[other]]
  if (one === undefined || two === undefined) return
  places[user] = two
  places[other] = one
  if (one.slot === two.slot) giveSlotState(state, sideOf(user))
  const moved = (at: BattlerPosition) => (at === user ? other : at === other ? user : at)
  for (const { hidden } of Object.values(places)) {
    if (hidden === undefined) continue
    Object.assign(hidden, { user: moved(hidden.user), target: moved(hidden.target) })
  }
}

function playMove(state: BattleState, op: OpOf<'move'>): void {
  const { user, target, move } = op
  const place = placeAt(state, user)
  state.lastMove = { user, move }
  if (move === MOVES.transform) {
    const { slot } = placeAt(state, target)
    place.copy = { species: slotAt(state, target, slot).species, side: sideOf(target), slot }
  }
  if (move === MOVES.substitute || move === MOVES.shedTail) place.doll = true
  chargeOrHit(state, op)
  if (move === MOVES.allySwitch) allySwitch(state, user)
}

/** MON: the slot holds the record from then on, built anew and so with no item
 * (Replay_CreateMonOfSlot). */
function arrive(state: BattleState, { side, slot, mon }: OpOf<'mon'>): void {
  state.parties[side][slot] = slotOfMon(mon)
}

type Effect<K extends Op> = (state: BattleState, op: OpOf<K>) => void

export const EFFECTS: { readonly [K in Op]: Effect<K> } = {
  end: leavesNothing,
  /** It ends a Z-Move's gimmick and a MOVE_TYPE as well, which no turn starts with. */
  turn: (state) => delete state.lastMove,
  print: (state, { text }) => (state.text = text),
  intro: leavesNothing,
  sendOut: enter,
  withdraw,
  switchIn,
  move: playMove,
  hit: leavesNothing,
  hp: setHp,
  faint,
  status: setStatus,
  stat: changeStages,
  anim: leavesNothing,
  weather: (state, { weather }) => (state.weather = weather),
  volatile: (state, { side, on }) => {
    const place = placeAt(state, side)
    place.substitute = on
    if (!on) place.doll = false
  },
  ability: (state, { side, ability, show }) => {
    Object.assign(placeAt(state, side), { ability, popUp: show })
  },
  item: (state, { side, slot, item }) => (slotAt(state, side, slot).item = item),
  /** With `flush` its first step empties the text box (Replay_OpItemPopUp). */
  itemPopUp: (state, { flush }) => {
    if (flush) state.text = ''
  },
  trapTurn: leavesNothing,
  flushTextBox: (state) => (state.text = ''),
  formChange: changeForm,
  showMon: (state, { side }) => delete placeAt(state, side).hidden,
  tera: (state, { side, teraType }) => {
    slotAt(state, side, placeAt(state, side).slot).teraType = teraType
    redrawnWith(state, side, 'tera')
  },
  moveType: leavesNothing,
  megaEvolve,
  /** The Z-Move's MOVE ends the gimmick, or TURN does (Replay_EndZMoves). */
  zPower: leavesNothing,
  pause: leavesNothing,
  dynamax: (state, { side }) => {
    redrawnWith(state, side, 'dynamax')
  },
  dynamaxEnd: (state, { side }) => {
    redrawnWith(state, side)
  },
  /** The ops it plays at the same time follow it and count for themselves. */
  together: leavesNothing,
  illusionOff,
  printWait: leavesNothing,
  terrain: (state, { terrain }) => (state.terrain = terrain),
  /** A live stream's menu; the answer comes back as ops of its own. */
  choose: leavesNothing,
  maxHp: setMaxHp,
  mon: arrive,
  disguise: (state, op) => (state.worn = op),
  /** Stats and moves, which the model does not keep: the ops of a battle move none of them. */
  set: leavesNothing,
  /** A live part's end, where the game waits and nothing changes. */
  partEnd: leavesNothing,
}
