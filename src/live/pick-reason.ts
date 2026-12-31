// What leaves the Showdown tab of the server's words on a pick (#270). The user allowed our page to
// hear that the player picked, never which move. Showdown says the choice it holds at a join, and
// its reason for a refused pick can name the move or the Pokémon. The server sends both to every
// connection of the player, so the pick may come from another tab or another device, or was typed.
// The add-on knows one pick for certain, the game's that it sent itself: a reason goes out only
// where it fits that command. Pure: the add-on bundles this module, so the names come from the
// request that the tab holds, with no dex and no protocol library here.

import { messageOf } from './message'
import { gameCommand, judged } from './own-pick'
import { isRecord } from './relay'
import type { Relay } from './relay'

/** Behind the kind of the server's line that tells a joining player the choice it holds. */
const HELD_CHOICE = /(?<=(?:^|\n)\|sentchoice\|)[^\n]+/g

/** The text of an `|error|` line on a choice, its kind first. */
const CHOICE_ERROR = /(?<=(?:^|\n)\|error\|)(\[\w+ choice\])[^\n]*/g

/** A name as the simulator's IDs spell it. The request names Hidden Power with its type, and
 * Showdown's reason does not, so moves are compared by ID. */
const idOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '')

const listAt = (value: unknown, key: string): readonly unknown[] => {
  const list = isRecord(value) ? value[key] : undefined
  return Array.isArray(list) ? list : []
}

const textAt = (value: unknown, key: string): string | undefined => {
  const text = isRecord(value) ? value[key] : undefined
  return typeof text === 'string' ? text : undefined
}

/** The open request as the server sent it, or none that the tab holds. */
function openRequestOf({ messages, requestId }: Relay): unknown {
  const KEY = '|request|'
  for (const message of messages.toReversed()) {
    const { toPlayer, lines } = messageOf(message)
    const line = toPlayer ? lines.findLast(({ key }) => key === KEY) : undefined
    if (line === undefined) continue
    const request: unknown = JSON.parse(line.text.slice(KEY.length))
    return isRecord(request) && request.rqid === requestId ? request : undefined
  }
  return undefined
}

/** Showdown's reasons against a switch that name no Pokémon and no move. */
const SWITCH_REASONS: ReadonlySet<string> = new Set([
  "Can't switch: The active Pokémon is trapped",
  "Can't switch: You can't switch to a fainted Pokémon",
  "Can't switch: You can't switch to an active Pokémon",
  "Can't switch: You have to pass to a fainted Pokémon",
])

/** What stands before and after the move's name in Showdown's reasons against a move of `who`. */
const moveReasons = (who: string): readonly (readonly [before: string, after: string])[] => [
  [`Can't move: ${who}'s `, ' is disabled'],
  ["Can't move: ", ' needs a target'],
  ["Can't move: Invalid target for ", ''],
  ["Can't move: You can't choose a target for ", ''],
]

/** Whether `reason` refuses the move at `slot`, from 1, of the Pokémon at `place`, from 0. */
function fitsMove(reason: string, request: unknown, place: number, slot: number): boolean {
  const move = textAt(listAt(listAt(request, 'active')[place], 'moves')[slot - 1], 'id')
  const side = isRecord(request) ? request.side : undefined
  const ident = textAt(listAt(side, 'pokemon')[place], 'ident')
  if (move === undefined || ident === undefined) return false
  return moveReasons(ident.slice(ident.indexOf(': ') + 2)).some(
    ([before, after]) =>
      reason.startsWith(before) &&
      reason.endsWith(after) &&
      idOf(reason.slice(before.length, reason.length - after.length)) === move,
  )
}

/** Whether Showdown's `reason` fits `command`, which answers the relay's open request: one part of
 * it is a move that the reason names, or a switch where the reason is one against a switch. */
function fits(relay: Relay, command: string, reason: string): boolean {
  const request = openRequestOf(relay)
  const parts = command.replace(/^\/choose /, '').split(', ')
  return parts.some((part, place) => {
    const [kind, slot] = part.split(/[ |]/)
    if (kind === 'switch') return SWITCH_REASONS.has(reason)
    return kind === 'move' && fitsMove(reason, request, place, Number(slot))
  })
}

/**
 * The server's message as it leaves the Showdown tab, with no word on which pick the player made
 * there. Of the choice that the server holds the bare line stays, which says that there is one. A
 * refusal keeps its reason where that fits the game's own pick, for the game to say; any other
 * keeps its kind alone. `relay` is the one before the message, since a refusal ends the pick.
 */
export function withoutPick(relay: Relay, body: string): string {
  const told = body.replace(HELD_CHOICE, '')
  return told.replace(CHOICE_ERROR, (text, kind: string) => {
    if (judged(text) !== 'refused') return text
    const command = gameCommand(relay)
    const fitting = command !== undefined && fits(relay, command, text.slice(kind.length).trim())
    return fitting ? text : kind
  })
}
