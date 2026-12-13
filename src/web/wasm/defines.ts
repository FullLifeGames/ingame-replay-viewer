// The plain-number defines of our own C headers (rom/gen3/include/replay_progress.h,
// replay_live.h, rom/gen3/wasm/include/irv_wasm_read.h): the page and the tools read a layout from
// them and keep none of their own.

/** The value of `#define name <plain number>` in `headerText`; `header` names the file in errors. */
export function readNumberDefine(headerText: string, header: string, name: string): number {
  const text = new RegExp(`^#define\\s+${name}\\s+(.+?)\\s*(?://.*)?$`, 'm').exec(headerText)?.[1]
  if (text === undefined) throw new Error(`${header}: ${name} missing`)
  if (!/^(?:0x[0-9a-f]+|\d+)$/i.test(text)) {
    throw new Error(`${header}: ${name} is "${text}", not a plain number`)
  }
  return Number(text)
}

/** The values of `group`'s defines by their names: `maxHp` is `<group>_MAX_HP`. */
export function readNumberDefines<K extends string>(
  headerText: string,
  header: string,
  group: string,
  names: readonly K[],
): Record<K, number> {
  const entries = names.map((name) => {
    const word = name.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase()
    return [name, readNumberDefine(headerText, header, `${group}_${word}`)]
  })
  return Object.fromEntries(entries) as Record<K, number>
}
