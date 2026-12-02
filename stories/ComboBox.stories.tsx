import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { ComboBox, suggestionItems } from "../src/ui/ComboBox";

const meta = { title: "ComboBox" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const names = [
  "Small",
  "Medium",
  "Large",
  "Cup",
  "Bowl",
  "Half",
  "Full",
  "Glass",
  "Bottle",
  "Pint",
];

// The size name's list as a dish's General page uses it (Q-181): one
// size's name inside that size's group, named whole, "Size for Cup", with
// the button that opens the list named the same way. Any text typed is
// kept; the list only suggests.
function SizeNameField() {
  const [value, setValue] = useState("Cup");
  return (
    <fieldset>
      <legend className="px-1 font-semibold">Cup</legend>
      <ComboBox
        id="size-name"
        label="Size"
        labelSuffix="for Cup"
        buttonLabel="Show size names, Cup"
        description="Like Cup, Bowl, Half, or Full."
        items={suggestionItems(names)}
        value={value}
        onChange={setValue}
        onCommit={() => {}}
      />
    </fieldset>
  );
}

export const SizeName: Story = {
  name: "The size name's list",
  render: () => <SizeNameField />,
};
