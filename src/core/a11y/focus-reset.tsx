"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { TitledReset } from "./focus-reset-titled";
import { useResetShape } from "./listen";

// The dialog's wait (D-136, D-241), FIRST_FOCUS_WAIT_MS in src/ui. Written
// again here, since core takes nothing from ui, and only on this branch.
const NAMED_WAIT_MS = 100;

// Focus on page change (D-97). A client-side navigation in Next does not
// reset focus the way a full page load does: Next calls focus() on the
// changed segment's first element, which is usually not focusable, so the
// browser keeps a starting point near the old content and the first Tab
// skips the header and the skip link. On every path change after the first
// render this focuses an empty element at the very start of the body, before
// the skip link: no text, no role, no visible outline, no scroll, so nothing
// is spoken over the route announcer and the next Tab is the skip link, as
// after a full page load. Changes to only the query or the hash do not
// change the pathname, so ?checkout and in-page section links keep their own
// focus. Pages that place focus on purpose do so on state or query changes,
// never on a path change, so this never takes focus from them.
//
// On the branch listen-focus (Q-155), two more shapes, chosen at /listen
// and never the default. VoiceOver ignores an element with no text and no
// role, so its cursor stays where the pressed link was. "named": the
// sentinel holds a short name a reader can land on, and takes focus at
// once. "named-late": the empty sentinel takes focus at once, so Tab is
// today's at every instant, and after the dialog's wait focus moves to a
// named stop beside it, unless focus has moved since; a link press replaces
// the page in the commit that places focus, the shape Safari's VoiceOver
// has dropped twice (D-136, D-241). Every stop sits before the skip link,
// so the next Tab is the skip link in each shape.
//
// Round 2 adds a fourth, "titled": the stop named with the page's own
// title. It is a component of its own, focus-reset-titled.tsx, which
// places its own focus, so under it this one only notes the path.
export function FocusReset({ name }: { name: string }) {
  const pathname = usePathname();
  const previous = useRef(pathname);
  const sentinel = useRef<HTMLDivElement>(null);
  const named = useRef<HTMLDivElement>(null);
  const shape = useResetShape();

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    if (shape === "titled") return;
    if (shape === "named") {
      named.current?.focus({ preventScroll: true });
      return;
    }
    const empty = sentinel.current;
    empty?.focus({ preventScroll: true });
    if (shape !== "named-late") return;
    const timer = window.setTimeout(() => {
      if (document.activeElement !== empty) return;
      named.current?.focus({ preventScroll: true });
    }, NAMED_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [pathname, shape]);

  if (shape === "titled") return <TitledReset />;

  return (
    <>
      {shape === "named" ? null : (
        <div
          ref={sentinel}
          tabIndex={-1}
          data-focus-reset
          className="outline-none"
        />
      )}
      {shape === "today" ? null : (
        <div
          ref={named}
          tabIndex={-1}
          data-focus-reset
          className="sr-only outline-none"
        >
          {name}
        </div>
      )}
    </>
  );
}
