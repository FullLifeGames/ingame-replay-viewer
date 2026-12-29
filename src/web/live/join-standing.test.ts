// A pick made on Showdown that stands after a reload (#270). The server says at the join that it
// holds a choice, and the add-on cuts the choice out of that line; the game hears the request.
// Both halves of the add-on run over one fake store.
import { describe, expect, it } from 'vitest'

import { inRoom, JOIN, liveTabs, MOVE, ROOM, TURN } from '../addon/testing'
import { joinGame } from './join'

/** The open request with the server's word that it holds a choice. */
const HELD = `${MOVE}\n|sentchoice|move 1`
const NEXT = MOVE.replace('"rqid":7', '"rqid":9')

/** A Showdown tab that holds `messages`, and a page that opens on it, as after a reload. */
function reloaded(...messages: string[]) {
  const tabs = liveTabs()
  tabs.addon.join()
  tabs.receive(...messages.map((text) => inRoom(text)))
  return { ...tabs, ...pageOn(tabs.addon) }
}

function pageOn(addon: ReturnType<typeof liveTabs>['addon']) {
  const said: Record<'own' | 'undone', number | undefined> & { place: string | undefined } = {
    own: undefined,
    undone: undefined,
    place: undefined,
  }
  const page = joinGame({
    addon,
    live: {
      receive: () => undefined,
      rejoin: () => undefined,
      answered: () => undefined,
      own: (request, place) => {
        said.own = request
        said.place = request === undefined ? undefined : place
      },
      undone: (request) => {
        said.undone = request
      },
    },
    say: () => undefined,
    wait: () => undefined,
  })
  return { page, said }
}

describe('a pick that stands after a reload', () => {
  it('names the open request, and the next request takes it away', () => {
    const { said, receive } = reloaded(JOIN, HELD)
    expect(said.own).toBe(7)
    receive(inRoom(TURN), inRoom(NEXT))
    expect(said.own).toBeUndefined()
  })

  it('says nothing where the server holds no choice', () => {
    expect(reloaded(JOIN, MOVE).said.own).toBeUndefined()
  })

  it('goes with a Cancel, which the game hears', () => {
    const { said, client } = reloaded(JOIN, HELD)
    client.send('/undo |7', ROOM)
    expect(said).toEqual({ own: undefined, undone: 7, place: undefined })
  })

  it('comes back when Showdown refuses that Cancel', () => {
    const { said, client, receive } = reloaded(JOIN, HELD)
    client.send('/undo |7', ROOM)
    receive(inRoom("|error|[Invalid choice] Can't undo: it would leak information"))
    expect(said).toEqual({ own: 7, undone: undefined, place: 'unknown' })
  })

  it('goes when Showdown refuses the choice', () => {
    const { said, receive } = reloaded(JOIN, HELD)
    receive(inRoom("|error|[Unavailable choice] Can't switch: the Pokémon is trapped"))
    expect(said.own).toBeUndefined()
  })

  // Scene: the pick before the reload may have been the game's.
  it('names no place for it, and Showdown for a pick that the add-on saw go out there', () => {
    const { said, client } = reloaded(JOIN, HELD)
    expect(said).toEqual({ own: 7, undone: undefined, place: 'unknown' })
    client.send('/undo |7', ROOM)
    client.send('/choose move 2|7', ROOM)
    expect(said).toEqual({ own: 7, undone: undefined, place: 'showdown' })
  })

  // Scene: the player picks in the game and loads our page anew, or closes the game in the room and
  // plays again. The Showdown tab stays, so the server says nothing of the pick.
  it.each(['loaded anew', 'closed and opened'])('names the game’s pick to a page %s', (how) => {
    const { client, addon, receive } = reloaded(JOIN, MOVE)
    addon.choose('move 2|7')
    if (how === 'closed and opened') {
      addon.leave()
      addon.join()
    }
    const { said } = pageOn(addon)
    expect(said).toEqual({ own: 7, undone: undefined, place: 'unknown' })
    client.send('/undo |7', ROOM)
    expect(said).toEqual({ own: undefined, undone: 7, place: undefined })
    receive(inRoom("|error|[Invalid choice] Can't undo: it would leak information"))
    expect(said).toEqual({ own: 7, undone: undefined, place: 'unknown' })
    receive(inRoom(TURN), inRoom(NEXT))
    expect(said.own).toBeUndefined()
  })

  // Scene: the client lost its connection in play and joins the battle again.
  it('is named again after a lost connection', () => {
    const { said, receive } = reloaded(JOIN, MOVE)
    expect(said.own).toBeUndefined()
    receive(inRoom(JOIN), inRoom(HELD))
    expect(said.own).toBe(7)
  })

  // Scene: the player presses Cancel as the connection drops, so the server never gets it. The
  // client joins again, and the server says that it still holds the pick.
  it('is named again where the Cancel came before the join', () => {
    const { said, client, clock, receive } = reloaded(JOIN, MOVE)
    client.send('/choose move 1|7', ROOM)
    client.send('/undo |7', ROOM)
    expect(said).toMatchObject({ own: undefined, undone: 7 })
    clock.time += 5_000
    receive(inRoom(JOIN), inRoom(HELD))
    expect(said).toMatchObject({ own: 7, undone: undefined })
    client.send('/undo |7', ROOM)
    expect(said).toMatchObject({ own: undefined, undone: 7 })
  })
})
