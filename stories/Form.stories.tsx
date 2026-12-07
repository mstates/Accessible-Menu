import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Button } from "../src/ui/Button";
import { Form, FormErrors, type FormError } from "../src/ui/Form";
import { focusTarget, type FocusTarget } from "../src/ui/form-focus";
import { TextField } from "../src/ui/TextField";
import { useSummaryFocus } from "../src/ui/useSummaryFocus";

const meta = { title: "Form" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const SUMMARY_ID = "form-summary";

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

// A form that saves by one press, wired as a dish's page wires it: Save
// runs the page's own checks, the summary is drawn from what they found,
// and focus goes where form-focus.ts says, to the summary's heading after
// the wait (useSummaryFocus).
function SaveByOnePress({ outcome }: { outcome: "problems" | "failure" }) {
  const [errors, setErrors] = useState<readonly FormError[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [landing, setLanding] = useState<{ focus: FocusTarget } | null>(null);
  useSummaryFocus(SUMMARY_ID, landing?.focus === "summary" ? landing : null);

  function save() {
    const problems =
      outcome === "problems"
        ? fieldIds.map((id) => ({ id, message: fields[id].problem }))
        : [];
    const failed = outcome === "failure";
    setErrors(problems);
    setFailure(
      failed ? "The changes to Soup of the day were not saved." : null,
    );
    setLanding({ focus: focusTarget(problems.length, failed) });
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
      <FormErrors
        id={SUMMARY_ID}
        heading="Check these fields"
        errors={errors}
        failure={failure}
      />
      {fieldIds.map((id) => (
        <TextField
          key={id}
          id={id}
          label={fields[id].label}
          description={fields[id].hint}
          defaultValue={outcome === "problems" ? fields[id].typed : undefined}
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

// Press Save: three problems draw the summary, "Check these fields", with
// a link to each field, and focus goes to its heading. A press on a link
// waits, then the address takes the field's id as its fragment and the
// browser moves focus to the field itself; nothing calls focus, and
// history gains no entry.
export const ThreeProblems: Story = {
  name: "Three problems",
  render: () => <SaveByOnePress outcome="problems" />,
};

// Press Save: the server refuses it, and the summary holds the one
// sentence, with focus on its heading.
export const FailureSentence: Story = {
  name: "A failure sentence",
  render: () => <SaveByOnePress outcome="failure" />,
};
