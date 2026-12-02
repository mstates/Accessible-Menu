import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useEffect, useId, useRef, useState } from "react";
import { AlertDialog } from "../src/ui/AlertDialog";
import { Button } from "../src/ui/Button";

// The one dialog, as its two screens open it: the question before a
// delete, and the question before leaving a page with changes not saved.
// A press on the button opens it, as a press does in the product. Keep, or
// Escape, closes it and puts focus back on the button that asked.
const meta = { title: "AlertDialog" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

type Question = {
  buttonText: string;
  buttonName?: string;
  title: string;
  description?: string;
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
        title: "Delete Dinner, with its 4 sections?",
        keepLabel: "Keep",
        confirmLabel: "Delete",
      }}
    />
  ),
};

export const LeaveQuestion: Story = {
  name: "The leave question, with its sentence",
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
