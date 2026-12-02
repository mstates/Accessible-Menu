import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AreaHeading } from "../src/ui/AreaHeading";
import { Checkbox, CheckboxGroup } from "../src/ui/CheckboxGroup";

const meta = { title: "CheckboxGroup" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// Details' preparation notes: a group with its own label and one hint.
export const LabelledGroup: Story = {
  name: "A labelled group with a hint",
  render: () => (
    <CheckboxGroup
      name="prepNotes"
      label="Preparation notes"
      description="Pick any that apply. Each one shows under your allergen note."
      defaultValue={["shared-fryer"]}
    >
      <Checkbox value="shared-fryer">
        Fried items share a fryer with breaded foods.
      </Checkbox>
      <Checkbox value="dedicated-fryer">
        We keep a dedicated fryer for dishes made without gluten ingredients.
      </Checkbox>
      <Checkbox value="shared-kitchen">
        Dishes made without gluten ingredients are cooked in a shared kitchen.
        Not suitable for celiac disease.
      </Checkbox>
    </CheckboxGroup>
  ),
};

// A dish's dietary tags: the heading names the group, and each box has a
// hint of its own, read with that box and no other.
export const NamedByAHeading: Story = {
  name: "Named by a heading, each box with its hint",
  render: () => (
    <>
      <AreaHeading id="tags-heading">Dietary tags</AreaHeading>
      <CheckboxGroup
        aria-labelledby="tags-heading"
        defaultValue={["vegetarian"]}
      >
        <Checkbox
          value="vegan"
          description="No meat, fish, dairy, eggs, or honey."
        >
          Vegan
        </Checkbox>
        <Checkbox
          value="vegetarian"
          description="No meat or fish. Tick Vegan instead for a vegan dish."
        >
          Vegetarian
        </Checkbox>
        <Checkbox
          value="made-without-gluten"
          description="Ingredients only. A dedicated fryer or a shared kitchen is said in your restaurant's allergen note."
        >
          Made without gluten ingredients
        </Checkbox>
      </CheckboxGroup>
    </>
  ),
};

// The hours grid's box: one of seven with the same visible words, so its
// label holds the whole name, "Open 24 hours on Monday".
export const OneBoxNamedWhole: Story = {
  name: "One box named whole",
  render: () => (
    <Checkbox id="hours-monday" name="allDay.monday" labelSuffix="on Monday">
      Open 24 hours
    </Checkbox>
  ),
};
