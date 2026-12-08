import { holdState } from "@/core/a11y/fragment-state";
import { SUMMARY_JUMP_WAIT_MS } from "./form-focus";

// A summary entry's press (Q-183, D-255), out of the component so it runs
// with no page under it and a unit test can hold it. The press stops the
// browser's own jump and waits SUMMARY_JUMP_WAIT_MS; then the page's own
// address is replaced with the same address plus the field's id as its
// fragment, so the browser moves focus to the field itself, and history
// gains no entry. Nothing here calls focus.
//
// What keeps it safe. The jump is made only if the pressed link is still
// on the page, the field is still on the page, and focus is where the
// press left it: on what held it at the press, on the link, on the body,
// or on nothing. So it never follows an owner who moved on, and a summary
// that went away during the wait takes its jump with it; on the pages
// whose summary hides by drawing nothing and stays mounted, the link
// leaving the page is the only sign there is. One jump waits at a time: a
// second press drops the first, and so does drop(), which the summary
// calls when it unmounts. And history's state, which Chromium and Firefox
// drop when an address is replaced with a fragment, is held across the
// jump and put back (fragment-state.ts).

type Press = {
  preventDefault(): void;
  currentTarget: Element;
};

export type SummaryJump = {
  press(event: Press, fieldId: string): void;
  drop(): void;
};

export function summaryJump(): SummaryJump {
  let waiting: number | null = null;

  function drop() {
    if (waiting !== null) window.clearTimeout(waiting);
    waiting = null;
  }

  function press(event: Press, fieldId: string) {
    if (!document.getElementById(fieldId)) return;
    event.preventDefault();
    drop();
    const link = event.currentTarget;
    const held = document.activeElement;
    waiting = window.setTimeout(() => {
      waiting = null;
      if (!link.isConnected) return;
      if (!document.getElementById(fieldId)) return;
      const now = document.activeElement;
      const stayed =
        now === null || now === document.body || now === held || now === link;
      if (!stayed) return;
      const address = new URL(window.location.href);
      address.hash = fieldId;
      const putBack = holdState();
      window.location.replace(address.href);
      putBack();
    }, SUMMARY_JUMP_WAIT_MS);
  }

  return { press, drop };
}
