import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PageNav } from "../src/ui/PageNav";

const meta = { title: "PageNav" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const dish = "/app/restaurants/12345678/dishes/soup";

// A dish's five pages, General the current one. The nav is named by the
// dish, and a page's state is part of its link's name: "Allergens Not
// confirmed yet".
export const DishPages: Story = {
  name: "A dish's pages",
  render: () => (
    <PageNav
      label="Soup of the day"
      items={[
        { href: dish, name: "General", state: null, current: true },
        {
          href: `${dish}/allergens`,
          name: "Allergens",
          state: "Not confirmed yet",
          current: false,
        },
        {
          href: `${dish}/tags`,
          name: "Dietary tags",
          state: "1 tag",
          current: false,
        },
        {
          href: `${dish}/availability`,
          name: "Availability",
          state: "Available, no schedule",
          current: false,
        },
        {
          href: `${dish}/choices`,
          name: "Choice lists",
          state: "None",
          current: false,
        },
      ]}
    />
  ),
};
