// What a count over fetched replays reads of a replay JSON beside its log, and how it keeps the
// players' names out of its report. The census of Gen 5 OU logs (#141) and the count of newer
// content (#169) share it, and the census of Gen 3 (#171) its upload day.

/** A replay JSON's metadata as far as it holds it. */
export interface ReplayMetadata {
  readonly id: string
  /** Showdown's format id, such as `gen9ou`, or `unknown`. */
  readonly format: string
  /** The upload day, `YYYY-MM-DD` in UTC, or `unknown`. */
  readonly date: string
}

/** The upload day of Showdown's `uploadtime`, seconds since the epoch: `YYYY-MM-DD` in UTC, or
 * `unknown` for any other value. */
export const uploadDay = (time: unknown): string =>
  typeof time === 'number' ? new Date(time * 1000).toISOString().slice(0, 10) : 'unknown'

/** The replay ID, the format id and the upload day of a replay JSON, each `unknown` where it
 * holds none. */
export function replayMetadata(json: unknown): ReplayMetadata {
  const fields = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>
  const text = (value: unknown) => (typeof value === 'string' ? value : 'unknown')
  return { id: text(fields.id), format: text(fields.formatid), date: uploadDay(fields.uploadtime) }
}

/** `text` with each of `names` masked as `<player>`. */
export const masked = (text: string, names: readonly string[]) =>
  names.reduce((done, name) => (name === '' ? done : done.split(name).join('<player>')), text)
