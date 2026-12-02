import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Select } from "../src/ui/Select";

const meta = { title: "Select" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// The fifty states and the District of Columbia, as Details lists them.
// Written here, so a story reads nothing outside src/ui; the list's length
// is part of what is heard. Details keys each state by its two letters;
// here the name is the key, which no one hears.
const states = [
  "Alabama",
  "Alaska",
  "Arizona",
  "Arkansas",
  "California",
  "Colorado",
  "Connecticut",
  "Delaware",
  "District of Columbia",
  "Florida",
  "Georgia",
  "Hawaii",
  "Idaho",
  "Illinois",
  "Indiana",
  "Iowa",
  "Kansas",
  "Kentucky",
  "Louisiana",
  "Maine",
  "Maryland",
  "Massachusetts",
  "Michigan",
  "Minnesota",
  "Mississippi",
  "Missouri",
  "Montana",
  "Nebraska",
  "Nevada",
  "New Hampshire",
  "New Jersey",
  "New Mexico",
  "New York",
  "North Carolina",
  "North Dakota",
  "Ohio",
  "Oklahoma",
  "Oregon",
  "Pennsylvania",
  "Rhode Island",
  "South Carolina",
  "South Dakota",
  "Tennessee",
  "Texas",
  "Utah",
  "Vermont",
  "Virginia",
  "Washington",
  "West Virginia",
  "Wisconsin",
  "Wyoming",
].map((name) => ({ id: name, label: name }));

// State as Details uses it: required, with a state chosen, so the button
// reads "State, Pennsylvania".
function StateField() {
  const [region, setRegion] = useState<string | null>("Pennsylvania");
  return (
    <Select
      name="region"
      triggerId="region"
      label="State"
      placeholder="Choose a state"
      items={states}
      selectedKey={region}
      onSelectionChange={(key) => setRegion(key === null ? null : String(key))}
      isRequired
    />
  );
}

export const State: Story = {
  name: "State, as Details uses it",
  render: () => <StateField />,
};
