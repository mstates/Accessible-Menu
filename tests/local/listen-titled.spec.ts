import { expect, test, type Page } from "@playwright/test";
import { en } from "../../src/copy";
import { pageTitle } from "../../src/copy/title";
import {
  dashboardPath,
  restaurantDetailsPath,
} from "../../src/features/owner/paths";
import { ownerEnv } from "../a11y/owner-env";

// The branch listen-focus only, round 2 (Q-155), never merged. The fourth
// choice at /listen names the focus reset's stop with the page's own
// title. A sitting is not spent on a candidate that does not do what its
// line says, so it is proven here first, on the stand-in: the choice holds
// across a full load; after a link press focus comes to rest on a stop
// whose words are the new page's title, that stop takes focus once, it
// sits before the skip link, and the next Tab is the skip link. Two
// presses: to the dashboard, whose title is fixed, and from there to
// Details, whose title is made from the restaurant's row.
//
// A title can come after its page (Architecture's register, entry 8), and
// on the stand-in it does not, so the last two tests make it late by hand:
// the page being left is given the next page's title before the press, so
// the press brings no new title, and a new one is written a moment later.
// The empty stop holds focus until then, the titled stop takes it when the
// title lands, and it is left alone when focus has moved.
//
// It also notes what it saw of the title's timing, for the row on the
// title lost on the iPhone: whether the empty stop took focus first, which
// means the title came after the page, how long after, and what Next's
// route announcer held as the titled stop took focus. What a screen reader
// says of any of it is Michael's to hear.

const { code } = ownerEnv();
const details = restaurantDetailsPath(code);
const strings = en.listen;
const listenTitle = pageTitle(en, strings.title);
const dashboardTitle = pageTitle(en, en.owner.title);
const LATE = "A title that came late";

type Stop = { text: string; title: string; announcer: string; ms: number };
type Log = { __stops?: Stop[] };

async function choose(page: Page, words: string) {
  await page.goto("/listen");
  await page.waitForLoadState("networkidle");
  await page.getByText(words, { exact: true }).click();
  const radio = page.getByRole("radio", { name: words, exact: true });
  await expect(radio).toBeChecked();
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(radio, "the choice holds across a full load").toBeChecked();
}

// Notes each focus reset stop as focus arrives on it: its words, the title
// in head, and what Next's announcer holds, at that instant.
async function listenForStops(page: Page) {
  await page.evaluate(() => {
    const log: Stop[] = [];
    (window as unknown as Log).__stops = log;
    document.addEventListener("focusin", (event) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.hasAttribute("data-focus-reset")
      ) {
        log.push({
          text: target.textContent ?? "",
          title: document.title,
          announcer:
            document
              .querySelector("next-route-announcer")
              ?.shadowRoot?.querySelector("#__next-route-announcer__")
              ?.textContent ?? "",
          ms: Math.round(performance.now()),
        });
      }
    });
  });
}

const stops = (page: Page) =>
  page.evaluate(() => (window as unknown as Log).__stops ?? []);

const clearStops = (page: Page) =>
  page.evaluate(() => {
    const log = (window as unknown as Log).__stops;
    if (log) log.length = 0;
  });

// After a press: focus rests on the titled stop, its words the new page's
// title and not the page left behind; the titled stop took focus once;
// it sits before the skip link; the next Tab is the skip link.
async function arrived(page: Page, from: string, press: string) {
  await expect
    .poll(
      async () => {
        const log = await stops(page);
        const last = log.at(-1);
        return last !== undefined && last.text !== "";
      },
      { message: "focus arrives on a stop that has words" },
    )
    .toBe(true);
  await page.waitForLoadState("networkidle");
  const title = await page.title();
  expect(title, "the new page has a title of its own").not.toBe("");
  expect(title, "the title is the new page's").not.toBe(from);

  const log = await stops(page);
  const named = log.filter((stop) => stop.text !== "");
  expect(
    named.map((stop) => stop.text),
    "the titled stop takes focus once, with the new page's title",
  ).toEqual([title]);
  const titled = named[0];
  if (!titled) throw new Error("no titled stop took focus");
  expect(titled.title, "the title in head as the stop took focus").toBe(title);
  const before = log.filter((stop) => stop.text === "");
  expect(
    before.length,
    "at most one empty stop comes first",
  ).toBeLessThanOrEqual(1);
  expect(log.at(-1)?.text, "the titled stop is the last").toBe(title);

  const active = await page.evaluate(() => {
    const element = document.activeElement;
    const skip = document.querySelector('a[href="#main"]');
    return {
      reset: element?.hasAttribute("data-focus-reset") ?? false,
      text: element?.textContent ?? "",
      beforeSkip:
        element !== null &&
        skip !== null &&
        (element.compareDocumentPosition(skip) &
          Node.DOCUMENT_POSITION_FOLLOWING) !==
          0,
    };
  });
  expect(active.reset, "focus rests on a focus reset stop").toBe(true);
  expect(active.text, "the stop's words are the title").toBe(title);
  expect(active.beforeSkip, "the stop sits before the skip link").toBe(true);

  const first = before[0];
  const reading = `${press}: the title was ${
    first
      ? `late, ${titled.ms - first.ms} ms after the empty stop took focus`
      : "in head with the page, and the titled stop took focus at once"
  }; Next's announcer then held ${
    titled.announcer === "" ? "nothing" : `"${titled.announcer}"`
  }; the title is "${title}".`;
  test.info().annotations.push({ type: "title-timing", description: reading });
  console.log(`[listen-titled] ${reading}`);

  await page.keyboard.press("Tab");
  await expect(
    page.locator('a[href="#main"]'),
    "the next Tab is the skip link",
  ).toBeFocused();
  return title;
}

test(`after a link press, "${strings.reset.titled}" puts focus on a stop named with the new page's title, once, before the skip link, and the next Tab is the skip link (Q-155)`, async ({
  page,
}) => {
  await choose(page, strings.reset.titled);
  await listenForStops(page);

  await page.getByRole("link", { name: strings.toApp, exact: true }).click();
  await page.waitForURL(`**${dashboardPath}`);
  const dashboard = await arrived(
    page,
    listenTitle,
    "to the dashboard, a fixed title",
  );

  await clearStops(page);
  await page.locator(`main a[href="${details}"]`).click();
  await page.waitForURL(`**${details}`);
  await arrived(page, dashboard, "to Details, a title made from the row");
});

test(`"${strings.reset.titled}" keeps today's page until a link is pressed: the stop holds the title and nothing takes focus on a full load (Q-155)`, async ({
  page,
}) => {
  await choose(page, strings.reset.titled);
  await page.goto(dashboardPath);
  await page.waitForLoadState("networkidle");
  const title = await page.title();
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          [...document.querySelectorAll("[data-focus-reset]")].map(
            (stop) => stop.textContent ?? "",
          ),
        ),
      { message: "an empty stop, then the stop holding the title" },
    )
    .toEqual(["", title]);
  expect(
    await page.evaluate(
      () => document.activeElement?.hasAttribute("data-focus-reset") ?? false,
    ),
    "a full load places no focus on a stop",
  ).toBe(false);
});

// The page being left takes the dashboard's title, so the press to the
// dashboard brings no new one: the title is "not here yet" as far as the
// stop can tell. Focus then rests on the empty stop, today's shape.
async function pressWithNoNewTitle(page: Page) {
  await choose(page, strings.reset.titled);
  await listenForStops(page);
  await page.evaluate((title) => {
    document.title = title;
  }, dashboardTitle);
  await expect(
    page.locator("[data-focus-reset]").nth(1),
    "the stop holds the title written to head",
  ).toHaveText(dashboardTitle);
  await page.getByRole("link", { name: strings.toApp, exact: true }).click();
  await page.waitForURL(`**${dashboardPath}`);
  await page.waitForLoadState("networkidle");
  await expect
    .poll(async () => (await stops(page)).map((stop) => stop.text), {
      message: "the empty stop takes focus, and nothing else",
    })
    .toEqual([""]);
  await page.waitForTimeout(300);
  expect(
    (await stops(page)).map((stop) => stop.text),
    "with no new title the shape is today's",
  ).toEqual([""]);
}

test(`"${strings.reset.titled}": when the title comes after the page, the empty stop holds focus and the titled stop takes it as the title lands (Q-155)`, async ({
  page,
}) => {
  await pressWithNoNewTitle(page);
  await page.evaluate((title) => {
    document.title = title;
  }, LATE);
  await expect
    .poll(async () => (await stops(page)).map((stop) => stop.text), {
      message: "the titled stop takes focus once, with the late title",
    })
    .toEqual(["", LATE]);
  expect(
    await page.evaluate(() => document.activeElement?.textContent ?? ""),
    "focus rests on the stop that holds the late title",
  ).toBe(LATE);
  await page.keyboard.press("Tab");
  await expect(
    page.locator('a[href="#main"]'),
    "the next Tab is the skip link",
  ).toBeFocused();
});

test(`"${strings.reset.titled}": a title that comes late moves nothing once focus has moved (Q-155)`, async ({
  page,
}) => {
  await pressWithNoNewTitle(page);
  await page.keyboard.press("Tab");
  const skip = page.locator('a[href="#main"]');
  await expect(skip, "the owner has moved to the skip link").toBeFocused();
  await page.evaluate((title) => {
    document.title = title;
  }, LATE);
  await expect(
    page.locator("[data-focus-reset]").nth(1),
    "the stop takes the late title's words",
  ).toHaveText(LATE);
  await page.waitForTimeout(300);
  await expect(skip, "focus stays where the owner put it").toBeFocused();
  expect(
    (await stops(page)).map((stop) => stop.text),
    "the titled stop never took focus",
  ).toEqual([""]);
});
