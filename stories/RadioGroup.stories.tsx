import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { AreaHeading } from "../src/ui/AreaHeading";
import { Radio, RadioGroup } from "../src/ui/RadioGroup";

const meta = { title: "RadioGroup" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// A dish's price: the heading names the group. Market price brings the
// group's one sentence, which comes and goes with the choice.
function PriceGroup() {
  const [kind, setKind] = useState("one");
  return (
    <>
      <AreaHeading id="price-heading">Price</AreaHeading>
      <RadioGroup
        aria-labelledby="price-heading"
        value={kind}
        onChange={setKind}
        description={
          kind === "market" ? 'Diners read "Market price."' : undefined
        }
      >
        <Radio value="one">One price</Radio>
        <Radio value="sizes">Prices by size</Radio>
        <Radio value="market">Market price</Radio>
      </RadioGroup>
    </>
  );
}

export const Price: Story = {
  render: () => <PriceGroup />,
};

// A dish's availability: two of the three choices carry a hint of their
// own, read with that radio.
function AvailabilityGroup() {
  const [value, setValue] = useState("available");
  return (
    <>
      <AreaHeading id="availability-heading">Availability</AreaHeading>
      <RadioGroup
        aria-labelledby="availability-heading"
        value={value}
        onChange={setValue}
      >
        <Radio value="available">Available</Radio>
        <Radio
          value="sold-out"
          description="Diners read Sold out today. It comes back on its own at the end of your day."
        >
          Sold out today
        </Radio>
        <Radio
          value="off"
          description="Diners do not see this dish until you choose Available again."
        >
          Off the menu for now
        </Radio>
      </RadioGroup>
    </>
  );
}

export const Availability: Story = {
  render: () => <AvailabilityGroup />,
};
