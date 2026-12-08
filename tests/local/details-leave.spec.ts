import {
  chromium,
  expect,
  firefox,
  test,
  webkit,
  type BrowserType,
  type Locator,
  type Page,
} from "@playwright/test";
import { en } from "../../src/copy";
import { fill } from "../../src/copy/fill";
import { timeFieldLabel } from "../../src/features/owner/form-data";
import {
  dashboardPath,
  fieldId,
  restaurantDetailsPath,
  restaurantMenusPath,
} from "../../src/features/owner/paths";
import { CONFIRM_GUARD_MS } from "../../src/ui/alert-dialog-guard";
import { ownerEnv, ownerStatePath } from "../a11y/owner-env";
import { flashBanner } from "../a11y/saved-banner";
import { saveAndLand, summaryHeading } from "./save";

// Details asks before it leaves (D-258), as a dish's pages do (D-229), on
// the stand-in. A link pressed while the form holds a value the save would
// send that the page did not load with asks first, through the one dialog,
// in the leave question's own words; Keep editing stays with focus back on
// the link and everything typed still there; Leave goes. What counts is
// read from the form at the press by the save's own reader, so every kind
// of value counts and a value put back does not: a text, a time, an Open
// 24 hours box, a second time, the State, the Time zone, the address
// finder's fill, a preparation note's box, and the icons box. The finder's
// own search text is not sent and never counts. A link pressed while a
// save is on its way is held with no question, and the save's own load
// asks nothing. The browser's warning is armed only while the page holds
// such a change. Add a restaurant is the same form and asks too. The skip
// link never asks: it leaves nothing.

const { code } = ownerEnv();
const standin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const details = restaurantDetailsPath(code);
const menus = restaurantMenusPath(code);
const strings = en.owner.restaurants;
const leave = en.owner.dish.form.leave;
const monday = strings.days.mon;
const wednesday = strings.days.wed;
const mainStreet = "2 Main Street, Reading, PA, USA";
const typedName = "Typed and not saved";

async function knob(path: string, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params);
  const response = await fetch(`${standin}/__test/${path}?${query}`);
  if (!response.ok) throw new Error(`${path} failed: ${response.status}`);
  return response;
}

async function writes(): Promise<number> {
  return ((await (await knob("writes")).json()) as string[]).length;
}

function field(page: Page, name: string) {
  return page.getByRole("textbox", { name, exact: true });
}

function time(page: Page, day: string, index: number, side: "open" | "close") {
  return field(page, timeFieldLabel(strings.fields, day, index, side));
}

function leaveDialog(page: Page) {
  return page.getByRole("alertdialog", { name: leave.question, exact: true });
}

// Menus in the restaurant's nav, the link every test here presses.
function menusLink(page: Page) {
  return page.locator(`a[href="${menus}"]`).first();
}

const pathOf = (page: Page) => new URL(page.url()).pathname;

// Whether the browser's own warning would show on an unload: a synthetic
// beforeunload tells whether a handler cancelled it, as the dish pages'
// gate test reads it.
const armed = (page: Page) =>
  page.evaluate(
    () =>
      !window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
  );

async function openDetails(page: Page) {
  await page.goto(details);
  await page.waitForLoadState("networkidle");
}

// The page holds a change: the warning is armed, and a press on Menus
// opens the question and moves nothing. Escape stays, with focus back on
// the link.
async function expectAsks(page: Page, at: string) {
  expect(await armed(page), `${at}: the browser's warning is armed`).toBe(true);
  await menusLink(page).click();
  await expect(leaveDialog(page), `${at}: the question opens`).toHaveCount(1);
  expect(pathOf(page), `${at}: nothing moved`).toBe(details);
  await page.keyboard.press("Escape");
  await expect(leaveDialog(page)).toHaveCount(0);
  await expect(
    menusLink(page),
    `${at}: focus is back on the link`,
  ).toBeFocused();
}

// The page holds no change: the warning is not armed. That the link then
// goes is pressed once, at the end of the test that walks the kinds.
async function expectClean(page: Page, at: string) {
  expect(await armed(page), `${at}: not armed`).toBe(false);
}

async function pick(page: Page, trigger: Locator, option: string) {
  await trigger.click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(trigger).toContainText(option);
}

test.afterEach(async () => {
  await knob("delay", { ms: "0" });
  await knob("places-log");
});

test("Details as it loaded lets a link in the restaurant's nav go with no question, and the browser's warning is not armed", async ({
  page,
}) => {
  await openDetails(page);
  expect(await armed(page), "as loaded: not armed").toBe(false);
  await menusLink(page).click();
  await page.waitForURL((url) => url.pathname === menus);
  await expect(leaveDialog(page), "no question").toHaveCount(0);
});

test("on Details a nav link pressed with a changed name asks first in the dialog named by its question, with focus on Keep editing; Keep editing returns focus to the link with the typed name kept; Leave goes, nothing is written, and Details opened again shows the saved name", async ({
  page,
}) => {
  await openDetails(page);
  const before = await writes();
  const name = field(page, strings.fields.name);
  const saved = await name.inputValue();
  await name.fill(typedName);
  const link = menusLink(page);
  await link.focus();
  await page.keyboard.press("Enter");
  const dialog = leaveDialog(page);
  await expect(dialog, "an alert dialog named by its question").toHaveCount(1);
  await expect(dialog.getByRole("heading", { level: 2 })).toHaveText(
    leave.question,
  );
  await expect(dialog).toHaveAccessibleDescription(leave.note);
  expect(pathOf(page), "nothing moved").toBe(details);
  const keep = dialog.getByRole("button", { name: leave.keep, exact: true });
  const go = dialog.getByRole("button", { name: leave.leave, exact: true });
  await expect(keep, "focus moves to Keep editing (D-136)").toBeFocused();

  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(link, "Keep editing returns focus to the link").toBeFocused();
  expect(pathOf(page)).toBe(details);
  await expect(name, "the typed name is still in the field").toHaveValue(
    typedName,
  );

  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(1);
  await expect(keep).toBeFocused();
  // Leave is held back for half a second after the dialog opens (D-136).
  await page.waitForTimeout(CONFIRM_GUARD_MS + 100);
  await page.keyboard.press("Tab");
  await expect(go).toBeFocused();
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => url.pathname === menus);
  await expect(leaveDialog(page)).toHaveCount(0);
  expect(await writes(), "nothing was written").toBe(before);

  await openDetails(page);
  await expect(name, "Details shows the saved name").toHaveValue(saved);
});

test("each kind of value the save sends makes Details ask on its own, and put back as it loaded it does not: a text, a time, an Open 24 hours box, a second time typed and then removed, the State, the Time zone, the address finder's fill, a preparation note's box, and the icons box; a blank second time and the finder's own search text never count; and with everything put back the link goes", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openDetails(page);
  const before = await writes();
  await expectClean(page, "as loaded");

  // A text: the name, then the allergen note.
  const name = field(page, strings.fields.name);
  const savedName = await name.inputValue();
  await name.fill(`${savedName} Two`);
  await expectAsks(page, "a name typed");
  await name.fill(savedName);
  await expectClean(page, "the name typed back");
  const note = field(page, strings.fields.allergenNote);
  const savedNote = await note.inputValue();
  await note.fill("Ask us about anything.");
  await expectAsks(page, "an allergen note typed");
  await note.fill(savedNote);
  await expectClean(page, "the note typed back");

  // A time.
  const opens = time(page, wednesday, 0, "open");
  const savedOpens = await opens.inputValue();
  expect(savedOpens, "Wednesday loads with a time").not.toBe("");
  await opens.fill("10 am");
  await expectAsks(page, "a time changed");
  await opens.fill(savedOpens);
  await expectClean(page, "the time typed back");

  // An Open 24 hours box, by its visible words.
  const box = page.locator(`#${fieldId("hours.mon")}`);
  const boxWords = page
    .locator("label", { has: box })
    .getByText(strings.fields.allDay, { exact: true });
  await expect(box).not.toBeChecked();
  await boxWords.click();
  await expect(box).toBeChecked();
  await expectAsks(page, "an Open 24 hours box checked");
  await boxWords.click();
  await expect(box).not.toBeChecked();
  await expectClean(page, "the box unchecked again");

  // A second time: added and left blank it is not a change; typed in, it
  // is; removed, it is not.
  await page
    .getByRole("button", {
      name: fill(strings.fields.addSecondTime, { day: wednesday }),
      exact: true,
    })
    .click();
  const again = time(page, wednesday, 1, "open");
  await expect(again).toBeFocused();
  await expectClean(page, "a second time added and left blank");
  await again.fill("10 pm");
  await expectAsks(page, "a second time typed");
  await page
    .getByRole("button", {
      name: fill(strings.fields.removeSecondTime, { day: wednesday }),
      exact: true,
    })
    .click();
  await expect(again).toHaveCount(0);
  await expectClean(page, "the second time removed");

  // The State and the Time zone, which fire no input event of their own.
  const state = page.locator(`#${fieldId("region")}`);
  await expect(state).toContainText(strings.states.PA);
  await pick(page, state, strings.states.NY);
  await expectAsks(page, "another State");
  await pick(page, state, strings.states.PA);
  await expectClean(page, "the State put back");
  const zone = page.locator(`#${fieldId("timezone")}`);
  await expect(zone).toContainText(strings.timezones["America/New_York"]);
  await pick(page, zone, strings.timezones["America/Chicago"]);
  await expectAsks(page, "another Time zone");
  await pick(page, zone, strings.timezones["America/New_York"]);
  await expectClean(page, "the Time zone put back");

  // The address finder: its own text is not sent, its fill is.
  const address = field(page, strings.fields.address);
  const postalCode = field(page, strings.fields.postalCode);
  const savedAddress = await address.inputValue();
  const savedPostalCode = await postalCode.inputValue();
  const finder = page.getByRole("searchbox", {
    name: strings.finder.label,
    exact: true,
  });
  await finder.fill("2 Mai");
  const match = page
    .getByRole("list", { name: strings.finder.matchesLabel, exact: true })
    .getByRole("button", { name: mainStreet, exact: true });
  await expect(match).toBeVisible();
  await expectClean(page, "the finder's own search text");
  await match.click();
  await expect(address).not.toHaveValue(savedAddress);
  await expectAsks(page, "the finder's fill");
  await address.fill(savedAddress);
  await postalCode.fill(savedPostalCode);
  await expect(finder, "the finder keeps the match's text").toHaveValue(
    mainStreet,
  );
  await expectClean(page, "the address typed back");

  // A preparation note's box and the icons box, by their visible words.
  const kitchen = en.allergens.prepNotes["shared-kitchen"];
  const kitchenBox = page.getByRole("checkbox", { name: kitchen, exact: true });
  await expect(kitchenBox).not.toBeChecked();
  await page.getByText(kitchen, { exact: true }).click();
  await expect(kitchenBox).toBeChecked();
  await expectAsks(page, "a preparation note checked");
  await page.getByText(kitchen, { exact: true }).click();
  await expect(kitchenBox).not.toBeChecked();
  await expectClean(page, "the note unchecked again");
  const icons = page.locator(`#${fieldId("showIcons")}`);
  const was = await icons.isChecked();
  await page.getByText(strings.fields.showIcons, { exact: true }).click();
  await expect(icons).toBeChecked({ checked: !was });
  await expectAsks(page, "the icons box changed");
  await page.getByText(strings.fields.showIcons, { exact: true }).click();
  await expect(icons).toBeChecked({ checked: was });
  await expectClean(page, "the icons box put back");

  // Everything is as it loaded: the link goes.
  await menusLink(page).click();
  await page.waitForURL((url) => url.pathname === menus);
  await expect(leaveDialog(page), "no question").toHaveCount(0);
  expect(await writes(), "nothing was written").toBe(before);
});

test("a link pressed while Save details is on its way is held with no question; the save lands, Details loads as a new document with its flash, the browser asks nothing, and the new page holds no change", async ({
  page,
}) => {
  const prompts: string[] = [];
  page.on("dialog", (dialog) => {
    prompts.push(dialog.type());
    void dialog.accept();
  });
  await openDetails(page);
  try {
    await field(page, strings.fields.phone).fill("(610) 555-0100");
    expect(await armed(page), "a phone typed: armed").toBe(true);
    const origin = await page.evaluate(() => performance.timeOrigin);
    await knob("delay", { ms: "1500" });
    const loaded = page.waitForEvent("load", { timeout: 15_000 });
    await page
      .getByRole("button", { name: strings.details.submit, exact: true })
      .click();
    await menusLink(page).click();
    await expect(leaveDialog(page), "held with no question").toHaveCount(0);
    expect(pathOf(page), "held: nothing moved").toBe(details);
    await loaded;
    await page.waitForLoadState("networkidle");
    expect(pathOf(page), "the save's own load, not the link's").toBe(details);
    expect(
      await page.evaluate(() => performance.timeOrigin),
      "a new document",
    ).toBeGreaterThan(origin);
    const banner = flashBanner(page, "success");
    await expect(banner.getByRole("alert")).toHaveText(strings.details.saved);
    await expect(leaveDialog(page)).toHaveCount(0);
    expect(prompts, "the browser asked nothing").toEqual([]);
    expect(await armed(page), "the new page holds no change").toBe(false);
    await expect(field(page, strings.fields.phone)).toHaveValue(
      "(610) 555-0100",
    );
  } finally {
    // As it was: the row put back, then one Save from a fresh page, which
    // changes nothing and clears the diner pages.
    await knob("delay", { ms: "0" });
    await knob("reset-details");
    await openDetails(page);
    await saveAndLand(page, strings.details.submit, strings.details.saved);
  }
});

test("after a save refused with errors Details still holds what was typed, so a link asks", async ({
  page,
}) => {
  await openDetails(page);
  const before = await writes();
  const closes = time(page, monday, 0, "close");
  await time(page, monday, 0, "open").fill("9 am");
  await closes.fill("9 am");
  await closes.press("Enter");
  await expect(
    summaryHeading(page, strings.errors.summary),
    "the save is refused and the summary's heading takes focus",
  ).toBeFocused();
  await expectAsks(page, "after the refused save");
  expect(await writes(), "nothing was written").toBe(before);
});

test.describe("Add a restaurant, with the browser in Chicago", () => {
  test.use({ timezoneId: "America/Chicago" });

  test("as it loaded, on the browser's own time zone, Back to the dashboard goes with no question; with a name typed it asks, Keep editing returns focus to the link with the name kept; and a save that lands goes to Details with no question and no prompt", async ({
    page,
  }) => {
    const prompts: string[] = [];
    page.on("dialog", (dialog) => {
      prompts.push(dialog.type());
      void dialog.accept();
    });
    const back = page
      .locator("main")
      .getByRole("link", { name: strings.backToDashboard, exact: true });
    const openNew = async () => {
      await page.goto("/app/restaurants/new");
      await page.waitForLoadState("networkidle");
      await expect(page.locator(`#${fieldId("timezone")}`)).toContainText(
        strings.timezones["America/Chicago"],
      );
    };

    await openNew();
    expect(
      await armed(page),
      "as loaded, the browser's zone is the default and no change: not armed",
    ).toBe(false);
    await back.click();
    await page.waitForURL((url) => url.pathname === dashboardPath);
    await expect(leaveDialog(page), "no question").toHaveCount(0);

    await openNew();
    const name = field(page, strings.fields.name);
    await name.fill("Second Stand-in");
    expect(await armed(page), "a name typed: armed").toBe(true);
    await back.focus();
    await page.keyboard.press("Enter");
    const dialog = leaveDialog(page);
    await expect(dialog, "the question opens").toHaveCount(1);
    await expect(dialog).toHaveAccessibleDescription(leave.note);
    await expect(
      dialog.getByRole("button", { name: leave.keep, exact: true }),
      "focus moves to Keep editing (D-136)",
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(back, "Keep editing returns focus to the link").toBeFocused();
    await expect(name).toHaveValue("Second Stand-in");
    expect(pathOf(page)).toBe("/app/restaurants/new");

    await field(page, strings.fields.address).fill("2 Main Street");
    await field(page, strings.fields.city).fill("Reading");
    await pick(page, page.locator(`#${fieldId("region")}`), strings.states.PA);
    await field(page, strings.fields.postalCode).fill("19601");
    await page
      .getByRole("button", { name: strings.new.submit, exact: true })
      .click();
    try {
      await page.waitForURL(/created=1/);
      await expect(page.locator("main h1")).toHaveText(strings.details.heading);
      await expect(leaveDialog(page), "no question").toHaveCount(0);
      expect(prompts, "the browser asked nothing").toEqual([]);
      expect(await armed(page), "the new Details holds no change").toBe(false);
    } finally {
      await knob("remove-created");
    }
  });
});

// The skip link leaves nothing, so it asks nothing (Michael, December 7,
// 2026), in each engine, launched here since the local project is Chromium
// alone. On General the same is held by in-page-links.spec.ts.
const engines: [string, BrowserType][] = [
  ["Chromium", chromium],
  ["WebKit", webkit],
  ["Firefox", firefox],
];

for (const [engineName, engine] of engines) {
  test(`in ${engineName}, on Details with a changed name, the skip link and then Back ask nothing: no question, no prompt from the browser, the typed name kept, in the same document`, async () => {
    const browser = await engine.launch();
    try {
      const context = await browser.newContext({
        baseURL: test.info().project.use.baseURL,
        storageState: ownerStatePath,
        viewport: { width: 1280, height: 720 },
      });
      const page = await context.newPage();
      const prompts: string[] = [];
      page.on("dialog", (dialog) => {
        prompts.push(dialog.type());
        void dialog.accept();
      });
      await openDetails(page);
      const name = field(page, strings.fields.name);
      await name.fill(typedName);
      expect(await armed(page), "the page holds a change: armed").toBe(true);
      const origin = await page.evaluate(() => performance.timeOrigin);
      const settled = async (at: string, fragment: string) => {
        await expect
          .poll(() => new URL(page.url()).hash, { message: `${at}: the jump` })
          .toBe(fragment);
        await expect(leaveDialog(page), `${at}: no question`).toHaveCount(0);
        await expect(name, `${at}: the typed name`).toHaveValue(typedName);
        expect(prompts, `${at}: the browser asked nothing`).toEqual([]);
        expect(
          await page.evaluate(() => performance.timeOrigin),
          `${at}: the same document`,
        ).toBe(origin);
        expect(pathOf(page), `${at}: the same page`).toBe(details);
      };
      await page.getByRole("link", { name: en.skipLink, exact: true }).focus();
      await page.keyboard.press("Enter");
      await settled("after the skip link", "#main");
      await page.evaluate(() => window.history.back());
      await settled("after Back", "");
      expect(await armed(page), "still armed").toBe(true);
    } finally {
      await browser.close();
    }
  });
}
