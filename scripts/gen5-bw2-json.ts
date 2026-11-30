// The one way the generator's readers parse a JSON file of pokebw2 (#140, #144): a text that is
// no JSON fails by the file's name, through bw2Error, and quotes nothing of the text.
import { bw2Error } from './gen5-bw2-error.ts'

/** The value of the JSON text `text` of the file `file`; throws by the file's name on no JSON. */
export function parsed(text: string, file: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw bw2Error(`${file} is no JSON`)
  }
}
