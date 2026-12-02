"use client";

import { useEffect, type RefObject } from "react";
import {
  readFlashShape,
  writeFlashRecord,
  type FocusEntry,
  type FocusRecord,
} from "@/core/a11y/listen";

// The branch listen-focus only (Q-185), never merged. In Chrome with
// VoiceOver on the Mac a flash's load said only "main", and one Tab reached
// the dismiss button: focus was resting on main, the one thing between the
// top of the page and the button that can hold it. Read in real Chrome
// alone on December 2, 2026, the served autofocus works: the button held
// focus at once and two seconds on. So something that comes with VoiceOver
// puts focus on main, before Chrome's first frame, which drops the
// autofocus for good, or after it.
//
// Two things happen here, on the load that brings a flash.
//
// The record, under either shape: what holds focus as the page wakes and
// every move of focus for three seconds, written as it goes, so /listen can
// show which of the two it was. It adds listeners and changes nothing.
//
// The candidate, "kept", chosen at /listen: for two seconds after the flash
// mounts, or until the owner's first key or pointer press, when focus is on
// nothing, the body, or main, as the page wakes or on arriving there, focus
// goes to the dismiss button, at once and one time only. Focus resting on
// main is lost focus by the Focus rule's own test (D-244). A press ends it,
// since an answer that arrives after the owner has moved on never moves
// focus; VoiceOver's own keys never reach the page, so its landing on main
// is not taken for the owner's.

const KEPT_FOR_MS = 2000;
const RECORDED_FOR_MS = 3000;

// A short name for an element in the record: its tag, then its accessible
// name's source when it has one, never a value typed into it.
function describe(element: Element | null): string {
  if (element === null) return "nothing";
  const tag = element.localName;
  if (tag === "body" || tag === "main") return tag;
  const name =
    element.getAttribute("aria-label") ??
    (tag === "input" || tag === "textarea"
      ? element.id
      : (element.textContent ?? "").trim().slice(0, 40));
  return name === "" ? tag : `${tag}, ${name}`;
}

export function useFlashArrival(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const section = ref.current;
    if (!section) return;
    const button = section.querySelector("button");
    const main = section.closest("main");
    const shape = readFlashShape();
    const record: FocusRecord = {
      path: window.location.pathname,
      shape,
      visibility: document.visibilityState,
      focused: document.hasFocus(),
      entries: [],
    };
    const note = (kind: FocusEntry["kind"], element: Element | null) => {
      record.entries.push({
        ms: Math.round(performance.now()),
        kind,
        target: describe(element),
      });
      writeFlashRecord(record);
    };

    let pressed = false;
    let placed = false;
    let keeping = shape === "kept";
    const lost = () => {
      const active = document.activeElement;
      return active === null || active === document.body || active === main;
    };
    const place = () => {
      if (!keeping || pressed || placed || !button || !lost()) return;
      placed = true;
      button.focus();
      note("moved", button);
    };

    const onFocusIn = (event: FocusEvent) => {
      note("in", event.target instanceof Element ? event.target : null);
      place();
    };
    // Focus that leaves for nothing fires no focusin, so it is read a turn
    // later, once the browser has settled where focus is.
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget !== null) return;
      const from = event.target instanceof Element ? event.target : null;
      window.setTimeout(() => {
        if (!lost()) return;
        note("out", from);
        place();
      }, 0);
    };
    const onKey = () => {
      if (pressed) return;
      pressed = true;
      note("key", null);
    };
    const onPointer = () => {
      if (pressed) return;
      pressed = true;
      note("pointer", null);
    };

    note("start", document.activeElement);
    place();
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer, true);
    const stop = () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer, true);
    };
    const keepTimer = window.setTimeout(() => {
      keeping = false;
    }, KEPT_FOR_MS);
    const recordTimer = window.setTimeout(stop, RECORDED_FOR_MS);
    return () => {
      window.clearTimeout(keepTimer);
      window.clearTimeout(recordTimer);
      stop();
    };
  }, [ref]);
}
