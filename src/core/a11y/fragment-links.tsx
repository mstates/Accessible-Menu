"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { holdState, inPageHref, needsLoad } from "./fragment-state";

// Every plain in-page link on every page keeps its page's place in history
// (Q-221): the skip link, a menu's section links and choices links, and
// any fragment link a later page adds. Mounted once in the root layout; it
// draws nothing.
//
// The browser makes the jump, and the press is never stopped: this only
// listens. The listener sits on the window, after every other listener, so
// a press something else already stopped, as the summary's entry stops its
// own, is left alone. At the press the page's state is read, before the
// jump. After the jump it is put back on the entry the jump made, tried at
// two moments: on a zero timer, which comes after the jump in Chromium and
// WebKit, and when the browser says the fragment changed, which comes
// after it in Firefox. Each try does nothing unless the address is the
// pressed link's and the entry has lost its state, so a try that comes
// early or twice is harmless. With no script an in-page link is the plain
// link it always was.
//
// The backstop is for the entries those two moments never reach
// (needsLoad in fragment-state.ts): Back or Forward to an entry with no
// state, at an address whose path is not the path on screen, loads the
// address as a new document. The path on screen is Next's usePathname, as
// FocusReset reads it, kept in a ref for the listener.
export function FragmentLinks() {
  const pathname = usePathname();
  const shown = useRef(pathname);
  useLayoutEffect(() => {
    shown.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let waiting: (() => void) | null = null;

    function carry(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      const href = inPageHref(
        {
          href: link.href,
          target: link.target,
          download: link.hasAttribute("download"),
        },
        window.location.href,
        event,
      );
      if (href === null) return;
      const putBack = holdState();
      const attempt = () => {
        if (window.location.href === href) putBack();
      };
      waiting = attempt;
      window.setTimeout(attempt, 0);
    }

    function arrived() {
      waiting?.();
      waiting = null;
    }

    function landed(event: PopStateEvent) {
      if (needsLoad(event.state, window.location.pathname, shown.current)) {
        window.location.reload();
      }
    }

    window.addEventListener("click", carry);
    window.addEventListener("hashchange", arrived);
    window.addEventListener("popstate", landed);
    return () => {
      window.removeEventListener("click", carry);
      window.removeEventListener("hashchange", arrived);
      window.removeEventListener("popstate", landed);
    };
  }, []);
  return null;
}
