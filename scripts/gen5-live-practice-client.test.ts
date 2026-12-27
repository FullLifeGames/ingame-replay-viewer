import type { Page } from '@playwright/test'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PRACTICE_FOE } from '../src/web/practice/live-names'
import { battleRoom, clientFlow, teamKey } from './gen5-live-practice-client'
import { NEW_CLIENT_COOKIE } from './live-client-config'
import { packedTeams, randomTeam } from './live-teams'

vi.mock('./gen5-page.ts', () => ({ log: () => undefined }))

/** A tab that records each act on a locator by its selector path; `evaluate` runs in this
 * process, against the globals the spec stubs. */
function recordingTab() {
  const acts: string[] = []
  const act = (what: string) => {
    acts.push(what)
    return Promise.resolve()
  }
  const at = (path: string): unknown => ({
    locator: (selector: string) => at(`${path} ${selector}`),
    first: () => at(path),
    filter: ({ hasText }: { hasText: string }) => at(`${path}:text(${hasText})`),
    click: () => act(`click ${path}`),
    fill: (value: string) => act(`fill ${path} = ${value}`),
    press: (key: string) => act(`press ${key} ${path}`),
    pressSequentially: (value: string) => act(`type ${path} = ${value}`),
    waitFor: () => act(`wait ${path}`),
  })
  const tab = {
    locator: (selector: string) => at(selector),
    evaluate: <A, R>(run: (arg: A) => R, arg: A) => Promise.resolve(run(arg)),
  }
  return { tab: tab as unknown as Page, acts }
}

const [first] = packedTeams()
if (first === undefined) throw new Error('no sample team')

afterEach(() => {
  vi.unstubAllGlobals()
})

// Scene: the run plays in the new client; the client's origin gets the cookie that serves it.
describe('the new client’s cookie', () => {
  it('asks for the new client by preactalpha=1', () => {
    expect(clientFlow('new').cookies).toEqual([{ name: 'preactalpha', value: '1' }])
    expect(clientFlow('new').cookies).toEqual([NEW_CLIENT_COOKIE])
    expect(clientFlow('old').cookies).toEqual([])
  })
})

// Scene: the new client's team dropdown picks the first sample team, the only team in its storage
// for Gen 5 OU, by the key the client gives it.
describe('teamKey', () => {
  it('gives the first sample team the client’s key: its name as an ID', () => {
    expect(teamKey(first)).toMatch(/^[a-z0-9]+$/)
    expect(teamKey({ name: 'Starmie & Co.', format: 'gen5ou', team: 'x' })).toBe('starmieco')
    expect(teamKey({ name: '!!', format: 'gen5ou', team: 'x' })).toBe('0')
    expect(teamKey({ name: 'a'.repeat(50), format: 'gen5ou', team: 'x' })).toHaveLength(40)
  })
})

// Scene: the player challenges Practice Foe in the new client as a player does: Find a user, the
// user's Challenge, the format by its search in the challenge form, the sample team, Challenge.
describe('the new client’s challenge', () => {
  it('goes through Find a user, the challenge form and its format search', async () => {
    vi.stubGlobal('BattleFormats', { gen5ou: { name: '[Gen 5] OU' } })
    const { tab, acts } = recordingTab()
    const frames: string[] = []
    await clientFlow('new').challenge(
      tab,
      (name) => {
        frames.push(name)
        return Promise.resolve()
      },
      first,
    )
    const form = '#room-dm-practicefoe .challenge'
    expect(acts).toEqual([
      'click a.mainmenu[href="users"]:not(.disabled)',
      `fill #room-users input[name="username"] = ${PRACTICE_FOE}`,
      'click #room-users button[type="submit"]',
      'click #room-users button[data-href="challenge-practicefoe"]',
      `click ${form} button[name="format"]`,
      'type #room-formatdropdown input[name="search"] = gen5ou',
      'click #room-formatdropdown button.option[value="[Gen 5] OU"]',
      `wait ${form} button[name="team"][value="${teamKey(first)}"]`,
      `click ${form} button[type="submit"]`,
    ])
    expect(frames).toEqual(['client-challenge'])
  })
})

// Scene: the old client asks for the foe's name in a prompt, and the player answers it with Enter.
describe('the old client’s challenge', () => {
  it('sends the prompt off with Enter and goes on at the user’s Challenge', async () => {
    const { tab, acts } = recordingTab()
    await clientFlow('old').challenge(tab, () => Promise.resolve(), first)
    expect(acts.slice(0, 4)).toEqual([
      'click button[name="finduser"]:not(.disabled)',
      `fill .ps-popup input[name="data"] = ${PRACTICE_FOE}`,
      'press Enter .ps-popup input[name="data"]',
      'click .ps-popup button[name="challenge"]',
    ])
  })
})

// Scene: at Team Preview the player picks the first Pokémon as the lead; in the battle the move
// buttons stand open at each turn's request.
describe('the new client’s battle controls', () => {
  it('names the lead and the move buttons of the battle room', () => {
    const flow = clientFlow('new')
    expect(flow.lead(0)).toBe('.battle-controls .switchmenu button[data-cmd="/switch 1"]')
    expect(flow.controls).toBe('.battle-controls button.movebutton[data-cmd^="/move "]')
  })
})

// Scene: the run leads with the third member of its team, so the tab presses that button at Team
// Preview (#185).
describe('the lead the run picks', () => {
  it('is the button of its place in each client', () => {
    expect(clientFlow('old').lead(2)).toBe(
      '.battle-controls button[name="chooseTeamPreview"][data-tooltip="switchpokemon|2"]',
    )
    expect(clientFlow('new').lead(2)).toBe(
      '.battle-controls .switchmenu button[data-cmd="/switch 3"]',
    )
  })
})

// Scene: the Showdown tab chooses by itself, and the run reads the player's name from the client.
describe('the clients’ send and name', () => {
  it('sends a choice through PS.send for the battle room', async () => {
    const send = vi.fn()
    vi.stubGlobal('PS', { send, user: { name: 'Practice Player' } })
    const { tab } = recordingTab()
    await clientFlow('new').send(tab, '/choose move 1|3', 'battle-gen5ou-1')
    expect(send).toHaveBeenCalledWith('/choose move 1|3', 'battle-gen5ou-1')
  })

  it('leaves the old client’s choice to app.send', async () => {
    const send = vi.fn()
    vi.stubGlobal('app', { send })
    const { tab } = recordingTab()
    await clientFlow('old').send(tab, '/choose move 2|4', 'battle-gen5ou-2')
    expect(send).toHaveBeenCalledWith('/choose move 2|4', 'battle-gen5ou-2')
  })

  it('reads the name from PS.user', async () => {
    vi.stubGlobal('PS', { send: vi.fn(), user: { name: 'Practice Player' } })
    const { tab } = recordingTab()
    await expect(clientFlow('new').name(tab)).resolves.toBe('Practice Player')
  })
})

// Scene: the battle ended, and the run reads the winner from the client's own log.
describe('the clients’ battle log (#194)', () => {
  it.each([
    ['old', 'app'],
    ['new', 'PS'],
  ] as const)('reads the room’s lines from the %s client', async (kind, name) => {
    const lines = ['|turn|9', '|win|Practice Foe']
    vi.stubGlobal(name, { rooms: { 'battle-gen9ou-1': { battle: { stepQueue: lines } } } })
    const { tab } = recordingTab()
    await expect(clientFlow(kind).log(tab, 'battle-gen9ou-1')).resolves.toEqual(lines)
    await expect(clientFlow(kind).log(tab, 'battle-gen9ou-2')).resolves.toEqual([])
  })
})

// Scene: the client's room and its format search follow the sample team's format.
describe('the format of the team', () => {
  it('matches the battle room of the format alone', () => {
    expect(battleRoom('gen9ou').test('/battle-gen9ou-12')).toBe(true)
    expect(battleRoom('gen9ou').test('/battle-gen5ou-12')).toBe(false)
    expect(battleRoom('gen5ou').test('/battle-gen5ou-3')).toBe(true)
  })

  it('searches the new client’s formats for the team’s own', async () => {
    vi.stubGlobal('BattleFormats', { gen9ou: { name: '[Gen 9] OU' } })
    const gen9 = packedTeams().find(({ format }) => format === 'gen9ou')
    if (gen9 === undefined) throw new Error('no Gen 9 sample team')
    const { tab, acts } = recordingTab()
    await clientFlow('new').challenge(tab, () => Promise.resolve(), gen9)
    const form = '#room-dm-practicefoe .challenge'
    expect(acts).toContain('type #room-formatdropdown input[name="search"] = gen9ou')
    expect(acts).toContain('click #room-formatdropdown button.option[value="[Gen 9] OU"]')
    expect(acts).toContain(`wait ${form} button[name="team"][value="${teamKey(gen9)}"]`)
  })
})

// Scene: a Random Battle has no team to pick; both clients show "Random team" (#258), the button
// with the value `random` (client-mainmenu.js and panel-teamdropdown.tsx at the pin).
describe('a challenge in a random format', () => {
  it.each(['old', 'new'] as const)('waits for the %s client’s random team', async (client) => {
    vi.stubGlobal('BattleFormats', { gen9randombattle: { name: '[Gen 9] Random Battle' } })
    const { tab, acts } = recordingTab()
    await clientFlow(client).challenge(tab, () => Promise.resolve(), randomTeam('gen9randombattle'))
    expect(acts.filter((each) => each.includes('button[name="team"]'))).toEqual([
      expect.stringContaining('button[name="team"][value="random"]') as unknown,
    ])
  })
})
