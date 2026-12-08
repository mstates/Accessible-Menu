import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useEffect, useId, useRef, useState } from "react";
import { AlertDialog } from "../src/ui/AlertDialog";
import { Button } from "../src/ui/Button";

// The one dialog, as its two screens open it: the question before a
// delete, and the question before leaving a page with changes not saved.
// A press on the button opens it, as a press does in the product. The safe
// answer, Cancel on a delete and Keep editing on a leave, or Escape, closes
// it and puts focus back on the button that asked. The dialog stands on
// its body: the title is a short question, the body names the thing and
// says what goes with it and what follows, and the confirming button says
// its action. A delete's body opens with the condition, "If you delete
// Dinner,".
const meta = { title: "AlertDialog" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

type Question = {
  buttonText: string;
  buttonName?: string;
  title: string;
  description: string;
  keepLabel: string;
  confirmLabel: string;
};

function Asking({ question }: { question: Question }) {
  const buttonId = useId();
  const [open, setOpen] = useState(false);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) document.getElementById(buttonId)?.focus();
    wasOpen.current = open;
  }, [open, buttonId]);
  return (
    <>
      <Button
        id={buttonId}
        aria-label={question.buttonName}
        onPress={() => setOpen(true)}
      >
        {question.buttonText}
      </Button>
      <AlertDialog
        isOpen={open}
        title={question.title}
        description={question.description}
        keepLabel={question.keepLabel}
        confirmLabel={question.confirmLabel}
        onKeep={() => setOpen(false)}
        onConfirm={() => setOpen(false)}
      />
    </>
  );
}

export const DeleteQuestion: Story = {
  name: "The delete question",
  render: () => (
    <Asking
      question={{
        buttonText: "Delete",
        buttonName: "Delete, Dinner",
        title: "Delete menu?",
        description:
          "If you delete Dinner, you also delete its 4 sections. You cannot get it back.",
        keepLabel: "Cancel",
        confirmLabel: "Delete menu",
      }}
    />
  ),
};

export const DeletePublishedQuestion: Story = {
  name: "The delete question for a published menu",
  render: () => (
    <Asking
      question={{
        buttonText: "Delete",
        buttonName: "Delete, Dinner",
        title: "Delete menu?",
        description:
          "If you delete Dinner, you also delete its 4 sections. Diners stop seeing it right away. You cannot get it back.",
        keepLabel: "Cancel",
        confirmLabel: "Delete menu",
      }}
    />
  ),
};

export const LeaveQuestion: Story = {
  name: "The leave question",
  render: () => (
    <Asking
      question={{
        buttonText: "Leave this page",
        title: "Leave without saving?",
        description: "Your changes on this page are not saved.",
        keepLabel: "Keep editing",
        confirmLabel: "Leave",
      }}
    />
  ),
};
