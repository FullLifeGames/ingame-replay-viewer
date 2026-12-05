// The intro (plan §6): the players, their avatars and team sizes go into the header, the battle
// start becomes INTRO and the far player's line, and the leads are sent out far first, as
// `DoBattleIntro` does.
import { fitCharset } from '../text/charset'
import { nameTrainer } from '../text/names'
import { challenged, sentOut } from '../text/phrases-field'
import { scaleHp } from '../../script/hp-scale'
import type { Side } from '../../script/types'
import { Gen3Error } from '../errors'
import { avatarGap } from '../fallbacks'
import { DRAWN_VIEW, trainerPicOf } from '../tables/avatars'
import type { Context, EventOf, Leads } from './context'

type SwitchInEvent = EventOf<'switchIn'>

export function player(event: EventOf<'player'>, ctx: Context): void {
  const text = nameTrainer(event.name)
  ctx.note(event.line, text.fallback)
  const named = namedAvatar(event.side, ctx)
  ctx.players[event.side] = {
    header: fitCharset(event.name).text,
    text: text.text,
    avatar: named?.avatar,
  }
  if (event === named) noteAvatar(event, ctx)
}

/**
 * The `player` event with the last avatar `side` names: a reconnect's line may name none, which
 * keeps the one before (#161). The Gen 5 backend takes the same one (src/gen5/backend/avatar.ts).
 */
function namedAvatar(side: Side, ctx: Context): EventOf<'player'> | undefined {
  return ctx.script.events
    .filter((event) => event.kind === 'player')
    .findLast((event) => event.side === side && event.avatar !== undefined)
}

function noteAvatar({ side, avatar, line }: EventOf<'player'>, ctx: Context): void {
  if (avatar === undefined || showsAvatar(side, avatar)) return
  ctx.note(line, avatarGap(DRAWN_VIEW[side], avatar))
}

/**
 * Whether `side` draws the avatar's own trainer. The two stand-ins differ and have both views, so
 * an avatar that gives a side its stand-in names that trainer only if the other side draws it too.
 */
function showsAvatar(side: Side, avatar: string): boolean {
  const standIn = trainerPicOf(side, undefined)
  const other = side === 'near' ? 'far' : 'near'
  return trainerPicOf(side, avatar) !== standIn || trainerPicOf(other, avatar) === standIn
}

export function teamSize(event: EventOf<'teamSize'>, ctx: Context): void {
  ctx.teamSizes[event.side] = event.size
}

export function battleStart(event: EventOf<'battleStart'>, ctx: Context): void {
  ctx.emit(event.line, { op: 'intro' })
  ctx.print(event.line, challenged(ctx.player('far').text))
  ctx.leads = { near: [], far: [] }
}

/** A new turn; the last move's user is no longer the one paying HP. */
export function turn(event: EventOf<'turn'>, ctx: Context): void {
  ctx.mover = undefined
  ctx.emit(event.line, { op: 'turn', number: event.number })
}

/** Whether `event` is a lead: the first switch-in at its position while the intro runs. */
export const isLead = ({ who }: SwitchInEvent, leads: Leads): boolean =>
  leads[who.side].every((lead) => lead.who.position !== who.position)

/** The intro ends with the first event that is no lead: the far side first, then the near one. */
export function endIntro(ctx: Context): void {
  const { leads } = ctx
  if (leads === undefined) return
  ctx.leads = undefined
  for (const side of ['far', 'near'] as const) sendOutLeads(side, leads[side], ctx)
}

/**
 * One side's line and SEND_OUTs. A double's right SEND_OUT comes before the left one, whose throw
 * brings both out (#160, D3).
 */
function sendOutLeads(side: Side, leads: readonly SwitchInEvent[], ctx: Context): void {
  if (ctx.script.doubles !== undefined && leads.length === 1) {
    throw new Gen3Error(`a double starts with two Pokémon a side, the ${side} side with one`)
  }
  const [left, right] = leads.toSorted((a, b) => leftFirst(a) - leftFirst(b))
  if (left === undefined) return
  const trainer = ctx.player(side).text
  ctx.print(left.line, sentOut(ctx.mon(left.who), trainer, right && ctx.mon(right.who)))
  if (right !== undefined) sendOut(right, ctx)
  sendOut(left, ctx)
}

const leftFirst = ({ who }: SwitchInEvent) => (who.position === 'right' ? 1 : 0)

function sendOut({ who, hp, status, line }: SwitchInEvent, ctx: Context): void {
  ctx.enter(who, line)
  const side = ctx.positionOf(who)
  ctx.emit(line, {
    op: 'sendOut',
    side,
    slot: who.index,
    hp: scaleHp(hp),
    status: status ?? 'none',
  })
}
