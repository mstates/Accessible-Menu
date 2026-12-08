import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUMMARY_JUMP_WAIT_MS } from "../../src/ui/form-focus";
import { summaryJump } from "../../src/ui/summary-jump";

// A summary entry's press (Q-183, Q-223, D-255) with no page under it. The
// page is stood in for by plain objects: a document that knows which
// fields are on it and what holds focus, a location that notes each
// replace, a history that drops its state on a replace as Chromium and
// Firefox do, and the timers, which the test's clock owns.

const page = "https://menu.example/app/restaurants/12345678/dishes/d1";
const state = { made: "by the router" };

type Fake = {
  fields: Set<string>;
  body: object;
  active: object | null;
  replaced: string[];
  history: { state: unknown; replaceState: ReturnType<typeof vi.fn> };
  // Whether a replaced address keeps its state, as WebKit's does.
  keeps: boolean;
};

let fake: Fake;

function entry(connected = true) {
  return {
    link: { isConnected: connected },
    event(this: { link: { isConnected: boolean } }) {
      return {
        preventDefault: vi.fn(),
        currentTarget: this.link as unknown as Element,
      };
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  const body = {};
  fake = {
    fields: new Set(["note", "calories"]),
    body,
    active: body,
    replaced: [],
    history: {
      state,
      replaceState: vi.fn((next: unknown) => {
        fake.history.state = next;
      }),
    },
    keeps: false,
  };
  const location = {
    href: page,
    replace(href: string) {
      fake.replaced.push(href);
      location.href = href;
      if (!fake.keeps) fake.history.state = null;
    },
  };
  vi.stubGlobal("window", {
    setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
    clearTimeout: (id: number) => clearTimeout(id),
    location,
    history: fake.history,
  });
  vi.stubGlobal("document", {
    getElementById: (id: string) => (fake.fields.has(id) ? { id } : null),
    get activeElement() {
      return fake.active;
    },
    body,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a summary entry's press", () => {
  it("stops the browser's jump, waits, then replaces the address with the field's fragment and puts history's state back (the control for every test below)", () => {
    const jump = summaryJump();
    const pressed = entry();
    const event = pressed.event();
    jump.press(event, "note");
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS - 1);
    expect(fake.replaced).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(fake.replaced).toEqual([`${page}#note`]);
    expect(fake.history.replaceState).toHaveBeenCalledTimes(1);
    expect(fake.history.replaceState).toHaveBeenCalledWith(
      state,
      "",
      `${page}#note`,
    );
  });

  it("leaves history alone where the replaced address kept its state", () => {
    fake.keeps = true;
    const jump = summaryJump();
    jump.press(entry().event(), "note");
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS);
    expect(fake.replaced).toEqual([`${page}#note`]);
    expect(fake.history.replaceState).not.toHaveBeenCalled();
  });

  it("drops a waiting jump when the summary leaves the page and calls drop()", () => {
    const jump = summaryJump();
    jump.press(entry().event(), "note");
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS - 1);
    jump.drop();
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS * 3);
    expect(fake.replaced).toEqual([]);
  });

  it("makes no jump when the pressed link has left the page by the end of the wait, as on a page whose summary hides by drawing nothing and never unmounts", () => {
    const jump = summaryJump();
    const pressed = entry();
    jump.press(pressed.event(), "note");
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS - 1);
    // The field is still there and focus has not moved; only the link is
    // gone.
    pressed.link.isConnected = false;
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS * 3);
    expect(fake.replaced).toEqual([]);
    expect(fake.history.replaceState).not.toHaveBeenCalled();
  });

  it("lets a second press drop the first: one jump, the last", () => {
    const jump = summaryJump();
    jump.press(entry().event(), "note");
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS - 100);
    jump.press(entry().event(), "calories");
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS * 3);
    expect(fake.replaced).toEqual([`${page}#calories`]);
  });

  it("makes no jump for an owner who moved on, and makes it when focus is on the pressed link", () => {
    const jump = summaryJump();
    const pressed = entry();
    jump.press(pressed.event(), "note");
    fake.active = { id: "price" };
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS);
    expect(fake.replaced).toEqual([]);

    jump.press(pressed.event(), "note");
    fake.active = pressed.link;
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS);
    expect(fake.replaced).toEqual([`${page}#note`]);
  });

  it("makes no jump, and does not stop the press, for a field that is not on the page; and none for a field that left during the wait", () => {
    const jump = summaryJump();
    const event = entry().event();
    jump.press(event, "gone");
    expect(event.preventDefault).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS);
    expect(fake.replaced).toEqual([]);

    jump.press(entry().event(), "note");
    fake.fields.delete("note");
    vi.advanceTimersByTime(SUMMARY_JUMP_WAIT_MS);
    expect(fake.replaced).toEqual([]);
  });
});
