import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState, type ReactNode } from "react";
import { Button } from "../src/ui/Button";
import { Form, FormErrors, type FormError } from "../src/ui/Form";
import { FormErrorsButtonJump } from "../src/ui/FormErrorsButtonJump";
import { FormErrorsButtons } from "../src/ui/FormErrorsButtons";
import { focusTarget, type FocusTarget } from "../src/ui/form-focus";
import { FormErrorsLaterJump } from "../src/ui/FormErrorsLaterJump";
import { FormErrorsLaterTask } from "../src/ui/FormErrorsLaterTask";
import { FormErrorsOwnJump } from "../src/ui/FormErrorsOwnJump";
import { FormErrorsReplaceJump } from "../src/ui/FormErrorsReplaceJump";
import { TextField } from "../src/ui/TextField";
import { useSummaryFocus } from "../src/ui/useSummaryFocus";

// The branch listen-focus only (Q-183), never merged: the summary's link
// in four shapes, to hear which makes VoiceOver say the field it lands in.
// Each story is one shape. Save general draws the summary with three
// problems and puts focus on its heading, as a dish's page does; the
// listen is the press on a link after that.
const meta = { title: "Listen summary link" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const SUMMARY_ID = "form-summary";
const HEADING = "Check these fields";

const fields = {
  price: {
    label: "Price",
    hint: "In dollars, like 12 or 12.50.",
    typed: "twelve",
    problem: "Type a price like 12, 12.50, or $12.",
  },
  calories: {
    label: "Calories",
    hint: "A number, like 760, or a range, like 760 to 860.",
    typed: "lots",
    problem:
      "Type calories as a whole number, like 760, or a range, like 760 to 860.",
  },
  note: {
    label: "Note",
    hint: 'A short line diners read with this dish, like "Comes with fries or a salad."',
    typed:
      "Comes with fries or a salad, and with a cup of the soup of the day on Tuesdays, Wednesdays, and Thursdays before five in the evening.",
    problem: "Keep the note to 120 characters.",
  },
} as const;

type FieldId = keyof typeof fields;
const fieldIds: FieldId[] = ["price", "calories", "note"];

// The form of Form.stories.tsx's "Three problems", with the summary handed
// in, so the one thing that differs between stories is the summary's link.
function SaveByOnePress({
  summary,
}: {
  summary: (errors: readonly FormError[]) => ReactNode;
}) {
  const [errors, setErrors] = useState<readonly FormError[]>([]);
  const [landing, setLanding] = useState<{ focus: FocusTarget } | null>(null);
  useSummaryFocus(SUMMARY_ID, landing?.focus === "summary" ? landing : null);

  function save() {
    const problems = fieldIds.map((id) => ({
      id,
      message: fields[id].problem,
    }));
    setErrors(problems);
    setLanding({ focus: focusTarget(problems.length, false) });
  }

  const problemOf = (id: FieldId) =>
    errors.find((error) => error.id === id)?.message;

  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="flex flex-col"
    >
      {summary(errors)}
      {fieldIds.map((id) => (
        <TextField
          key={id}
          id={id}
          label={fields[id].label}
          description={fields[id].hint}
          defaultValue={fields[id].typed}
          autoComplete="off"
          isInvalid={problemOf(id) ? true : undefined}
          errorMessage={problemOf(id)}
        />
      ))}
      <div className="mt-6">
        <Button type="submit">Save general</Button>
      </div>
    </Form>
  );
}

// Today's shape, the primitive itself: the press stops the browser's jump
// and focuses the field inside the handler.
export const FocusInThePress: Story = {
  name: "Focus in the press (today)",
  render: () => (
    <SaveByOnePress
      summary={(errors) => (
        <FormErrors
          id={SUMMARY_ID}
          heading={HEADING}
          errors={errors}
          failure={null}
        />
      )}
    />
  ),
};

// A plain in-page link with no handler: the browser's own jump moves focus.
export const TheBrowsersOwnJump: Story = {
  name: "The browser's own jump",
  render: () => (
    <SaveByOnePress
      summary={(errors) => (
        <FormErrorsOwnJump
          id={SUMMARY_ID}
          heading={HEADING}
          errors={errors}
          failure={null}
        />
      )}
    />
  ),
};

// The press stops the jump, and focus moves in the next task, after the
// press has finished.
export const FocusInALaterTask: Story = {
  name: "Focus in a later task",
  render: () => (
    <SaveByOnePress
      summary={(errors) => (
        <FormErrorsLaterTask
          id={SUMMARY_ID}
          heading={HEADING}
          errors={errors}
          failure={null}
          afterMs={0}
        />
      )}
    />
  ),
};

// The same, with the dialog's wait of 100 ms before focus moves.
export const FocusAfterTheWait: Story = {
  name: "Focus after the wait",
  render: () => (
    <SaveByOnePress
      summary={(errors) => (
        <FormErrorsLaterTask
          id={SUMMARY_ID}
          heading={HEADING}
          errors={errors}
          failure={null}
          afterMs={100}
        />
      )}
    />
  ),
};

// Round 2, after what round 1 heard: on the iPhone all four shapes above
// were silent, and on the Mac only the browser's own jump read the field
// whole on a first press.

// The browser's own jump, made by replacing the address, so the press adds
// no history entry.
export const OwnJumpNoHistoryEntry: Story = {
  name: "The browser's own jump, no history entry",
  render: () => (
    <SaveByOnePress
      summary={(errors) => (
        <FormErrorsReplaceJump
          id={SUMMARY_ID}
          heading={HEADING}
          errors={errors}
          failure={null}
        />
      )}
    />
  ),
};

// Each entry is a button, and its press focuses the field.
export const EntriesAsButtons: Story = {
  name: "Entries as buttons",
  render: () => (
    <SaveByOnePress
      summary={(errors) => (
        <FormErrorsButtons
          id={SUMMARY_ID}
          heading={HEADING}
          errors={errors}
          failure={null}
        />
      )}
    />
  ),
};

// Round 1's later task, with a wait of about 700 ms before focus moves:
// here to rule a long wait in or out.
export const FocusAfterALongWait: Story = {
  name: "Focus after a long wait",
  render: () => (
    <SaveByOnePress
      summary={(errors) => (
        <FormErrorsLaterTask
          id={SUMMARY_ID}
          heading={HEADING}
          errors={errors}
          failure={null}
          afterMs={700}
        />
      )}
    />
  ),
};

// Round 3, after what round 2 heard: on the Mac only a move made by the
// browser read the field whole on a first press, and on the iPhone only a
// button, or a link whose focus waited about 700 ms, spoke. Each story
// below joins two of those.

// Each entry is a button, and its press makes the browser's own jump by
// replacing the address, so the browser moves focus and no history entry
// is added.
export const ButtonMakesOwnJump: Story = {
  name: "A button makes the browser's own jump",
  render: () => (
    <SaveByOnePress
      summary={(errors) => (
        <FormErrorsButtonJump
          id={SUMMARY_ID}
          heading={HEADING}
          errors={errors}
          failure={null}
        />
      )}
    />
  ),
};

// Each entry is a link, and about 700 ms after its press the browser's own
// jump is made the same way.
export const OwnJumpAfterALongWait: Story = {
  name: "A link makes the browser's own jump after the wait",
  render: () => (
    <SaveByOnePress
      summary={(errors) => (
        <FormErrorsLaterJump
          id={SUMMARY_ID}
          heading={HEADING}
          errors={errors}
          failure={null}
          afterMs={700}
        />
      )}
    />
  ),
};
