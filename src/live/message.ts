// One message of Showdown's server to one player, read without the dex: whether it joins the
// battle, its lines for the battle, and its chat. The add-on reads messages too, so this module
// imports nothing but the line reader.

import { readLines } from '../script/lines'
import type { LogLine } from '../script/lines'

const CHAT: ReadonlySet<LogLine['key']> = new Set(['|chat|', '|c:|'])

/** The kinds the server sends to one player: a message that holds one begins with one. */
export const TO_PLAYER: ReadonlySet<LogLine['key']> = new Set([
  '|init|',
  '|request|',
  '|sentchoice|',
  '|error|',
])

export interface Message {
  /** A join sends the whole battle again. */
  readonly joins: boolean
  readonly toPlayer: boolean
  readonly lines: readonly LogLine[]
  /** What a message holds from its first chat line on. A join has the battle's lines there. */
  readonly chat: readonly LogLine[]
}

export function messageOf(text: string): Message {
  const lines = readLines(text)
  const toPlayer = TO_PLAYER.has(lines[0]?.key)
  const join = toPlayer ? lines.findLastIndex(({ key }) => key === '|init|') : -1
  if (join >= 0) return { joins: true, toPlayer, lines: lines.slice(join), chat: [] }
  const chat = lines.findIndex(({ key }) => CHAT.has(key))
  const end = chat < 0 ? lines.length : chat
  return { joins: false, toPlayer, lines: lines.slice(0, end), chat: lines.slice(end) }
}
