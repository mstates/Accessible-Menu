// How long a target that has just been drawn waits before it takes focus
// (D-136, D-241, D-244): a dialog's first stop, the error summary's
// heading, and the stop a link press names with the page's title (D-259).
// Safari with VoiceOver does not follow a focus placed in the instant its
// target appears; a tenth of a second later it does, in every browser, and
// what was being said is not cut off. A timer chosen by ear on Michael's
// VoiceOver pass of October 5, 2026: change it only after listening again.
//
// It lives here so that core and ui read one number: ui may take a pure
// value from core, and core takes nothing from ui (Q-229). Pure.
export const FIRST_FOCUS_WAIT_MS = 100;
