import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TextField } from "../src/ui/TextField";

const meta = { title: "TextField" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Hint: Story = {
  name: "With a hint",
  render: () => (
    <TextField
      label="Calories"
      description="A number, like 760, or a range, like 760 to 860."
      autoComplete="off"
    />
  ),
};

// A refused value: the field is invalid, its problem is tied to it, and
// its hint is not, so the problem is the one description read.
export const Invalid: Story = {
  render: () => (
    <TextField
      label="Calories"
      description="A number, like 760, or a range, like 760 to 860."
      defaultValue="lots"
      autoComplete="off"
      isInvalid
      errorMessage="Type calories as a whole number, like 760, or a range, like 760 to 860."
    />
  ),
};

export const Multiline: Story = {
  render: () => (
    <TextField
      label="Description"
      description="What is in it and how it is made. Diners read it in full."
      multiline
      autoComplete="off"
    />
  ),
};

// The dollar sign sits beside the input and is hidden from assistive
// technology; the hint says what the field takes.
export const Prefix: Story = {
  name: "With a prefix",
  render: () => (
    <TextField
      label="Price"
      description="In dollars, like 12 or 12.50."
      inputMode="decimal"
      prefix="$"
      autoComplete="off"
    />
  ),
};
