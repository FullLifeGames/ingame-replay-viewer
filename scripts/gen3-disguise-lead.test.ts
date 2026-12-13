// The lead of Disguise's pause holds against the pinned tree (#198): `BattleScript_BattlerFormChangeDisguise`
// pauses B_WAIT_TIME_LONG, runs one command (`handleformchange`) and plays the animation, so the
// stream's PAUSE long carries lead 0, the commands between its pause and the animation less one
// (`commandsToAnimation`, as #172 counts them for a pop-up). The file is read in place and
// nothing of it is written anywhere; the tree's block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { DISGUISE_LEAD, DISGUISE_WAIT } from '../src/gen3/translate/lasting-forms.ts'
import { commandsToAnimation } from './gen3-pop-up-lead.ts'
import { readerTree } from './rom-paths.ts'

const SCRIPTS_FILE = join(readerTree(), 'data', 'battle_scripts_1.s')
const SCRIPT = 'BattleScript_BattlerFormChangeDisguise'

describe.skipIf(!existsSync(SCRIPTS_FILE))("Disguise's pause (pinned tree)", () => {
  const source = existsSync(SCRIPTS_FILE) ? readFileSync(SCRIPTS_FILE, 'utf8') : ''

  it('runs one command between its pause and its animation: lead 0', () => {
    const commands = commandsToAnimation(source, SCRIPT)
    expect(typeof commands === 'number' ? commands - 1 : commands).toBe(DISGUISE_LEAD)
  })

  it('pauses B_WAIT_TIME_LONG, the wait the stream writes', () => {
    const body = source.slice(source.indexOf(`${SCRIPT}::`)).split('\n\n')[0] ?? ''
    expect(body).toContain(`pause B_WAIT_TIME_${DISGUISE_WAIT.toUpperCase()}`)
  })
})
