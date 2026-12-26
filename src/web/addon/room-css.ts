// How the button and the frame look in Showdown's page (#247). Showdown's rooms and bars stand at
// z-index 12 and below, its popups at 20 and its tooltips at 50: ours stand between them. A border
// of one width is always there, so the game keeps its size when the keys come and go.
import { SENTENCE } from './room-place'

export const ROOM_CSS = `
#irv-play {
  position: fixed; z-index: 14; margin: 0; padding: 6px 10px; transform-origin: top left;
  white-space: nowrap; font: 600 13px system-ui, sans-serif; color: #fff; cursor: pointer;
  background: #2f6fd6; border: 1px solid #1d4d9b; border-radius: 6px;
}
#irv-play:hover { background: #2660be; }
/* The sentence in the button's place wraps between the HP bars (room-place.ts). */
#irv-play:disabled {
  width: ${String(SENTENCE.width)}px; line-height: ${String(SENTENCE.line)}px; white-space: normal;
  text-align: left; cursor: default; background: #4a525c; border-color: #2c3238;
}
#irv-play:focus-visible, #irv-room button:focus-visible { outline: 3px solid #ffd34d; }
#irv-room {
  position: fixed; z-index: 15; box-sizing: border-box; overflow: hidden;
  background: #14181c; border: 2px solid #14181c;
}
#irv-room.irv-keys { border-color: #ffd34d; }
/* Showdown's info box that nobody hovers for (room-info-box.ts). Showdown appends the box to the
   body at each opening, so it follows our frame there. */
#irv-room.irv-shown:not(.irv-hover) ~ #tooltipwrapper:not(.tooltip-locked) {
  visibility: hidden;
}
#irv-room iframe { display: block; width: 100%; height: 100%; border: 0; }
#irv-room .irv-words:not([hidden]) {
  position: absolute; inset: 0; padding: 0 40px; display: flex; flex-wrap: wrap; gap: 10px;
  align-content: center; justify-content: center;
}
#irv-room .irv-words p {
  flex: 0 0 100%; margin: 0; text-align: center;
  font: 15px/1.4 system-ui, sans-serif; color: #e8e8e8;
}
#irv-room .irv-words button:not([hidden]) {
  padding: 6px 12px; font: 14px system-ui, sans-serif; color: #14181c; cursor: pointer;
  background: #e8e8e8; border: 1px solid #e8e8e8; border-radius: 6px;
}
#irv-room .irv-words button[hidden] { display: none; }
`
