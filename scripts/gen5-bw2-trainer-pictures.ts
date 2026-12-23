// The picture that each of pokebw2's trainer classes draws (#232), from the table of resources in
// the trainers' code: two classes of one name and one picture are one for an avatar, and the
// classes with no name of their own are tied by their pictures (src/gen5/trainer-class.ts). Part
// of build/gen5/bw2.json; nothing of pokebw2 is committed, and the errors name roles and show no
// number.
import type { Roster } from '../src/gen5/trainer-class.ts'
import { ownPicturePairs } from '../src/gen5/trainer-class.ts'
import { bw2Error } from './gen5-bw2-error.ts'

/** The table of each class's picture, sex and music. */
const TABLE = 'TRAINER_CLASS_RESOURCES'

/** Each row's class and its first member, the picture. */
const ROW = /\[\s*(TRAINER_CLASS_\w+)\s*\]\s*=\s*\{\s*(TRAINER_SPRITE_\w+)/g

function rows(source: string): Map<string, string> {
  const body = new RegExp(`\\b${TABLE}\\s*\\[[^\\]]*\\]\\s*=\\s*\\{([\\s\\S]*?)\\};`).exec(
    source,
  )?.[1]
  if (body === undefined) throw bw2Error(`no ${TABLE} table`)
  return new Map([...body.matchAll(ROW)].map(([, name = '', picture = '']) => [name, picture]))
}

/** Each class's picture by name, in the list's order, checked: the table has a row for every
 * class of the list and for no other, and the unnamed classes with a picture of their own make the
 * pairs that the ties count on. */
export function trainerPictures(
  source: string,
  classes: Roster['trainerClasses'],
): Record<string, string> {
  const table = rows(source)
  const names = Object.keys(classes)
  if (table.size !== names.length || !names.every((name) => table.has(name))) {
    throw bw2Error('the table of pictures and the list of trainer classes differ')
  }
  const pictures = Object.fromEntries(names.map((name) => [name, table.get(name) ?? '']))
  ownPicturePairs({ trainerClasses: classes, trainerPictures: pictures })
  return pictures
}
