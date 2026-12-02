import { expect, test, type Page } from "@playwright/test";
import { en } from "../../src/copy";
import {
  dashboardPath,
  restaurantDetailsPath,
} from "../../src/features/owner/paths";
import { ownerEnv } from "../a11y/owner-env";
import { flashBanner, setNotice } from "../a11y/saved-banner";

// The branch listen-focus only (D-244's line 2, D-250), never merged. A
// sitting is not spent on a candidate that does not do what its line says,
// so each one on a real page is proven here first, on the stand-in: the
// choice made at /listen holds across a full load; each link-press shape
// (Q-155) lands where its name says and the next Tab is the skip link; and
// the flash's candidate (Q-185) puts focus back on the dismiss button once
// when focus comes to rest on main, never under today's shape and never
// after a key press, with the record written for /listen to show. What a
// screen reader says of any of it is Michael's to hear.

const { code } = ownerEnv();
const details = restaurantDetailsPath(code);
const strings = en.listen;
const dismissed = `button, ${en.ui.banner.dismiss}`;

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

type Resets = { __resets?: string[] };

// Notes the words of each focus reset stop as focus arrives on it, then
// presses the page's link to the dashboard, a client navigation.
async function pressToDashboard(page: Page) {
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as Resets).__resets = log;
    document.addEventListener("focusin", (event) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.hasAttribute("data-focus-reset")
      ) {
        log.push(target.textContent ?? "");
      }
    });
  });
  await page.getByRole("link", { name: strings.toApp, exact: true }).click();
  await page.waitForURL(`**${dashboardPath}`);
}

const resets = (page: Page) =>
  page.evaluate(() => (window as unknown as Resets).__resets ?? []);

const shapes = [
  [strings.reset.today, [""]],
  [strings.reset.named, [strings.topOfPage]],
  [strings.reset.namedLate, ["", strings.topOfPage]],
] as const;

for (const [words, stops] of shapes) {
  test(`after a link press, "${words}" puts focus on its stops in order, each before the skip link, and the next Tab is the skip link (Q-155)`, async ({
    page,
  }) => {
    await choose(page, words);
    await pressToDashboard(page);
    await expect
      .poll(() => resets(page), {
        message: "focus arrives on the shape's stops, in order",
      })
      .toEqual(stops);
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
    expect(active.text, "the stop's words").toBe(stops[stops.length - 1]);
    expect(active.beforeSkip, "the stop sits before the skip link").toBe(true);
    await page.keyboard.press("Tab");
    await expect(
      page.locator('a[href="#main"]'),
      "the next Tab is the skip link",
    ).toBeFocused();
  });
}

async function loadWithFlash(page: Page) {
  await setNotice(page, "details-saved", details);
  await page.goto(details);
  const banner = flashBanner(page, "success");
  await expect(banner).toHaveCount(1);
  const dismiss = banner.getByRole("button", {
    name: en.ui.banner.dismiss,
    exact: true,
  });
  await expect(dismiss, "the served autofocus holds").toBeFocused();
  return dismiss;
}

const focusMain = (page: Page) =>
  page.evaluate(() => document.querySelector("main")?.focus());

const mainIsActive = (page: Page) =>
  page.evaluate(
    () => document.activeElement === document.querySelector("main"),
  );

async function record(page: Page) {
  await page.goto("/listen");
  await page.waitForLoadState("networkidle");
  return page.locator("main").innerText();
}

test("a flash's load under today's shape leaves focus where it goes, and /listen shows the record (Q-185)", async ({
  page,
}) => {
  await loadWithFlash(page);
  await focusMain(page);
  await page.waitForTimeout(300);
  expect(await mainIsActive(page), "today's shape moves nothing").toBe(true);
  const text = await record(page);
  expect(text).toContain(`Page: ${details}`);
  expect(text).toContain(`Shape: ${strings.flash.today}`);
  expect(text).toContain("Focus arrived on main.");
  expect(text).not.toContain("The candidate moved focus");
});

test('a flash\'s load under "Kept on the button" puts focus back on the dismiss button when it comes to rest on main, one time only (Q-185)', async ({
  page,
}) => {
  await choose(page, strings.flash.kept);
  const dismiss = await loadWithFlash(page);
  await focusMain(page);
  await expect(dismiss, "focus goes back to the button").toBeFocused();
  await focusMain(page);
  await page.waitForTimeout(300);
  expect(await mainIsActive(page), "the second time it is left alone").toBe(
    true,
  );
  const text = await record(page);
  expect(text).toContain(`Shape: ${strings.flash.kept}`);
  expect(text).toContain(`The candidate moved focus to ${dismissed}.`);
});

test('a flash\'s load under "Kept on the button" moves nothing after a key press (Q-185)', async ({
  page,
}) => {
  await choose(page, strings.flash.kept);
  await loadWithFlash(page);
  await page.keyboard.press("Shift");
  await focusMain(page);
  await page.waitForTimeout(300);
  expect(await mainIsActive(page), "the owner has moved on").toBe(true);
  const text = await record(page);
  expect(text).toContain("The first key press.");
  expect(text).not.toContain("The candidate moved focus");
});
