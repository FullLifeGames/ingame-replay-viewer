import { describe, expect, it } from 'vitest'

import { GAME_CODE_OFFSET, HEADER_SIZE } from '../../gen5/nds-header'
import type { KeptFile, Written } from '../kept-name'
import { roomKept } from './room-kept'

/** A made-up file with a game code where the header holds it, and nothing else of a game. */
function made(code: string, size = HEADER_SIZE): File {
  const bytes = new Uint8Array(size)
  bytes.set(new TextEncoder().encode(code), GAME_CODE_OFFSET)
  return new File([bytes], 'made-up.bin')
}

/** A store, a panel and a page that takes a file unless `takes` is false. */
function room(held?: File, written: Written = 'kept', forgets = true, takes = true) {
  const seen: string[] = []
  const store: KeptFile = {
    read: () => Promise.resolve(held),
    write: () => {
      seen.push('write')
      return Promise.resolve(written)
    },
    forget: () => {
      seen.push('forget')
      return Promise.resolve(forgets)
    },
  }
  const kept = roomKept(
    store,
    {
      reading: (sentence) => {
        seen.push(sentence === undefined ? '(read)' : `(stage) ${sentence}`)
      },
      show: (sentence, forgettable) => {
        seen.push(`${forgettable ? '[forget] ' : ''}${sentence}`)
      },
    },
    'Black 2',
  )
  const use = (file: File) => {
    seen.push('use')
    if (takes) kept.picked(file)
    return Promise.resolve()
  }
  const ask = () => {
    seen.push('ask')
  }
  return { kept, seen, start: () => kept.start(use, ask) }
}

const LOOKING = '(stage) Looking for the Black 2 game file this browser kept.'
const STAYS = 'Black 2 stays in this browser for the next battle.'
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('the kept game file in the battle room', () => {
  it('asks for a file when none is kept, and says nothing of it', async () => {
    const { seen, start } = room()
    await start()
    expect(seen).toEqual([LOOKING, '(read)', 'ask'])
  })

  it('takes the kept file without a press and writes it no second time', async () => {
    const { seen, start } = room(made('IREO'))
    await start()
    await settled()
    expect(seen).toEqual([LOOKING, 'use', '(read)', STAYS])
  })

  it('forgets a kept file that the page does not take, and asks', async () => {
    const { seen, start } = room(made('IREO'), 'kept', true, false)
    await start()
    expect(seen).toEqual([LOOKING, 'use', 'forget', '(read)', 'ask'])
  })

  // Scene: the page read the file and it is the right one, or could not tell. The game does not
  // start for another reason, such as a patch that did not load.
  it('keeps a kept file whose start failed without a word against it', async () => {
    const { kept, seen } = room(made('IREO'))
    const failed = () => Promise.reject(new Error('the patch did not load'))
    await kept.start(failed, () => seen.push('ask'))
    expect(seen).toEqual([LOOKING, '(read)', STAYS])
    kept.look(false, true)
    expect(seen.at(-1)).toBe(`[forget] ${STAYS}`)
  })

  it('writes a picked file and says so once it is written', async () => {
    const { kept, seen } = room()
    kept.picked(made('IREO'))
    expect(seen).toEqual(['(read)', 'write'])
    await settled()
    expect(seen).toEqual(['(read)', 'write', `[forget] ${STAYS}`])
  })

  it('says in one sentence that a write failed', async () => {
    const { kept, seen } = room(undefined, 'failed')
    kept.picked(made('IREO'))
    await settled()
    expect(seen).toEqual([
      '(read)',
      'write',
      'This browser could not keep Black 2, so the next battle asks for the file again.',
    ])
  })

  it('says nothing where the browser refuses storage', async () => {
    const { kept, seen } = room(undefined, 'refused')
    kept.picked(made('IREO'))
    await settled()
    expect(seen).toEqual(['(read)', 'write'])
  })

  it('says after "Forget" that the next battle asks again', async () => {
    const { kept, seen } = room()
    await kept.forget()
    expect(seen).toEqual(['forget', 'The next battle asks for your Black 2 game file again.'])
  })

  it('keeps the button where the browser did not delete the file', async () => {
    const { kept, seen } = room(undefined, 'kept', false)
    await kept.forget()
    expect(seen[1]).toBe(
      '[forget] This browser did not delete the file. Clear its data for this page to delete it.',
    )
  })
})

// Firefox takes a deleted file's bytes away from a start that has not read them yet.
describe('"Forget the game file" while a start waits for the kept file', () => {
  const taken = async () => {
    const held = room(made('IREO'))
    await held.start()
    held.seen.length = 0
    return held
  }

  it('is not offered before the game has started', async () => {
    const { kept, seen } = await taken()
    kept.look(false, false)
    expect(seen).toEqual([])
  })

  it('is offered once the game has started, and said once', async () => {
    const { kept, seen } = await taken()
    kept.look(true, false)
    kept.look(true, false)
    expect(seen).toEqual([`[forget] ${STAYS}`])
  })

  it('is offered once the start has failed or no start will come', async () => {
    const { kept, seen } = await taken()
    kept.look(false, true)
    expect(seen).toEqual([`[forget] ${STAYS}`])
  })

  it('is offered at once where no start would come before the file was read', async () => {
    const { kept, seen, start } = room(made('IREO'))
    kept.look(false, true)
    await start()
    expect(seen).toEqual([LOOKING, 'use', '(read)', `[forget] ${STAYS}`])
  })

  it('leaves the sentence after "Forget" at the looks that follow', async () => {
    const { kept, seen } = await taken()
    kept.look(true, false)
    await kept.forget()
    kept.look(true, true)
    expect(seen.at(-1)).toBe('The next battle asks for your Black 2 game file again.')
  })

  it('does not hold back the button of a picked file', async () => {
    const { kept, seen } = room()
    kept.picked(made('IREO'))
    await settled()
    kept.look(false, false)
    kept.look(true, false)
    expect(seen).toEqual(['(read)', 'write', `[forget] ${STAYS}`])
  })
})

// The sceneries' pictures go with the file (#273).
describe('what the game hears of its file', () => {
  const heard = (held?: File, forgets = true, takes = true) => {
    const seen: string[] = []
    const store: KeptFile = {
      read: () => Promise.resolve(held),
      write: () => Promise.resolve('kept'),
      forget: () => Promise.resolve(forgets),
    }
    const silent = { reading: () => undefined, show: () => undefined }
    const kept = roomKept(store, silent, 'Black 2', (is) => seen.push(is))
    const use = (file: File) => {
      if (takes) kept.picked(file)
      return Promise.resolve()
    }
    return { kept, seen, start: () => kept.start(use, () => undefined) }
  }

  it('is that the kept one plays, or a new one', async () => {
    const { seen, start } = heard(made('IREO'))
    await start()
    expect(seen).toEqual(['kept'])
    const picked = heard()
    picked.kept.picked(made('IREO'))
    expect(picked.seen).toEqual(['new'])
  })

  it('is that the browser deleted it, at "Forget" or where the page did not take it', async () => {
    const { kept, seen } = heard()
    await kept.forget()
    expect(seen).toEqual(['forgotten'])
    const refused = heard(made('IREO'), true, false)
    await refused.start()
    expect(refused.seen).toEqual(['forgotten'])
  })

  it('is nothing where the browser did not delete it', async () => {
    const { kept, seen } = heard(made('IREO'), false, false)
    await kept.forget()
    expect(seen).toEqual([])
  })
})
