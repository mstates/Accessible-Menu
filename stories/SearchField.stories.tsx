import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { SearchField } from "../src/ui/SearchField";

const meta = { title: "SearchField" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// The field as the address finder calls it. The finder lists its matches
// under the field; this story is the field alone.
function Finder() {
  const [value, setValue] = useState("");
  return (
    <SearchField
      id="address-finder"
      label="Find the address"
      clearLabel="Clear the address search"
      description="Type a few characters of the street or the restaurant's name. Matches from Google appear under this field. Choose one, and the fields below fill in and stay yours to change. Or type the address by hand."
      value={value}
      onChange={setValue}
      onSubmit={() => {}}
      onClear={() => setValue("")}
    />
  );
}

export const AddressFinder: Story = {
  name: "As the address finder",
  render: () => <Finder />,
};
