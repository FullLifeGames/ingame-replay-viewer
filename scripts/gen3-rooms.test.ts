// The rooms' and Gravity's lines hold against the scripts that print them (#171): a room's move
// prints from `gRoomsStringIds` at the place `Cmd_setroom` picks for its effect, its start and
// then its end; Gravity's move prints its own start; each end of a turn has a script of its own.
// The files are read in place and nothing of them is written anywhere; the block skips without
// the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ROOM_TEMPLATES } from '../src/gen3/text/phrases-rooms.ts'
import { readerTree } from './rom-paths.ts'

const TREE = readerTree()
const MESSAGES = join(TREE, 'src', 'battle_message.c')
const COMMANDS = join(TREE, 'src', 'battle_script_commands.c')
const SCRIPTS = join(TREE, 'data', 'battle_scripts_1.s')

/** The string IDs of `gRoomsStringIds`, in order. */
function roomsTable(source: string): string[] {
  const body = /gRoomsStringIds\[\]\s*=\s*\{([^}]*)\}/.exec(source)?.[1] ?? ''
  return [...body.matchAll(/STRINGID_\w+/g)].map(([id]) => id)
}

/** `Cmd_setroom`'s place in the table for each room effect, by the effect's name. */
function roomPlaces(source: string): Map<string, number> {
  const body = /static void Cmd_setroom\(void\)\s*\{([\s\S]*?)\n\}/.exec(source)?.[1] ?? ''
  const cases = body.matchAll(/case (EFFECT_\w+):\s*HandleRoomMove\([^;]*,\s*(\d+)\);/g)
  return new Map([...cases].map(([, effect = '', place = '']) => [effect, Number(place)]))
}

/** The template key of a room effect: EFFECT_TRICK_ROOM to `trickRoom`. */
const keyOf = (effect: string) =>
  effect
    .replace(/^EFFECT_/, '')
    .toLowerCase()
    .replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase())

/** The string ID that the script at `label` prints first. */
function firstPrint(source: string, label: string): string | undefined {
  const start = source.indexOf(`\n${label}::\n`)
  if (start === -1) return undefined
  return /printstring (STRINGID_\w+)/.exec(source.slice(start))?.[1]
}

const IDS = new Map(Object.entries(ROOM_TEMPLATES).map(([key, { id }]) => [key, id]))
const idOf = (key: string) => IDS.get(key)

describe('the room template keys of the effects', () => {
  it('reads the key of a room effect', () => {
    expect(keyOf('EFFECT_WONDER_ROOM')).toBe('wonderRoom')
  })
})

describe.skipIf(!existsSync(MESSAGES))("the rooms' and Gravity's lines in the pinned tree", () => {
  it('print a room start and end from the place its effect takes in gRoomsStringIds', () => {
    const table = roomsTable(readFileSync(MESSAGES, 'utf8'))
    const places = roomPlaces(readFileSync(COMMANDS, 'utf8'))
    expect([...places.keys()].map(keyOf).sort()).toEqual(['magicRoom', 'trickRoom', 'wonderRoom'])
    for (const [effect, place] of places) {
      const key = keyOf(effect)
      expect([table[place], table[place + 1]], effect).toEqual([idOf(key), idOf(`${key}End`)])
    }
  })

  it("print Gravity's start in its move's script", () => {
    const scripts = readFileSync(SCRIPTS, 'utf8')
    expect(firstPrint(scripts, 'BattleScript_MoveEffectGravity')).toBe(ROOM_TEMPLATES.gravity.id)
  })

  it.each(['TrickRoom', 'WonderRoom', 'MagicRoom', 'Gravity'])(
    'print the end of %s in its own script',
    (name) => {
      const scripts = readFileSync(SCRIPTS, 'utf8')
      const key = `${name.charAt(0).toLowerCase()}${name.slice(1)}End`
      expect(firstPrint(scripts, `BattleScript_${name}Ends`)).toBe(idOf(key))
    },
  )
})
