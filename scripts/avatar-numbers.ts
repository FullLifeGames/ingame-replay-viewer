// node scripts/avatar-numbers.ts: the name Showdown's client gives each avatar that is a number
// (`266` is `nate`), written from @pkmn/img into src/script/avatar-numbers.json (#232). The pages
// load that table and not the library, whose one export for this carries every sprite's size with
// it. scripts/avatar-numbers.test.ts compares the table with the library, so an update of the
// package that names another number fails there until this runs again. No name is typed by hand.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

import { Sprites } from '@pkmn/img'

import { runCli } from './rom-cli.ts'
import { REPO_DIR } from './rom-paths.ts'

export const AVATAR_NUMBERS = join(REPO_DIR, 'src', 'script', 'avatar-numbers.json')

/** The numbers asked: far past the library's last, and past the custom pictures from 1001 on. */
export const ASKED = 10_000

/**
 * The library's name for the avatar `avatar`: the last part of the picture's address, which is
 * built and never fetched. An avatar the library does not know comes back as it is.
 */
export function libraryName(avatar: string): string {
  const address = Sprites.getAvatar(avatar)
  return address.slice(address.lastIndexOf('/') + 1).replace(/\.png$/, '')
}

/** Each number the library names, with its name. */
export function avatarNumbers(): Record<string, string> {
  const numbers = Array.from({ length: ASKED }, (_, index) => String(index))
  return Object.fromEntries(
    numbers.flatMap((number) => {
      const name = libraryName(number)
      return name === number ? [] : [[number, name]]
    }),
  )
}

if (import.meta.main) {
  runCli('avatar-numbers', () => {
    writeFileSync(AVATAR_NUMBERS, `${JSON.stringify(avatarNumbers(), null, 2)}\n`)
    process.stdout.write(`wrote ${AVATAR_NUMBERS}\n`)
  })
}
