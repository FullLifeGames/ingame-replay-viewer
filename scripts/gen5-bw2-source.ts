// pokebw2 (https://github.com/fuddlesworth/pokebw2, GPL-3.0) at its pin, the one list of its files
// that our code reads, a reader that refuses every other file, and the checkout (#77). The folder
// of the class words stands beside the list (CLASS_WORDS): the reader admits it and the checkout
// brings it whole. The checkout is partial and sparse: depth 1, no blob fetched before the
// checkout, and the listed files and that folder in the tree. Nothing of pokebw2 is committed.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { POKEBW2 } from '../src/gen5/pokebw2-pin.ts'

import { bw2Error } from './gen5-bw2-error.ts'
import { BACKGROUND_SOURCES, ZONE_FILES } from './gen5-bw2-backgrounds.ts'
import { FORM_FILES, FORM_RECORD_FILES } from './gen5-bw2-forms.ts'
import { GROWTH_FILES } from './gen5-bw2-growth.ts'

/** The pin lives in src/gen5/, where the page reads it too (#111). */
export { POKEBW2 }

/** Every file of pokebw2 that the generator (gen5-bw2.ts) and the moment script read, and no
 * other; a spec holds it equal to their reads. A species' data.json that the forms and the growth
 * both read stands once. */
export const POKEBW2_FILES: readonly string[] = [
  ...new Set([
    'config/b2_us/arm9/overlays/ov167/symbols.txt',
    'src/battle/btl_adapter.c',
    'src/battle/btl_server_cmd.c',
    'src/battle/btl_server.c',
    'src/battle/btl_main.c',
    // The client, for how far its cmdLimitTime lies before its actions (#175).
    'src/battle/btl_client.c',
    // The battle's field, whose weather a run reads (#273).
    'src/battle/btl_field.c',
    'include/battle/btl_action.h',
    'include/battle/btl_adapter.h',
    'include/battle/btl_server_cmd.h',
    'include/battle/btl_server.h',
    'include/battle/btl_main.h',
    'include/battle/btl_client.h',
    'include/battle/btl_pokeparam.h',
    'res/field/events/aspertia_city.json',
    'res/field/scripts/aspertia_city.s',
    'res/field/events/route_20.json',
    'generated/trainers.txt',
    'src/field/script/trainer_script.c',
    'res/text/system/0016.txt',
    'res/text/system/0019.txt',
    // The battle's set text bank, beside the standard one above (#107).
    'res/text/system/0018.txt',
    // The server's flow and the item handlers, for the damage kinds, the heal effect and the C that
    // puts each of the backend's lines (#107).
    'src/battle/btl_server_flow.c',
    'src/battle/handler/item_handlers.c',
    // The effects' numbers (#109): sleep's turns, the position of none, the abilities that act as
    // their Pokémon comes in, and Focus Punch's effect.
    'src/battle/btl_calc.c',
    'include/battle/select/btl_pospoke.h',
    'src/battle/handler/ability_handlers.c',
    'src/battle/handler/move_handlers.c',
    // The C that puts the effects' lines (#109): Stealth Rock's hit and the conditions' pickers.
    'src/battle/handler/side_handlers.c',
    'src/battle/handler/condition_effects.c',
    // The position handlers, for the line of a Wish that comes true (#162).
    'src/battle/handler/pos_handlers.c',
    // Perish Song's move data, for the turns of its condition (#162).
    'res/moves/perish_song/data.json',
    // Wrap's move data and the conditions' makers, for the values of the conditions that last
    // across turns (#162).
    'res/moves/wrap/data.json',
    'src/battle/battle_condition.c',
    // Heal Block's move data, for the turns of its condition (#226).
    'res/moves/heal_block/data.json',
    // The list of every condition and the count of their turns, for the turn check (#202).
    'src/battle/btl_tables.c',
    'src/battle/btl_pokeparam.c',
    // The direct entry's (#97): symbols, link files, the boot, the structs and the constants.
    'config/b2_us/arm9/symbols.txt',
    'config/b2_us/arm9/overlays/ov162/symbols.txt',
    'config/b2_us/arm9/overlays/ov167/delinks.txt',
    'config/b2_us/arm9/overlays/ov012/delinks.txt',
    'config/b2_us/arm9/overlays/ov027/delinks.txt',
    'src/system/main.c',
    'src/gfl/procsys.c',
    'include/gfl/heap.h',
    'include/gfl/overlay.h',
    'include/gfl/sound.h',
    'src/gfl/strbuf.c',
    'include/system/btl_setup.h',
    'include/system/regulation.h',
    'include/system/pms_data.h',
    'include/system/field_event.h',
    'lib/nitro/include/nitro/math.h',
    'include/pml/poke_party.h',
    'include/pml/mail.h',
    'include/save/player_info.h',
    'include/save/config.h',
    'include/battle/battle_proc.h',
    'generated/trainer_classes.txt',
    // The picture each trainer class draws (#232).
    'src/system/tr_tool.c',
    'src/system/printsys.c',
    'src/system/btl_setup.c',
    'include/constants/battle.h',
    'generated/sound.txt',
    // A Pokémon's data format (#97): the cipher and the block table, the constants and the lists.
    'src/system/poke_tool.c',
    'include/constants/pokemon.h',
    'include/constants/language.h',
    'include/constants/version.h',
    'generated/species.txt',
    'generated/moves.txt',
    'generated/items.txt',
    'generated/abilities.txt',
    'generated/natures.txt',
    'generated/types.txt',
    // The characters the battle view's two fonts draw (#106).
    'res/fonts/font/00/font.json',
    'res/fonts/font/02/font.json',
    // The battle view's text box (#118): the text work's root, the view's core and its string buffer,
    // and the message window.
    'src/battle/btl_string.c',
    'src/battle/btlv_core.c',
    'include/battle/btlv.h',
    'src/battle/btlv_scu.c',
    'include/gfl/bmpwin.h',
    // The battle's gauge (#137): the effects' symbols and work, the gauges, the sprite positions,
    // the cell actor and NitroSystem's renderer, OAM modes and fixed point.
    'config/b2_us/arm9/overlays/ov168/symbols.txt',
    'src/moveeffect/btlv_effect.c',
    'src/battle/graphic/btlv_gauge.c',
    'include/battle/graphic/btlv_mcss.h',
    'include/gfl/clact.h',
    'lib/nnsys/include/nnsys/g2d.h',
    'lib/nitro/include/nitro/gx.h',
    'lib/nitro/include/nitro/fx.h',
    // The battle view's stage (#182): its grounds and their SRT matrices.
    'src/battle/graphic/btlv_stage.c',
    'include/gfl/g3d.h',
    // The change of the scenery (#273): the fade's targets, the backdrop's work, the types of the
    // client's members before the ones it writes, the background table's archive and the default
    // light.
    'include/moveeffect/btlv_effect.h',
    'src/battle/graphic/btlv_field.c',
    'include/battle/btl_calc.h',
    'include/battle/select/btl_poke_select.h',
    'include/constants/arc.h',
    'src/gfl/g3d_system.c',
    // A picture's pose (#273): the work of the Pokémon's sprites and their system, and the camera.
    // Its run reads the planes of the screen to see them put back.
    'src/battle/graphic/btlv_mcss.c',
    'src/system/mcss.c',
    'src/battle/graphic/btlv_camera.c',
    'src/gfl/gx_layers.c',
    // The forms (#140): forms.json, the data.json of each species with formes in @pkmn's Gen 5 data
    // and the record of each forme (#158), computed from @pkmn, so no species name stands here.
    ...Object.values(FORM_FILES),
    // The growth rates (#199): the table of experience and the data.json of each base species of
    // @pkmn's Gen 5 data, by the folder its constant gives.
    ...Object.values(GROWTH_FILES),
    // The battle backgrounds (#144, #161): the background table, its backdrops and grounds, the terrain
    // of each tile class, the seasons, the zone list, the setups of special battles, and the file of
    // each zone that names a background of the set, computed from the set.
    ...Object.values(BACKGROUND_SOURCES),
    ...Object.values(ZONE_FILES),
  ]),
]

/** The folder of the game's class words, one small file for each trainer class (#204). The pin
 * holds the list of classes, so the folder comes in whole, as a folder: the spec of the class
 * words reads it (`scripts/gen5-names-real.test.ts`) and no generated file does. */
export const CLASS_WORDS = 'res/trainers/classes/'

/** Whether `path` is a file below the folder of class words, not above it and not beside it. */
const inClassWords = (path: string): boolean =>
  path.startsWith(CLASS_WORDS) && !path.split('/').includes('..')

/** Reads one file of pokebw2 by its path inside the checkout. */
export type Pokebw2Read = (path: string) => string

/** The listed files that the pin may lack: git's sparse list passes over a path that the tree does
 * not hold. */
const OPTIONAL_FILES: ReadonlySet<string> = new Set(Object.values(FORM_RECORD_FILES))

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'

/** A reader of the checkout in `dir` that throws for a path outside `files` before it reads, and
 * gives no text for a missing file of OPTIONAL_FILES. */
export function listedReader(
  dir: string,
  files: readonly string[] = POKEBW2_FILES,
  readText: (file: string) => string = (file) => readFileSync(file, 'utf8'),
): Pokebw2Read {
  const listed = new Set(files)
  return (path) => {
    if (!listed.has(path) && !inClassWords(path)) throw bw2Error(`${path} is not in POKEBW2_FILES`)
    try {
      return readText(join(dir, path))
    } catch (error) {
      if (OPTIONAL_FILES.has(path) && isMissing(error)) return ''
      throw error
    }
  }
}

/** No checkout yet, one with a sparse tree, or one with the whole tree (the spike's). */
type CheckoutState = 'none' | 'sparse' | 'full'

/** The git argument lists that bring the checkout in `dir` from `state` to the pin's listed files.
 * A full checkout stays as it is. */
export function checkoutSteps(state: CheckoutState, dir: string): string[][] {
  const git = (...args: string[]) => ['-C', dir, ...args]
  const patterns = [...POKEBW2_FILES, CLASS_WORDS].map((p) => `/${p}`)
  const sparse = git('sparse-checkout', 'set', '--no-cone', ...patterns)
  if (state === 'full') return []
  if (state === 'sparse') return [sparse]
  return [
    git('init', '-q'),
    git('remote', 'add', 'origin', POKEBW2.repository),
    sparse,
    git('fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', POKEBW2.commit),
    git('checkout', '-q', '--detach', 'FETCH_HEAD'),
  ]
}

/** What checkout() asks of git, the file system, the log and the clock; a spec hands in a fake
 * that runs no git and touches no file. */
export interface CheckoutTools {
  /** Runs git with `args` and gives its output; throws git's error when git fails. */
  git: (...args: string[]) => string
  exists: (path: string) => boolean
  mkdir: (dir: string) => void
  say: (line: string) => void
  /** Milliseconds on a clock that only goes forward. */
  now: () => number
}

const NODE_TOOLS: CheckoutTools = {
  git: (...args) => execFileSync('git', args, { encoding: 'utf8' }),
  exists: existsSync,
  mkdir: (dir) => mkdirSync(dir, { recursive: true }),
  say: (line) => process.stdout.write(line),
  now: () => performance.now(),
}

function checkoutState(dir: string, { git, exists }: CheckoutTools): CheckoutState {
  if (!exists(join(dir, '.git'))) return 'none'
  try {
    return git('-C', dir, 'config', '--get', 'core.sparseCheckout').trim() === 'true'
      ? 'sparse'
      : 'full'
  } catch {
    return 'full' // git config exits 1 when the key is unset
  }
}

/** The commit the checkout in `dir` stands at; throws, naming the folder to remove, when it has
 * none, as a fetch that failed after the sparse list was set leaves it. */
function headOf(dir: string, { git }: CheckoutTools): string {
  try {
    return git('-C', dir, 'rev-parse', 'HEAD').trim()
  } catch {
    throw bw2Error(
      `pokebw2 has no commit in ${dir}, as a failed fetch leaves it: remove ${dir} and run again`,
    )
  }
}

/** Fetches the pin into `dir` on the first run and keeps a sparse tree to the list; throws git's
 * error when a step fails, and throws when the checkout stands at another commit or at none. */
export function checkout(dir: string, tools: CheckoutTools = NODE_TOOLS): string {
  const state = checkoutState(dir, tools)
  if (state === 'none') tools.mkdir(dir)
  const started = tools.now()
  for (const step of checkoutSteps(state, dir)) tools.git(...step)
  if (state === 'none') {
    const seconds = ((tools.now() - started) / 1000).toFixed(1)
    tools.say(`gen5-bw2: fetched pokebw2 at ${POKEBW2.commit} in ${seconds} s\n`)
  }
  const head = headOf(dir, tools)
  if (head !== POKEBW2.commit) {
    throw bw2Error(`pokebw2 stands at ${head}, not the pinned ${POKEBW2.commit}`)
  }
  return dir
}
