import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { IconRow, IconSprite } from "../src/ui/icons/IconRow";

// The icons sit next to the words and never in place of them: the row is
// hidden from assistive technology, and the sentence beside it is the one
// spoken form. A row draws from the page's one sprite.
const meta = { title: "IconRow" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Allergens: Story = {
  name: "Under an allergen sentence",
  render: () => (
    <>
      <p className="mt-2 font-semibold">Contains milk, wheat.</p>
      <IconRow ids={["milk", "wheat"]} />
      <IconSprite />
    </>
  ),
};

export const DietaryTags: Story = {
  name: "Under a diet line",
  render: () => (
    <>
      <p className="mt-1 text-foreground-muted">Vegetarian.</p>
      <IconRow ids={["vegetarian"]} />
      <IconSprite />
    </>
  ),
};
