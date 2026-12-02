import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AreaHeading } from "../src/ui/AreaHeading";
import { Radio, RadioGroup } from "../src/ui/RadioGroup";

const meta = { title: "AreaHeading" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {
  render: () => <AreaHeading>Description</AreaHeading>,
};

// The heading names the group under it, so the group has no label of its
// own and the words are read once.
export const NamingAGroup: Story = {
  name: "Naming a group",
  render: () => (
    <>
      <AreaHeading id="price-heading">Price</AreaHeading>
      <RadioGroup aria-labelledby="price-heading" defaultValue="one">
        <Radio value="one">One price</Radio>
        <Radio value="sizes">Prices by size</Radio>
        <Radio value="market">Market price</Radio>
      </RadioGroup>
    </>
  ),
};
