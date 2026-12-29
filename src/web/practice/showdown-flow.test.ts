import { describe, expect, it } from 'vitest'

import { PRACTICE_FOE, PRACTICE_FORMAT, PRACTICE_FORMATS } from './live-names'
import { findBattle, flowOn, keptName, nameAgain, pickLead, startFlow } from './showdown-flow'
import type { Flow, Step } from './showdown-flow'

const NAME = 'Practice 1234'
const ROOM = 'battle-gen5ou-1000000001'
const PACKED = 'Star|starmie|leftovers|naturalcure|hydropump|Timid|||||'
const CHALLSTR = '|challstr|4|abcdef'
const GUEST = '|updateuser| Guest 4711|0|170|{}'
const NAMED = `|updateuser| ${NAME}|1|170|{}`
const INIT = `>${ROOM}\n|init|battle\n|title|${NAME} vs. ${PRACTICE_FOE}\n|j|☆${NAME}`
const member = (name: string, species: string) => ({
  ident: `p1: ${name}`,
  details: `${species}, L100`,
  condition: '100/100',
  active: false,
  stats: { atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
  moves: ['protect'],
  baseAbility: 'pressure',
  item: '',
  pokeball: 'pokeball',
})
const TEAM_REQUEST = `>${ROOM}\n|request|${JSON.stringify({
  teamPreview: true,
  side: {
    name: NAME,
    id: 'p1',
    pokemon: [member('Star', 'Starmie'), member('Ferrothorn', 'Ferrothorn')],
  },
  rqid: 3,
})}`

/** The texts of a step's commands, each with its room before a bar, as the client sends them. */
const sent = (step: Step): string[] => step.commands.map(({ room, text }) => `${room}|${text}`)

/** Hands each text to the flow in turn and gives every step. */
function run(flow: Flow, ...texts: string[]): Step[] {
  const steps: Step[] = []
  let now = flow
  for (const text of texts) {
    const step = flowOn(now, text)
    steps.push(step)
    now = step.flow
  }
  return steps
}

const last = (steps: readonly Step[]): Step => {
  const step = steps.at(-1)
  if (step === undefined) throw new Error('no step')
  return step
}

describe('the stand-in’s practice battle', () => {
  // Scene: a Random Battle has no Team Preview, so its start is the last step at `/` (#258).
  it('says that you are in a Random Battle as it starts', () => {
    const [, ready] = run(startFlow('/', NAME), CHALLSTR, NAMED)
    if (ready === undefined) throw new Error('no step')
    const found = findBattle(ready.flow, 'null', 'gen9randombattle')
    expect(sent(found)).toEqual(['|/utm null', `|/challenge ${PRACTICE_FOE}, gen9randombattle`])
    const started = flowOn(found.flow, INIT)
    expect([started.address, started.note, sent(started)]).toEqual([`/${ROOM}`, 'joined', []])
  })

  it('challenges with the chosen team in Gen 5 OU', () => {
    const [named, ready] = run(startFlow('/', NAME), CHALLSTR, NAMED)
    expect(named && sent(named)).toEqual([`|/trn ${NAME},0,`])
    expect(ready?.note).toBe('ready')
    expect(ready && sent(ready)).toEqual([])
    if (ready === undefined) throw new Error('no step')
    const found = findBattle(ready.flow, PACKED)
    expect(PRACTICE_FORMAT).toBe('gen5ou')
    expect(sent(found)).toEqual([`|/utm ${PACKED}`, `|/challenge ${PRACTICE_FOE}, gen5ou`])
    expect(found.note).toBe('challenged')
    const started = flowOn(found.flow, INIT)
    expect(started.address).toBe(`/${ROOM}`)
    expect(started.note).toBeUndefined()
    expect(sent(started)).toEqual([])
  })

  it('challenges in the format of the team the player took', () => {
    const [, ready] = run(startFlow('/', NAME), CHALLSTR, NAMED)
    if (ready === undefined) throw new Error('no step')
    expect(PRACTICE_FORMATS).toEqual([
      'gen5ou',
      'gen9ou',
      'gen5doublesou',
      'gen9doublesou',
      'gen9vgc2025regi',
      'gen9championsou',
      'gen9championsvgc2026regmd',
      'gen9nationaldex',
      'gen9nationaldexdoubles',
      'gen9randombattle',
      'gen9randomdoublesbattle',
      'gen8randombattle',
      'gen5randombattle',
    ])
    const found = findBattle(ready.flow, PACKED, 'gen9ou')
    expect(sent(found)).toEqual([`|/utm ${PACKED}`, `|/challenge ${PRACTICE_FOE}, gen9ou`])
    expect(found.note).toBe('challenged')
  })

  it('offers the lead at Team Preview, sends it and says the tab is in its battle', () => {
    const [, ready] = run(startFlow('/', NAME), CHALLSTR, NAMED)
    if (ready === undefined) throw new Error('no step')
    const started = flowOn(findBattle(ready.flow, PACKED).flow, INIT)
    expect(pickLead(started.flow, 0)).toEqual({ flow: started.flow, commands: [] })
    const preview = flowOn(started.flow, TEAM_REQUEST)
    expect(preview.note).toBe('lead')
    expect(preview.leads).toEqual(['Star', 'Ferrothorn'])
    const picked = pickLead(preview.flow, 1)
    expect(sent(picked)).toEqual([`${ROOM}|/choose team 2|3`])
    expect(picked.note).toBe('joined')
    expect(sent(pickLead(picked.flow, 1))).toEqual([])
    const later = flowOn(picked.flow, `>${ROOM}\n|\n|turn|2`)
    expect([later.address, later.note, later.leads]).toEqual([undefined, undefined, undefined])
  })

  it('offers the lead again after a reload, unless the server holds it', () => {
    const steps = run(startFlow(`/${ROOM}`, NAME), CHALLSTR, NAMED, INIT, TEAM_REQUEST)
    expect(steps.map((step) => step.note)).toEqual([undefined, 'joining', 'joined', 'lead'])
    const picked = pickLead(last(steps).flow, 0)
    expect(sent(picked)).toEqual([`${ROOM}|/choose team 1|3`])
    expect(picked.note).toBe('joined')
    const held = `${TEAM_REQUEST}\n|sentchoice|team 1|3`
    const again = run(startFlow(`/${ROOM}`, NAME), CHALLSTR, NAMED, INIT, held)
    expect([last(again).note, last(again).leads]).toEqual([undefined, undefined])
  })

  it('finds no battle before the server knows the name', () => {
    const found = findBattle(startFlow('/', NAME), PACKED)
    expect(sent(found)).toEqual([])
    expect(found.note).toBeUndefined()
  })

  it('joins its battle again after a reload', () => {
    const flow = startFlow(`/${ROOM}`, NAME)
    expect(flow.room).toBe(ROOM)
    const steps = run(flow, GUEST, CHALLSTR, NAMED, INIT)
    expect(steps.map(sent)).toEqual([[], [`|/trn ${NAME},0,`], [`|/join ${ROOM}`], []])
    expect(steps.map((step) => step.note)).toEqual([undefined, undefined, 'joining', 'joined'])
    expect(steps.every((step) => step.address === undefined)).toBe(true)
    const again = flowOn(last(steps).flow, NAMED)
    expect(sent(again)).toEqual([])
  })

  it('keeps out of every other room', () => {
    const flow = startFlow(`/${ROOM}`, NAME)
    const steps = run(flow, '>lobby\n|init|chat', '>battle-gen5ou-1000000002\n|init|battle')
    expect(steps.map((step) => [sent(step), step.note, step.address])).toEqual([
      [[], undefined, undefined],
      [[], undefined, undefined],
    ])
    const atStart = flowOn(startFlow('/', NAME), '>lobby\n|init|chat')
    expect(atStart.address).toBeUndefined()
  })

  it('tries the name again while the old connection is there', () => {
    const taken = `|nametaken|${NAME}|Someone is already using the name "${NAME}".`
    const steps = run(startFlow(`/${ROOM}`, NAME), CHALLSTR, ...Array<string>(6).fill(taken))
    const tries = steps.slice(1)
    expect(tries.slice(0, 5).map((step) => [step.note, step.retryInMs])).toEqual(
      Array(5).fill(['retrying', 1000]),
    )
    expect(last(tries).note).toBe('name-kept')
    expect(last(tries).retryInMs).toBeUndefined()
    expect(sent(nameAgain(last(steps).flow))).toEqual([`|/trn ${NAME},0,`])
  })

  it('says when the battle is gone, and shows the server’s pop-up', () => {
    const flow = startFlow(`/${ROOM}`, NAME)
    const gone = flowOn(flow, `>${ROOM}\n|noinit|nonexistent|The room "${ROOM}" does not exist.`)
    expect(gone.note).toBe('gone')
    expect(flowOn(flow, `>${ROOM}\n|deinit`).note).toBe('gone')
    expect(flowOn(flow, `>${ROOM}\n|noinit|namerequired|Choose a name first.`).note).toBe(undefined)
    expect(flowOn(flow, '|popup|One line.||Another line.').popup).toBe('One line.\nAnother line.')
  })

  it('keeps the name of the session, or picks one', () => {
    expect(keptName(NAME, () => 0.5)).toBe(NAME)
    expect(keptName(null, () => 0)).toBe('Practice 1000')
    expect(keptName('Alice', () => 0.999_9)).toBe('Practice 9999')
    expect(keptName('Practice 12345', () => 0.5)).toBe('Practice 5500')
  })
})
