import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES as EFFECT_LINE } from '../src/gen5/backend/effect-lines'
import { lineId } from '../src/gen5/backend/lines'
import { gen5 } from '../src/gen5/backend/names'
import { buildGen5Replay } from '../src/gen5/backend/replay'
import { buildBattleScript } from '../src/script/build'
import { readReplay } from '../src/script/replay'
import { DISGUISE_TURNS } from './gen5-moment-disguise'
import { handLog } from './gen5-moment-hits'
import { ROOMY_NUMBERS as ROOMY } from './gen5-moment-room.fixtures'

const ID = 'smogtours-gen5ou-996395'
const FILE = new URL(`../test/fixtures/gen5-census/${ID}.json`, import.meta.url)
const LOG = handLog(readReplay(JSON.parse(readFileSync(FILE, 'utf8'))).log, DISGUISE_TURNS)
const LINES = LOG.split('\n')
/** The last line of the scene's log that is `text`: the real Terrakion's send-in follows its
 * double's with the same words. */
const lineOf = (text: string) => {
  const at = LINES.lastIndexOf(text)
  expect(at, text).toBeGreaterThan(0)
  return at
}

// Scene: hand turns after the start of the census replay, whose far side has a Zoroark, a
// Terrakion and a Toxicroak with Dry Skin (#159).
describe('the disguise turns', () => {
  const replay = buildGen5Replay(buildBattleScript(LOG), ROOMY, ID)
  const commandsOf = (text: string) =>
    replay.blocks.find((block) => block.lines.includes(lineOf(text)))?.commands ?? []
  const namesOf = (text: string) => commandsOf(text).map((one) => one.command)

  it('use moves each Pokémon learns in Gen 5', async () => {
    const moves = DISGUISE_TURNS.flatMap((line) => {
      const [, kind, user, move] = line.split('|')
      return kind === 'move' ? [[user?.slice(5) ?? '', move ?? ''] as const] : []
    })
    const unknown = await Promise.all(
      moves.map(async ([species, move]) =>
        (await gen5.learnsets.canLearn(species, move)) ? [] : [`${species} ${move}`],
      ),
    )
    expect(unknown.flat()).toEqual([])
  })

  it.each([
    '|-heal|p2a: Toxicroak|80/100|[from] ability: Dry Skin',
    '|-damage|p2a: Toxicroak|35/100|[from] ability: Dry Skin|[of] p2a: Toxicroak',
  ])('play %s in its pop-up', (text) => {
    expect(namesOf(text)).toContain('SC_ABILITY_POPUP_IN')
  })

  it('send Terrakion in again for the revealed Zoroark that posed as it', () => {
    const names = namesOf('|switch|p2a: Terrakion|Terrakion|100/100')
    expect(names.filter((name) => name === 'SC_RECALL' || name === 'SC_SEND_OUT')).toEqual([
      'SC_RECALL',
      'SC_SEND_OUT',
    ])
  })

  it('send Terrakion in right after its double fainted, with the log’s HP', () => {
    expect(namesOf('|faint|p2a: Terrakion')).toContain('SC_FAINT')
    const names = namesOf('|switch|p2a: Terrakion|Terrakion|69/100')
    expect(names).toContain('SC_OP_ADD_HP')
    expect(names).toContain('SC_SEND_OUT')
  })

  it('hit the doll of a roosting Gliscor by the types it has left', () => {
    const hit = commandsOf('|-end|p1a: Gliscor|Substitute')
    const effect = hit.find((one) => one.command === 'SC_DAMAGE_EFFECT')
    expect(effect?.args[1]).toBe(ROOMY.battle.constants.TYPE_EFFECTIVENESS_DOUBLE)
    const broken = lineId(ROOMY.text, EFFECT_LINE.substituteFaded)
    expect(hit.map((one) => one.message)).toContain(broken)
  })

  it('list the disguise’s end alone as unplayed', () => {
    const listed = replay.fallbacks.filter((one) => one.kind === 'unplayed')
    expect(listed.map((one) => one.line)).toEqual([lineOf('|-end|p2a: Zoroark|Illusion')])
  })
})
