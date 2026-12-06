// The practice battle's frame checks (#178): what tab S sent and got over its socket, and the
// check that the battle's chat leaves its log as it was. e2e/live-practice.spec.ts uses them.
import { expect, type Page } from '@playwright/test'

import { type LiveBattle, NO_BATTLE, receive } from '../src/live/battle.ts'
import { messageOf } from '../src/live/message.ts'

/** Tab S's socket frames over every load of the tab, and when the challenge and the battle's
 * start passed, in ms. */
export interface Frames {
  sent: string[]
  received: string[]
  challengedAt?: number
  initAt?: number
}

/** Records every frame of `tab`'s sockets into `frames` and hands each received one to `onFrame`. */
export function watch(tab: Page, frames: Frames, onFrame: (frame: string) => void): void {
  tab.on('websocket', (socket) => {
    socket.on('framesent', ({ payload }) => {
      frames.sent.push(String(payload))
      if (String(payload).startsWith('|/challenge ')) frames.challengedAt ??= Date.now()
    })
    socket.on('framereceived', ({ payload }) => {
      frames.received.push(String(payload))
      if (/^\|init\|battle$/m.test(String(payload))) frames.initAt ??= Date.now()
      onFrame(String(payload))
    })
  })
}

/** The server sends a join's log after the join, in a message of its own. */
const FIRST_TURN = /^\|turn\|1$/m

/**
 * Each line from the first chat line on in a frame S got for the battle that is no join, read
 * alone against the battle as it stood at turn 1: it leaves the log as it was. Returns the count of
 * lines read.
 */
export function checkChat(frames: Frames): number {
  const bodies = frames.received
    .filter((frame) => frame.startsWith('>battle-'))
    .map((frame) => frame.slice(frame.indexOf('\n') + 1))
  let started: LiveBattle = NO_BATTLE
  for (const body of bodies) {
    started = receive(started, body)
    if (FIRST_TURN.test(started.log)) break
  }
  expect(started.log).toMatch(FIRST_TURN)
  const chatted = bodies
    .filter((body) => !messageOf(body).joins)
    .filter((body) => messageOf(body).chat.length > 0)
  const lines = chatted.flatMap((body) => messageOf(body).chat)
  for (const line of lines) {
    expect(receive(started, line.text).log, line.text).toBe(started.log)
  }
  return lines.length
}
