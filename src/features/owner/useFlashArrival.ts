"use client";

import { useEffect, type RefObject } from "react";

// A flash's dismiss button keeps the focus its served autofocus gave it
// (D-214, Q-185). In Chrome with VoiceOver on the Mac a flash's load said
// only "main": Chrome ran the autofocus, and about 90 ms after the page
// woke VoiceOver moved focus to main, the one thing between the top of the
// page and the button that can hold it. Seen in the listening branch's
// record on December 2, 2026, and heard fixed by this watch the same day:
// "Dismiss this message, button, Success, region", with Safari on the Mac
// and on the iPhone saying what they said before.
//
// For FLASH_KEPT_FOR_MS after the flash mounts, or until the owner's first
// key or pointer press, when focus is on nothing, the body, or main, as the
// page wakes or on arriving there, focus goes to the dismiss button, at
// once and one time only. Focus resting on main is lost focus by the Focus
// rule's own test (D-244). A press ends the watch, since nothing moves
// focus after the owner has moved on; VoiceOver's own keys never reach the
// page, so its landing on main is not taken for the owner's. The watch
// stays as long as it was heard: the move to main comes after the page
// wakes, so one focus at hydration would be undone.
export const FLASH_KEPT_FOR_MS = 2000;

export function useFlashArrival(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const section = ref.current;
    const button = section?.querySelector("button");
    if (!section || !button) return;
    const main = section.closest("main");
    let over = false;
    function lost() {
      const active = document.activeElement;
      return active === null || active === document.body || active === main;
    }
    function end() {
      over = true;
      window.clearTimeout(timer);
      document.removeEventListener("focusin", place);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", end, true);
      document.removeEventListener("pointerdown", end, true);
    }
    function place() {
      if (over || !button?.isConnected || !lost()) return;
      end();
      button.focus();
    }
    // Focus that leaves for nothing fires no focusin, so it is read a turn
    // later, once the browser has settled where focus is.
    function onFocusOut(event: FocusEvent) {
      if (event.relatedTarget === null) window.setTimeout(place, 0);
    }
    const timer = window.setTimeout(end, FLASH_KEPT_FOR_MS);
    document.addEventListener("focusin", place);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("keydown", end, true);
    document.addEventListener("pointerdown", end, true);
    place();
    return end;
  }, [ref]);
}
