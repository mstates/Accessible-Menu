import { useSyncExternalStore } from "react";

// The listening seam of the branch listen-focus (D-244's line 2, D-250).
// This branch is never merged: it holds candidates to hear, and Michael's
// ear picks. Two of the four listens need real pages, a link press (Q-155)
// and a page load that brings a flash (Q-185), so the candidate is chosen
// on the page at /listen and kept in this browser's local storage, where
// it survives a link press, a full page load, and the new tab a sign-in
// link opens. Nothing chosen means today's shape, and the served HTML is
// today's either way: the choice is read in the browser, after hydration.
//
// The focus record is Q-185's witness. Reading the code could not say what
// puts focus on main in Chrome with VoiceOver, so every flash that arrives
// on this branch notes what held focus as the page woke and each move of
// focus for three seconds after, and /listen shows the last one.

export const RESET_SHAPES = ["today", "named", "named-late", "titled"] as const;
export type ResetShape = (typeof RESET_SHAPES)[number];

export const FLASH_SHAPES = ["today", "kept"] as const;
export type FlashShape = (typeof FLASH_SHAPES)[number];

const RESET_KEY = "listen-reset";
const FLASH_KEY = "listen-flash";
const RECORD_KEY = "listen-flash-record";

// What one line of the record says: what held focus as the page woke,
// focus arriving somewhere, focus leaving for nothing, the candidate's own
// move, and the owner's first key or pointer press.
export type FocusEntry = {
  ms: number;
  kind: "start" | "in" | "out" | "moved" | "key" | "pointer";
  target: string;
};

export type FocusRecord = {
  path: string;
  shape: FlashShape;
  visibility: string;
  focused: boolean;
  entries: FocusEntry[];
};

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

// Storage can be closed to a page, in a private window or by a setting. A
// read then answers nothing and a write is dropped, so the page keeps
// today's shape.
function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    return;
  }
  for (const listener of listeners) listener();
}

export function readResetShape(): ResetShape {
  const stored = read(RESET_KEY);
  return RESET_SHAPES.find((shape) => shape === stored) ?? "today";
}

export function readFlashShape(): FlashShape {
  const stored = read(FLASH_KEY);
  return FLASH_SHAPES.find((shape) => shape === stored) ?? "today";
}

export function writeResetShape(shape: ResetShape): void {
  write(RESET_KEY, shape);
}

export function writeFlashShape(shape: FlashShape): void {
  write(FLASH_KEY, shape);
}

export function writeFlashRecord(record: FocusRecord): void {
  write(RECORD_KEY, JSON.stringify(record));
}

// The server's answer, and the first render's in the browser, is today's
// shape, so hydration matches whatever is stored.
export function useResetShape(): ResetShape {
  return useSyncExternalStore(subscribe, readResetShape, () => "today");
}

export function useFlashShape(): FlashShape {
  return useSyncExternalStore(subscribe, readFlashShape, () => "today");
}

// The record as it is stored, a string, so the snapshot is the same value
// until it changes; the page parses it.
export function useFlashRecordText(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read(RECORD_KEY),
    () => null,
  );
}
