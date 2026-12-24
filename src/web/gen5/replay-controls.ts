// The Gen 5 page's elements that choose its replay: the picker of test replays (#111), the button
// "Watch from the other side" (#220), the form "Replay link or ID" and the field "Replay file" with
// its drop zone (own-replay.ts, replay-drop.ts), wired to the page's pick (replay-pick.ts). While a
// start runs they are off, and a line says how to get another replay. Once the run holds the state
// at the park they all come back but the picker's "None" (#223, #242): a pick then changes the
// replay that runs. The e2e covers them, since Node specs have no DOM.
import { fetchJson } from '../fetch.ts'
import { heldNote } from './held-note.ts'
import { nearChoice } from './near-choice.ts'
import { ownReplay } from './own-replay.ts'
import { guardPick } from './pick-guard.ts'
import { guardGame, wireDrop } from '../replay-drop.ts'
import { type PickDeps, replayPick, type ReplayPick } from './replay-pick.ts'
import type { ReplayChoice } from './replay-player.ts'
import { entryOf, GEN5_REPLAYS, replayOptions } from './replays.ts'

export interface ReplayControls extends Pick<ReplayPick, 'choice' | 'near' | 'open' | 'turned'> {
  /** False when the link or file waited for brought no replay (own-replay.ts). */
  settled: () => Promise<boolean>
  /** Holds the replay and the side still while a start runs, and lets go when it fails. */
  hold: (held: boolean) => void
  /** The replay failed before the run could take another one: the line asks for a reload. */
  stranded: () => void
  /** Takes the controls off the live page. */
  hide: () => void
  /** Shows the picker's replay: a browser may restore its value on a reload, without an event. */
  show: () => void
}

/** The elements of index.html; a missing one leaves its control out. */
function elements() {
  return {
    picker: document.querySelector<HTMLSelectElement>('#replay'),
    flip: document.querySelector<HTMLButtonElement>('#flip'),
    form: document.querySelector<HTMLFormElement>('#replay-form'),
    input: document.querySelector<HTMLInputElement>('#replay-input'),
    load: document.querySelector<HTMLButtonElement>('#replay-load'),
    file: document.querySelector<HTMLInputElement>('#replay-file'),
    zone: document.querySelector<HTMLElement>('#replay-drop'),
    note: heldNote(document.querySelector<HTMLElement>('#held-note')),
    beside: document.querySelector<HTMLElement>('#beside'),
  }
}

type Elements = ReturnType<typeof elements>

/** The one place that closes and opens the choice of a replay: the picker, the link form and the
 * file field, whose drop box rests with it, with the line that says why. The button's own state is
 * the pick's (replay-pick.ts). */
function disable({ picker, input, load, file, note }: Elements, off: boolean): void {
  note.hold(off)
  for (const control of [picker, input, load, file]) {
    if (!control) continue
    control.disabled = off
    if (off) control.setAttribute('aria-describedby', 'held-note')
    else control.removeAttribute('aria-describedby')
  }
}

/** The run takes another replay from here on, and none is no replay to change to. */
function openInRun(page: Elements): void {
  disable(page, false)
  const none = page.picker?.options[0]
  if (none) none.disabled = true
}

function hideChoice({ picker, form, zone }: Elements): void {
  if (picker?.parentElement) picker.parentElement.hidden = true
  if (form) form.hidden = true
  if (zone) zone.hidden = true
}

/** In a run the picker names the replay that runs, also after a pick that brought none. */
function namesRunning(picker: HTMLSelectElement | null, side: ReplayPick) {
  return async (choice: ReplayChoice | undefined): Promise<boolean> => {
    const shown = await side.pick(choice)
    const held = side.choice()
    if (picker && side.running() && held) picker.selectedIndex = entryOf(held)
    return shown
  }
}

/** Marks the replay shown as the one before while a link, a file or a build is on its way. */
function busyMarks(beside: HTMLElement | null) {
  const busy = { load: false, build: false }
  const mark = (part: keyof typeof busy) => (on: boolean) => {
    busy[part] = on
    beside?.setAttribute('aria-busy', String(busy.load || busy.build))
  }
  return { load: mark('load'), build: mark('build') }
}

/** The file field and the drop zone: each hands its file to `take`. */
function wireFiles({ file, zone }: Elements, take: (file: File) => void): void {
  file?.addEventListener('change', () => {
    const picked = file.files?.[0]
    if (picked === undefined) return
    // So the same file picked again fires a change; the file stays in the tab.
    file.value = ''
    take(picked)
  })
  wireDrop(zone, () => file?.disabled === false, take)
}

/** Holds the replay and the side still while a start runs, and lets go when it fails. */
function holds(page: Elements, side: ReplayPick) {
  return (held: boolean): void => {
    disable(page, held)
    if (held) side.lock()
    else side.unlock()
  }
}

export function replayControls(
  deps: Pick<PickDeps, 'buildFiles' | 'say' | 'show' | 'inRun' | 'change' | 'changed'>,
): ReplayControls {
  const page = elements()
  const { picker, flip, form, input } = page
  const { say } = deps
  const marks = busyMarks(page.beside)
  for (const { value, text } of replayOptions()) picker?.add(new Option(text, value))
  const side = replayPick({
    ...deps,
    near: nearChoice(() => sessionStorage),
    flippable: (on) => {
      if (flip) flip.disabled = !on
    },
    busy: marks.build,
  })
  const pick = namesRunning(picker, side)
  const own = ownReplay({
    fetchJson,
    say,
    pick,
    busy: marks.load,
    running: side.running,
    taken: () => {
      // In a run the picker follows once the replay took the run.
      if (picker && !side.running()) picker.selectedIndex = -1
    },
  })
  const show = () => {
    own.drop()
    const choice = GEN5_REPLAYS.find(({ id }) => id === picker?.value)
    void guardPick(() => pick(choice), say)
  }
  picker?.addEventListener('change', show)
  flip?.addEventListener('click', () => void guardPick(() => side.flip(), say))
  form?.addEventListener('submit', (event) => {
    event.preventDefault()
    void own.link(input?.value ?? '')
  })
  wireFiles(page, (file) => void own.file(file))
  guardGame(document.querySelector('#game'))
  return {
    choice: side.choice,
    near: side.near,
    open: () => {
      side.open()
      openInRun(page)
    },
    turned: side.turned,
    stranded: page.note.stranded,
    settled: own.settled,
    show,
    hold: holds(page, side),
    hide: () => {
      hideChoice(page)
    },
  }
}
