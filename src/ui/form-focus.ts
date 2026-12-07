// Where focus goes after a Save finds problems or the server refuses it
// (D-229, Primer's form validation): with this many problems or more, the
// summary, since its links are the quickest way through them; with fewer,
// the first invalid field, where the fix is typed; after a failure the
// server answered, the summary, where the failure sentence sits. Pure: no
// React, no network.
export const SUMMARY_FROM = 3;

// How long a summary entry's press waits before the address takes the
// field's id and the browser moves focus there (Q-183). Chosen by ear on
// December 2 and 5, 2026, with VoiceOver: on the iPhone a move made in the
// press, or 100 ms after it, was silent, and one made 700 ms after it was
// heard. It is heard again on each release, and changed only by ear.
export const SUMMARY_JUMP_WAIT_MS = 700;

export type FocusTarget = "summary" | "field" | null;

export function focusTarget(problems: number, failure: boolean): FocusTarget {
  if (failure) return "summary";
  if (problems === 0) return null;
  return problems >= SUMMARY_FROM ? "summary" : "field";
}
