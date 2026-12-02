import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
} from "react";
import { AlertDialog } from "../src/ui/AlertDialog";
import { AlertDialogSentenceOnKeep } from "../src/ui/AlertDialogSentenceOnKeep";
import { AlertDialogSentencePlain } from "../src/ui/AlertDialogSentencePlain";
import { Button } from "../src/ui/Button";

// The branch listen-focus only (Q-208), never merged: the leave question
// in three shapes, to hear which says its sentence once. Each story is one
// shape, opened by a press as the product opens it. Keep editing, or
// Escape, closes it and puts focus back on the button that asked.
const meta = { title: "Listen leave dialog" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

type DialogProps = ComponentProps<typeof AlertDialog>;

function Asking({ Dialog }: { Dialog: ComponentType<DialogProps> }) {
  const buttonId = useId();
  const [open, setOpen] = useState(false);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) document.getElementById(buttonId)?.focus();
    wasOpen.current = open;
  }, [open, buttonId]);
  return (
    <>
      <Button id={buttonId} onPress={() => setOpen(true)}>
        Leave this page
      </Button>
      <Dialog
        isOpen={open}
        title="Leave without saving?"
        description="Your changes on this page are not saved."
        keepLabel="Keep editing"
        confirmLabel="Leave"
        onKeep={() => setOpen(false)}
        onConfirm={() => setOpen(false)}
      />
    </>
  );
}

// Today's shape, the primitive itself: the sentence describes the dialog.
export const SentenceOnTheDialog: Story = {
  name: "Sentence on the dialog (today)",
  render: () => <Asking Dialog={AlertDialog} />,
};

// The sentence describes Keep editing, the button first focus lands on.
// The dialog is not described.
export const SentenceOnKeepEditing: Story = {
  name: "Sentence on Keep editing",
  render: () => <Asking Dialog={AlertDialogSentenceOnKeep} />,
};

// The sentence is plain text in the dialog, tied to nothing.
export const SentenceAsPlainText: Story = {
  name: "Sentence as plain text",
  render: () => <Asking Dialog={AlertDialogSentencePlain} />,
};
