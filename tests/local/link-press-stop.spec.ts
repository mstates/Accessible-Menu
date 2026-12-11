import AxeBuilder from "@axe-core/playwright";
import {
  chromium,
  expect,
  firefox,
  test,
  webkit,
  type BrowserType,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { writeFileSync } from "node:fs";
import { en } from "../../src/copy";
import { feedbackPath, menuPath } from "../../src/domain/menu-url";
import {
  dashboardPath,
  fieldId,
  restaurantDetailsPath,
  restaurantMenusPath,
  restaurantNewPath,
  signInPath,
} from "../../src/features/owner/paths";
import {
  CONFIRM_GUARD_MS,
  FIRST_FOCUS_WAIT_MS,
} from "../../src/ui/alert-dialog-guard";
import { tabKey } from "../a11y/checks";
import { afterEffects, stopClock } from "../a11y/owner-lists";
import { ownerEnv, ownerStatePath } from "../a11y/owner-env";

// The link press's stop (D-259; Q-155, Q-217), on the stand-in, in
// Chromium, WebKit, and Firefox. When the path changes, by a link press,
// Back, or Forward, the empty stop at the start of the body takes focus at
// once, as since D-97, and a second stop right after it, named with the
// new page's title, is drawn and takes focus FIRST_FOCUS_WAIT_MS later,
// so a screen reader says the title and reads on from the top
// (src/core/a11y/focus-reset.tsx). What a screen reader says of it is
// Michael's to hear; this shows what the page does:
//
// - a fresh load of any page has no titled stop, moves no focus, and is
//   clean under axe, and a diner page with JavaScript off is as it was;
// - after a path change the titled stop holds the new page's title, the
//   title head holds at that instant, takes focus once, and the next Tab
//   is the skip link, after which the stop is gone;
// - on a stopped clock the empty stop holds focus until the wait ends, to
//   the millisecond;
// - a move of focus inside the wait is kept, and the stop never takes it;
// - a title that comes after its page is waited for with no timer, and no
//   stop is ever named with the page just left;
// - a Back pressed before the page in between had brought its title still
//   names the page returned to;
// - an arrival at a page with the same title as the page left names
//   nothing, and the one such pair a link joins is pinned here;
// - a change to only the query or only the fragment does nothing;
// - while the stop holds its words axe reports that one node under its
//   region rule and nothing else, and nothing once focus has left it.
//
// Two arrivals are read and written down, not judged: Leave in Details'
// dialog, and Add a restaurant's redirect, which brings a flash.
//
// The three engines are launched by hand here, since the local project is
// Chromium alone. Each test writes what it measured to record.json in its
// output folder.

const { code } = ownerEnv();
const standin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const menu = menuPath(code);
const feedback = feedbackPath(code);
const details = restaurantDetailsPath(code);
const menus = restaurantMenusPath(code);
const strings = en.owner.restaurants;
const leave = en.owner.dish.form.leave;
const LATE = "A title that came late";

const engines: [string, BrowserType][] = [
  ["Chromium", chromium],
  ["WebKit", webkit],
  ["Firefox", firefox],
];

// One arrival of focus: on the empty stop, on the titled stop, or anywhere
// else, with the stop's words, the title in head, and what Next's
// announcer held, at that instant.
type Focus = {
  // "the empty stop", "the titled stop", or the element's id or tag.
  on: string;
  words: string;
  title: string;
  announcer: string;
  at: number;
};
// One titled stop put on the page or taken off it, with its words.
type Drawn = { what: "drawn" | "gone"; words: string; title: string };
type Log = { __focus?: Focus[]; __drawn?: Drawn[] };
type Measured = { [key: string]: unknown };

async function listen(page: Page): Promise<void> {
  await page.evaluate(() => {
    const focus: Focus[] = [];
    const drawn: Drawn[] = [];
    const log = window as unknown as Log;
    log.__focus = focus;
    log.__drawn = drawn;
    document.addEventListener(
      "focusin",
      (event) => {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        const stop = target.hasAttribute("data-focus-reset")
          ? "the empty stop"
          : target.hasAttribute("data-focus-title")
            ? "the titled stop"
            : null;
        focus.push({
          on: stop ?? (target.id || target.localName),
          words: stop === null ? "" : (target.textContent ?? ""),
          title: document.title,
          announcer:
            document
              .querySelector("next-route-announcer")
              ?.shadowRoot?.querySelector("#__next-route-announcer__")
              ?.textContent ?? "",
          at: Math.round(performance.now()),
        });
      },
      true,
    );
    const titled = (node: Node): node is HTMLElement =>
      node instanceof HTMLElement && node.hasAttribute("data-focus-title");
    new MutationObserver((records) => {
      for (const each of records) {
        for (const node of each.addedNodes) {
          if (titled(node)) {
            drawn.push({
              what: "drawn",
              words: node.textContent ?? "",
              title: document.title,
            });
          }
        }
        for (const node of each.removedNodes) {
          if (titled(node)) {
            drawn.push({
              what: "gone",
              words: node.textContent ?? "",
              title: document.title,
            });
          }
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
}

const focusLog = (page: Page) =>
  page.evaluate(() => (window as unknown as Log).__focus ?? []);
const drawnLog = (page: Page) =>
  page.evaluate(() => (window as unknown as Log).__drawn ?? []);
const clearLogs = (page: Page) =>
  page.evaluate(() => {
    const log = window as unknown as Log;
    if (log.__focus) log.__focus.length = 0;
    if (log.__drawn) log.__drawn.length = 0;
  });

// The two stops as the page holds them now, and where focus is.
function stops(page: Page) {
  return page.evaluate(() => {
    const empty = [...document.querySelectorAll("[data-focus-reset]")];
    const titled = [...document.querySelectorAll("[data-focus-title]")];
    const skip = document.querySelector('a[href="#main"]');
    const active = document.activeElement;
    const before = (first: Element | undefined, second: Element | null) =>
      first !== undefined &&
      second !== null &&
      (first.compareDocumentPosition(second) &
        Node.DOCUMENT_POSITION_FOLLOWING) !==
        0;
    return {
      empty: empty.map((stop) => stop.textContent ?? ""),
      titled: titled.map((stop) => stop.textContent ?? ""),
      // The body's first three elements, in order: the empty stop, the
      // titled stop, the skip link.
      order:
        before(empty[0], titled[0] ?? null) && before(titled[0], skip ?? null),
      focus:
        active === null || active === document.body
          ? "nothing"
          : active.hasAttribute("data-focus-reset")
            ? "the empty stop"
            : active.hasAttribute("data-focus-title")
              ? "the titled stop"
              : active.getAttribute("href") === "#main"
                ? "the skip link"
                : active.id || active.localName,
      title: document.title,
    };
  });
}

async function withPage(
  engine: BrowserType,
  owner: boolean,
  run: (page: Page) => Promise<void>,
  script = true,
): Promise<void> {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      ...(owner ? { storageState: ownerStatePath } : {}),
      viewport: { width: 1280, height: 720 },
      javaScriptEnabled: script,
    });
    const page = await context.newPage();
    page.on("dialog", (dialog) => void dialog.accept());
    await run(page);
  } finally {
    await browser.close();
  }
}

async function load(page: Page, path: string): Promise<string> {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await listen(page);
  return page.title();
}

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

// A fresh load: one empty stop, no titled stop, focus on nothing, and no
// focus event from either stop.
async function expectFresh(page: Page, at: string): Promise<void> {
  await page.waitForTimeout(400);
  const now = await stops(page);
  expect(
    { empty: now.empty, titled: now.titled, focus: now.focus },
    `${at}: one empty stop, no titled stop, focus on nothing`,
  ).toEqual({ empty: [""], titled: [], focus: "nothing" });
  expect(await focusLog(page), `${at}: nothing took focus`).toEqual([]);
  expect(await drawnLog(page), `${at}: no titled stop was drawn`).toEqual([]);
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.map((violation) => ({
    rule: violation.id,
    nodes: violation.nodes.map((node) => node.html),
  }));
}

// After a path change: the empty stop took focus first, then the titled
// stop, once, its words the new page's title and the title head held at
// that instant; no stop was ever drawn with other words; focus rests on
// it, before the skip link. Returns the new title. The logs are cleared
// before the press by the caller.
async function expectNamed(
  page: Page,
  from: string,
  at: string,
): Promise<string> {
  await expect
    .poll(async () => (await stops(page)).focus, {
      message: `${at}: focus comes to rest on the titled stop`,
    })
    .toBe("the titled stop");
  const now = await stops(page);
  const title = now.title;
  expect(title, `${at}: the new page has a title`).not.toBe("");
  expect(title, `${at}: the title is not the page left`).not.toBe(from);
  expect(
    { empty: now.empty, titled: now.titled, order: now.order },
    `${at}: one empty stop, then the stop holding the title, then the skip link`,
  ).toEqual({ empty: [""], titled: [title], order: true });

  const log = (await focusLog(page)).filter(
    (each) => each.on === "the empty stop" || each.on === "the titled stop",
  );
  expect(
    log.map((each) => [each.on, each.words]),
    `${at}: the empty stop first, then the titled stop, once`,
  ).toEqual([
    ["the empty stop", ""],
    ["the titled stop", title],
  ]);
  expect(
    log[1]?.title,
    `${at}: head held the same title as the stop took focus`,
  ).toBe(title);
  expect(
    (await drawnLog(page)).map((each) => [each.what, each.words]),
    `${at}: one stop was drawn, with the new title`,
  ).toEqual([["drawn", title]]);
  record[at] = {
    title,
    from,
    wait: (log[1]?.at ?? 0) - (log[0]?.at ?? 0),
    announcer: log[1]?.announcer,
  };
  return title;
}

// The next Tab is the skip link, and the titled stop leaves the page.
async function expectTabToSkipLink(page: Page, at: string): Promise<void> {
  await page.keyboard.press(tabKey(page));
  await expect
    .poll(async () => (await stops(page)).focus, {
      message: `${at}: the next Tab is the skip link`,
    })
    .toBe("the skip link");
  await expect
    .poll(async () => (await stops(page)).titled, {
      message: `${at}: the titled stop has left the page`,
    })
    .toEqual([]);
  expect((await stops(page)).empty, `${at}: one empty stop`).toEqual([""]);
}

const navLink = (page: Page, href: string) =>
  page.locator(`a[href="${href}"]`).first();

const footerLink = (page: Page, words: string) =>
  page.locator("footer").getByRole("link", { name: words, exact: true });

async function knob(path: string) {
  const response = await fetch(`${standin}/__test/${path}`);
  if (!response.ok) throw new Error(`${path} failed: ${response.status}`);
}

for (const [name, engine] of engines) {
  test(`in ${name}, a fresh load of the dashboard and of a diner menu has one empty stop and no titled stop, moves no focus, and axe finds nothing`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, true, async (page) => {
      await load(page, dashboardPath);
      await expectFresh(page, "the dashboard");
      expect(await axe(page), "the dashboard: axe").toEqual([]);
    });
    await withPage(engine, false, async (page) => {
      await load(page, menu);
      await expectFresh(page, "the menu");
      expect(await axe(page), "the menu: axe").toEqual([]);
    });
  });

  test(`in ${name}, the first link press after a fresh load, and the press after it, each put focus on the empty stop and then on a stop named with the new page's title, once, and the next Tab is the skip link (D-259)`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, true, async (page) => {
      const loaded = await load(page, details);
      await expectFresh(page, "Details as loaded");

      await navLink(page, menus).click();
      const first = await expectNamed(page, loaded, "the first press");
      expect(new URL(page.url()).pathname).toBe(menus);
      await expectTabToSkipLink(page, "the first press");

      await clearLogs(page);
      const link = navLink(page, details);
      await link.focus();
      await clearLogs(page);
      await page.keyboard.press("Enter");
      const second = await expectNamed(page, first, "the second press");
      expect(new URL(page.url()).pathname).toBe(details);
      expect(second, "Details' own title again").toBe(loaded);
      await expectTabToSkipLink(page, "the second press");
    });
  });

  test(`in ${name}, on a stopped clock the empty stop holds focus from the press until the wait ends, the titled stop takes it at the wait and not a millisecond before, and keeps it`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, true, async (page) => {
      await page.clock.install();
      await load(page, details);
      const link = navLink(page, menus);
      await link.focus();
      await stopClock(page);
      await clearLogs(page);
      await page.keyboard.press("Enter");
      await page.waitForURL((url) => url.pathname === menus);
      await expect(
        page.locator("[data-focus-title]"),
        "the titled stop is drawn",
      ).toHaveCount(1);
      await afterEffects(page);
      expect((await stops(page)).focus, "at the press").toBe("the empty stop");
      await page.clock.runFor(FIRST_FOCUS_WAIT_MS - 1);
      expect((await stops(page)).focus, "a millisecond before").toBe(
        "the empty stop",
      );
      await page.clock.runFor(1);
      expect((await stops(page)).focus, "at the wait").toBe("the titled stop");
      await page.clock.runFor(1000);
      const now = await stops(page);
      expect(now.focus, "and keeps it").toBe("the titled stop");
      expect(now.titled, "named with the title").toEqual([now.title]);
    });
  });

  test(`in ${name}, a diner's press on "${en.menu.footer.feedback}" and then Back each name the stop with the arriving page's own title`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, false, async (page) => {
      const loaded = await load(page, menu);
      await expectFresh(page, "the menu as loaded");

      await footerLink(page, en.menu.footer.feedback).click();
      const there = await expectNamed(page, loaded, "to Feedback");
      expect(new URL(page.url()).pathname).toBe(feedback);
      await expect(page.locator("main h1")).toHaveText(en.feedback.heading);

      // Back with focus still on the titled stop.
      await clearLogs(page);
      await page.evaluate(() => window.history.back());
      await expect
        .poll(() => new URL(page.url()).pathname, { message: "Back" })
        .toBe(menu);
      const again = await expectNamedAfterBack(page, there, loaded);
      expect(again, "the menu's own title").toBe(loaded);
      await expectTabToSkipLink(page, "Back to the menu");
    });
  });

  test(`in ${name}, a Tab inside the wait keeps focus where it went: the titled stop never takes it and leaves the page`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, true, async (page) => {
      await page.clock.install();
      await load(page, details);
      const link = navLink(page, menus);
      await link.focus();
      await stopClock(page);
      await clearLogs(page);
      await page.keyboard.press("Enter");
      await page.waitForURL((url) => url.pathname === menus);
      await expect(page.locator("[data-focus-title]")).toHaveCount(1);
      await afterEffects(page);
      await page.clock.runFor(FIRST_FOCUS_WAIT_MS / 2);
      expect((await stops(page)).focus).toBe("the empty stop");
      await page.keyboard.press(tabKey(page));
      expect((await stops(page)).focus, "the Tab").toBe("the skip link");
      await page.clock.runFor(1000);
      await afterEffects(page);
      const now = await stops(page);
      expect(now.focus, "after the wait").toBe("the skip link");
      await expect(page.locator("[data-focus-title]")).toHaveCount(0);
      expect(
        (await focusLog(page)).map((each) => each.on),
        "the titled stop never took focus",
      ).not.toContain("the titled stop");
    });
  });

  test(`in ${name}, a title that comes after its page is waited for: the empty stop holds focus and no stop is drawn until the title lands, then the titled stop takes it; with focus moved first, nothing moves`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, true, async (page) => {
      // The Menus page's title, read from a load of its own.
      const next = await load(page, menus);

      for (const moved of [false, true]) {
        const at = moved ? "focus moved first" : "focus left alone";
        await load(page, details);
        // The page being left is given the next page's title, so the
        // press brings no new title.
        await page.evaluate((title) => {
          document.title = title;
        }, next);
        await clearLogs(page);
        await navLink(page, menus).click();
        await page.waitForURL((url) => url.pathname === menus);
        await expect(page.locator("main h1")).toHaveText(
          en.owner.menus.heading,
        );
        await page.waitForTimeout(600);
        const waiting = await stops(page);
        expect(
          {
            focus: waiting.focus,
            titled: waiting.titled,
            title: waiting.title,
          },
          `${at}: the empty stop holds focus and no stop is named`,
        ).toEqual({ focus: "the empty stop", titled: [], title: next });
        expect(await drawnLog(page), `${at}: nothing was drawn`).toEqual([]);

        if (moved) await page.keyboard.press(tabKey(page));
        await page.evaluate((title) => {
          document.title = title;
        }, LATE);
        if (moved) {
          await page.waitForTimeout(600);
          const after = await stops(page);
          expect(
            { focus: after.focus, titled: after.titled },
            `${at}: the late title moves nothing and names nothing`,
          ).toEqual({ focus: "the skip link", titled: [] });
          expect(await drawnLog(page), `${at}: nothing was drawn`).toEqual([]);
        } else {
          await expect
            .poll(async () => (await stops(page)).focus, {
              message: `${at}: the titled stop takes focus once the title lands`,
            })
            .toBe("the titled stop");
          expect((await stops(page)).titled).toEqual([LATE]);
          expect(
            (await drawnLog(page)).map((each) => [each.what, each.words]),
            `${at}: one stop, drawn with the late title`,
          ).toEqual([["drawn", LATE]]);
          await expectTabToSkipLink(page, at);
        }
      }
    });
  });

  // A page left before its title came: the press brings no title the page
  // can see, made by hand by holding document.title at Details' own words
  // while Menus arrives, and Back returns to Details, whose title head
  // last held on that same path.
  test(`in ${name}, Back to a page, pressed before the page in between had brought its title, names the stop with the title of the page returned to`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, true, async (page) => {
      const loaded = await load(page, details);
      await page.evaluate((title) => {
        Object.defineProperty(document, "title", {
          configurable: true,
          get: () => title,
        });
      }, loaded);
      await navLink(page, menus).click();
      await page.waitForURL((url) => url.pathname === menus);
      await expect(page.locator("main h1")).toHaveText(en.owner.menus.heading);
      await page.waitForTimeout(600);
      const waiting = await stops(page);
      expect(
        { focus: waiting.focus, titled: waiting.titled },
        "on Menus the empty stop holds focus and no stop is named",
      ).toEqual({ focus: "the empty stop", titled: [] });

      await clearLogs(page);
      await page.evaluate(() => {
        delete (document as unknown as { title?: string }).title;
      });
      await page.evaluate(() => window.history.back());
      await expect
        .poll(() => new URL(page.url()).pathname, { message: "Back" })
        .toBe(details);
      await expect
        .poll(async () => (await stops(page)).focus, {
          message: "Back: focus comes to rest on the titled stop",
        })
        .toBe("the titled stop");
      const now = await stops(page);
      expect(
        { titled: now.titled, title: now.title },
        "Back: the stop holds Details' title",
      ).toEqual({ titled: [loaded], title: loaded });
      expect(
        (await drawnLog(page)).map((each) => [each.what, each.words]),
        "Back: one stop was drawn, with Details' title",
      ).toEqual([["drawn", loaded]]);
      await expectTabToSkipLink(page, "Back");
    });
  });

  // The one pair of addresses a link joins that share a title: at the
  // restaurant's bare address the list of menus links the menu on show to
  // its own address. Head's title does not change, so nothing tells the
  // arriving page's title from the title of the page left, and nothing is
  // named: focus rests on the empty stop, as it did before the titled stop.
  test(`in ${name}, a press on the current menu's own link at the restaurant's bare address arrives at a page with the same title and names nothing: the empty stop holds focus`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, false, async (page) => {
      const loaded = await load(page, menu);
      const current = page.locator('a[aria-current="page"]');
      const own = (await current.getAttribute("href")) ?? "";
      expect(own.startsWith(`${menu}/`), "the menu's own address").toBe(true);
      await current.click();
      await page.waitForURL((url) => url.pathname === own);
      await page.waitForTimeout(600);
      const now = await stops(page);
      expect(
        { focus: now.focus, titled: now.titled, title: now.title },
        "the same title, the empty stop, no titled stop",
      ).toEqual({ focus: "the empty stop", titled: [], title: loaded });
      expect(await drawnLog(page), "nothing was drawn").toEqual([]);
    });
  });

  test(`in ${name}, a change to only the query through Next's router, and a press on an in-page link, move no focus to either stop and draw no titled stop`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, false, async (page) => {
      await load(page, menu);
      const pushed = await page.evaluate(() => {
        const next = (
          window as unknown as {
            next?: { router?: { push(href: string): void } };
          }
        ).next;
        if (!next?.router) return false;
        next.router.push(`${window.location.pathname}?probe=1`);
        return true;
      });
      expect(pushed, "Next's router is on the window").toBe(true);
      await page.waitForURL((url) => url.search === "?probe=1");
      await page.waitForTimeout(600);
      expect(await focusLog(page), "a query: nothing took focus").toEqual([]);
      expect(await drawnLog(page), "a query: nothing was drawn").toEqual([]);
      expect((await stops(page)).titled).toEqual([]);

      const skip = page.locator('a[href="#main"]');
      await skip.focus();
      await clearLogs(page);
      await page.keyboard.press("Enter");
      await page.waitForURL((url) => url.hash === "#main");
      await page.waitForTimeout(600);
      expect(
        (await focusLog(page)).filter(
          (each) =>
            each.on === "the empty stop" || each.on === "the titled stop",
        ),
        "a fragment: neither stop took focus",
      ).toEqual([]);
      expect(await drawnLog(page), "a fragment: nothing was drawn").toEqual([]);
      record["after the skip link"] = (await stops(page)).focus;
    });
  });

  test(`in ${name}, while the stop holds the title axe reports that one node under region and nothing else, and once focus has left it axe reports nothing, on an owner page and on a diner page`, async () => {
    test.setTimeout(180_000);
    const arrivals: [string, boolean, string, (page: Page) => Promise<void>][] =
      [
        [
          "an owner page",
          true,
          details,
          async (page) => navLink(page, menus).click(),
        ],
        [
          "a diner page",
          false,
          menu,
          async (page) => footerLink(page, en.menu.footer.feedback).click(),
        ],
      ];
    for (const [at, owner, from, press] of arrivals) {
      await withPage(engine, owner, async (page) => {
        const loaded = await load(page, from);
        expect(await axe(page), `${at}, as loaded: axe`).toEqual([]);
        await press(page);
        await expectNamed(page, loaded, at);
        await page.waitForLoadState("networkidle");
        const named = await axe(page);
        record[`${at}, while named`] = named;
        expect(
          named.map((each) => each.rule),
          `${at}, while the stop holds the title: region alone`,
        ).toEqual(["region"]);
        expect(named[0]?.nodes.length, `${at}: one node`).toBe(1);
        expect(named[0]?.nodes[0], `${at}: the titled stop`).toContain(
          "data-focus-title",
        );
        expect(
          (await stops(page)).focus,
          `${at}: the scan moved no focus`,
        ).toBe("the titled stop");

        await expectTabToSkipLink(page, at);
        expect(
          await axe(page),
          `${at}, after focus has left the stop: axe`,
        ).toEqual([]);
      });
    }
  });

  test(`in ${name}, with JavaScript off a diner menu and its Feedback page have one empty stop and no titled stop`, async () => {
    test.setTimeout(120_000);
    await withPage(
      engine,
      false,
      async (page) => {
        const response = await page.goto(menu);
        expect(response?.status()).toBe(200);
        expect(await response?.text(), "the served page").not.toContain(
          "data-focus-title",
        );
        const read = () =>
          page.evaluate(() => ({
            empty: [...document.querySelectorAll("[data-focus-reset]")].map(
              (stop) => stop.textContent ?? "",
            ),
            titled: document.querySelectorAll("[data-focus-title]").length,
            body: document.activeElement === document.body,
          }));
        expect(await read(), "the menu").toEqual({
          empty: [""],
          titled: 0,
          body: true,
        });
        await footerLink(page, en.menu.footer.feedback).click();
        await page.waitForURL((url) => url.pathname === feedback);
        expect(await read(), "Feedback, a full load").toEqual({
          empty: [""],
          titled: 0,
          body: true,
        });
      },
      false,
    );
  });

  // Read and written down, not judged beyond the arrival itself: Leave
  // closes the dialog, which gives focus back to the link, and then the
  // path changes.
  test(`in ${name}, Leave in Details' dialog arrives as any link press does: what took focus, in order, is written down`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, true, async (page) => {
      const loaded = await load(page, details);
      await page
        .getByRole("textbox", { name: strings.fields.name, exact: true })
        .fill("Typed and not saved");
      const link = navLink(page, menus);
      await link.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("alertdialog", {
        name: leave.question,
        exact: true,
      });
      await expect(dialog).toHaveCount(1);
      await page.waitForTimeout(CONFIRM_GUARD_MS + 100);
      await clearLogs(page);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await page.waitForURL((url) => url.pathname === menus);
      await page.waitForTimeout(800);
      record["after Leave"] = {
        focus: (await focusLog(page)).map((each) => [each.on, each.words]),
        drawn: (await drawnLog(page)).map((each) => [each.what, each.words]),
        rest: await stops(page),
        from: loaded,
      };
      await expect(dialog).toHaveCount(0);
    });
  });

  // Read and written down: the one path change that brings a flash. Which
  // of the flash's dismiss button and the stops holds focus is today's
  // winner, kept.
  test(`in ${name}, Add a restaurant's arrival at Details with its flash: what took focus, in order, is written down`, async () => {
    test.setTimeout(120_000);
    await withPage(engine, true, async (page) => {
      await load(page, restaurantNewPath());
      const field = (words: string) =>
        page.getByRole("textbox", { name: words, exact: true });
      await field(strings.fields.name).fill("Second Stand-in");
      await field(strings.fields.address).fill("2 Main Street");
      await field(strings.fields.city).fill("Reading");
      const region = page.locator(`#${fieldId("region")}`);
      await region.click();
      await page
        .getByRole("option", { name: strings.states.PA, exact: true })
        .click();
      await expect(region).toContainText(strings.states.PA);
      await field(strings.fields.postalCode).fill("19601");
      await clearLogs(page);
      await page
        .getByRole("button", { name: strings.new.submit, exact: true })
        .click();
      try {
        await page.waitForURL(/created=1/);
        await page.waitForTimeout(2500);
        record["after Add a restaurant"] = {
          focus: (await focusLog(page)).map((each) => [
            each.on,
            each.words,
            each.at,
          ]),
          drawn: (await drawnLog(page)).map((each) => [each.what, each.words]),
          rest: await stops(page),
        };
        await expect(page.locator("main h1")).toHaveText(
          strings.details.heading,
        );
      } finally {
        await knob("remove-created");
      }
    });
  });
}

// Back arrives with focus on the titled stop of the page being left, which
// leaves with that page: focus passes through nothing, then the empty
// stop, then the new titled stop. Nothing is ever drawn with the title of
// the page left.
async function expectNamedAfterBack(
  page: Page,
  from: string,
  expected: string,
): Promise<string> {
  await expect
    .poll(async () => (await stops(page)).titled, {
      message: "Back: the stop is named with the arriving page's title",
    })
    .toEqual([expected]);
  await expect
    .poll(async () => (await stops(page)).focus, {
      message: "Back: focus comes to rest on the titled stop",
    })
    .toBe("the titled stop");
  const now = await stops(page);
  expect(now.title, "Back: the title is not the page left").not.toBe(from);
  expect(now.empty, "Back: one empty stop").toEqual([""]);
  const log = (await focusLog(page)).filter(
    (each) => each.on === "the empty stop" || each.on === "the titled stop",
  );
  expect(
    log.map((each) => [each.on, each.words]),
    "Back: the empty stop first, then the titled stop, once",
  ).toEqual([
    ["the empty stop", ""],
    ["the titled stop", expected],
  ]);
  expect(
    (await drawnLog(page)).map((each) => [each.what, each.words]),
    "Back: the old stop left with its page, and one was drawn with the new title",
  ).toEqual([
    ["gone", from],
    ["drawn", expected],
  ]);
  record["Back"] = {
    title: now.title,
    from,
    wait: (log[1]?.at ?? 0) - (log[0]?.at ?? 0),
    announcer: log[1]?.announcer,
  };
  return now.title;
}

// What the build serves for a diner menu, each page its switcher links to,
// Feedback, and the sign-in page, written to this test's output folder, so
// a build of HEAD and a build with the stop can be compared byte for byte
// (the build's own names and the stand-in's random ids aside). Also the
// title of each, to see whether two pages a link joins share one.
test("the served HTML of the diner menu, its switcher pages, Feedback, and the sign-in page is written down with each page's title", async ({
  page,
  playwright,
}, info) => {
  const plain = await playwright.request.newContext({
    baseURL: info.project.use.baseURL,
  });
  try {
    await page.goto(menu);
    const switcher = await page.evaluate(
      (prefix) =>
        [...document.querySelectorAll("a[href]")]
          .map((link) => link.getAttribute("href") ?? "")
          .filter((href) => href.startsWith(`${prefix}/`)),
      menu,
    );
    const paths = [menu, ...new Set(switcher), feedback, signInPath];
    const titles: { [path: string]: string } = {};
    for (const [index, path] of paths.entries()) {
      const response = await plain.get(path);
      expect(response.status(), path).toBe(200);
      const html = await response.text();
      writeFileSync(info.outputPath(`served-${index}.html`), html);
      titles[path] = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
      expect(html, `${path}: no titled stop is served`).not.toContain(
        "data-focus-title",
      );
    }
    writeFileSync(
      info.outputPath("served.json"),
      `${JSON.stringify({ paths, titles }, null, 2)}\n`,
    );
  } finally {
    await plain.dispose();
  }
});
