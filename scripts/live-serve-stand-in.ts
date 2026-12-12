// The stand-in server for Showdown's client (#178): / and /battle-* answer the stand-in page,
// /teams.json the sample teams, and the battle socket goes through the pipe (scripts/live-pipe.ts)
// to the local Showdown server.
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { join } from 'node:path'

import { PICKED_TEAM_PATH, PRACTICE_TEAMS_PATH } from '../src/web/practice/live-names.ts'
import { decodedPath, inFolder, ISOLATION, sendFile } from './gen5-files.ts'
import { listen, pipeUpgrade } from './live-pipe.ts'
import { ASSETS } from './live-serve-routes.ts'
import type { PackedTeam } from './live-teams.ts'

/** The stand-in's file for a path: its page at / and at each battle's address, or an asset. */
function standInFile(path: string | undefined, folder: string): string | undefined {
  if (path === undefined) return undefined
  if (path === '/' || /^\/battle-[a-z0-9-]+$/.test(path)) return join(folder, 'showdown.html')
  if (!path.startsWith(`/${ASSETS}`)) return undefined
  return inFolder(join(folder, ASSETS), path.slice(ASSETS.length + 1))
}

export interface StandInOptions {
  /** Listen on every interface, for the user's devices; else loopback only. */
  host: boolean
  port: number
  /** The local Showdown server's port on 127.0.0.1. */
  showdownPort: number
  /** The built pages (LIVE_FOLDERS). */
  folder: string
  /** The sample teams the player picks from. */
  teams: readonly PackedTeam[]
  /** Hears the team the player took, by its place. */
  picked: (index: number) => void
}

/** Answers the player's pick of a team: its place among the teams, or 404. */
function pickTeam(res: ServerResponse, path: string, options: StandInOptions): void {
  const place = path.slice(PICKED_TEAM_PATH.length)
  const index = Number(place)
  const known = /^\d+$/.test(place) && index < options.teams.length
  if (known) options.picked(index)
  res.writeHead(known ? 204 : 404, { ...ISOLATION, 'Cache-Control': 'no-store' })
  res.end()
}

/** The stand-in's answer to one request. */
function standInAnswer(req: IncomingMessage, res: ServerResponse, options: StandInOptions): void {
  const path = decodedPath(req.url ?? '/')
  if (req.method === 'POST' && path?.startsWith(PICKED_TEAM_PATH) === true) {
    req.resume()
    pickTeam(res, path, options)
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...ISOLATION, Allow: 'GET, HEAD' })
    res.end()
    return
  }
  if (path !== PRACTICE_TEAMS_PATH) {
    sendFile(res, standInFile(path, options.folder), path ?? '')
    return
  }
  res.writeHead(200, {
    ...ISOLATION,
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(options.teams))
}

/** Starts the stand-in for Showdown's client; resolves once it listens. */
export function startStandIn(options: StandInOptions): Promise<Server> {
  const server = createServer((req, res) => {
    standInAnswer(req, res, options)
  })
  server.on('upgrade', pipeUpgrade(options.showdownPort))
  return listen(server, options.port, options.host)
}
