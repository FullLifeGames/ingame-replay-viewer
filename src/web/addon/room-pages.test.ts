import { describe, expect, it } from 'vitest'

import { roomPage } from './room-pages'

const HTTP = 'http://192.0.2.10:5184/live/'
const HTTPS = 'https://viewer.example.org:8448/live/'

describe('the address of the page in the frame', () => {
  it("is the first with the scheme of Showdown's page", () => {
    const pages = [HTTP, HTTPS, 'http://192.0.2.11:5184/live/']
    expect(roomPage(pages, 'http:', '/live/')).toBe(`${HTTP}?in=showdown`)
    expect(roomPage(pages, 'https:', '/live/')).toBe(`${HTTPS}?in=showdown`)
  })

  // Scene: the add-on came from the https address alone, and the player opens the client over http.
  it('is an https page under http where there is no other', () => {
    expect(roomPage([HTTPS], 'http:', '/live/')).toBe(`${HTTPS}?in=showdown`)
  })

  it('is the page of the game’s own path', () => {
    const emerald = `${HTTP}emerald/`
    expect(roomPage([HTTP, emerald], 'http:', '/live/emerald/')).toBe(`${emerald}?in=showdown`)
    expect(roomPage([emerald, HTTP], 'http:', '/live/')).toBe(`${HTTP}?in=showdown`)
    expect(roomPage([HTTP], 'http:', '/live/emerald/')).toBeUndefined()
  })

  it('is none where the browser would refuse the frame: an http page under https', () => {
    expect(roomPage([HTTP], 'https:', '/live/')).toBeUndefined()
    expect(roomPage([], 'http:', '/live/')).toBeUndefined()
  })
})
