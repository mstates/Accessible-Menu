import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Banner } from "../src/ui/Banner";

// The banner as every screen draws it today: a flash, the result a page
// load brings, first in main above the h1, its Dismiss button focused when
// the page arrives. Dismiss sends focus to the h1. No screen draws a banner
// that is not a flash, so there is no such story. In the product the focus
// is in the served HTML; here React places it when the story mounts, so
// the arrival itself is heard on the real preview.
const meta = {
  title: "Banner",
  parameters: { place: "before-heading" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// The h1's id on a story's page (.storybook/preview.tsx).
const dismiss = { label: "Dismiss this message", focusId: "story-heading" };

export const Success: Story = {
  render: () => (
    <Banner kind="success" title="Success" dismiss={dismiss} flash>
      Details saved.
    </Banner>
  ),
};

export const Note: Story = {
  render: () => (
    <Banner kind="info" title="Note" dismiss={dismiss} flash>
      Checkout was cancelled. Nothing changed.
    </Banner>
  ),
};

// Named Critical here, since Error is the language's own word; the
// banner's kind is "critical" and its title reads "Error".
export const Critical: Story = {
  name: "Error",
  render: () => (
    <Banner kind="critical" title="Error" dismiss={dismiss} flash>
      That sign-in link did not work. It may have expired. Ask for a new one
      below.
    </Banner>
  ),
};
