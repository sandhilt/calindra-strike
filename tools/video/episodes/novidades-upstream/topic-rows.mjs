// The side topic list shows a topic only once the video reaches it, so it never gives away what comes next.
// Pure functions, no DOM: the overlay draws what these return.

const ARRIVE_S = 0.45 // seconds a row takes to slide in
const FIRST_ROW_DELAY_S = 0.4 // a chapter's first topic waits for its chapter card to settle
const NEXT_ROW_DELAY_S = 0.1

// The rows of a chapter told so far, the current one last.
export function visibleRows(rows, cur) {
  return rows.slice(0, cur + 1)
}

// 0 before the row has arrived, 1 once it has slid in (ease-out cubic).
export function arrivalProgress(t, topicStart, index) {
  const delay = index === 0 ? FIRST_ROW_DELAY_S : NEXT_ROW_DELAY_S
  const x = Math.min(1, Math.max(0, (t - topicStart - delay) / ARRIVE_S))
  return 1 - Math.pow(1 - x, 3)
}
