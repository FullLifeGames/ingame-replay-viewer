#ifndef GUARD_REPLAY_LIVE_H
#define GUARD_REPLAY_LIVE_H

// What the page reads of live play (#191) and writes to it: the byte offsets of struct ReplayLive
// in gReplayLive, which replay_interpreter.h checks beside the struct, and the values of its
// state and end. Plain C with no game header, as replay_progress.h, so the page reads the defines
// (src/web/wasm/live.ts). Keep each value a plain number.
//
// CHOOSE (replay_stream.h) opens the near left battler's own menus. The op numbers its menus from
// 1 in `menu`. While one is open (`state` OPEN) the page may close it by writing that number into
// `close`. When the menu ends, the op writes `end`, `slot` and `tera` first and `state` ENDED
// last, so a reader that sees ENDED sees the pick.

#define REPLAY_LIVE_OFFSET_MENU  0 // u16: the number of the last CHOOSE that opened a menu, 0 before the first
#define REPLAY_LIVE_OFFSET_CLOSE 2 // u16: written by the page, the number of the menu to close
#define REPLAY_LIVE_OFFSET_STATE 4 // u8: REPLAY_LIVE_STATE_*
#define REPLAY_LIVE_OFFSET_END   5 // u8: REPLAY_LIVE_END_*
#define REPLAY_LIVE_OFFSET_SLOT  6 // u8: a move's place 0 to 3, or the party slot 0 to 5
#define REPLAY_LIVE_OFFSET_TERA  7 // u8: the move was picked with Tera
#define REPLAY_LIVE_SIZE         8

// Frames a menu has been open before a close word acts: the controller sets its cursors up a few
// frames after the command. Each phase of CHOOSE counts from its own command.
#define REPLAY_LIVE_CLOSE_MIN_AGE 8

#define REPLAY_LIVE_STATE_IDLE  0
#define REPLAY_LIVE_STATE_OPEN  1
#define REPLAY_LIVE_STATE_ENDED 2

#define REPLAY_LIVE_END_NONE   0
#define REPLAY_LIVE_END_MOVE   1
#define REPLAY_LIVE_END_SWITCH 2
#define REPLAY_LIVE_END_BAG    3
#define REPLAY_LIVE_END_RUN    4
#define REPLAY_LIVE_END_CLOSED 5

#endif // GUARD_REPLAY_LIVE_H
