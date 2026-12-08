import { describe, expect, it } from "vitest";
import { en } from "../../src/copy";
import { cleanMenuName, HOLDS_NOTHING } from "../../src/domain/menu";
import { commitOf } from "../../src/features/owner/editing/commit";
import { afterHold, leaveOf } from "../../src/features/owner/editing/leave";
import {
  heldAfterLanding,
  heldAtFirstKey,
  released,
  settled,
  type Hold,
} from "../../src/features/owner/editing/shown";
import {
  saysSaved,
  saysSavedAgain,
} from "../../src/features/owner/editing/spoken";
import {
  buttonsOf,
  remedyOf,
  statusOf,
} from "../../src/features/owner/editing/status";
import {
  addedSentence,
  countText,
  deleteBody,
  edgeSentence,
  failureSentence,
  movedSentence,
  notSavedSentence,
  problemText,
  type ListProblem,
} from "../../src/features/owner/editing/list-words";
import { choiceListWords } from "../../src/features/owner/choices/choice-words";
import {
  dishList,
  menuList,
  SECTION_OWN_TEXTS,
  sectionList,
  sectionTexts,
} from "../../src/features/owner/lists";
import {
  movedSentence as sectionMovedSentence,
  notMovedSentence,
} from "../../src/features/owner/section-move";
import { cleanSectionText } from "../../src/domain/section";

const strings = en.owner.menus;
const editing = en.owner.editing;
const sections = en.owner.sections;
const dishes = en.owner.dishes;
const choices = en.owner.choices;

// Each list's words, as its screen builds them.
const menuWords = menuList.words(strings, editing);
const sectionWords = sectionList.words(sections, editing);
const dishWords = dishList.words(dishes, editing);
// A section's note and every-dish line, on its own page (D-135).
const ownWords = sectionTexts.words(sections, dishes, editing);

describe("when a field saves (D-111)", () => {
  const untouched = {
    saved: "Dinner",
    draft: null,
    inFlight: null,
    failed: null,
  };

  it("writes nothing for a field nobody typed in", () => {
    expect(commitOf(untouched, cleanMenuName)).toEqual({ kind: "nothing" });
  });

  it("writes nothing when the typed value is the saved one", () => {
    expect(commitOf({ ...untouched, draft: "Dinner" }, cleanMenuName)).toEqual({
      kind: "reset",
    });
    expect(
      commitOf({ ...untouched, draft: "  Dinner " }, cleanMenuName),
    ).toEqual({ kind: "reset" });
  });

  it("sends a changed value, cleaned", () => {
    expect(
      commitOf({ ...untouched, draft: " Supper " }, cleanMenuName),
    ).toEqual({ kind: "send", value: "Supper" });
  });

  it("sends an emptied field, so the problem can be named", () => {
    expect(commitOf({ ...untouched, draft: "   " }, cleanMenuName)).toEqual({
      kind: "send",
      value: "",
    });
  });

  it("does not send a value that is already on its way", () => {
    expect(
      commitOf(
        { ...untouched, draft: "Supper", inFlight: "Supper" },
        cleanMenuName,
      ),
    ).toEqual({ kind: "nothing" });
  });

  it("sends again when the owner typed on while a save was on its way", () => {
    expect(
      commitOf(
        { ...untouched, draft: "Supper club", inFlight: "Supper" },
        cleanMenuName,
      ),
    ).toEqual({ kind: "send", value: "Supper club" });
  });

  it("does not send a value that just failed when focus leaves again", () => {
    expect(
      commitOf({ ...untouched, draft: "", failed: "" }, cleanMenuName),
    ).toEqual({ kind: "nothing" });
    expect(
      commitOf(
        { ...untouched, draft: "Drinks ", failed: "Drinks" },
        cleanMenuName,
      ),
    ).toEqual({ kind: "nothing" });
  });

  it("sends a failed field once the owner changes it", () => {
    expect(
      commitOf(
        { ...untouched, draft: "Drinks menu", failed: "Drinks" },
        cleanMenuName,
      ),
    ).toEqual({ kind: "send", value: "Drinks menu" });
  });

  // D-237: a newer value can arrive under typed text. Typed back to the
  // text the field showed, the owner changed nothing, so nothing is sent
  // and the field shows what is saved now; it is not a refusal.
  it("writes nothing when the typed value is the text the field showed before a newer value arrived under it", () => {
    const moved = { ...untouched, saved: "Chowder", shown: "Soup" };
    expect(commitOf({ ...moved, draft: "Soup" }, cleanMenuName)).toEqual({
      kind: "reset",
    });
    expect(commitOf({ ...moved, draft: " Soup " }, cleanMenuName)).toEqual({
      kind: "reset",
    });
    expect(commitOf({ ...moved, draft: "Soup two" }, cleanMenuName)).toEqual({
      kind: "send",
      value: "Soup two",
    });
  });

  // Q-199: a commit that finds a hold compares with the hold's text alone.
  // A save that landed makes the hold the answer's value before the
  // refreshed rows arrive, so the render's saved value can be the old one:
  // typed back to it, the owner changed the field, and it is sent. Typed
  // to a newer value that arrived under the typed text, it is sent too,
  // and the write that finds its value in place is answered as landed
  // (missed() in compare.ts, D-239).
  it("with a hold, compares with the hold's text alone: typed back to a stale saved value is sent", () => {
    const landed = { ...untouched, saved: "Dinner", shown: "Supper" };
    expect(commitOf({ ...landed, draft: "Dinner" }, cleanMenuName)).toEqual({
      kind: "send",
      value: "Dinner",
    });
    expect(commitOf({ ...landed, draft: " Supper " }, cleanMenuName)).toEqual({
      kind: "reset",
    });
    const moved = { ...untouched, saved: "Chowder", shown: "Soup" };
    expect(commitOf({ ...moved, draft: "Chowder" }, cleanMenuName)).toEqual({
      kind: "send",
      value: "Chowder",
    });
  });

  it("with no hold, typed back to the saved value still sends nothing", () => {
    for (const shown of [undefined, null]) {
      expect(
        commitOf({ ...untouched, shown, draft: "Dinner" }, cleanMenuName),
      ).toEqual({ kind: "reset" });
    }
  });

  it("holds no text for a field with no hold, so an emptied field is still sent", () => {
    expect(
      commitOf({ ...untouched, draft: "", shown: null }, cleanMenuName),
    ).toEqual({ kind: "send", value: "" });
  });
});

// D-237, rule 2, on a page that saves as it goes: what a text hands back
// with its save is held from when typing began (shown.ts).
describe("what a text hands back with its save (D-237)", () => {
  const key = "menu:name:1";
  const soup: Hold = { shown: "Soup", text: "Soup" };
  const chowder: Hold = { shown: "Chowder", text: "Chowder" };

  it("records at the first keystroke, and no later keystroke replaces it", () => {
    const first = heldAtFirstKey({}, key, soup);
    expect(first).toEqual({ [key]: soup });
    expect(heldAtFirstKey(first, key, chowder)).toBe(first);
  });

  it("becomes the answer's value when the field's own save lands, so a second save of the field hands that back", () => {
    const first = heldAtFirstKey({}, key, soup);
    expect(heldAfterLanding(first, key, chowder)).toEqual({ [key]: chowder });
    expect(heldAfterLanding({}, key, chowder)).toEqual({ [key]: chowder });
  });

  it("goes when the field is typed back to its saved value or its row leaves", () => {
    const first = heldAtFirstKey({}, key, soup);
    expect(released(first, key)).toEqual({});
    expect(released({}, key)).toEqual({});
  });

  it("when new rows arrive, a field with typed text keeps its hold and every other hold goes", () => {
    const other = "menu:name:2";
    const holds = { [key]: soup, [other]: chowder };
    expect(settled(holds, { [key]: "Soup of the day" })).toEqual({
      [key]: soup,
    });
    expect(settled(holds, {})).toEqual({});
    // Nothing to drop is the same object, so nothing re-renders for it.
    expect(settled(holds, { [key]: "a", [other]: "b" })).toBe(holds);
  });

  it("holds a stored number, a pair of numbers, and nothing, as they are", () => {
    const price: Hold = { shown: 0, text: "0.00" };
    const none: Hold = { shown: null, text: "" };
    const pair: Hold = { shown: { low: 250, high: 250 }, text: "250" };
    const holds = heldAtFirstKey(
      heldAtFirstKey(heldAtFirstKey({}, "p", price), "n", none),
      "c",
      pair,
    );
    expect(holds).toEqual({ p: price, n: none, c: pair });
  });
});

describe("the saved status", () => {
  const rest = { inFlight: 0, slow: false, failedFields: 0, notice: null };

  it("is saved at rest", () => {
    expect(statusOf(rest)).toBe("saved");
  });

  it("is saving while a save is on its way, and slow when it says so", () => {
    expect(statusOf({ ...rest, inFlight: 1 })).toBe("saving");
    expect(statusOf({ ...rest, inFlight: 1, slow: true })).toBe("slow");
  });

  it("is failed while a field or the last change is not saved", () => {
    expect(statusOf({ ...rest, failedFields: 1 })).toBe("failed");
    expect(statusOf({ ...rest, notice: "Dinner was not moved." })).toBe(
      "failed",
    );
  });

  it("shows saving over an older failure while a retry is on its way", () => {
    expect(statusOf({ ...rest, inFlight: 1, failedFields: 1 })).toBe("saving");
  });
});

// D-237, rule 3: a failure a retry cannot fix offers Reload and never Try
// again. One pure rule decides which button a failure gets, by its kind.
describe("which button a failure gets (D-237)", () => {
  const none = { fields: [], change: null, outOfDate: false };

  it.each([
    "gone",
    "parent-gone",
    "menu-gone",
    "section-gone",
    "target-gone",
    "out-of-date",
    // What the page showed has moved (D-237, rule 2): a value another tab
    // changed, a move already where it would go, a reorder of a list that
    // no longer holds the rows the page showed.
    "moved",
    "changed",
    "mismatch",
  ])("offers Reload for %s, which a retry cannot fix", (kind) => {
    expect(remedyOf(kind)).toBe("reload");
  });

  // The allergen group's own refusals stay with a second press: their
  // sentences say to look at the page as it is now, and the action's
  // refresh has already put it so.
  it.each([
    "unreachable",
    "failed",
    "signed-out",
    "invalid",
    "name-taken",
    "grew",
    "lists-changed",
    "source-changed",
    "target-changed",
  ])("leaves %s to Try again", (kind) => {
    expect(remedyOf(kind)).toBe("retry");
  });

  it("shows Reload and never Try again for a field whose value moved under the page", () => {
    expect(buttonsOf({ ...none, fields: ["moved"] })).toEqual({
      tryAgain: false,
      reload: true,
    });
    expect(buttonsOf({ ...none, fields: ["moved", "unreachable"] })).toEqual({
      tryAgain: true,
      reload: true,
    });
  });

  it("gives a refusal whose sentence says to reload the button it asks for: a move already where it would go, a reorder of a list that changed", () => {
    expect(buttonsOf({ ...none, change: "changed" })).toEqual({
      tryAgain: false,
      reload: true,
    });
    expect(buttonsOf({ ...none, change: "mismatch" })).toEqual({
      tryAgain: false,
      reload: true,
    });
    expect(en.owner.editing.problems.outOfDate).toContain("Reload");
    for (const words of [
      strings.errors.listChanged,
      sections.errors.listChanged,
      dishes.errors.listChanged,
      choices.lists.errors.listChanged,
      choices.options.errors.listChanged,
    ]) {
      expect(words, words).toContain("Reload the page");
    }
  });

  it("offers no button for the allergen group's own refusals, whose sentences ask for no reload", () => {
    for (const change of [
      "lists-changed",
      "source-changed",
      "target-changed",
    ]) {
      expect(buttonsOf({ ...none, change })).toEqual({
        tryAgain: false,
        reload: false,
      });
    }
    for (const words of [
      choices.allergens.listsMoved,
      choices.allergens.listsChanged,
      en.owner.dish.allergens.sameNamed.errors.sourceChanged,
      en.owner.dish.allergens.sameNamed.errors.targetChanged,
    ]) {
      expect(words, words).not.toContain("Reload");
    }
  });

  it("shows no button at rest", () => {
    expect(buttonsOf(none)).toEqual({ tryAgain: false, reload: false });
  });

  it("shows Try again alone for a field a dropped connection or a server error failed", () => {
    expect(buttonsOf({ ...none, fields: ["unreachable"] })).toEqual({
      tryAgain: true,
      reload: false,
    });
    expect(buttonsOf({ ...none, fields: ["failed"] })).toEqual({
      tryAgain: true,
      reload: false,
    });
  });

  it("shows Reload and never Try again for a field whose row or parent is gone", () => {
    expect(buttonsOf({ ...none, fields: ["gone"] })).toEqual({
      tryAgain: false,
      reload: true,
    });
    expect(buttonsOf({ ...none, fields: ["parent-gone"] })).toEqual({
      tryAgain: false,
      reload: true,
    });
  });

  it("shows Reload alone for a field saved from a page that is out of date", () => {
    expect(
      buttonsOf({ ...none, fields: ["out-of-date"], outOfDate: true }),
    ).toEqual({ tryAgain: false, reload: true });
  });

  it("shows both when one field can be tried again and another is gone", () => {
    expect(buttonsOf({ ...none, fields: ["gone", "unreachable"] })).toEqual({
      tryAgain: true,
      reload: true,
    });
  });

  it("shows Reload for a move or a delete whose row or target is gone, and nothing for one a retry could fix, whose own button is still there", () => {
    expect(buttonsOf({ ...none, change: "gone" })).toEqual({
      tryAgain: false,
      reload: true,
    });
    expect(buttonsOf({ ...none, change: "menu-gone" })).toEqual({
      tryAgain: false,
      reload: true,
    });
    expect(buttonsOf({ ...none, change: "failed" })).toEqual({
      tryAgain: false,
      reload: false,
    });
    expect(buttonsOf({ ...none, change: "grew" })).toEqual({
      tryAgain: false,
      reload: false,
    });
  });

  it("keeps Reload while the page is known to be out of date, whatever else failed", () => {
    expect(buttonsOf({ ...none, outOfDate: true })).toEqual({
      tryAgain: false,
      reload: true,
    });
  });
});

// Enter and focus leaving a field reach the same commit; these follow what
// each one sends and what a landing then says. The calls that make a
// landing are checked on the page, by ear.
describe("what a landed save says (D-118)", () => {
  const renaming = {
    saved: "Dinner",
    draft: "Supper",
    inFlight: null,
    failed: null,
  };
  const quiet = { owed: false, failedFields: 0, waiting: 0 };

  it("says Saved. once for a rename sent by leaving the field", () => {
    expect(commitOf(renaming, cleanMenuName)).toEqual({
      kind: "send",
      value: "Supper",
    });
    expect(saysSaved({ kind: "text", ...quiet })).toBe(true);
    expect(saysSavedAgain(false, "saved"), "the status says nothing").toBe(
      false,
    );
  });

  it("says Saved. once for a rename sent with Enter, since the blur after it sends nothing", () => {
    expect(commitOf(renaming, cleanMenuName).kind).toBe("send");
    expect(
      commitOf({ ...renaming, inFlight: "Supper" }, cleanMenuName),
      "focus leaves while the save is on its way",
    ).toEqual({ kind: "nothing" });
    expect(
      commitOf({ ...renaming, saved: "Supper", draft: null }, cleanMenuName),
      "focus leaves after it landed",
    ).toEqual({ kind: "nothing" });
    expect(saysSaved({ kind: "text", ...quiet })).toBe(true);
  });

  it("says nothing when nothing changed, since nothing is sent", () => {
    expect(commitOf({ ...renaming, draft: null }, cleanMenuName).kind).toBe(
      "nothing",
    );
    expect(
      commitOf({ ...renaming, draft: "Dinner " }, cleanMenuName).kind,
    ).toBe("reset");
    expect(saysSavedAgain(false, "saved")).toBe(false);
  });

  it("adds nothing to what an add, a move, or a delete says", () => {
    expect(saysSaved({ kind: "change", ...quiet })).toBe(false);
    expect(saysSaved({ kind: "change", ...quiet, owed: true })).toBe(false);
    expect(saysSaved({ kind: "change", ...quiet, waiting: 1 })).toBe(false);
    expect(saysSavedAgain(false, "saved")).toBe(false);
  });

  it("says only All changes saved. when the save that lands ends a failure", () => {
    expect(saysSaved({ kind: "text", ...quiet, owed: true })).toBe(false);
    expect(saysSavedAgain(true, "saving")).toBe(false);
    expect(saysSavedAgain(true, "slow")).toBe(false);
    expect(saysSavedAgain(true, "failed")).toBe(false);
    expect(saysSavedAgain(true, "saved")).toBe(true);
  });

  it("says Saved. for a field that lands while another is still failed or a save is behind it", () => {
    expect(
      saysSaved({ kind: "text", owed: true, failedFields: 1, waiting: 0 }),
    ).toBe(true);
    expect(
      saysSaved({ kind: "text", owed: true, failedFields: 0, waiting: 1 }),
    ).toBe(true);
  });

  it("says Saved. for each of two fields saved in a row", () => {
    expect(
      saysSaved({ kind: "text", ...quiet, waiting: 1 }),
      "the first lands with the second behind it",
    ).toBe(true);
    expect(saysSaved({ kind: "text", ...quiet }), "then the second").toBe(true);
  });
});

describe("an owner link on an editing screen", () => {
  it("goes when nothing is unsaved", () => {
    expect(leaveOf({ inFlight: 0, failedFields: 0 })).toBe("go");
  });

  it("holds while a save is on its way", () => {
    expect(leaveOf({ inFlight: 2, failedFields: 0 })).toBe("hold");
  });

  it("stays when a save has failed, even with another on its way", () => {
    expect(leaveOf({ inFlight: 0, failedFields: 1 })).toBe("stay");
    expect(leaveOf({ inFlight: 1, failedFields: 1 })).toBe("stay");
  });

  it("goes after a hold only if every save landed", () => {
    expect(afterHold({ failedFields: 0, failedWhileHeld: false })).toBe("go");
    expect(afterHold({ failedFields: 1, failedWhileHeld: true })).toBe("stay");
    expect(afterHold({ failedFields: 0, failedWhileHeld: true })).toBe("stay");
  });
});

describe("what the menus list says", () => {
  it("counts menus in words", () => {
    expect(countText(menuWords, 1)).toBe("1 menu");
    expect(countText(menuWords, 3)).toBe("3 menus");
    expect(addedSentence(menuWords, "Brunch", 4)).toBe(
      "Brunch added. 4 menus.",
    );
  });

  it("says where a moved menu is, and when it is at the edge", () => {
    expect(movedSentence(menuWords, "up", "Dinner", 1, 3)).toBe(
      "Dinner moved up. 1 of 3.",
    );
    expect(movedSentence(menuWords, "down", "Dinner", 2, 3)).toBe(
      "Dinner moved down. 2 of 3.",
    );
    expect(edgeSentence(menuWords, "up", "Dinner")).toBe(
      "Dinner is already first.",
    );
    expect(edgeSentence(menuWords, "down", "Dinner")).toBe(
      "Dinner is already last.",
    );
  });

  it("names the field and the problem when a save fails", () => {
    expect(
      failureSentence(
        notSavedSentence(menuWords, "name", "Supper"),
        problemText(menuWords, { kind: "name-taken" }, "Dinner"),
      ),
    ).toBe("Name of Supper was not saved. Another menu is called Dinner.");
    expect(
      problemText(menuWords, { kind: "invalid", rule: "nameRequired" }, ""),
    ).toBe(strings.errors.nameRequired);
  });

  it.each<[ListProblem, string]>([
    [{ kind: "signed-out" }, editing.problems.signedOut],
    [{ kind: "invalid", rule: "nameLength" }, strings.errors.nameLength],
    [{ kind: "gone" }, strings.errors.gone],
    // A value that moved under the page is said in the words of a page
    // that is out of date (Michael, November 15, 2026).
    [{ kind: "moved" }, editing.problems.outOfDate],
    [{ kind: "mismatch" }, strings.errors.listChanged],
    [{ kind: "grew" }, strings.errors.grew],
    [{ kind: "failed" }, editing.problems.failed],
    [{ kind: "unreachable" }, editing.problems.unreachable],
    [{ kind: "out-of-date" }, editing.problems.outOfDate],
  ])("has words for %j", (problem, text) => {
    expect(problemText(menuWords, problem, "Dinner")).toBe(text);
  });
});

// The confirmation stands on its body (D-254, Michael, December 7, 2026):
// with focus on the safe answer, a screen reader on a phone says the button
// and then the body and may not say the title, so the body names the row,
// what goes with it, and what follows, and the title is a short question
// that names no row. The words (D-257, Michael, December 7, 2026): the
// safe answer says Cancel, and the body opens with the condition in the
// active voice, so "Keep, This deletes" can no longer be heard as keep
// deleting.
describe("what a delete's confirmation says and when a delete is refused (D-119, D-221, D-254, D-257)", () => {
  const FINAL = "You cannot get it back.";
  const listWords = choiceListWords(choices, editing, "dish");
  // What follows a delete of a published menu, in its two forms.
  const published = {
    sentence: strings.deletePublished,
    opening: strings.deletePublishedEmpty,
  };

  it("ends every body with the words that a delete cannot be taken back", () => {
    expect(editing.deleteFinal).toBe(FINAL);
  });

  it("names the menu and its sections when they hold no dishes", () => {
    expect(
      deleteBody(
        menuWords,
        "Lunch",
        { sections: 4, dishes: 0, options: 0 },
        null,
      ),
    ).toBe(`If you delete Lunch, you also delete its 4 sections. ${FINAL}`);
    expect(
      deleteBody(
        menuWords,
        "Kids",
        { sections: 1, dishes: 0, options: 0 },
        null,
      ),
    ).toBe(`If you delete Kids, you also delete its 1 section. ${FINAL}`);
  });

  it("names the menu's dishes too, once its sections hold any", () => {
    expect(
      deleteBody(
        menuWords,
        "Dinner",
        { sections: 4, dishes: 12, options: 0 },
        null,
      ),
    ).toBe(
      `If you delete Dinner, you also delete its 4 sections and 12 dishes. ${FINAL}`,
    );
    expect(
      deleteBody(
        menuWords,
        "Kids",
        { sections: 1, dishes: 1, options: 0 },
        null,
      ),
    ).toBe(
      `If you delete Kids, you also delete its 1 section and 1 dish. ${FINAL}`,
    );
  });

  it("says what follows for a published menu: a sentence of its own after what the menu holds, and the opening clause's own end when it holds nothing", () => {
    expect(strings.deletePublished).toBe("Diners stop seeing it right away.");
    expect(strings.deletePublishedEmpty).toBe(
      "If you delete {menu}, diners stop seeing it right away.",
    );
    expect(
      deleteBody(
        menuWords,
        "Dinner",
        { sections: 4, dishes: 0, options: 0 },
        published,
      ),
    ).toBe(
      `If you delete Dinner, you also delete its 4 sections. Diners stop seeing it right away. ${FINAL}`,
    );
    expect(
      deleteBody(
        menuWords,
        "Dinner",
        { sections: 4, dishes: 12, options: 0 },
        published,
      ),
    ).toBe(
      `If you delete Dinner, you also delete its 4 sections and 12 dishes. Diners stop seeing it right away. ${FINAL}`,
    );
    expect(deleteBody(menuWords, "Kids", HOLDS_NOTHING, published)).toBe(
      `If you delete Kids, diners stop seeing it right away. ${FINAL}`,
    );
  });

  it("names the section and its dishes", () => {
    expect(
      deleteBody(
        sectionWords,
        "Starters",
        { sections: 0, dishes: 3, options: 0 },
        null,
      ),
    ).toBe(`If you delete Starters, you also delete its 3 dishes. ${FINAL}`);
    expect(
      deleteBody(
        sectionWords,
        "Sides",
        { sections: 0, dishes: 1, options: 0 },
        null,
      ),
    ).toBe(`If you delete Sides, you also delete its 1 dish. ${FINAL}`);
  });

  // D-166: a choice list with options is named the same way.
  it("names the choice list and its options", () => {
    expect(
      deleteBody(
        listWords,
        "Choose one side",
        { sections: 0, dishes: 0, options: 3 },
        null,
      ),
    ).toBe(
      `If you delete Choose one side, you also delete its 3 options. ${FINAL}`,
    );
    expect(
      deleteBody(
        listWords,
        "Add on",
        { sections: 0, dishes: 0, options: 1 },
        null,
      ),
    ).toBe(`If you delete Add on, you also delete its 1 option. ${FINAL}`);
  });

  it("says why a delete from a page that is out of date did not happen", () => {
    expect(
      failureSentence(
        "Dinner was not deleted.",
        problemText(menuWords, { kind: "grew" }, "Dinner"),
      ),
    ).toBe(
      "Dinner was not deleted. It has sections or dishes this page did not show. Press Delete again.",
    );
    expect(
      failureSentence(
        "Starters was not deleted.",
        problemText(sectionWords, { kind: "grew" }, "Starters"),
      ),
    ).toBe(
      "Starters was not deleted. It has dishes this page did not show. Press Delete again.",
    );
  });

  // D-221: every delete asks first, a row that holds nothing by its name
  // alone, whatever the list. The one sentence ends with the last
  // sentence's own words (D-257).
  it("names the row alone when it holds nothing, in one sentence (D-221, D-257)", () => {
    expect(deleteBody(menuWords, "Kids", HOLDS_NOTHING, null)).toBe(
      "If you delete Kids, you cannot get it back.",
    );
    expect(deleteBody(sectionWords, "Starters", HOLDS_NOTHING, null)).toBe(
      "If you delete Starters, you cannot get it back.",
    );
    expect(deleteBody(dishWords, "Soup of the Day", HOLDS_NOTHING, null)).toBe(
      "If you delete Soup of the Day, you cannot get it back.",
    );
    expect(deleteBody(listWords, "Choose one side", HOLDS_NOTHING, null)).toBe(
      "If you delete Choose one side, you cannot get it back.",
    );
  });

  // The rules every confirmation's words keep, list by list and case by
  // case, so a new list or a new case cannot ship a dialog that fails
  // them.
  const NAME = "Tuesday Specials";
  // Each list with what its rows can hold.
  const asking = [
    [
      "menus",
      menuWords,
      "Delete menu?",
      "Delete menu",
      [
        HOLDS_NOTHING,
        { sections: 2, dishes: 0, options: 0 },
        { sections: 2, dishes: 5, options: 0 },
        { sections: 1, dishes: 1, options: 0 },
      ],
    ],
    [
      "sections",
      sectionWords,
      "Delete section?",
      "Delete section",
      [
        HOLDS_NOTHING,
        { sections: 0, dishes: 5, options: 0 },
        { sections: 0, dishes: 1, options: 0 },
      ],
    ],
    ["dishes", dishWords, "Delete dish?", "Delete dish", [HOLDS_NOTHING]],
    [
      "choice lists",
      listWords,
      "Delete choice list?",
      "Delete choice list",
      [
        HOLDS_NOTHING,
        { sections: 0, dishes: 0, options: 3 },
        { sections: 0, dishes: 0, options: 1 },
      ],
    ],
  ] as const;
  const wordCount = (text: string) => text.trim().split(/\s+/).length;
  // The last sentence's words, as a clause ends with them: "you cannot get
  // it back."
  const finalWords = FINAL.toLowerCase();
  // Every body a list can make for a name: each thing its rows can hold,
  // with nothing following and, for the menus, which alone have something
  // that follows, with the published forms.
  const bodies = (
    words: (typeof asking)[number][1],
    cases: (typeof asking)[number][4],
    name: string,
  ) =>
    cases.flatMap((held) =>
      (words === menuWords ? [null, published] : [null]).map((follows) =>
        deleteBody(words, name, held, follows),
      ),
    );

  describe.each(asking)(
    "the confirmation for %s",
    (_list, words, title, confirm, cases) => {
      it("has a title that is a short question and names no row", () => {
        expect(words.strings.deleteTitle).toBe(title);
        expect(title.endsWith("?")).toBe(true);
        expect(wordCount(title)).toBeLessThan(5);
        expect(title).not.toMatch(/\{/);
      });

      it("has a confirming button that says its action in one to three words, and a safe answer that says Cancel", () => {
        expect(words.strings.deleteConfirm).toBe(confirm);
        expect(wordCount(confirm)).toBeGreaterThanOrEqual(1);
        expect(wordCount(confirm)).toBeLessThanOrEqual(3);
        expect(words.strings.deleteCancel).toBe("Cancel");
      });

      it("has a body that is never empty, ends with a period, holds the row's name, and never repeats the title", () => {
        for (const body of bodies(words, cases, NAME)) {
          expect(body).not.toBe("");
          expect(body.endsWith(".")).toBe(true);
          expect(body).toContain(NAME);
          expect(body).not.toContain(title);
          expect(body).not.toMatch(/[{}]|\s{2}|\.\./);
        }
      });

      it("has a body that opens with the condition and the name before a comma, and ends with the words that a delete cannot be taken back", () => {
        for (const body of bodies(words, cases, NAME)) {
          expect(body.startsWith(`If you delete ${NAME}, `)).toBe(true);
          expect(body.toLowerCase().endsWith(finalWords)).toBe(true);
          // Said once: as the clause's own end, or as the last sentence.
          expect(body.toLowerCase().split(finalWords)).toHaveLength(2);
          expect(body).not.toMatch(/This deletes/);
        }
        // A row that holds nothing, with nothing following, is the one
        // sentence.
        expect(deleteBody(words, NAME, HOLDS_NOTHING, null)).toBe(
          `If you delete ${NAME}, ${finalWords}`,
        );
      });

      it("names one thing in the singular and several in the plural", () => {
        for (const held of cases) {
          const body = deleteBody(words, NAME, held, null);
          for (const [count, one, many] of [
            [held.sections, "section", "sections"],
            [held.dishes, "dish", "dishes"],
            [held.options, "option", "options"],
          ] as const) {
            if (count === 0) {
              expect(body).not.toMatch(new RegExp(`\\d ${one}`));
            } else {
              expect(body).toMatch(
                new RegExp(`\\b${count} ${count === 1 ? one : many}\\b`),
              );
              expect(body).toContain("you also delete its ");
            }
          }
        }
      });

      // A name that ends in its own mark (Michael, December 7, 2026): the
      // name sits before the clause's comma and never at a sentence's end,
      // so no period follows its mark.
      it.each(["Sizzlin' Skillets are Back!", "Who's Hungry?", "Sides etc."])(
        "never doubles the mark of a name that ends in one: %s",
        (name) => {
          for (const body of bodies(words, cases, name)) {
            expect(body.startsWith(`If you delete ${name}, `)).toBe(true);
            expect(body).not.toMatch(/!\.|\?\.|\.\./);
            expect(body.split(name)).toHaveLength(2);
          }
        },
      );
    },
  );

  it("keeps the leave question's words: a short question, a body that stands alone, answers of one to three words, and Keep editing as its safe answer", () => {
    const leave = en.owner.dish.form.leave;
    expect(leave.question.endsWith("?")).toBe(true);
    expect(wordCount(leave.question)).toBeLessThan(5);
    expect(leave.note).not.toBe("");
    expect(leave.note.endsWith(".")).toBe(true);
    expect(leave.note).toContain("this page");
    expect(leave.note).not.toContain(leave.question);
    expect(wordCount(leave.keep)).toBeLessThanOrEqual(3);
    expect(wordCount(leave.leave)).toBeLessThanOrEqual(3);
    expect(leave.question).toBe("Leave without saving?");
    expect(leave.note).toBe("Your changes on this page are not saved.");
    expect(leave.keep).toBe("Keep editing");
    expect(leave.leave).toBe("Leave");
  });
});

// A note and an every-dish line start empty and may be emptied again.
describe("when an optional field saves", () => {
  const empty = { saved: "", draft: null, inFlight: null, failed: null };
  const note = (value: string) => cleanSectionText("note", value);

  it("writes nothing for an empty field that was left empty", () => {
    expect(commitOf(empty, note)).toEqual({ kind: "nothing" });
    expect(commitOf({ ...empty, draft: "  \n " }, note)).toEqual({
      kind: "reset",
    });
  });

  it("sends a first note, cleaned, with its line break kept", () => {
    expect(
      commitOf({ ...empty, draft: " Fried in peanut oil.\r\nAsk us. " }, note),
    ).toEqual({ kind: "send", value: "Fried in peanut oil.\nAsk us." });
  });

  it("sends an emptied note, which clears it", () => {
    expect(
      commitOf({ ...empty, saved: "Fried in peanut oil.", draft: "" }, note),
    ).toEqual({ kind: "send", value: "" });
  });

  it("writes nothing when a note only gained a line break at its end", () => {
    expect(
      commitOf(
        {
          ...empty,
          saved: "Fried in peanut oil.",
          draft: "Fried in peanut oil.\n",
        },
        note,
      ),
    ).toEqual({ kind: "reset" });
  });
});

describe("what the sections list says", () => {
  it("counts sections in words", () => {
    expect(countText(sectionWords, 1)).toBe("1 section");
    expect(countText(sectionWords, 3)).toBe("3 sections");
    expect(addedSentence(sectionWords, "Mains", 2)).toBe(
      "Mains added. 2 sections.",
    );
  });

  it("says where a moved section is, and when it is at the edge", () => {
    expect(movedSentence(sectionWords, "down", "Starters", 2, 3)).toBe(
      "Starters moved down. 2 of 3.",
    );
    expect(movedSentence(sectionWords, "up", "Mains", 1, 3)).toBe(
      "Mains moved up. 1 of 3.",
    );
    expect(edgeSentence(sectionWords, "up", "Starters")).toBe(
      "Starters is already first.",
    );
    expect(edgeSentence(sectionWords, "down", "Desserts")).toBe(
      "Desserts is already last.",
    );
  });

  it("names the field and the problem when a save fails", () => {
    expect(
      failureSentence(
        notSavedSentence(sectionWords, "name", "Mains"),
        problemText(sectionWords, { kind: "name-taken" }, "Starters"),
      ),
    ).toBe("Name of Mains was not saved. Another section is called Starters.");
  });

  it.each<[ListProblem, string]>([
    [{ kind: "signed-out" }, editing.problems.signedOut],
    [{ kind: "invalid", rule: "nameRequired" }, sections.errors.nameRequired],
    [{ kind: "invalid", rule: "nameLength" }, sections.errors.nameLength],
    [{ kind: "gone" }, sections.errors.gone],
    [{ kind: "parent-gone" }, sections.errors.parentGone],
    [{ kind: "moved" }, editing.problems.outOfDate],
    [{ kind: "mismatch" }, sections.errors.listChanged],
    [{ kind: "grew" }, sections.errors.grew],
    [{ kind: "failed" }, editing.problems.failed],
    [{ kind: "unreachable" }, editing.problems.unreachable],
    [{ kind: "out-of-date" }, editing.problems.outOfDate],
  ])("has words for %j", (problem, text) => {
    expect(problemText(sectionWords, problem, "Mains")).toBe(text);
  });
});

// A section's note, at the top of its own page (D-120, D-135). Its label
// is the page's and does not name the section; every sentence the log says
// still does. What a section offered with every dish is a choice list now
// (D-166), so the note is the section's one own text.
describe("what a section's own text says on its page", () => {
  it("is the note alone, labelled plainly, with its hint and no hidden suffix", () => {
    expect(SECTION_OWN_TEXTS).toEqual(["note"]);
    expect(ownWords.fields.note).toMatchObject({
      label: "Note",
      suffix: "",
      hint: dishes.section.noteHint,
      multiline: true,
    });
  });

  it("names the field and the problem when a save fails", () => {
    expect(
      failureSentence(
        notSavedSentence(ownWords, "note", "Starters"),
        problemText(ownWords, { kind: "invalid", rule: "noteLength" }, ""),
      ),
    ).toBe("Note for Starters was not saved. Keep the note to 500 characters.");
  });

  it("says a section that is gone in the page's own words", () => {
    expect(problemText(ownWords, { kind: "parent-gone" }, "")).toBe(
      dishes.errors.parentGone,
    );
  });
});

// The third list (D-128). It says what the other two say, in its own words.
describe("what the dishes list says", () => {
  it("counts dishes in words, and says an add with the count", () => {
    expect(countText(dishWords, 1)).toBe("1 dish");
    expect(countText(dishWords, 3)).toBe("3 dishes");
    expect(addedSentence(dishWords, "House salad", 2)).toBe(
      "House salad added. 2 dishes.",
    );
  });

  it("says a move and an edge", () => {
    expect(movedSentence(dishWords, "down", "Soup of the day", 2, 3)).toBe(
      "Soup of the day moved down. 2 of 3.",
    );
    expect(edgeSentence(dishWords, "up", "Soup of the day")).toBe(
      "Soup of the day is already first.",
    );
  });

  it("names the field and the problem when a save fails", () => {
    expect(
      failureSentence(
        notSavedSentence(dishWords, "name", "Soup"),
        problemText(dishWords, { kind: "name-taken" }, "House salad"),
      ),
    ).toBe(
      "Name of Soup was not saved. Another dish in this section is called House salad.",
    );
    expect(
      problemText(dishWords, { kind: "invalid", rule: "nameLength" }, ""),
    ).toBe("Keep the name to 120 characters.");
    expect(problemText(dishWords, { kind: "parent-gone" }, "")).toBe(
      "This section is no longer here. Go back to Menus.",
    );
  });
});

// A section moved to another menu, from its own page (D-129).
describe("what a section's move says", () => {
  const move = dishes.move;
  const gone = dishes.errors.parentGone;
  it("says the move once, with where the section landed and that the owner is still on this page", () => {
    expect(sectionMovedSentence(move, "Starters", "Lunch")).toBe(
      "Starters moved to Lunch. It is the last section there. You are still on this page.",
    );
  });

  it("says why a move did not happen", () => {
    expect(
      notMovedSentence(
        move,
        editing,
        gone,
        { kind: "name-taken" },
        "Starters",
        "Lunch",
      ),
    ).toBe(
      "Starters was not moved. Lunch already has a section called Starters.",
    );
    expect(
      notMovedSentence(
        move,
        editing,
        gone,
        { kind: "menu-gone" },
        "Starters",
        "Lunch",
      ),
    ).toBe(
      "Starters was not moved. That menu is no longer here. Reload the page.",
    );
    expect(
      notMovedSentence(
        move,
        editing,
        gone,
        { kind: "parent-gone" },
        "Starters",
        "Lunch",
      ),
    ).toBe(`Starters was not moved. ${gone}`);
    expect(
      notMovedSentence(
        move,
        editing,
        gone,
        { kind: "out-of-date" },
        "Starters",
        "Lunch",
      ),
    ).toBe(`Starters was not moved. ${editing.problems.outOfDate}`);
  });
});
