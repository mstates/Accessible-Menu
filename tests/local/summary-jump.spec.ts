import {
  chromium,
  expect,
  firefox,
  test,
  webkit,
  type BrowserType,
  type Page,
} from "@playwright/test";
import { en } from "../../src/copy";
import { GENERAL_IDS } from "../../src/features/owner/dish/general-form";
import {
  restaurantDishPagePath,
  restaurantDishPath,
  restaurantSectionPath,
} from "../../src/features/owner/paths";
import { SUMMARY_JUMP_WAIT_MS } from "../../src/ui/form-focus";
import { ownerEnv, ownerFixture, ownerStatePath } from "../a11y/owner-env";
import { saveAndLand, summary, summaryHeading } from "./save";

// A summary entry's press (Q-183), on a real owner page under Next's
// router: a dish's General page, reached by a link press, with three
// problems. The entry is a link. Its press stops the browser's jump, and
// after SUMMARY_JUMP_WAIT_MS the page's own address is replaced with the
// same address plus the field's id as its fragment, so the browser moves
// focus itself and nothing here calls focus. This shows what that leaves
// alone: the typed values, the summary, the document, Next's page, the
// focus reset, and history, its length and its state; that the field lands
// with its label on screen; that a jump never follows an owner who moved
// on; where Back and Forward go, the entry with the fragment among them;
// and that a save after a jump loads a page with no fragment, its flash's
// dismiss button focused by the served autofocus, at its top (D-214).
//
// The three engines are launched by hand here, since the local project is
// Chromium alone and the engines differ: Chromium and Firefox drop
// history's state when an address is replaced with a fragment, and WebKit
// keeps it.

const { code } = ownerEnv();
const strings = en.owner.dish;
const general = strings.general;
const standin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

const engines: [string, BrowserType][] = [
  ["Chromium", chromium],
  ["WebKit", webkit],
  ["Firefox", firefox],
];

type Heard = { what: string; detail: string; at: number };
type Marked = { __heard?: Heard[]; __mark?: string };

const BAD = {
  description: "x".repeat(501),
  note: "y".repeat(121),
  price: "9",
  calories: "lots",
} as const;

// The fields at fault, in page order, as the summary lists them.
const AT_FAULT = [
  [GENERAL_IDS.description, strings.errors.descriptionLength],
  [GENERAL_IDS.note, strings.errors.noteLength],
  [GENERAL_IDS.calories, strings.errors.caloriesFormat],
] as const;

const field = (page: Page, id: string) => page.locator(`#${id}`);

// Notes every link press, every arrival of focus, and what history and the
// document were told, each with its time, from now on in this document.
async function listen(page: Page): Promise<void> {
  await page.evaluate(() => {
    const heard: Heard[] = [];
    const marked = window as unknown as Marked;
    marked.__heard = heard;
    marked.__mark = "the document the form was typed in";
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
  });
}

const heard = (page: Page) =>
  page.evaluate(() => (window as unknown as Marked).__heard ?? []);

// What the page is, read in one go.
function read(page: Page) {
  return page.evaluate((ids) => {
    const value = (id: string) =>
      (document.getElementById(id) as HTMLInputElement | null)?.value ?? null;
    const state: unknown = window.history.state;
    return {
      path: window.location.pathname,
      fragment: window.location.hash,
      title: document.title,
      h1: document.querySelector("main h1")?.textContent ?? null,
      length: window.history.length,
      nextState: typeof state === "object" && state !== null && "__NA" in state,
      origin: performance.timeOrigin,
      mark: (window as unknown as Marked).__mark ?? null,
      values: {
        description: value(ids.description),
        note: value(ids.note),
        price: value(ids.price),
        calories: value(ids.calories),
      },
    };
  }, GENERAL_IDS);
}

async function typeProblems(page: Page): Promise<void> {
  await field(page, GENERAL_IDS.description).fill(BAD.description);
  await field(page, GENERAL_IDS.note).fill(BAD.note);
  await field(page, GENERAL_IDS.price).fill(BAD.price);
  await field(page, GENERAL_IDS.calories).fill(BAD.calories);
  await page.getByRole("button", { name: general.submit, exact: true }).click();
  await expect(
    summaryHeading(page),
    "three problems focus the summary's heading",
  ).toBeFocused();
  await expect(summary(page).getByRole("link")).toHaveText(
    AT_FAULT.map(([, words]) => words),
  );
}

const entry = (page: Page, words: string) =>
  summary(page).getByRole("link", { name: words, exact: true });

// One press on an entry, then everything the press must leave alone.
async function pressAndCheck(
  page: Page,
  [id, words]: readonly [string, string],
  by: "Enter" | "pointer",
  before: Awaited<ReturnType<typeof read>>,
  asked: string[],
  at: string,
): Promise<void> {
  const from = (await heard(page)).length;
  const requests = asked.length;
  if (by === "Enter") {
    await entry(page, words).focus();
    await page.keyboard.press("Enter");
  } else {
    await entry(page, words).click();
  }
  await expect(field(page, id), `${at}: focus is in the field`).toBeFocused();
  const since = (await heard(page)).slice(from);
  const press = since.find((each) => each.what === "press");
  const arrival = since.find(
    (each) => each.what === "focus" && each.detail === id,
  );
  expect(press?.detail, `${at}: the press was on the entry`).toBe(`#${id}`);
  if (!press || !arrival) throw new Error(`${at}: no press or no arrival`);
  expect(
    arrival.at - press.at,
    `${at}: focus arrives after the wait, not at the press`,
  ).toBeGreaterThanOrEqual(SUMMARY_JUMP_WAIT_MS - 20);
  expect(arrival.at - press.at, `${at}: and soon after it`).toBeLessThan(
    SUMMARY_JUMP_WAIT_MS + 800,
  );
  expect(
    since.filter((each) => each.detail === "the focus reset"),
    `${at}: the focus reset did not fire`,
  ).toEqual([]);
  expect(
    since.filter((each) => each.what === "unload asked"),
    `${at}: nothing asked to unload the page`,
  ).toEqual([]);

  const after = await read(page);
  expect(after.fragment, `${at}: the address holds the field's id`).toBe(
    `#${id}`,
  );
  expect(
    { ...after, fragment: "" },
    `${at}: the same document, the same page, the typed values, history's length and Next's state`,
  ).toEqual({ ...before, fragment: "" });
  expect(after.nextState, `${at}: history's state is still Next's`).toBe(true);
  expect(after.values, `${at}: the typed values`).toEqual(BAD);
  await expect(
    summary(page).getByRole("link"),
    `${at}: the summary is still there`,
  ).toHaveCount(AT_FAULT.length);
  expect(
    asked.slice(requests),
    `${at}: no document and no page was asked for`,
  ).toEqual([]);
  // The label sits above the field: both are on screen after the jump.
  const seen = await field(page, id).evaluate((input) => {
    const label = (input as HTMLInputElement).labels?.[0];
    if (!label) return null;
    return {
      top: label.getBoundingClientRect().top,
      bottom: input.getBoundingClientRect().bottom,
      height: window.innerHeight,
    };
  });
  if (!seen) throw new Error(`${at}: the field has no label`);
  expect(seen.top, `${at}: the label is not cut off`).toBeGreaterThanOrEqual(0);
  expect(seen.bottom, `${at}: the field is on screen`).toBeLessThanOrEqual(
    seen.height,
  );
}

type StoredGeneral = Record<string, unknown>;

async function stored(id: string): Promise<StoredGeneral> {
  const response = await fetch(`${standin}/__test/general?id=${id}`);
  const document = (await response.json()) as StoredGeneral | null;
  if (!document) throw new Error(`the stand-in has no dish ${id}`);
  return document;
}

let found: StoredGeneral;

test.beforeEach(async () => {
  found = await stored(ownerFixture().dishes.one.id);
});

// The dish is put back row by row, each size by its id, as
// dish-page.spec.ts does, whatever the check left.
test.afterEach(async () => {
  const { id } = ownerFixture().dishes.one;
  const response = await fetch(`${standin}/__test/put-general?id=${id}`, {
    method: "POST",
    body: JSON.stringify(found),
  });
  expect(response.ok, "the dish is put back").toBe(true);
  expect(await stored(id)).toEqual(found);
});

for (const [name, engine] of engines) {
  test(`a summary entry's press on General, in ${name}: after the wait the address takes the field's id and the browser moves focus, with the typed values, the summary, the document, the page, and history left alone; Back and Forward go where they went; and a save after a jump loads a page with no fragment, its flash focused, at its top (Q-183)`, async () => {
    test.setTimeout(180_000);
    const { withDishes, dishes } = ownerFixture();
    const sectionPath = restaurantSectionPath(code, withDishes.id);
    const dishPath = restaurantDishPath(code, dishes.one.id);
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
      // Every document asked for, and every page Next asked the server
      // for, a prefetch aside.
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

      // The dish's General, by a link press from its section.
      const arrive = async () => {
        await page.locator(`main a[href="${dishPath}"]`).click();
        await page.waitForURL(`**${dishPath}`);
        await expect(page.locator("main h1")).toHaveText(dishes.one.name);
        await page.waitForLoadState("networkidle");
      };
      const back = async () => {
        await page.evaluate(() => window.history.back());
      };

      // Where Back goes with no entry pressed.
      await page.goto(sectionPath);
      await page.waitForLoadState("networkidle");
      const section = await read(page);
      await arrive();
      await typeProblems(page);
      await back();
      await expect(page.locator("main h1")).toHaveText(section.h1 ?? "");
      const control = await read(page);
      expect(control.path).toBe(sectionPath);

      // The presses: the first entry, the same entry again, then each
      // other entry, the last by a pointer.
      await arrive();
      await listen(page);
      await typeProblems(page);
      const before = await read(page);
      expect(before.nextState, "history's state is Next's").toBe(true);
      expect(before.fragment).toBe("");
      const [first, second, third] = AT_FAULT;
      await pressAndCheck(page, first, "Enter", before, asked, "entry 1");
      await pressAndCheck(page, first, "Enter", before, asked, "entry 1 again");
      await pressAndCheck(page, second, "Enter", before, asked, "entry 2");
      await pressAndCheck(page, third, "pointer", before, asked, "entry 3");

      // An owner who moved on is not followed: a press, then focus taken
      // to the price before the wait ends.
      await entry(page, first[1]).focus();
      await page.keyboard.press("Enter");
      await field(page, GENERAL_IDS.price).focus();
      await page.waitForTimeout(SUMMARY_JUMP_WAIT_MS + 500);
      await expect(
        field(page, GENERAL_IDS.price),
        "focus stays where the owner took it",
      ).toBeFocused();
      expect((await read(page)).fragment, "and the address stays").toBe(
        `#${third[0]}`,
      );

      // A second press inside the wait drops the first.
      const from = (await heard(page)).length;
      await entry(page, first[1]).focus();
      await page.keyboard.press("Enter");
      await entry(page, second[1]).focus();
      await page.keyboard.press("Enter");
      await expect(field(page, second[0])).toBeFocused();
      await page.waitForTimeout(SUMMARY_JUMP_WAIT_MS + 300);
      await expect(field(page, second[0]), "one jump, the last").toBeFocused();
      expect(
        (await heard(page))
          .slice(from)
          .filter((each) => each.what === "focus" && each.detail === first[0]),
        "the first press's field never took focus",
      ).toEqual([]);
      expect(prompts, "the browser asked nothing").toEqual([]);
      expect((await read(page)).length, "history's length").toBe(before.length);

      // Back goes where it went with no press.
      await back();
      await expect(page.locator("main h1")).toHaveText(section.h1 ?? "");
      const after = await read(page);
      expect(
        { path: after.path, fragment: after.fragment, title: after.title },
        "Back lands where the control landed",
      ).toEqual({
        path: control.path,
        fragment: control.fragment,
        title: control.title,
      });
      expect(after.length).toBe(control.length);

      // Forward, to the entry whose address was replaced: General is on
      // screen, not the section under General's address.
      await page.evaluate(() => window.history.forward());
      await expect(
        page.locator("main h1"),
        "Forward to the entry with the fragment shows General",
      ).toHaveText(dishes.one.name);
      expect((await read(page)).path).toBe(dishPath);

      // A jump, a page nav link, Leave, then Back to the entry with the
      // fragment: General is on screen.
      await page.waitForLoadState("networkidle");
      await typeProblems(page);
      await entry(page, first[1]).focus();
      await page.keyboard.press("Enter");
      await expect(field(page, first[0])).toBeFocused();
      const tagsPath = restaurantDishPagePath(code, dishes.one.id, "tags");
      await page.locator(`main nav a[href="${tagsPath}"]`).click();
      const dialog = page.getByRole("alertdialog", {
        name: strings.form.leave.question,
        exact: true,
      });
      await expect(
        dialog.getByRole("button", {
          name: strings.form.leave.keep,
          exact: true,
        }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(
        dialog.getByRole("button", {
          name: strings.form.leave.leave,
          exact: true,
        }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await page.waitForURL(`**${tagsPath}`);
      await expect(page.locator("main h1")).toHaveText(strings.tags.heading);
      await back();
      await expect(
        page.locator("main h1"),
        "Back to the entry with the fragment shows General",
      ).toHaveText(dishes.one.name);
      const returned = await read(page);
      expect(returned.path).toBe(dishPath);
      expect(returned.fragment).toBe(`#${first[0]}`);
      await expect(
        page.getByRole("button", { name: general.submit, exact: true }),
      ).toHaveCount(1);

      // A save after a jump (D-214): the address holds a fragment, the
      // three fields are fixed, and Save general loads the page again with
      // no fragment, the flash's dismiss button focused, at its top.
      await page.waitForLoadState("networkidle");
      await typeProblems(page);
      await entry(page, third[1]).focus();
      await page.keyboard.press("Enter");
      await expect(field(page, third[0])).toBeFocused();
      expect((await read(page)).fragment).toBe(`#${third[0]}`);
      await field(page, GENERAL_IDS.description).fill("");
      await field(page, GENERAL_IDS.note).fill("");
      await field(page, GENERAL_IDS.calories).fill("320");
      await saveAndLand(page, general.submit, general.saved);
      const landed = await read(page);
      expect(landed.path).toBe(dishPath);
      expect(landed.fragment, "no fragment in the address").toBe("");
      expect(page.url().endsWith(dishPath), "none in the address bar").toBe(
        true,
      );
      expect(
        await page.evaluate(() => window.scrollY),
        "the page is at its top",
      ).toBe(0);
      expect(landed.values.calories).toBe("320");
      expect(prompts, "the browser asked nothing").toEqual([]);
    } finally {
      await browser.close();
    }
  });
}
