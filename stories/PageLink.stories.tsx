import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PageLink } from "../src/ui/PageLink";

// A link here is the framework's stand-in for next/link: a plain anchor
// whose press goes nowhere. The link's name is heard from a story; the
// press, the question before leaving, and "Loading" are heard on the real
// preview.
const meta = { title: "PageLink" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const InText: Story = {
  name: "On its own line",
  render: () => (
    <p>
      <PageLink href="/app" className="text-link underline">
        Back to the dashboard
      </PageLink>
    </p>
  ),
};

// A row's link: the same visible words on every row, so its name carries
// the row's, "Edit dishes, Starters".
export const NamedForItsRow: Story = {
  name: "Named for its row",
  render: () => (
    <PageLink
      href="/app/restaurants/12345678/sections/starters"
      aria-label="Edit dishes, Starters"
      className="inline-flex min-h-11 items-center text-link underline"
    >
      Edit dishes
    </PageLink>
  ),
};
