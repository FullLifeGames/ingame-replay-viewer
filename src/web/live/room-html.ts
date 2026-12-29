// The markup of a game's live page in Showdown's battle room (#247, #248): the bar above the game,
// and what stands over the game's place. Each game's page gets the same elements in the same order,
// so the focus and a screen reader go the same way in each. room-page.ts inserts them in the frame
// alone, and a page in a tab of its own holds none of them. The values are the page's own
// sentences, never text from outside, and stand in the markup as they are.

interface RoomNames {
  /** The game's name in the bar. */
  readonly name: string
  /** The sentence above the button that picks the game file. */
  readonly pickLine: string
  /** The address of the page's licences. */
  readonly licences: string
  /** The game has two views, and the bar the buttons that change them (room-views.ts). */
  readonly views?: object | undefined
}

const VIEW_BUTTONS = `
        <button id="room-view" type="button" hidden></button>
        <button id="room-stand" type="button" hidden></button>`

/** The player's choices: the views of a game that has them, and the size (room-size.ts). */
const choicesHtml = (views: boolean): string => `
      <div class="room-column room-choices">${views ? VIEW_BUTTONS : ''}
        <button id="room-size" type="button" hidden></button>
      </div>`

const barHtml = ({ name, licences, views }: RoomNames): string => `
    <header id="room-bar" hidden>
      <div class="room-column">
        <button
          id="room-name"
          type="button"
          aria-controls="room-kept"
          aria-expanded="false"
          disabled
        >
          ${name}
        </button>
        <a href="${licences}" target="_blank" title="Licences and source code">Licences</a>
      </div>
      <div id="room-lines"></div>${choicesHtml(views !== undefined)}
      <div class="room-column">
        <button id="room-back" type="button" disabled></button>
        <button
          id="room-not-shown"
          type="button"
          aria-controls="beside"
          aria-expanded="false"
          hidden
        ></button>
      </div>
      <div class="room-column">
        <button
          id="room-sound"
          type="button"
          title="Turn the sound off"
          aria-label="Turn the sound off"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M1 6h3l4-3v10l-4-3H1z" />
            <path class="on" d="M10.5 5.5q2 2.5 0 5M12.500 3.5q3.500 4.500 0 9" />
            <path class="muted" d="M10 6l5 4M15 6l-5 4" />
          </svg>
        </button>
        <button id="room-full" type="button" title="Full screen" aria-label="Full screen">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" />
          </svg>
        </button>
      </div>
    </header>`

const stageHtml = ({ pickLine }: RoomNames): string => `
      <div id="room-reading" hidden><p id="room-reading-line" role="status"></p></div>
      <div id="room-pick" hidden>
        <p>
          ${pickLine}
        </p>
        <button id="room-file" type="button">Pick your game file</button>
      </div>
      <div id="room-note" hidden><p role="status"></p></div>
      <section id="room-kept" aria-label="The game file">
        <p id="room-kept-line" role="status"></p>
        <button id="room-forget" type="button">Forget the game file</button>
      </section>`

/** `bar` comes first in the body, and `stage` stands in #stage before #beside. */
export const roomHtml = (names: RoomNames): { bar: string; stage: string } => ({
  bar: barHtml(names),
  stage: stageHtml(names),
})
