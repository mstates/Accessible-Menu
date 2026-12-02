import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useEffect, useRef, useState } from "react";
import { Button } from "../src/ui/Button";

const meta = { title: "Button" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const AtRest: Story = {
  name: "At rest",
  render: () => <Button>Save details</Button>,
};

// A save held four seconds. For the first second the button looks and
// sounds as it did and takes no second press; at the second it says its
// name and "in progress"; at four it is at rest again.
function HeldSave() {
  const [pending, setPending] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  return (
    <Button
      isPending={pending}
      pendingLabel="in progress"
      onPress={() => {
        setPending(true);
        timer.current = window.setTimeout(() => setPending(false), 4000);
      }}
    >
      Save details
    </Button>
  );
}

export const PendingPastTheSecond: Story = {
  name: "Pending past the second",
  render: () => <HeldSave />,
};
