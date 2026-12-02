import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Button } from "../src/ui/Button";
import { ResultMessage } from "../src/ui/ResultMessage";

const meta = { title: "ResultMessage" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// The sign-in page's result, shown in place: it mounts after the press and
// takes focus, and taking focus is what announces it. Each press mounts it
// again, so the same words are read again.
function SignInResult() {
  const [attempt, setAttempt] = useState(0);
  return (
    <>
      <Button onPress={() => setAttempt((count) => count + 1)}>
        Email me a sign-in link
      </Button>
      {attempt > 0 ? (
        <ResultMessage
          key={attempt}
          message="Check your email for a sign-in link. Open it on this phone or computer."
          className="mt-6"
        />
      ) : null}
    </>
  );
}

export const AfterSending: Story = {
  name: "After sending",
  render: () => <SignInResult />,
};
