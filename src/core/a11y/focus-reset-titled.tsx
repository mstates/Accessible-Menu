"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

// The branch listen-focus only, round 2 (Q-155), never merged: the fourth
// shape of the focus reset, chosen at /listen and never the default. Round
// 1 heard that a named stop puts VoiceOver's cursor inside the page, and
// that with "Top of page" as its name no one hears which page arrived
// (Michael, December 2, 2026). Here the stop's words are the page's own
// title, so the one thing said on arrival is where the owner is. The
// markup is round 1's named stop, so the words are the one thing that
// differs.
//
// The title can come after the page. Next streams a page's metadata in a
// boundary of its own, which can commit later than the rest (Architecture's
// register, entry 8), so on a path change head may still hold the old
// page's title. A stop focused then would say the page the owner just
// left. So:
//
// - Whether the new title is here is read inside the commit that changes
//   the path, in a layout effect, before the watch on head below can run.
// - When it is, its words are written to the stop and the stop takes
//   focus at once, in the effect after the commit, as round 1's named stop
//   does.
// - When it is not, the empty stop takes focus at once, so the next Tab is
//   the skip link at every instant, and the titled stop takes focus in the
//   commit that brings the title, unless focus has moved since. There is
//   no timer. If the title never changes, this is today's shape.
//
// The stop's words are written to the element, never rendered, so they are
// the title that is in head at that instant and not the one a render saw.
// Both stops sit before the skip link.
type Arrival = "none" | "now" | "wait" | "waiting";

export function TitledReset() {
  const pathname = usePathname();
  const previous = useRef(pathname);
  const empty = useRef<HTMLDivElement>(null);
  const titled = useRef<HTMLDivElement>(null);
  // The title the stop holds.
  const held = useRef("");
  // "now": the title came with the page, and the effect focuses the titled
  // stop. "wait": it did not, and the effect focuses the empty stop.
  // "waiting": the empty stop has focus and the watch moves it on.
  const arrival = useRef<Arrival>("none");

  useLayoutEffect(() => {
    const stop = titled.current;
    if (!stop) return;
    const title = document.title;
    if (previous.current === pathname) {
      held.current = title;
      stop.textContent = title;
      return;
    }
    previous.current = pathname;
    if (title !== "" && title !== held.current) {
      held.current = title;
      stop.textContent = title;
      arrival.current = "now";
    } else {
      arrival.current = "wait";
    }
  }, [pathname]);

  useEffect(() => {
    if (arrival.current === "now") {
      arrival.current = "none";
      titled.current?.focus({ preventScroll: true });
    } else if (arrival.current === "wait") {
      arrival.current = "waiting";
      empty.current?.focus({ preventScroll: true });
    }
  }, [pathname]);

  useEffect(() => {
    const watch = new MutationObserver(() => {
      const stop = titled.current;
      const title = document.title;
      if (!stop || title === held.current) return;
      held.current = title;
      stop.textContent = title;
      if (title === "") return;
      if (arrival.current === "wait") {
        arrival.current = "now";
      } else if (arrival.current === "waiting") {
        arrival.current = "none";
        if (document.activeElement === empty.current) {
          stop.focus({ preventScroll: true });
        }
      }
    });
    watch.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => watch.disconnect();
  }, []);

  return (
    <>
      <div
        ref={empty}
        tabIndex={-1}
        data-focus-reset
        className="outline-none"
      />
      <div
        ref={titled}
        tabIndex={-1}
        data-focus-reset
        className="sr-only outline-none"
      />
    </>
  );
}
