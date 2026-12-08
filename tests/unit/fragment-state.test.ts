import { afterEach, describe, expect, it, vi } from "vitest";
import {
  holdState,
  inPageHref,
  needsLoad,
  type LinkPress,
  type PressedLink,
} from "../../src/core/a11y/fragment-state";

// History's state carried across a jump to a fragment (Q-221, D-255). The
// browser is stood in for by two plain objects: a history whose state the
// test sets, and a location whose address it names.

type FakeHistory = {
  state: unknown;
  replaceState: ReturnType<typeof vi.fn>;
};

function browser(state: unknown, href: string): FakeHistory {
  const history: FakeHistory = {
    state,
    replaceState: vi.fn((next: unknown) => {
      history.state = next;
    }),
  };
  vi.stubGlobal("window", { history, location: { href } });
  return history;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("holdState", () => {
  const page = "https://menu.example/m/12345678";
  const held = { made: "by the router", tree: ["m", "12345678"] };

  it("puts the state back, as it was found, on the same address when the jump dropped it", () => {
    const history = browser(held, page);
    const putBack = holdState();
    // The browser's jump: a new address, and an entry with no state.
    history.state = null;
    window.location.href = `${page}#mains`;
    putBack();
    expect(history.replaceState).toHaveBeenCalledTimes(1);
    expect(history.replaceState).toHaveBeenCalledWith(
      held,
      "",
      `${page}#mains`,
    );
    expect(history.replaceState.mock.calls[0]?.[0]).toBe(held);
  });

  it("does nothing when the entry kept its state, as WebKit keeps it on a replaced address", () => {
    const history = browser(held, page);
    const putBack = holdState();
    window.location.href = `${page}#mains`;
    putBack();
    expect(history.replaceState).not.toHaveBeenCalled();
  });

  it("does nothing when it is called before the jump", () => {
    const history = browser(held, page);
    holdState()();
    expect(history.replaceState).not.toHaveBeenCalled();
  });

  it("does nothing when the page held no state to carry", () => {
    const history = browser(null, page);
    const putBack = holdState();
    window.location.href = `${page}#mains`;
    putBack();
    expect(history.replaceState).not.toHaveBeenCalled();
  });

  it("puts it back once: a second call finds the state there", () => {
    const history = browser(held, page);
    const putBack = holdState();
    history.state = null;
    putBack();
    putBack();
    expect(history.replaceState).toHaveBeenCalledTimes(1);
  });
});

describe("inPageHref", () => {
  const here = "https://menu.example/m/12345678?x=1";
  const plain: LinkPress = {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
  };
  const link = (
    href: string,
    more: Partial<PressedLink> = {},
  ): PressedLink => ({
    href,
    target: "",
    download: false,
    ...more,
  });

  it("names the address of a plain press on a link into this page", () => {
    expect(inPageHref(link(`${here}#mains`), here, plain)).toBe(
      `${here}#mains`,
    );
  });

  it("counts a press made while the address already holds a fragment, the same one or another", () => {
    expect(inPageHref(link(`${here}#mains`), `${here}#starters`, plain)).toBe(
      `${here}#mains`,
    );
    expect(inPageHref(link(`${here}#main`), `${here}#main`, plain)).toBe(
      `${here}#main`,
    );
  });

  it("counts a bare fragment and a target that names this window", () => {
    expect(inPageHref(link(`${here}#`), here, plain)).toBe(`${here}#`);
    expect(
      inPageHref(link(`${here}#mains`, { target: "_self" }), here, plain),
    ).toBe(`${here}#mains`);
  });

  it.each([
    ["a link with no fragment", link(here), plain],
    [
      "a link to another page",
      link("https://menu.example/feedback/12345678#main"),
      plain,
    ],
    [
      "the same path with another query",
      link("https://menu.example/m/12345678?x=2#mains"),
      plain,
    ],
    [
      "the same path on another origin",
      link("https://other.example/m/12345678?x=1#mains"),
      plain,
    ],
    [
      "a link that opens elsewhere",
      link(`${here}#mains`, { target: "_blank" }),
      plain,
    ],
    ["a download", link(`${here}#mains`, { download: true }), plain],
    [
      "a press something already stopped",
      link(`${here}#mains`),
      { ...plain, defaultPrevented: true },
    ],
    ["another button", link(`${here}#mains`), { ...plain, button: 1 }],
    [
      "a press with Command held",
      link(`${here}#mains`),
      { ...plain, metaKey: true },
    ],
    [
      "a press with Control held",
      link(`${here}#mains`),
      { ...plain, ctrlKey: true },
    ],
    [
      "a press with Shift held",
      link(`${here}#mains`),
      { ...plain, shiftKey: true },
    ],
    [
      "a press with Option held",
      link(`${here}#mains`),
      { ...plain, altKey: true },
    ],
  ] as const)("leaves %s alone", (_what, pressed, press) => {
    expect(inPageHref(pressed, here, press)).toBeNull();
  });
});

// The backstop (Q-221): Back or Forward to an entry with no state, at an
// address whose path is not the path on screen, loads the address.
describe("needsLoad", () => {
  const menu = "/m/12345678";
  const feedback = "/feedback/12345678";

  it("says to load when the entry has no state and its path is not the one on screen", () => {
    expect(needsLoad(null, menu, feedback)).toBe(true);
  });

  it("does nothing on the path that is on screen, which every jump to a new fragment is", () => {
    expect(needsLoad(null, menu, menu)).toBe(false);
  });

  it("does nothing when the entry holds a state, whatever its path: the router restores it", () => {
    expect(needsLoad({ made: "by the router" }, menu, feedback)).toBe(false);
    expect(needsLoad({ made: "by the router" }, menu, menu)).toBe(false);
  });
});
