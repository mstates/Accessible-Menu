"use client";

import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { FIRST_FOCUS_WAIT_MS } from "./first-focus-wait";

// Focus on page change (D-97), and the link press's stop (D-259).
//
// A client-side navigation does not put a reader at the top of the new
// page the way a full page load does. Next's router leaves focus where it
// was (next 16.4.6, layout-router.js: its scroll handler "intentionally
// leaves focus untouched"), the pressed link is usually gone with its page,
// and the first Tab then starts from wherever the browser kept its place.
// So on every path change after the first render, a link press, Back, or
// Forward, two things happen, in this order.
//
// At once, an empty element at the very start of the body takes focus,
// before the skip link: no text, no role, no visible outline, no scroll.
// The next Tab is the skip link at every instant, as after a full page
// load. This is D-97, unchanged, and the element is the one marked
// data-focus-reset.
//
// Then a second stop, right after it and still before the skip link, is
// drawn with the new page's title, and FIRST_FOCUS_WAIT_MS later it takes
// focus, so a screen reader says the title and reads on from the top
// (D-244's line 2, a link press; Q-155, Q-217). VoiceOver passes over an
// element with no text and no role, so the empty stop alone left its
// cursor where the pressed link was. It takes two elements, because a
// reader speaks on a focus event: focusing the element that already holds
// focus fires none, and a blur before a second focus passes through the
// body, which is lost focus (D-244). The wait is the dialog's (D-136): the
// words are drawn by the same render, and Safari with VoiceOver does not
// follow a focus placed in that instant.
//
// The titled stop is on the page only while it holds words, so a fresh
// load of any page has no such element and reads as it did before this
// stop existed. The rules:
//
// - The words are the page's own title, read from the document. A title
//   can come in the commit that changes the path or after it (Next streams
//   a page's metadata in a boundary of its own; Architecture's register,
//   entry 8), and the stop waits for it with no timer. Head's title is
//   taken for the arriving page's when it differs from the one head last
//   held, or when head last held it on this same path. The second half
//   covers two orders of events: the watch on head reading the new title a
//   moment before the path's own effect runs, as on a diner page, and a
//   Back to a page before the page in between had brought its own title.
//   The watch keeps the held title current, so a title that changes on one
//   page, the error page's or a rename's, is never taken for an arrival.
//   An empty title is never a title. So the stop is never named with the
//   page just left, and a page whose title is the same words as the page
//   left names nothing.
// - The titled stop takes focus only from the empty stop. If focus has
//   moved since the path changed, it does not take it (the Focus rule's
//   line 1) and it leaves the page.
// - When focus leaves the titled stop it leaves the page. A window that
//   only lost focus keeps it.
// - It is keyed by the path, so the render that changes the path again
//   takes it away with its words.
//
// While the stop holds its words axe reports it under its region rule,
// text outside a landmark, and reports nothing once focus has left it
// (D-259; tests/local/link-press-stop.spec.ts shows both).
//
// Changes to only the query or the hash do not change the pathname, so
// ?checkout and in-page section links keep their own focus. Pages that
// place focus on purpose do so on state or query changes, never on a path
// change, so this never takes focus from them.

type Name = (words: string) => void;

export function FocusReset() {
  const pathname = usePathname();
  const previous = useRef(pathname);
  const empty = useRef<HTMLDivElement>(null);
  // The path now, for the watch on head.
  const path = useRef(pathname);
  // The title head last held, and the path it was held on.
  const held = useRef({ title: "", path: pathname });
  // Whether an arrival still waits for its title.
  const waiting = useRef(false);
  // The titled stop's own way to be named, while it is mounted.
  const name = useRef<Name | null>(null);
  const register = useCallback((next: Name | null) => {
    name.current = next;
  }, []);

  // Reads head's title, and names the stop when it is the arriving page's.
  const settle = useCallback(() => {
    const title = document.title;
    if (title === "") return;
    if (title === held.current.title && held.current.path !== path.current) {
      return;
    }
    held.current = { title, path: path.current };
    if (!waiting.current) return;
    waiting.current = false;
    // A title that lands after focus has moved names nothing.
    if (document.activeElement !== empty.current) return;
    name.current?.(title);
  }, []);

  useLayoutEffect(() => {
    path.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    empty.current?.focus({ preventScroll: true });
    waiting.current = true;
    settle();
  }, [pathname, settle]);

  useEffect(() => {
    held.current = { title: document.title, path: path.current };
    const watch = new MutationObserver(settle);
    watch.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => watch.disconnect();
  }, [settle]);

  return (
    <>
      <div
        ref={empty}
        tabIndex={-1}
        data-focus-reset
        className="outline-none"
      />
      <TitledStop key={pathname} emptyRef={empty} register={register} />
    </>
  );
}

function TitledStop({
  emptyRef,
  register,
}: {
  emptyRef: RefObject<HTMLDivElement | null>;
  register: (name: Name | null) => void;
}) {
  const [words, setWords] = useState<string | null>(null);
  const stop = useRef<HTMLDivElement>(null);

  // A layout effect, so the stop of the page that has just arrived can be
  // named by that same commit's title.
  useLayoutEffect(() => {
    register(setWords);
    return () => register(null);
  }, [register]);

  useEffect(() => {
    if (words === null) return;
    const timer = window.setTimeout(() => {
      const active = document.activeElement;
      if (active === emptyRef.current) {
        stop.current?.focus({ preventScroll: true });
      } else if (active !== stop.current) {
        setWords(null);
      }
    }, FIRST_FOCUS_WAIT_MS);
    function elsewhere() {
      const active = document.activeElement;
      if (active !== stop.current && active !== emptyRef.current) {
        setWords(null);
      }
    }
    // Focus that leaves for nothing fires no focusin, so it is read a turn
    // later, once the browser has settled where focus is.
    function onFocusOut(event: FocusEvent) {
      if (event.relatedTarget === null) window.setTimeout(elsewhere, 0);
    }
    document.addEventListener("focusin", elsewhere);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("focusin", elsewhere);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, [words, emptyRef]);

  if (words === null) return null;
  return (
    <div
      ref={stop}
      tabIndex={-1}
      data-focus-title
      className="sr-only outline-none"
    >
      {words}
    </div>
  );
}
