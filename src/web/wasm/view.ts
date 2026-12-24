// The viewer's DOM: the elements of index.html and what main.ts shows in them.
// The replay controls and the list come from replay-view.ts, as on the emulator page; the panel
// and the team list are the viewer's own.
import { findTurnRow } from '../turn-row'
import type { ReplayPlace, ReplaySummary } from '../replay-choice'
import {
  findReplayView,
  fitDetails,
  element as pageElement,
  showFailure,
  showLine,
  showCounts,
  showOnly,
  showVisitorLine,
} from '../replay-view'
import { countsShown, type PanelText, type StatusLine } from '../status'
import { TEAM_SIDES, type TeamMember, teamLists } from '../teams'
import type { VisitorLine } from '../visitor'
import type { PauseButton } from './pause'
import { SPEEDS, type Speed } from './protocol'

const PAGE = 'index.html'

const element = <T extends HTMLElement>(id: string, type: new () => T): T =>
  pageElement(PAGE, id, type)

const isSpeed = (value: string): value is Speed => (SPEEDS as readonly string[]).includes(value)

const PANEL_LINES = ['far', 'near', 'turn'] as const

/**
 * Writes the panel's lines (#58) as text, never as markup: the names come from other people's
 * replays. A line that did not change stays, so the loop writes once per change.
 */
function findPanel(): (text: PanelText) => void {
  const lines = PANEL_LINES.map(
    (key) => [key, element(`panel-${key}`, HTMLParagraphElement)] as const,
  )
  return (text) => {
    for (const [key, line] of lines) {
      if (line.textContent !== text[key]) line.textContent = text[key]
    }
  }
}

/**
 * The Pause button (#57), the call that shows its label and state, and the one that focuses it.
 * The loop calls the first on each frame, so it writes only a change.
 */
function findPause() {
  const pause = element('pause', HTMLButtonElement)
  return {
    pause,
    showPause: ({ label, disabled }: PauseButton): void => {
      if (pause.textContent !== label) pause.textContent = label
      if (pause.disabled !== disabled) pause.disabled = disabled
    },
    /** Moves the focus to Pause; a disabled button takes no focus, so it enables it first. */
    focusPause: (): void => {
      pause.disabled = false
      pause.focus()
    },
  }
}

/** A Pokémon of the team list: its line, then its set's lines (#168), each as text. */
function memberItem({ text, set = [] }: TeamMember): HTMLLIElement {
  const lines = set.map((line) =>
    Object.assign(document.createElement('span'), { className: 'set-line', textContent: line }),
  )
  const item = document.createElement('li')
  item.append(text, ...lines)
  return item
}

/**
 * The team list under the game (#87): each side's heading and Pokémon, written as text, never as
 * markup, since the names come from other people's replays. A replay without Team Preview hides it.
 */
function findTeams(): (summary: ReplaySummary) => void {
  const section = element('teams', HTMLElement)
  const columns = TEAM_SIDES.map((side) => ({
    heading: element(`teams-${side}`, HTMLParagraphElement),
    members: element(`teams-${side}-members`, HTMLOListElement),
  }))
  return (summary) => {
    const lists = teamLists(summary)
    section.hidden = lists === undefined
    columns.forEach(({ heading, members }, at) => {
      heading.textContent = lists?.[at]?.heading ?? ''
      members.replaceChildren(...(lists?.[at]?.members ?? []).map(memberItem))
    })
  }
}

/** A run as "Details" counts it: the summary of the replay it plays; the hook's run has none. */
interface CountedRun {
  readonly summary: ReplaySummary | undefined
  readonly failure?: string | undefined
}

/**
 * The shared replay view with the team list; the panel reads the summary it showed last. "Details"
 * keeps the counts of the run that started last until the next Start, or until a pick after its stop
 * (countsShown, #129, #200).
 */
function findTeamsReplayView() {
  let run: CountedRun | undefined
  const replayView = findReplayView(PAGE, (summary) => countsShown(summary, run))
  const showTeams = findTeams()
  const turnRow = findTurnRow()
  return {
    ...replayView,
    ...turnRow,
    showReplay: (summary: ReplaySummary): void => {
      replayView.showReplay(summary)
      showTeams(summary)
      turnRow.limitTurn(summary.lastTurn)
      turnRow.enableTurn()
    },
    /** Notes the run that began and shows its counts under "Details". */
    showRun: (started: CountedRun): void => {
      run = started
      showCounts(PAGE, countsShown(replayView.shownReplay(), run))
    },
  }
}

/** The page's controls, and the calls that show the run's state. */
export function findWasmView() {
  const progress = element('progress', HTMLParagraphElement)
  const speeds = element('speed', HTMLFieldSetElement)
  const checkedSpeed = (): Speed => {
    const value = speeds.querySelector<HTMLInputElement>('input:checked')?.value ?? '1x'
    return isSpeed(value) ? value : '1x'
  }
  return {
    ...findTeamsReplayView(),
    dump: element('dump', HTMLInputElement),
    replayFile: element('replay-file', HTMLInputElement),
    replayDrop: element('replay-drop', HTMLParagraphElement),
    start: element('start', HTMLButtonElement),
    restart: element('restart', HTMLButtonElement),
    ...findPause(),
    canvas: element('screen', HTMLCanvasElement),
    speed: checkedSpeed,
    /** Checks the radio of `speed`, as when the page leaves fast at END; fires no change. */
    showSpeed: (speed: Speed): void => {
      const radio = speeds.querySelector<HTMLInputElement>(`input[value="${speed}"]`)
      if (radio !== null) radio.checked = true
    },
    onSpeed: (handler: (speed: Speed) => void): void => {
      speeds.addEventListener('change', () => {
        handler(checkedSpeed())
      })
    },
    /** Hides everything but `shown`, for a browser that cannot run the worker. */
    showOnly: (shown: VisitorLine): void => {
      showOnly(PAGE, shown)
    },
    /** A line of the page's own, with the words its "Details" holds, if any. */
    status: (line: string | StatusLine): void => {
      showLine(PAGE, line)
    },
    visitorLine: (shown: VisitorLine): void => {
      showVisitorLine(PAGE, shown)
    },
    /** A failure's visitor line; a run's failure names the place of the pick it plays. */
    failure: (error: unknown, place?: ReplayPlace): void => {
      showFailure(PAGE, error, place)
    },
    panel: findPanel(),
    /** The run's numbers for the developer, under "Details" (#59). */
    progress: (line: string): void => {
      if (progress.textContent === line) return
      progress.textContent = line
      fitDetails(progress)
    },
  }
}

export type WasmView = ReturnType<typeof findWasmView>
