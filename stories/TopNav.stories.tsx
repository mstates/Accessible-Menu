import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TopNav } from "../src/ui/TopNav";

// The restaurant's nav sits before main in the product, between the header
// and main, so the story puts it there.
const meta = {
  title: "TopNav",
  parameters: { place: "before-main" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// On a menu's page: Menus is the part of the nav the page sits inside, so
// it reads as current, not as the current page.
export const RestaurantNav: Story = {
  name: "The restaurant's nav",
  render: () => (
    <TopNav
      label="Golden Dragon"
      links={[
        {
          href: "/app/restaurants/12345678/details",
          label: "Details",
          current: false,
        },
        {
          href: "/app/restaurants/12345678/menus",
          label: "Menus",
          current: "true",
        },
      ]}
    />
  ),
};
