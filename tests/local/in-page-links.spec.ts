import {
  chromium,
  expect,
  firefox,
  test,
  webkit,
  type BrowserType,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { writeFileSync } from "node:fs";
import { en } from "../../src/copy";
import { fill } from "../../src/copy/fill";
import {
  feedbackPath,
  menuPath,
  statementPath,
} from "../../src/domain/menu-url";
import { GENERAL_IDS } from "../../src/features/owner/dish/general-form";
import {
  restaurantDetailsPath,
  restaurantDishPath,
  restaurantMenusPath,
} from "../../src/features/owner/paths";
import { ownerEnv, ownerFixture, ownerStatePath } from "../a11y/owner-env";

// Back after an in-page link (Q-221). A plain in-page link, the skip link
// on every page, a section link or a choices link on a menu, makes a
// history entry with no state, and Next's router does nothing when Back or
// Forward arrives at such an entry: the address moved and the old screen
// stayed up. Every entry an in-page link makes now carries the state its
// page held before the press (src/core/a11y/fragment-links.tsx). This
// shows it under Next's router on the stand-in's pages, and what it leaves
// alone: the browser still makes every jump, and a press asks the server
// for nothing, loads no document, adds no entry beyond the browser's own,
// and never fires the focus reset. Two entries no press can give a state,
// one Firefox empties when the same link is pressed again and one a typed
// fragment makes, are the backstop's: Back to either from another page
// loads its address as a new document, once.
//
// The three engines are launched by hand here, since the local project is
// Chromium alone. Each test writes what it measured, focus and scroll
// after each press and which moment put the state back, to record.json in
// its output folder.

const { code } = ownerEnv();
const menu = menuPath(code);

const engines: [string, BrowserType][] = [
  ["Chromium", chromium],
  ["WebKit", webkit],
  ["Firefox", firefox],
];

type Heard = { what: string; detail: string; at: number };
type Marked = { __heard?: Heard[]; __mark?: string };
type MarkedElement = Element & { __mark?: string };
type Measured = { [key: string]: unknown };

// Notes every link press, every arrival of focus, every change of
// fragment, every replaceState, and every request to unload, each with its
// time, from now on in this document.
async function listen(page: Page): Promise<void> {
  await page.evaluate(() => {
    const heard: Heard[] = [];
    const marked = window as unknown as Marked;
    marked.__heard = heard;
    marked.__mark = "the document the test loaded";
    const note = (what: string, detail: string) =>
      heard.push({ what, detail, at: performance.now() });
    document.addEventListener(
      "click",
      (event) => {
        const link =
          event.target instanceof Element ? event.target.closest("a") : null;
        if (link) note("press", link.getAttribute("href") ?? "");
      },
      true,
    );
    document.addEventListener(
      "focusin",
      (event) => {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        // Either stop of the focus reset: the empty one, or the one a path
        // change names with the page's title (D-259).
        note(
          "focus",
          target.hasAttribute("data-focus-reset") ||
            target.hasAttribute("data-focus-title")
            ? "the focus reset"
            : target.id || target.localName,
        );
      },
      true,
    );
    window.addEventListener("hashchange", () =>
      note("fragment", window.location.hash),
    );
    window.addEventListener("beforeunload", () => note("unload asked", ""));
    const replace = window.history.replaceState.bind(window.history);
    window.history.replaceState = (...args) => {
      note("replaceState", window.location.hash);
      replace(...args);
    };
  });
}

const heard = (page: Page) =>
  page.evaluate(() => (window as unknown as Marked).__heard ?? []);

// What the page is, read in one go.
function read(page: Page) {
  return page.evaluate(() => {
    const active = document.activeElement;
    const main = document.querySelector("main") as MarkedElement | null;
    const form = document.querySelector("main form") as MarkedElement | null;
    return {
      path: window.location.pathname,
      fragment: window.location.hash,
      title: document.title,
      h1: document.querySelector("main h1")?.textContent ?? null,
      length: window.history.length,
      state: window.history.state !== null,
      origin: performance.timeOrigin,
      mark: (window as unknown as Marked).__mark ?? null,
      mainMark: main?.__mark ?? null,
      formMark: form?.__mark ?? null,
      focus:
        active instanceof HTMLElement
          ? active.hasAttribute("data-focus-reset") ||
            active.hasAttribute("data-focus-title")
            ? "the focus reset"
            : active.id || active.localName
          : null,
      scrollY: Math.round(window.scrollY),
    };
  });
}

type Read = Awaited<ReturnType<typeof read>>;

const markMain = (page: Page, mark: string) =>
  page.evaluate((words) => {
    const main = document.querySelector("main") as MarkedElement | null;
    if (main) main.__mark = words;
  }, mark);

const back = (page: Page) => page.evaluate(() => window.history.back());
const forward = (page: Page) => page.evaluate(() => window.history.forward());

const skipLink = (page: Page) =>
  page.getByRole("link", { name: en.skipLink, exact: true });

const sectionLinks = (page: Page) =>
  page
    .getByRole("navigation", { name: en.menu.sectionsLabel })
    .getByRole("link");

const footerLink = (page: Page, words: string) =>
  page.locator("footer").getByRole("link", { name: words, exact: true });

// One browser, one page, and every document and every page Next asked the
// server for, a prefetch aside.
async function withPage(
  engine: BrowserType,
  owner: boolean,
  run: (page: Page, asked: string[], prompts: string[]) => Promise<void>,
): Promise<void> {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      ...(owner ? { storageState: ownerStatePath } : {}),
      viewport: { width: 1280, height: 720 },
    });
    const page = await context.newPage();
    const prompts: string[] = [];
    page.on("dialog", (dialog) => {
      prompts.push(dialog.type());
      void dialog.accept();
    });
    const asked: string[] = [];
    page.on("request", (request) => {
      const headers = request.headers();
      const prefetch =
        headers["next-router-prefetch"] !== undefined ||
        headers["next-router-segment-prefetch"] !== undefined;
      if (
        request.isNavigationRequest() ||
        (headers["rsc"] !== undefined && !prefetch)
      ) {
        asked.push(`${request.method()} ${request.url()}`);
      }
    });
    await run(page, asked, prompts);
  } finally {
    await browser.close();
  }
}

async function load(page: Page, path: string): Promise<Read> {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await listen(page);
  const found = await read(page);
  expect(found.state, `${path}: the loaded page holds a state`).toBe(true);
  return found;
}

// What the running test measured, written when it ends, pass or fail, so
// a run on a copy of HEAD leaves its readings too.
let record: Measured = {};
test.beforeEach(() => {
  record = {};
});
test.afterEach(({}, info: TestInfo) => {
  writeFileSync(
    info.outputPath("record.json"),
    `${JSON.stringify(record, null, 2)}\n`,
  );
});

// One press on an in-page link, then everything the press must leave
// alone, and that the entry it made carries the page's state.
async function pressInPage(
  page: Page,
  link: Locator,
  by: "Enter" | "pointer",
  asked: string[],
  at: string,
  record: Measured,
): Promise<Read> {
  const before = await read(page);
  const from = (await heard(page)).length;
  const requests = asked.length;
  const href = (await link.getAttribute("href")) ?? "";
  expect(href.startsWith("#"), `${at}: an in-page link`).toBe(true);
  if (by === "Enter") {
    await link.focus();
    await page.keyboard.press("Enter");
  } else {
    await link.click();
  }
  // The browser's own jump: the address, and focus on the target, which
  // every target here can hold.
  await expect
    .poll(async () => (await read(page)).fragment, {
      message: `${at}: the address holds the fragment`,
    })
    .toBe(href);
  await expect(
    page.locator(`[id="${href.slice(1)}"]`),
    `${at}: focus is on the target`,
  ).toBeFocused();
  const added = before.fragment === href ? 0 : 1;
  if (added === 1) {
    // Soft, so a run without the put-back goes on to show the fault itself.
    await expect
      .soft(
        page.evaluate(
          () =>
            new Promise<boolean>((resolve) => {
              const until = performance.now() + 2000;
              const look = () => {
                if (window.history.state !== null) resolve(true);
                else if (performance.now() > until) resolve(false);
                else window.setTimeout(look, 20);
              };
              look();
            }),
        ),
        `${at}: the entry the press made carries the page's state`,
      )
      .resolves.toBe(true);
  } else {
    // The same link again makes no entry. Chromium and WebKit leave the
    // entry its state; Firefox empties it a moment after the press with no
    // event, which the backstop is for. Recorded below, not asserted.
    await page.waitForTimeout(400);
  }
  const after = await read(page);
  const since = (await heard(page)).slice(from);
  expect(
    after.length - before.length,
    `${at}: history grew by what the browser made, ${added}`,
  ).toBe(added);
  expect(
    {
      path: after.path,
      title: after.title,
      h1: after.h1,
      origin: after.origin,
      mark: after.mark,
      mainMark: after.mainMark,
      formMark: after.formMark,
    },
    `${at}: the same document and the same page`,
  ).toEqual({
    path: before.path,
    title: before.title,
    h1: before.h1,
    origin: before.origin,
    mark: before.mark,
    mainMark: before.mainMark,
    formMark: before.formMark,
  });
  expect(
    since.filter((each) => each.detail === "the focus reset"),
    `${at}: the focus reset did not fire`,
  ).toEqual([]);
  expect(
    since.filter((each) => each.what === "unload asked"),
    `${at}: nothing asked to unload the page`,
  ).toEqual([]);
  expect(
    asked.slice(requests),
    `${at}: no document and no page was asked for`,
  ).toEqual([]);
  record[at] = {
    href,
    by,
    focus: after.focus,
    scrollY: after.scrollY,
    added,
    state: after.state,
    // Which came first after the press, the fragment's change or a
    // replaceState: the zero timer's try or the hashchange's.
    order: since
      .filter(
        (each) => each.what === "fragment" || each.what === "replaceState",
      )
      .map((each) => each.what),
  };
  return after;
}

// A step of Back or Forward that stays inside one page: the same document,
// the same main element, nothing asked of the server, no focus reset.
async function stepInPage(
  page: Page,
  go: (page: Page) => Promise<void>,
  expected: { path: string; fragment: string; title: string },
  asked: string[],
  at: string,
): Promise<Read> {
  const before = await read(page);
  const from = (await heard(page)).length;
  const requests = asked.length;
  await go(page);
  await expect
    .poll(async () => (await read(page)).fragment, {
      message: `${at}: the address`,
    })
    .toBe(expected.fragment);
  // Time for anything the step started to show itself.
  await page.waitForTimeout(400);
  const after = await read(page);
  expect(
    { path: after.path, fragment: after.fragment, title: after.title },
    `${at}: the page and its address`,
  ).toEqual(expected);
  expect(
    {
      h1: after.h1,
      origin: after.origin,
      mark: after.mark,
      mainMark: after.mainMark,
      formMark: after.formMark,
    },
    `${at}: the same document, and the same main and form elements`,
  ).toEqual({
    h1: before.h1,
    origin: before.origin,
    mark: before.mark,
    mainMark: before.mainMark,
    formMark: before.formMark,
  });
  const since = (await heard(page)).slice(from);
  expect(
    since.filter((each) => each.detail === "the focus reset"),
    `${at}: the focus reset did not fire`,
  ).toEqual([]);
  expect(
    asked.slice(requests),
    `${at}: no document and no page was asked for`,
  ).toEqual([]);
  return after;
}

// Back or Forward to another page. The page it should show is checked by
// the caller's own lines; this says whether it got there in the same
// document, as every such step does when the entry carries a state, or by
// a load of the address as a new document, the backstop's way.
async function across(
  page: Page,
  go: (page: Page) => Promise<void>,
  shown: () => Promise<void>,
  at: string,
  loads = false,
): Promise<void> {
  const origin = (await read(page)).origin;
  await go(page);
  await shown();
  await page.waitForTimeout(400);
  await page.waitForLoadState("load");
  const now = (await read(page)).origin;
  record[`${at}: a new document`] = now !== origin;
  if (loads) {
    expect(now, `${at}: the address was loaded as a new document`).not.toBe(
      origin,
    );
  } else {
    expect(now, `${at}: no document was loaded`).toBe(origin);
  }
}

// The menu is on screen, under this address.
async function expectMenu(
  page: Page,
  loaded: Read,
  fragment: string,
  at: string,
): Promise<void> {
  await expect(
    page.getByRole("navigation", { name: en.menu.sectionsLabel }),
    `${at}: the menu's section list is on screen`,
  ).toBeVisible();
  await expect(page.locator("main h1"), `${at}: the menu's h1`).toHaveText(
    loaded.h1 ?? "",
  );
  const now = await read(page);
  expect(
    { path: now.path, fragment: now.fragment, title: now.title },
    `${at}: the menu's address and title`,
  ).toEqual({ path: loaded.path, fragment, title: loaded.title });
}

async function expectHeading(
  page: Page,
  words: string,
  at: string,
): Promise<void> {
  await expect(page.locator("main h1"), at).toHaveText(words);
}

const statementHeading = fill(en.statement.heading, { restaurant: "" }).trim();

for (const [name, engine] of engines) {
  // Firefox alone empties an entry's state when the same link is pressed a
  // second time, so there alone Back to that entry is the backstop's load.
  const emptiesOnSameLink = name === "Firefox";

  test(`in ${name}, with no in-page link pressed, Back and Forward between the menu and Feedback show each page in the same document (the control)`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, false, async (page, asked) => {
      const loaded = await load(page, menu);
      await footerLink(page, en.menu.footer.feedback).click();
      await expectHeading(page, en.feedback.heading, "Feedback is on screen");
      await page.waitForTimeout(400);
      const before = asked.length;
      await across(
        page,
        back,
        () => expectMenu(page, loaded, "", "Back"),
        "Back",
      );
      record["Back from Feedback, no in-page link"] = {
        asked: asked.slice(before),
        scrollY: (await read(page)).scrollY,
        focus: (await read(page)).focus,
      };
      await across(
        page,
        forward,
        () => expectHeading(page, en.feedback.heading, "Forward"),
        "Forward",
      );
      expect((await read(page)).path).toBe(feedbackPath(code));
      await across(
        page,
        back,
        () => expectMenu(page, loaded, "", "Back again"),
        "Back again",
      );
    });
  });

  test(`in ${name}, a section link, then Feedback or the statement, then Back shows the menu at that section, and Forward shows the other page again, each in the same document (Q-221)`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, false, async (page, asked) => {
      const loaded = await load(page, menu);
      const link = sectionLinks(page).first();
      const fragment = (await link.getAttribute("href")) ?? "";
      await pressInPage(page, link, "pointer", asked, "a section link", record);

      await footerLink(page, en.menu.footer.feedback).click();
      await expectHeading(page, en.feedback.heading, "Feedback is on screen");
      await page.waitForTimeout(400);
      const before = asked.length;
      await across(
        page,
        back,
        () => expectMenu(page, loaded, fragment, "Back from Feedback"),
        "Back from Feedback",
      );
      record["Back from Feedback, after a section link"] = {
        asked: asked.slice(before),
        scrollY: (await read(page)).scrollY,
        focus: (await read(page)).focus,
      };
      await across(
        page,
        forward,
        () => expectHeading(page, en.feedback.heading, "Forward to Feedback"),
        "Forward to Feedback",
      );
      expect((await read(page)).path).toBe(feedbackPath(code));
      await across(
        page,
        back,
        () => expectMenu(page, loaded, fragment, "Back from Feedback again"),
        "Back from Feedback again",
      );

      await footerLink(page, en.menu.footer.statement).click();
      await expect(page.locator("main h1")).toContainText(statementHeading);
      expect((await read(page)).path).toBe(statementPath(code));
      await across(
        page,
        back,
        () => expectMenu(page, loaded, fragment, "Back from the statement"),
        "Back from the statement",
      );
      await across(
        page,
        forward,
        async () => {
          await expect
            .poll(async () => (await read(page)).path, {
              message: "Forward to the statement",
            })
            .toBe(statementPath(code));
          await expect(page.locator("main h1")).toContainText(statementHeading);
        },
        "Forward to the statement",
      );
    });
  });

  test(`in ${name}, three presses on section links, Feedback, then Back four times show the menu each time under its own address, the main element kept from one section entry to the next and nothing asked of the server, and the fifth Back leaves the menu`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, false, async (page, asked) => {
      // A page before the menu, for the fifth Back to go to.
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      const loaded = await load(page, menu);
      // The stand-in's Dinner shows two sections, as CI Diner's does, so
      // the third press is the first link again: three presses, each to a
      // fragment the address does not hold, each a new entry.
      const links = sectionLinks(page);
      expect(await links.count()).toBeGreaterThanOrEqual(2);
      const fragments: string[] = [];
      for (const [press, index] of [0, 1, 0].entries()) {
        const link = links.nth(index);
        fragments.push((await link.getAttribute("href")) ?? "");
        await pressInPage(
          page,
          link,
          press === 1 ? "Enter" : "pointer",
          asked,
          `section link press ${press + 1}`,
          record,
        );
      }
      const [first, second, third] = fragments;
      await footerLink(page, en.menu.footer.feedback).click();
      await expectHeading(page, en.feedback.heading, "Feedback is on screen");

      await across(
        page,
        back,
        () => expectMenu(page, loaded, third ?? "", "Back 1"),
        "Back 1",
      );
      await markMain(page, "the menu's main, as Back 1 drew it");
      const address = { path: loaded.path, title: loaded.title };
      const two = await stepInPage(
        page,
        back,
        { ...address, fragment: second ?? "" },
        asked,
        "Back 2",
      );
      expect(two.mainMark).toBe("the menu's main, as Back 1 drew it");
      await expectMenu(page, loaded, second ?? "", "Back 2");
      await stepInPage(
        page,
        back,
        { ...address, fragment: first ?? "" },
        asked,
        "Back 3",
      );
      await expectMenu(page, loaded, first ?? "", "Back 3");
      const four = await stepInPage(
        page,
        back,
        { ...address, fragment: "" },
        asked,
        "Back 4",
      );
      expect(four.mainMark).toBe("the menu's main, as Back 1 drew it");
      await expectMenu(page, loaded, "", "Back 4");
      // Forward again between two section entries, and back.
      const forth = await stepInPage(
        page,
        forward,
        { ...address, fragment: first ?? "" },
        asked,
        "Forward to the first section entry",
      );
      expect(forth.mainMark).toBe("the menu's main, as Back 1 drew it");
      await stepInPage(
        page,
        back,
        { ...address, fragment: "" },
        asked,
        "Back to the menu's first entry",
      );

      // The page before the menu was another document, so this Back is the
      // browser's own, with or without a load, as on HEAD.
      await back(page);
      await expect
        .poll(async () => new URL(page.url()).pathname, {
          message: "the fifth Back leaves the menu",
        })
        .toBe("/");
      await expectHeading(page, en.home.heading, "the page before the menu");
      record["the fifth Back"] = { path: new URL(page.url()).pathname };
    });
  });

  test(`in ${name}, a dish's link to its section's choices, then Feedback, then Back shows that menu in the same document`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, false, async (page, asked) => {
      await page.goto(menu);
      const drinks = await page
        .getByRole("navigation", { name: en.menu.menusLabel })
        .getByRole("link", { name: "Drinks", exact: true })
        .getAttribute("href");
      const loaded = await load(page, drinks ?? "");
      const link = page
        .getByRole("link", {
          name: fill(en.menu.sectionChoicesLink, { section: "Kids" }),
          exact: true,
        })
        .first();
      const fragment = (await link.getAttribute("href")) ?? "";
      await pressInPage(page, link, "Enter", asked, "a choices link", record);
      await footerLink(page, en.menu.footer.feedback).click();
      await expectHeading(page, en.feedback.heading, "Feedback is on screen");
      await across(
        page,
        back,
        () => expectMenu(page, loaded, fragment, "Back from Feedback"),
        "Back from Feedback",
      );
    });
  });

  test(`in ${name}, the skip link, then a link to another page, then Back shows the first page in the same document: on the menu, on Feedback, on the statement, on an owner page, and on the home page`, async () => {
    test.setTimeout(180_000);
    await withPage(engine, false, async (page, asked) => {
      const loaded = await load(page, menu);
      await pressInPage(
        page,
        skipLink(page),
        "Enter",
        asked,
        "the menu's skip link",
        record,
      );
      await footerLink(page, en.menu.footer.feedback).click();
      await expectHeading(page, en.feedback.heading, "Feedback is on screen");
      await across(
        page,
        back,
        () => expectMenu(page, loaded, "#main", "Back from Feedback"),
        "the menu: Back from Feedback",
      );
    });
    // Feedback: the skip link, Back to the menu, then Back.
    await withPage(engine, false, async (page, asked) => {
      const loaded = await load(page, feedbackPath(code));
      await pressInPage(
        page,
        skipLink(page),
        "Enter",
        asked,
        "Feedback's skip link",
        record,
      );
      await page
        .locator("main")
        .getByRole("link", { name: en.feedback.backToMenu, exact: true })
        .click();
      await expect(
        page.getByRole("navigation", { name: en.menu.sectionsLabel }),
      ).toBeVisible();
      await across(
        page,
        back,
        () => expectHeading(page, en.feedback.heading, "Back shows Feedback"),
        "Feedback: Back from the menu",
      );
      const now = await read(page);
      expect({ path: now.path, fragment: now.fragment }).toEqual({
        path: loaded.path,
        fragment: "#main",
      });
    });
    // The statement: the skip link, its Feedback link, then Back.
    await withPage(engine, false, async (page, asked) => {
      const loaded = await load(page, statementPath(code));
      await pressInPage(
        page,
        skipLink(page),
        "Enter",
        asked,
        "the statement's skip link",
        record,
      );
      await page.locator(`main a[href="${feedbackPath(code)}"]`).click();
      await expectHeading(page, en.feedback.heading, "Feedback is on screen");
      await across(
        page,
        back,
        () => expectHeading(page, loaded.h1 ?? "", "Back shows the statement"),
        "the statement: Back from Feedback",
      );
      const now = await read(page);
      expect({ path: now.path, fragment: now.fragment }).toEqual({
        path: loaded.path,
        fragment: "#main",
      });
    });
    // An owner page: Menus, the skip link, Details in the restaurant's
    // nav, then Back.
    await withPage(engine, true, async (page, asked) => {
      const loaded = await load(page, restaurantMenusPath(code));
      await pressInPage(
        page,
        skipLink(page),
        "Enter",
        asked,
        "Menus' skip link",
        record,
      );
      await page
        .locator(`a[href="${restaurantDetailsPath(code)}"]`)
        .first()
        .click();
      await expectHeading(
        page,
        en.owner.restaurants.details.heading,
        "Details is on screen",
      );
      await across(
        page,
        back,
        () => expectHeading(page, loaded.h1 ?? "", "Back shows Menus"),
        "Menus: Back from Details",
      );
      const now = await read(page);
      expect({ path: now.path, fragment: now.fragment }).toEqual({
        path: loaded.path,
        fragment: "#main",
      });
    });
    // The home page has no link to another page: its skip link's entry
    // carries the state, and Back and Forward stay on it.
    await withPage(engine, false, async (page, asked) => {
      const loaded = await load(page, "/");
      await pressInPage(
        page,
        skipLink(page),
        "Enter",
        asked,
        "the home page's skip link",
        record,
      );
      const address = { path: loaded.path, title: loaded.title };
      await stepInPage(page, back, { ...address, fragment: "" }, asked, "Back");
      const again = await stepInPage(
        page,
        forward,
        { ...address, fragment: "#main" },
        asked,
        "Forward",
      );
      expect(again.state, "the entry still carries the state").toBe(true);
    });
  });

  // The same link pressed a second time makes no entry and changes no
  // fragment. Chromium and WebKit leave the entry its state. Firefox
  // empties it a moment after the press and fires no event, so nothing can
  // put it back, and Back to it from another page is the backstop's: the
  // address loaded as a new document.
  test(`in ${name}, the same link pressed twice, then a link to another page, then Back shows the first page, ${emptiesOnSameLink ? "by a load of its address" : "in the same document"}: the skip link, and a section link`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, false, async (page, asked) => {
      const loaded = await load(page, menu);
      await pressInPage(
        page,
        skipLink(page),
        "Enter",
        asked,
        "the skip link",
        record,
      );
      await pressInPage(
        page,
        skipLink(page),
        "Enter",
        asked,
        "the skip link again",
        record,
      );
      await footerLink(page, en.menu.footer.feedback).click();
      await expectHeading(page, en.feedback.heading, "Feedback is on screen");
      await across(
        page,
        back,
        () => expectMenu(page, loaded, "#main", "Back from Feedback"),
        "the skip link twice: Back from Feedback",
        emptiesOnSameLink,
      );
    });
    await withPage(engine, false, async (page, asked) => {
      const loaded = await load(page, menu);
      const link = sectionLinks(page).first();
      const fragment = (await link.getAttribute("href")) ?? "";
      await pressInPage(page, link, "pointer", asked, "a section link", record);
      await pressInPage(
        page,
        link,
        "pointer",
        asked,
        "the section link again",
        record,
      );
      await footerLink(page, en.menu.footer.feedback).click();
      await expectHeading(page, en.feedback.heading, "Feedback is on screen");
      await across(
        page,
        back,
        () => expectMenu(page, loaded, fragment, "Back from Feedback"),
        "a section link twice: Back from Feedback",
        emptiesOnSameLink,
      );
    });
  });

  // A fragment typed into the address bar: the browser makes an entry with
  // no state and there is no press to hear. A navigation the browser itself
  // starts to the same address plus a fragment stands in for the typing.
  // Back to that entry from another page is the backstop's load, in every
  // engine. Then the walk on from there, to show the load is one load and
  // Back and Forward go on showing the page each address names.
  test(`in ${name}, a fragment typed into the address bar, then a link to another page, then Back shows the first page by one load of its address, and Back and Forward after it show the page each address names`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, false, async (page) => {
      const loaded = await load(page, menu);
      const fragment =
        (await sectionLinks(page).first().getAttribute("href")) ?? "";
      const typedAt = (await read(page)).origin;
      await page.goto(`${menu}${fragment}`);
      const typed = await read(page);
      expect(
        {
          path: typed.path,
          fragment: typed.fragment,
          origin: typed.origin,
          length: typed.length,
          state: typed.state,
        },
        "the typed fragment: the same document, one more entry, and no state on it",
      ).toEqual({
        path: loaded.path,
        fragment,
        origin: typedAt,
        length: loaded.length + 1,
        state: false,
      });
      await footerLink(page, en.menu.footer.feedback).click();
      await expectHeading(page, en.feedback.heading, "Feedback is on screen");
      await page.waitForTimeout(400);

      const documents: string[] = [];
      page.on("request", (request) => {
        if (request.isNavigationRequest()) documents.push(request.url());
      });
      await across(
        page,
        back,
        () => expectMenu(page, loaded, fragment, "Back from Feedback"),
        "a typed fragment: Back from Feedback",
        true,
      );
      // No loop: one load, and a second for nothing never comes.
      await page.waitForTimeout(1500);
      expect(documents, "one document was loaded, the menu's").toHaveLength(1);
      expect(new URL(documents[0] ?? "").pathname).toBe(loaded.path);
      const after = await read(page);
      expect(after.state, "the loaded entry now holds a state").toBe(true);

      // The walk on from the loaded entry. Each step's page is the one its
      // address names; whether a step loaded a document is recorded, and
      // the same walk on HEAD after a reload by hand is the comparison.
      const walk: {
        step: string;
        path: string;
        fragment: string;
        h1: string | null;
        loaded: boolean;
      }[] = [];
      const step = async (
        label: string,
        go: (page: Page) => Promise<void>,
        path: string,
        at: string,
        h1: string | null,
      ) => {
        const origin = (await read(page)).origin;
        await go(page);
        await expect
          .poll(
            async () => {
              const now = await read(page).catch(() => null);
              return now ? `${now.path}${now.fragment}` : "";
            },
            { message: `${label}: the address` },
          )
          .toBe(`${path}${at}`);
        await expect(page.locator("main h1"), `${label}: the page`).toHaveText(
          h1 ?? "",
        );
        await page.waitForTimeout(400);
        await page.waitForLoadState("load");
        const now = await read(page);
        walk.push({
          step: label,
          path: now.path,
          fragment: now.fragment,
          h1: now.h1,
          loaded: now.origin !== origin,
        });
      };
      await step("Back", back, loaded.path, "", loaded.h1);
      await step("Forward", forward, loaded.path, fragment, loaded.h1);
      await step(
        "Forward again",
        forward,
        feedbackPath(code),
        "",
        en.feedback.heading,
      );
      await step("Back again", back, loaded.path, fragment, loaded.h1);
      record["the walk after the load"] = walk.map((each) => ({
        ...each,
        fragment: each.fragment === "" ? "" : "the section's",
      }));
    });
  });

  test(`in ${name}, on a dish's General page with two fields typed in, the skip link, then Back, then Forward, then the skip link again leave the typed values, the form element, and the server alone, and no leave question opens`, async () => {
    test.setTimeout(120_000);
    const typed = {
      description: "Typed and not saved, one.",
      note: "Typed and not saved, two.",
    };
    await withPage(engine, true, async (page, asked, prompts) => {
      const { dishes } = ownerFixture();
      const loaded = await load(page, restaurantDishPath(code, dishes.one.id));
      const values = () =>
        page.evaluate(
          (ids) => ({
            description: (
              document.getElementById(ids.description) as HTMLInputElement
            ).value,
            note: (document.getElementById(ids.note) as HTMLInputElement).value,
          }),
          GENERAL_IDS,
        );
      await page.locator(`#${GENERAL_IDS.description}`).fill(typed.description);
      await page.locator(`#${GENERAL_IDS.note}`).fill(typed.note);
      await page.evaluate(() => {
        const form = document.querySelector("main form") as MarkedElement;
        form.__mark = "the form the values were typed in";
        const main = document.querySelector("main") as MarkedElement;
        main.__mark = "General's main";
      });
      const settled = async (at: string) => {
        expect(await values(), `${at}: the typed values`).toEqual(typed);
        const now = await read(page);
        expect(now.formMark, `${at}: the form element`).toBe(
          "the form the values were typed in",
        );
        await expect(
          page.getByRole("alertdialog"),
          `${at}: no leave question`,
        ).toHaveCount(0);
        expect(prompts, `${at}: the browser asked nothing`).toEqual([]);
      };

      await pressInPage(
        page,
        skipLink(page),
        "Enter",
        asked,
        "General's skip link",
        record,
      );
      await settled("after the skip link");
      const address = { path: loaded.path, title: loaded.title };
      await stepInPage(page, back, { ...address, fragment: "" }, asked, "Back");
      await settled("after Back");
      const again = await stepInPage(
        page,
        forward,
        { ...address, fragment: "#main" },
        asked,
        "Forward",
      );
      expect(again.state, "the entry still carries the state").toBe(true);
      await settled("after Forward");
      // The same link a second time (line 12): nothing typed is lost,
      // whatever the engine does with the entry's state.
      await pressInPage(
        page,
        skipLink(page),
        "Enter",
        asked,
        "General's skip link again",
        record,
      );
      await settled("after the skip link again");
    });
  });
}
