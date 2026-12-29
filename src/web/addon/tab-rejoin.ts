// What the two halves of a tab know once between them. First, that a command on its way through the
// client's `send` is the add-on's own, from either half: each half's wrapper hears it, and it is no
// pick of the player's. Second, the one thing they do once between them: have the client leave a
// battle and join it again (`src/live/follow.ts`). Both halves hear the same texts on the same
// client, so each finds the same join due. The half with a press sends the two commands and notes
// the room here; the other one then waits for the same join, where it would else send them again,
// or take the leave's `|deinit|` for the battle going. The note is kept by client, the one thing
// the halves share. It lasts through the server's answer, a join or a `|noinit|`, until both halves
// have read it.

import { messageOf } from '../../live/message'
import type { Command, Relay } from '../../live/relay'
import type { Client } from './client'

interface Asked {
  readonly room: string
  /** The server's answer, once a half has read it. */
  answer?: string
}

const asked = new WeakMap<Client, Asked>()

const sending = new WeakMap<Client, string>()

/** Hands a command of the add-on's to the client's `send`, marked as such while it runs. */
export function sendByAddon(client: Client, { text, room }: Command): void {
  const before = sending.get(client)
  sending.set(client, text)
  try {
    client.send(text, room)
  } finally {
    if (before === undefined) sending.delete(client)
    else sending.set(client, before)
  }
}

/** The add-on's own command that goes through `client`'s `send` now, or none: one of the player's
 * is never told. */
export const sentByAddon = (client: Client): string | undefined => sending.get(client)

/** Whether `text` is the server's answer to a join of `room`. */
function answers(text: string, room: string): boolean {
  const line = `>${room}\n`
  if (!text.startsWith(line)) return false
  const body = text.slice(line.length)
  return body.startsWith('|noinit|') || messageOf(body).joins
}

/** The note that holds while a half reads `text`, or between two texts. */
function noteFor(client: Client, text?: string): Asked | undefined {
  const note = asked.get(client)
  if (note === undefined) return undefined
  if (note.answer === undefined) {
    if (text !== undefined && answers(text, note.room)) note.answer = text
    return note
  }
  if (text === undefined) return undefined
  if (text === note.answer) return note
  asked.delete(client)
  return undefined
}

/** Notes that a half of the tab has the client join `room` again. */
export function noteRejoin(client: Client, room: string): void {
  asked.set(client, { room })
}

/**
 * The relay as it stands once the tab's other half asked: a join of that room that was due counts
 * as sent. A half calls it before it reads `text`, and before it would send the commands itself.
 */
export function withTabRejoin(client: Client, relay: Relay, text?: string): Relay {
  const note = noteFor(client, text)
  const theirs = relay.rejoin === 'due' && relay.room === note?.room
  return theirs ? { ...relay, rejoin: 'sent' } : relay
}
