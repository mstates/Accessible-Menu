// History's state, carried across a jump to a fragment (Q-221, D-255).
//
// A jump to a fragment on the same page leaves its history entry with no
// state. A press on a plain in-page link, the skip link or a section link,
// makes a new entry with none, and in Chromium and Firefox an address
// replaced with a fragment loses the state it had. Next's router does
// nothing when Back or Forward arrives at an entry with no state, so the
// address would change and the old screen would stay up. So the state the
// page held before the jump is read, and put back on the entry the jump
// made, at the same address.
//
// The state is carried as it was found: nothing here reads inside it, and
// nothing here comes from Next. Nothing here moves focus, scrolls, or
// navigates either. The browser makes every jump, and replaceState on the
// same address fires no event. No React, no network.

// Reads history's state now, before a jump, and hands back what puts it on
// the entry the jump made. The put-back does nothing when there was no
// state to carry, and nothing when the entry still has one, so it is safe
// to call early, late, or twice.
export function holdState(): () => void {
  const held: unknown = window.history.state;
  return function putBack() {
    if (held !== null && window.history.state === null) {
      window.history.replaceState(held, "", window.location.href);
    }
  };
}

// What a press landed on, and how it was made, as the click event gives
// them.
export type PressedLink = {
  // The link's whole address, as the browser resolved it.
  href: string;
  target: string;
  download: boolean;
};

export type LinkPress = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
};

// The address a press takes the browser to when the press is a jump inside
// this document, or null. That is a plain press, the main button or Enter
// with no key held, that nothing has stopped, on a link with a fragment
// whose address before the fragment is this page's own, and that opens
// nowhere else and downloads nothing.
export function inPageHref(
  link: PressedLink,
  here: string,
  press: LinkPress,
): string | null {
  if (press.defaultPrevented || press.button !== 0) return null;
  if (press.metaKey || press.ctrlKey || press.shiftKey || press.altKey) {
    return null;
  }
  if (link.download) return null;
  if (link.target !== "" && link.target !== "_self") return null;
  const at = link.href.indexOf("#");
  if (at === -1) return null;
  const mark = here.indexOf("#");
  const page = mark === -1 ? here : here.slice(0, mark);
  return link.href.slice(0, at) === page ? link.href : null;
}

// The backstop, for an entry no press of ours gave a state: one a fragment
// typed into the address bar made, or one Firefox emptied when the same
// link was pressed a second time, which it does a moment after the press
// and with no event (measured December 7, 2026). When Back or Forward
// arrives at an entry with no state, Next does nothing, so if the
// address's path is not the path on screen the screen is the wrong page,
// and the address is loaded as a new document. An entry with no state on
// the path that is on screen needs nothing, and every jump to a new
// fragment arrives that way. The query string does not count: the path on
// screen is what Next's usePathname gives, which is the path alone.
export function needsLoad(
  state: unknown,
  addressPath: string,
  shownPath: string,
): boolean {
  return state === null && addressPath !== shownPath;
}
