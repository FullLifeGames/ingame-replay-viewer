// The Gen 5 page's elements that choose its replay: the picker of test replays (#111), the button
// "Watch from the other side" (#220) and the form "Replay link or ID" (own-replay.ts), wired to the
// page's pick (replay-pick.ts). The e2e covers them, since Node specs have no DOM.
import { fetchJson } from '../fetch.ts'
import { nearChoice } from './near-choice.ts'
import { ownReplay } from './own-replay.ts'
import { guardPick } from './pick-guard.ts'
import { type PickDeps, replayPick, type ReplayPick } from './replay-pick.ts'
import { GEN5_REPLAYS, replayOptions } from './replays.ts'

export interface ReplayControls extends Pick<ReplayPick, 'choice' | 'near'> {
  /** Resolves once a link's load in hand is over. */
  settled: () => Promise<void>
  /** Holds the replay and the side still while a start runs, and lets go when it fails. */
  hold: (held: boolean) => void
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
  }
}

type Elements = ReturnType<typeof elements>

/** Turns the picker and the form off while a start runs. */
function disable({ picker, input, load }: Elements, off: boolean): void {
  for (const control of [picker, input, load]) if (control) control.disabled = off
}

export function replayControls(
  deps: Pick<PickDeps, 'buildFiles' | 'say' | 'show'>,
): ReplayControls {
  const page = elements()
  const { picker, flip, form, input } = page
  const { say } = deps
  for (const { value, text } of replayOptions()) picker?.add(new Option(text, value))
  const side = replayPick({
    ...deps,
    near: nearChoice(() => sessionStorage),
    flippable: (on) => {
      if (flip) flip.disabled = !on
    },
  })
  const own = ownReplay({
    fetchJson,
    say,
    pick: side.pick,
    taken: () => {
      if (picker) picker.selectedIndex = -1
    },
  })
  const show = () => {
    own.drop()
    const choice = GEN5_REPLAYS.find(({ id }) => id === picker?.value)
    void guardPick(() => side.pick(choice), say)
  }
  picker?.addEventListener('change', show)
  flip?.addEventListener('click', () => void guardPick(() => side.flip(), say))
  form?.addEventListener('submit', (event) => {
    event.preventDefault()
    void own.link(input?.value ?? '')
  })
  return {
    choice: side.choice,
    near: side.near,
    settled: own.settled,
    show,
    hold: (held) => {
      disable(page, held)
      if (held) {
        own.drop()
        side.lock()
      } else side.unlock()
    },
    hide: () => {
      if (picker?.parentElement) picker.parentElement.hidden = true
      if (form) form.hidden = true
    },
  }
}
