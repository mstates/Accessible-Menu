import { expect, test, type Page } from "@playwright/test";
import { en } from "../../src/copy";
import { fill } from "../../src/copy/fill";
import { checkedOnDate, US_MAJOR_ALLERGENS } from "../../src/domain/allergens";
import {
  dinersReadText,
  dinerSentence,
  otherAction,
  otherSuffix,
} from "../../src/features/owner/allergens/allergen-words";
import {
  optionAllergenHeading,
  optionAllergenStrings,
} from "../../src/features/owner/choices/option-words";
import { optionGroupPrefix } from "../../src/features/owner/choices/useOptionAllergens";
import {
  restaurantChoiceListPath,
  restaurantDishPagePath,
} from "../../src/features/owner/paths";
import { expectNoMissingIds } from "../a11y/checks";
import { ownerEnv, ownerFixture, ownerStatePath } from "../a11y/owner-env";
import { deleteBodyOf, hearLog, heard } from "../a11y/owner-lists";
import { expectNamedByOneLabel } from "./chrome-name";
import { saveAndLand } from "./save";

// The options on a choice list's page, with saves that land for real
// against the stand-in (D-166, D-154, D-153): an option added by name
// landing with its group unchecked; a tick and the check, each said once
// and kept after a reload, the check stamped; a rename of a checked option
// clearing the check and saying so; a check pressed right after a rename's
// Enter carrying the new name; a stale tab refused with one sentence and
// no Try again, after a list changed elsewhere and after a rename
// elsewhere; Remove going on one press (D-221); the other-allergen
// refusals; Apply from a checked option to a same-named dish; and an
// option's name, added price, and calories each refused after a second tab
// changed them, with the stored numbers handed back, never the text a
// field shows (D-237). The gate cannot land a save, so this runs here. Each
// check leaves the stand-in as it found it, so the checks run in any order.

const { code } = ownerEnv();
const strings = en.owner.choices;
const group = optionAllergenStrings(en.owner.dish.allergens, strings.allergens);
const editing = en.owner.editing;
const saved = editing.fieldSaved;
const standin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

type Which = "section" | "dish";

function listPath(which: Which): string {
  return restaurantChoiceListPath(code, ownerFixture().lists[which].id);
}

async function openList(page: Page, which: Which): Promise<void> {
  await page.goto(listPath(which));
  await page.waitForLoadState("networkidle");
  await hearLog(page);
}

async function reload(page: Page): Promise<void> {
  await page.reload();
  await page.waitForLoadState("networkidle");
  await hearLog(page);
}

async function said(page: Page, sentence: string): Promise<number> {
  return (await heard(page)).filter((each) => each === sentence).length;
}

function status(page: Page) {
  return page.locator('main [role="status"]');
}

function tryAgainButton(page: Page) {
  return page.getByRole("button", { name: editing.tryAgain, exact: true });
}

// A dish's Delete asks first (D-221). The dialog's confirming button takes
// no pointer press for half a second after it opens (D-119), so it is
// pressed by key: Tab from Keep, once focus has reached it (D-136), then
// Enter.
async function confirmDishDelete(page: Page, dish: string): Promise<void> {
  const dishes = en.owner.dishes;
  const dialog = page.getByRole("alertdialog", {
    name: dishes.deleteTitle,
    exact: true,
  });
  await expect(dialog).toHaveCount(1);
  await expect(dialog).toHaveAccessibleDescription(
    deleteBodyOf(fill(dishes.deleteBodyEmpty, { dish })),
  );
  await expect(
    dialog.getByRole("button", { name: dishes.keep, exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: dishes.deleteConfirm, exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
}

function nameField(page: Page, option: string) {
  return page.getByRole("textbox", {
    name: `${strings.options.nameLabel} ${fill(strings.options.labelFor, { option })}`,
    exact: true,
  });
}

function optionButton(page: Page, action: string, option: string) {
  return page.getByRole("button", {
    name: fill(strings.options.rowAction, { action, option }),
    exact: true,
  });
}

// One option's group, by its id (D-166).
function groupOf(page: Page, id: string) {
  const prefix = optionGroupPrefix(id);
  const words = (allergen: string) => {
    const name = group.names[allergen as keyof typeof group.names];
    return page
      .locator(`#${prefix}-allergen-${allergen}`)
      .getByText(name, { exact: true });
  };
  return {
    heading: page.locator(`#${prefix}-allergens-heading`),
    check: page.locator(`#${prefix}-allergen-check input[type="checkbox"]`),
    checkWords: page
      .locator(`#${prefix}-allergen-check`)
      .getByText(group.checkLabel, { exact: true }),
    sentence: page.locator(`#${prefix}-allergen-sentence`),
    boxOf: (allergen: string) =>
      page.locator(`#${prefix}-allergen-${allergen} input[type="checkbox"]`),
    words,
    otherField: (position: number) =>
      page.locator(`#${prefix}-other-${position}-name`),
    addOther: page.locator(`#${prefix}-allergen-add`),
  };
}

async function optionIds(page: Page): Promise<{ id: string; name: string }[]> {
  return page.locator('main ul > li input[id$="-name"]').evaluateAll((fields) =>
    fields.map((field) => ({
      id: field.id.replace(/^option-/, "").replace(/-name$/, ""),
      name: (field as HTMLInputElement).value,
    })),
  );
}

type Row = {
  id: string;
  choice_list_id: string;
  name: string;
  allergens: string[];
  custom_allergens: string[];
  allergens_reviewed: boolean;
  allergens_reviewed_by: string | null;
  allergens_reviewed_at: string | null;
  deleted_at: string | null;
  sort: number;
};

async function rows(): Promise<Row[]> {
  const response = await fetch(`${standin}/__test/options`);
  return (await response.json()) as Row[];
}

async function row(id: string): Promise<Row> {
  const found = (await rows()).find((each) => each.id === id);
  if (!found) throw new Error(`the stand-in has no option ${id}`);
  return found;
}

async function zone(): Promise<string> {
  const response = await fetch(`${standin}/__test/restaurant`);
  return ((await response.json()) as { timezone: string }).timezone;
}

async function writesSoFar(): Promise<number> {
  const response = await fetch(`${standin}/__test/writes`);
  return ((await response.json()) as unknown[]).length;
}

async function setElsewhere(
  id: string,
  lists: { allergens?: string[]; others?: string[]; checked?: boolean },
): Promise<void> {
  const query = new URLSearchParams({
    id,
    allergens: (lists.allergens ?? []).join(","),
    others: (lists.others ?? []).join(","),
    checked: lists.checked ? "1" : "0",
  });
  const response = await fetch(
    `${standin}/__test/set-option-allergens?${query}`,
  );
  if (!response.ok)
    throw new Error(`set-option-allergens failed: ${response.status}`);
}

async function renameElsewhere(id: string, name: string): Promise<void> {
  const query = new URLSearchParams({ id, name });
  const response = await fetch(`${standin}/__test/rename-option?${query}`);
  if (!response.ok) throw new Error(`rename-option failed: ${response.status}`);
}

function reads(
  lists: { allergens: readonly string[]; others: string[] },
  checked: boolean,
): string {
  return dinersReadText(
    group,
    dinerSentence(
      en.allergens,
      {
        allergens: lists.allergens as (typeof US_MAJOR_ALLERGENS)[number][],
        others: lists.others,
      },
      checked,
    ),
  );
}

async function stampOf(id: string): Promise<string> {
  const stamped = await row(id);
  return fill(group.checkedByYou, {
    date: checkedOnDate(
      stamped.allergens_reviewed_at ?? "",
      await zone(),
      "en",
    ),
  });
}

const forOption = (template: string, option: string) =>
  fill(template, { option });

const addedSentence = (name: string, count: number) =>
  fill(strings.options.added, {
    option: name,
    count: fill(
      count === 1 ? strings.options.count.one : strings.options.count.other,
      { count },
    ),
  });

test("an option added by name lands unchecked with its own group, a tick and the check each say Saved. once and hold after a reload with the stamp, and Remove goes on one press with focus on the row before it", async ({
  page,
}) => {
  const { lists } = ownerFixture();
  await openList(page, "section");
  await page
    .getByRole("textbox", { name: strings.options.newLabel, exact: true })
    .fill("Garlic knot");
  await page.keyboard.press("Enter");
  await expect.poll(() => said(page, addedSentence("Garlic knot", 2))).toBe(1);
  const knot = (await optionIds(page)).find(
    (option) => option.name === "Garlic knot",
  );
  if (!knot) throw new Error("the option landed");
  const knotGroup = groupOf(page, knot.id);
  await expect(knotGroup.heading).toHaveText(
    optionAllergenHeading(group, "Garlic knot"),
  );
  await expect(knotGroup.check).not.toBeChecked();
  await expect(knotGroup.sentence).toHaveText(
    `${reads({ allergens: [], others: [] }, false)} ${group.notChecked}`,
  );
  await expectNoMissingIds(page);

  await knotGroup.words("wheat").click();
  await expect(knotGroup.boxOf("wheat")).toBeChecked();
  await expect.poll(() => said(page, saved)).toBe(1);
  expect((await row(knot.id)).allergens).toEqual(["wheat"]);
  await knotGroup.checkWords.click();
  await expect.poll(() => said(page, saved)).toBe(2);
  const stamp = await stampOf(knot.id);
  expect(stamp).toMatch(/^Checked by you on [A-Z][a-z]+ \d{1,2}, \d{4}\.$/);
  await expect(knotGroup.sentence).toHaveText(
    `${reads({ allergens: ["wheat"], others: [] }, true)} ${stamp}`,
  );
  await reload(page);
  await expect(groupOf(page, knot.id).boxOf("wheat")).toBeChecked();
  await expect(groupOf(page, knot.id).check).toBeChecked();
  expect((await optionIds(page)).map((option) => option.name)).toEqual([
    "Buttered roll",
    "Garlic knot",
  ]);

  // Removed on one press, as a part of the list's own form (D-221), which
  // leaves the stand-in as it was.
  await optionButton(page, strings.options.remove, "Garlic knot").click();
  await expect
    .poll(() => said(page, forOption(strings.options.deleted, "Garlic knot")))
    .toBe(1);
  expect((await optionIds(page)).map((option) => option.name)).toEqual([
    "Buttered roll",
  ]);
  await expect(
    nameField(page, "Buttered roll"),
    "focus goes to the row before it, since none follows",
  ).toBeFocused();
  await expectNoMissingIds(page);
  await expect.poll(async () => (await row(knot.id)).deleted_at).not.toBeNull();
  expect(
    (await rows()).filter(
      (each) =>
        each.choice_list_id === lists.section.id && each.deleted_at === null,
    ).length,
  ).toBe(1);
});

test("a rename of a checked option says Saved. then that the list is not checked, the stamp says why, a reload shows it unchecked, and a check pressed right after the rename's Enter carries the new name and lands", async ({
  page,
}) => {
  const [ranch] = await (async () => {
    await openList(page, "dish");
    return optionIds(page);
  })();
  if (!ranch) throw new Error("Ranch");
  const ranchGroup = groupOf(page, ranch.id);
  await expect(ranchGroup.check).toBeChecked();

  const name = nameField(page, "Ranch");
  await name.fill("Buttermilk ranch");
  await page.keyboard.press("Enter");
  await expect.poll(() => said(page, saved)).toBe(1);
  await expect.poll(() => said(page, group.clearedNow)).toBe(1);
  await expect(
    ranchGroup.check,
    "the rename cleared the check",
  ).not.toBeChecked();
  await expect(ranchGroup.sentence).toHaveText(
    `${reads({ allergens: ["milk", "eggs"], others: [] }, false)} ${group.cleared}`,
  );
  await expect(
    ranchGroup.heading,
    "the group's heading follows the name",
  ).toHaveText(optionAllergenHeading(group, "Buttermilk ranch"));
  const renamed = await row(ranch.id);
  expect(renamed.name).toBe("Buttermilk ranch");
  expect(renamed.allergens_reviewed).toBe(false);
  await reload(page);
  await expect(groupOf(page, ranch.id).check).not.toBeChecked();
  await expectNoMissingIds(page);

  // Michael's queued-check case (D-149, D-153): the name saved with Enter
  // and the box pressed at once. The check waits its turn behind the save,
  // carries the new name the save answered with, and lands.
  await nameField(page, "Buttermilk ranch").fill("House ranch");
  await page.keyboard.press("Enter");
  await groupOf(page, ranch.id).checkWords.click();
  await expect.poll(() => said(page, saved)).toBe(2);
  await expect(groupOf(page, ranch.id).check).toBeChecked();
  const checked = await row(ranch.id);
  expect(checked.name).toBe("House ranch");
  expect(checked.allergens_reviewed).toBe(true);
  await expectNoMissingIds(page);

  // As it was: Ranch, checked again by a person.
  await nameField(page, "House ranch").fill("Ranch");
  await page.keyboard.press("Enter");
  await expect.poll(() => said(page, saved)).toBe(3);
  await groupOf(page, ranch.id).checkWords.click();
  await expect.poll(() => said(page, saved)).toBe(4);
  const back = await row(ranch.id);
  expect(back.name).toBe("Ranch");
  expect(back.allergens_reviewed).toBe(true);
});

test("an option that moved under the page from another tab refuses a tick and a check with one sentence and no Try again, also after the other tab renamed it, and the page then shows the option as it is now", async ({
  page,
  browser,
}) => {
  const [ranch, vinaigrette] = await (async () => {
    await openList(page, "dish");
    return optionIds(page);
  })();
  if (!ranch || !vinaigrette) throw new Error("two options");
  const origin = new URL(page.url()).origin;
  const context = await browser.newContext({ storageState: ownerStatePath });
  const other = await context.newPage();
  await other.goto(`${origin}${listPath("dish")}`);
  await other.waitForLoadState("networkidle");
  await hearLog(other);
  try {
    // The other tab ticks soy on Vinaigrette; this tab's tick on it names
    // the old lists.
    await groupOf(other, vinaigrette.id).words("soy").click();
    await expect.poll(() => said(other, saved)).toBe(1);
    await groupOf(page, vinaigrette.id).words("sesame").click();
    await expect.poll(() => said(page, group.listsMoved)).toBe(1);
    await expect(status(page)).toHaveText(group.listsMoved);
    await expect(tryAgainButton(page), "no Try again").toHaveCount(0);
    await expect(
      groupOf(page, vinaigrette.id).boxOf("sesame"),
    ).not.toBeChecked();
    await expect(
      groupOf(page, vinaigrette.id).boxOf("soy"),
      "the page shows the list as it is now",
    ).toBeChecked();
    await expect(
      groupOf(page, ranch.id).check,
      "Ranch is untouched",
    ).toBeChecked();
    expect((await row(vinaigrette.id)).allergens).toEqual(["soy"]);
    await expectNoMissingIds(page);

    // The other tab renames Vinaigrette; this tab's check names the old
    // name (D-153).
    await renameElsewhere(vinaigrette.id, "House vinaigrette");
    await groupOf(page, vinaigrette.id).checkWords.click();
    await expect.poll(() => said(page, group.listsChanged)).toBe(1);
    await expect(tryAgainButton(page)).toHaveCount(0);
    await expect(
      groupOf(page, vinaigrette.id).check,
      "nothing is checked",
    ).not.toBeChecked();
    await expect(
      nameField(page, "House vinaigrette"),
      "the page shows the option as it is now",
    ).toHaveValue("House vinaigrette");
    expect((await row(vinaigrette.id)).allergens_reviewed).toBe(false);
    await expectNoMissingIds(page);
  } finally {
    await context.close();
    // As it was, in two steps, since a change and a check in one statement
    // end unchecked: the name and the lists, then the check.
    await renameElsewhere(vinaigrette.id, "Vinaigrette");
    await setElsewhere(vinaigrette.id, {});
    await setElsewhere(vinaigrette.id, { checked: true });
  }
});

test("another allergen on an option is refused unsent as holding a comma, as one of the nine, as too long, or as a repeat, and a name that lands clears the check", async ({
  page,
}) => {
  const [ranch] = await (async () => {
    await openList(page, "dish");
    return optionIds(page);
  })();
  if (!ranch) throw new Error("Ranch");
  const ranchGroup = groupOf(page, ranch.id);
  const before = await writesSoFar();
  await ranchGroup.addOther.click();
  const first = ranchGroup.otherField(1);
  await expect(first, "the new row's field takes focus").toBeFocused();
  await expect(first).toHaveAccessibleName(
    `${group.otherLabel} ${otherSuffix(group, 1)}`,
  );
  await expectNamedByOneLabel(
    page,
    (await first.getAttribute("id")) ?? "",
    `${group.otherLabel} ${otherSuffix(group, 1)}`,
    { visible: group.otherLabel },
  );
  expect(await writesSoFar(), "adding a row sends nothing").toBe(before);

  const refused = (problem: string) =>
    `${fill(group.notSaved.other, { other: fill(group.unnamedOther, { position: 1 }) })} ${problem}`;
  for (const [typed, problem] of [
    ["nuts, except almonds", group.errors.otherComma],
    ["Milk", fill(group.errors.otherMajor, { allergen: group.names.milk })],
    ["x".repeat(41), group.errors.otherLength],
  ] as const) {
    await first.fill(typed);
    await page.keyboard.press("Enter");
    await expect(status(page)).toHaveText(refused(problem));
    expect(await writesSoFar(), `not sent: ${typed}`).toBe(before);
  }

  await first.fill("celery");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect.poll(() => said(page, editing.savedAgain)).toBe(1);
  await expect.poll(() => said(page, group.clearedNow)).toBe(1);
  await expect(
    ranchGroup.check,
    "a name that lands clears the check",
  ).not.toBeChecked();
  expect((await row(ranch.id)).custom_allergens).toEqual(["celery"]);

  await ranchGroup.addOther.click();
  await ranchGroup.otherField(2).fill("Celery");
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText(
    `${fill(group.notSaved.other, { other: fill(group.unnamedOther, { position: 2 }) })} ${fill(group.errors.otherTaken, { other: "celery" })}`,
  );
  await page
    .getByRole("button", {
      name: otherAction(
        group,
        group.removeOther,
        fill(group.unnamedOther, { position: 2 }),
      ),
      exact: true,
    })
    .click();
  await expectNoMissingIds(page);

  // As it was: no other allergen, checked again by a person.
  await page
    .getByRole("button", {
      name: otherAction(group, group.removeOther, "celery"),
      exact: true,
    })
    .click();
  await expect
    .poll(() => said(page, fill(group.otherRemoved, { other: "celery" })))
    .toBe(1);
  await expect
    .poll(async () => (await row(ranch.id)).custom_allergens)
    .toEqual([]);
  await ranchGroup.checkWords.click();
  await expect
    .poll(async () => (await row(ranch.id)).allergens_reviewed)
    .toBe(true);
});

test("Apply from a checked option gives the same-named dish this list and the check; a dish's page offers the same to a same-named option", async ({
  page,
}) => {
  const { dishes, lists } = ownerFixture();
  // A dish named Ranch, in Starters, not checked: the option's twin.
  const query = new URLSearchParams({ section: "Starters", name: "Ranch" });
  const addedDish = (await (
    await fetch(`${standin}/__test/add-dish?${query}`)
  ).json()) as {
    id: string;
  };
  try {
    const [ranch] = await (async () => {
      await openList(page, "dish");
      return optionIds(page);
    })();
    if (!ranch) throw new Error("Ranch");
    const apply = page.getByRole("button", {
      name: new RegExp(
        `^${group.sameNamed.apply.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, Ranch in `,
      ),
    });
    await expect(apply).toHaveCount(1);
    await expect(apply).toHaveAttribute(
      "aria-label",
      `${group.sameNamed.apply}, Ranch in Starters, Dinner`,
    );
    await apply.click();
    await expect
      .poll(
        async () =>
          (await heard(page)).filter((each) => each.startsWith("Applied. "))
            .length,
      )
      .toBe(1);
    const dishRows = (await (
      await fetch(`${standin}/__test/items`)
    ).json()) as {
      id: string;
      allergens: string[];
      allergens_reviewed: boolean;
    }[];
    const applied = dishRows.find((each) => each.id === addedDish.id);
    expect(applied?.allergens).toEqual(["milk", "eggs"]);
    expect(applied?.allergens_reviewed).toBe(true);
    await expect(apply, "the line goes").toHaveCount(0);
    await expectNoMissingIds(page);

    // The dish is cleared again elsewhere, so its own page below starts
    // with no list and no check.
    const clear = new URLSearchParams({
      id: addedDish.id,
      allergens: "",
      others: "",
      checked: "0",
    });
    await fetch(`${standin}/__test/set-allergens?${clear}`);
    const back = (
      (await (await fetch(`${standin}/__test/items`)).json()) as typeof dishRows
    ).find((each) => each.id === addedDish.id);
    expect(back?.allergens).toEqual([]);
    expect(back?.allergens_reviewed).toBe(false);

    // From the dish's side: Ranch the dish, checked with none, offers the
    // option in Choose a dressing for House salad.
    await page.goto(restaurantDishPagePath(code, addedDish.id, "allergens"));
    await page.waitForLoadState("networkidle");
    await hearLog(page);
    await page.getByText(group.checkLabel, { exact: true }).click();
    await saveAndLand(
      page,
      en.owner.dish.allergens.submit,
      en.owner.dish.allergens.saved,
    );
    await hearLog(page);
    const toOption = page.getByRole("button", {
      name: `${group.sameNamed.apply}, Ranch in ${fill(strings.placeIn, { lead: lists.dish.lead, home: dishes.one.name })}, Dinner`,
      exact: true,
    });
    await expect(toOption).toHaveCount(1);
    await toOption.click();
    await expect
      .poll(
        async () =>
          (await heard(page)).filter((each) => each.startsWith("Applied. "))
            .length,
      )
      .toBe(1);
    const option = await row(ranch.id);
    expect(option.allergens, "the option took the dish's empty list").toEqual(
      [],
    );
    expect(option.allergens_reviewed).toBe(true);
    await expectNoMissingIds(page);
  } finally {
    // As it was: Ranch the option with milk and eggs, checked; the dish
    // gone.
    const [ranch] = await (async () => {
      await openList(page, "dish");
      return optionIds(page);
    })();
    if (ranch) {
      await setElsewhere(ranch.id, { allergens: ["milk", "eggs"] });
      await setElsewhere(ranch.id, {
        allergens: ["milk", "eggs"],
        checked: true,
      });
    }
    await page.goto(restaurantDishPagePath(code, addedDish.id, "allergens"));
    await page.waitForLoadState("networkidle");
    // The dish is deleted from its section's page, through the dialog
    // (D-221).
    const { withDishes } = ownerFixture();
    await page.goto(`/app/restaurants/${code}/sections/${withDishes.id}`);
    await page.waitForLoadState("networkidle");
    await hearLog(page);
    await page
      .getByRole("button", {
        name: fill(en.owner.dishes.rowAction, {
          action: en.owner.dishes.remove,
          dish: "Ranch",
        }),
        exact: true,
      })
      .click();
    await confirmDishDelete(page, "Ranch");
    await expect
      .poll(() => said(page, fill(en.owner.dishes.deleted, { dish: "Ranch" })))
      .toBe(1);
  }
});

test("a tick the server refuses is said once with Try again, and Try again lands it", async ({
  page,
}) => {
  const [, vinaigrette] = await (async () => {
    await openList(page, "dish");
    return optionIds(page);
  })();
  if (!vinaigrette) throw new Error("Vinaigrette");
  const vinGroup = groupOf(page, vinaigrette.id);
  await fetch(`${standin}/__test/fail?times=1`);
  await vinGroup.words("sesame").click();
  const failure = `${forOption(group.notSaved.allergens, "Vinaigrette")} ${editing.problems.failed}`;
  await expect.poll(() => said(page, failure)).toBe(1);
  await expect(status(page)).toHaveText(failure);
  await expect(vinGroup.boxOf("sesame")).not.toBeChecked();
  await expect(vinGroup.check, "nothing changed on the server").toBeChecked();
  await tryAgainButton(page).click();
  await expect.poll(() => said(page, editing.savedAgain)).toBe(1);
  await expect.poll(() => said(page, group.clearedNow)).toBe(1);
  await expect(vinGroup.boxOf("sesame")).toBeChecked();
  await expect(vinGroup.check).not.toBeChecked();
  await expectNoMissingIds(page);

  // As it was.
  await vinGroup.words("sesame").click();
  await expect.poll(() => said(page, saved)).toBe(1);
  await vinGroup.checkWords.click();
  await expect.poll(() => said(page, saved)).toBe(2);
  expect((await row(vinaigrette.id)).allergens_reviewed).toBe(true);
});

// An option's three texts with two tabs open (D-237, rule 2): each save
// hands back what the page showed for it and lands only if the option
// still holds it. A name goes back as itself; an added price and calories
// go back as the stored numbers, never as the text their fields show. The
// list is made here, on the section with none, with three options, and
// marked deleted at the end.
type Numbers = {
  name: string;
  added_price_cents: number | null;
  calories_low: number | null;
  calories_high: number | null;
};

async function scratchList(lead: string, names: readonly string[]) {
  const { emptySection } = ownerFixture();
  const made = (await (
    await fetch(
      `${standin}/__test/add-list?${new URLSearchParams({ home: "section", id: emptySection.id, lead })}`,
    )
  ).json()) as { id: string };
  const options: { id: string; name: string }[] = [];
  for (const name of names) {
    const added = await fetch(
      `${standin}/__test/add-option?${new URLSearchParams({ list: made.id, name })}`,
    );
    options.push((await added.json()) as { id: string; name: string });
  }
  // As it was: the list marked deleted with its options, as its Delete
  // marks it.
  const clear = () =>
    fetch(`${standin}/rest/v1/rpc/delete_with_contents`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        p_kind: "list",
        p_parent: emptySection.id,
        p_id: made.id,
        p_sections: 0,
        p_dishes: 0,
        p_options: names.length,
      }),
    });
  return { id: made.id, options, clear };
}

async function numbers(id: string): Promise<Numbers> {
  return (await row(id)) as unknown as Numbers;
}

const textField = (
  page: Page,
  id: string,
  field: "name" | "price" | "calories",
) => page.locator(`#option-${id}-${field}`);

const reloadButton = (page: Page) =>
  page.getByRole("button", { name: editing.reload, exact: true });

test("an option's name, added price, and calories, each changed in a second tab, each refuse this tab's change with nothing written, one sentence, and Reload, never Try again", async ({
  page,
  browser,
}) => {
  const list = await scratchList("Pick a side", ["Fries", "Slaw", "Rice"]);
  const [fries, slaw, rice] = list.options;
  if (!fries || !slaw || !rice) throw new Error("three options");
  const path = restaurantChoiceListPath(code, list.id);
  const outOfDate = editing.problems.outOfDate;
  const context = await browser.newContext({ storageState: ownerStatePath });
  try {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await hearLog(page);
    const origin = new URL(page.url()).origin;
    const other = await context.newPage();

    // Each round: the other tab, loaded now, changes one text and it lands;
    // this tab, still showing the text as it was, changes the same one.
    const rounds = [
      {
        option: fries,
        field: "name",
        theirs: "Curly fries",
        mine: "Waffle fries",
        notSaved: strings.options.notSaved.name,
        stands: { name: "Curly fries" },
      },
      {
        option: slaw,
        field: "price",
        theirs: "1.50",
        mine: "2",
        notSaved: strings.options.notSaved.price,
        stands: { added_price_cents: 150 },
      },
      {
        option: rice,
        field: "calories",
        theirs: "300",
        mine: "250 to 280",
        notSaved: strings.options.notSaved.calories,
        stands: { calories_low: 300, calories_high: null },
      },
    ] as const;
    for (const round of rounds) {
      await other.goto(`${origin}${path}`);
      await other.waitForLoadState("networkidle");
      await hearLog(other);
      await textField(other, round.option.id, round.field).fill(round.theirs);
      await other.keyboard.press("Enter");
      await expect.poll(() => said(other, saved)).toBe(1);
      expect(await numbers(round.option.id)).toMatchObject(round.stands);

      const writes = await writesSoFar();
      const field = textField(page, round.option.id, round.field);
      await field.fill(round.mine);
      await page.keyboard.press("Enter");
      const failure = `${forOption(round.notSaved, round.option.name)} ${outOfDate}`;
      await expect(status(page)).toHaveText(failure);
      await expect.poll(() => said(page, failure)).toBe(1);
      await expect(field, "what was typed is kept").toHaveValue(round.mine);
      await expect(reloadButton(page), "Reload is the fix").toHaveCount(1);
      await expect(tryAgainButton(page), "no Try again").toHaveCount(0);
      expect(
        await numbers(round.option.id),
        "the other tab's value stands",
      ).toMatchObject(round.stands);
      expect(await writesSoFar(), "one statement, which matched no row").toBe(
        writes + 1,
      );

      const loaded = page.waitForEvent("load", { timeout: 10_000 });
      await reloadButton(page).click();
      await loaded;
      await page.waitForLoadState("networkidle");
      await hearLog(page);
      await expect(
        textField(page, round.option.id, round.field),
        "the page shows the value as it is",
      ).toHaveValue(round.theirs);
    }
  } finally {
    await context.close();
    await list.clear();
  }
});

test("calories stored as an equal pair, which the field shows as one number, and an added price of zero are handed back as the numbers they are, so each next save lands", async ({
  page,
}) => {
  const list = await scratchList("Pick a drink", ["Tea", "Water"]);
  const [tea, water] = list.options;
  if (!tea || !water) throw new Error("two options");
  try {
    // A pair only SQL or an import could leave: the page itself stores an
    // equal pair as one number. Set straight on the stand-in's row.
    const set = await fetch(
      `${standin}/rest/v1/choice_options?id=eq.${tea.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ calories_low: 250, calories_high: 250 }),
      },
    );
    expect(set.ok).toBe(true);
    await page.goto(restaurantChoiceListPath(code, list.id));
    await page.waitForLoadState("networkidle");
    await hearLog(page);

    const calories = textField(page, tea.id, "calories");
    await expect(calories, "the pair reads as one number").toHaveValue("250");
    await calories.fill("260");
    await page.keyboard.press("Enter");
    await expect.poll(() => said(page, saved)).toBe(1);
    expect(await numbers(tea.id)).toMatchObject({
      calories_low: 260,
      calories_high: null,
    });

    // Zero is a price, not no price: it is handed back as zero.
    const price = textField(page, water.id, "price");
    await price.fill("0");
    await page.keyboard.press("Enter");
    await expect.poll(() => said(page, saved)).toBe(2);
    expect((await numbers(water.id)).added_price_cents).toBe(0);
    await price.fill("1");
    await page.keyboard.press("Enter");
    await expect.poll(() => said(page, saved)).toBe(3);
    expect((await numbers(water.id)).added_price_cents).toBe(100);
    // And back to none, from a price.
    await price.fill("");
    await page.keyboard.press("Enter");
    await expect.poll(() => said(page, saved)).toBe(4);
    expect((await numbers(water.id)).added_price_cents).toBeNull();
    await expect(status(page)).toHaveText(editing.saved);
    await expect(reloadButton(page)).toHaveCount(0);
  } finally {
    await list.clear();
  }
});
