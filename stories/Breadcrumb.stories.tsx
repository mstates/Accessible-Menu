import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Breadcrumb } from "../src/ui/Breadcrumb";

// A link here is the framework's stand-in for next/link: its name and its
// place in the trail are heard, and a press goes nowhere.
const meta = { title: "Breadcrumb" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// A section's page: the levels above it as links, the page itself last,
// as text.
export const CurrentPage: Story = {
  name: "With the current page",
  render: () => (
    <Breadcrumb
      label="Breadcrumb"
      trail={[
        { href: "/app/restaurants/12345678/menus", label: "Menus" },
        { href: "/app/restaurants/12345678/menus/dinner", label: "Dinner" },
      ]}
      current="Starters"
    />
  ),
};

// A page of a thing, a dish's Allergens page: the trail ends with the
// dish, as a link, and the page nav marks the page.
export const EndingInALink: Story = {
  name: "Ending in a link",
  render: () => (
    <Breadcrumb
      label="Breadcrumb"
      trail={[
        { href: "/app/restaurants/12345678/menus", label: "Menus" },
        { href: "/app/restaurants/12345678/menus/dinner", label: "Dinner" },
        {
          href: "/app/restaurants/12345678/sections/starters",
          label: "Starters",
        },
        {
          href: "/app/restaurants/12345678/dishes/soup",
          label: "Soup of the day",
        },
      ]}
    />
  ),
};
