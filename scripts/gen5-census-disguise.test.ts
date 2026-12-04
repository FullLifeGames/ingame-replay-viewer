// A public Gen 5 OU replay of #141's census, whole (#159): its Zoroark faints as Terrakion, the log
// never ends the disguise, and the real Terrakion comes in later. It lives apart from the test
// replays, which other specs and the pages read as a set.
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { buildGen5Replay } from '../src/gen5/backend/replay'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { buildBattleScript } from '../src/script/build'
import { readReplay } from '../src/script/replay'

const ID = 'smogtours-gen5ou-996395'
const FILE = new URL(`../test/fixtures/gen5-census/${ID}.json`, import.meta.url)
const { log } = readReplay(JSON.parse(readFileSync(FILE, 'utf8')))

describe(ID, () => {
  const replay = buildGen5Replay(buildBattleScript(log), REPLAY_NUMBERS, ID)
  const commandsAt = (text: string) => {
    const line = log.split('\n').indexOf(text)
    const blocks = replay.blocks.filter(({ lines }) => lines.includes(line))
    return blocks.flatMap(({ commands }) => commands.map(({ command }) => command))
  }

  it('faints the disguised Zoroark as Terrakion, and sends in the real Terrakion later', () => {
    expect(commandsAt('|faint|p2a: Terrakion')).toContain('SC_FAINT')
    expect(commandsAt('|switch|p2a: Terrakion|Terrakion|100/100')).toContain('SC_SEND_OUT')
  })

  // The Zoroark was paralyzed as Toxicroak, and comes in as Terrakion next.
  it('moves the Zoroark’s paralysis along with its disguise', () => {
    expect(commandsAt('|drag|p2a: Terrakion|Terrakion|1/100 par')).toContain('SC_OP_SET_CONDITION')
  })

  it('plays the rain’s heal of Dry Skin in its pop-up', () => {
    const heal = '|-heal|p2a: Toxicroak|82/100|[from] ability: Dry Skin'
    expect(commandsAt(heal)).toContain('SC_ABILITY_POPUP_IN')
  })

  it('builds to the last line', () => {
    const last = log.split('\n').findIndex((line) => line.startsWith('|win|'))
    expect(replay.blocks.at(-1)?.lines).toContain(last)
  })
})
