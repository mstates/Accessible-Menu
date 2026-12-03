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
import { AlertDialogBaseline } from "../src/ui/AlertDialogBaseline";
import { AlertDialogKeepsFocus } from "../src/ui/AlertDialogKeepsFocus";
import { AlertDialogNamedByBoth } from "../src/ui/AlertDialogNamedByBoth";
import { AlertDialogQuestionOnKeep } from "../src/ui/AlertDialogQuestionOnKeep";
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

// What a story asks. The leave question is every story's unless it says
// otherwise; round 2's one delete story hands in its own.
type Question = {
  buttonText: string;
  buttonName?: string;
  title: string;
  description?: string;
  keepLabel: string;
  confirmLabel: string;
};

const LEAVE: Question = {
  buttonText: "Leave this page",
  title: "Leave without saving?",
  description: "Your changes on this page are not saved.",
  keepLabel: "Keep editing",
  confirmLabel: "Leave",
};

function Asking({
  Dialog,
  question = LEAVE,
}: {
  Dialog: ComponentType<DialogProps>;
  question?: Question;
}) {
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
      <Dialog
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

// Round 2, after what round 1 heard: on the iPhone no dialog said its
// question as it opened, since the move to Keep cuts the dialog's own
// reading.

// The question and the sentence both describe Keep editing, the button
// first focus lands on. The dialog is named by the question and described
// by nothing.
export const QuestionAndSentenceOnKeepEditing: Story = {
  name: "Question and sentence on Keep editing",
  render: () => <Asking Dialog={AlertDialogQuestionOnKeep} />,
};

// The same shape as the delete question, which has no sentence: the
// question alone describes Keep.
export const QuestionOnKeepDeleteQuestion: Story = {
  name: "Question on Keep, the delete question",
  render: () => (
    <Asking
      Dialog={AlertDialogQuestionOnKeep}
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

// No move to Keep editing at all: the dialog keeps the focus React Aria
// gives it, and the sentence describes the dialog, as today.
export const DialogKeepsFocus: Story = {
  name: "The dialog keeps focus",
  render: () => <Asking Dialog={AlertDialogKeepsFocus} />,
};

// Round 3, after what round 2 heard: the dialog that keeps focus says its
// question whole on both devices, and on the iPhone carries the sentence
// on every stop, since the sentence describes the dialog. Both stories
// below leave focus to React Aria, with no move of ours.

// The baseline. React Aria's dialog with nothing added: it keeps the focus
// React Aria gives it, it is named by its question alone, and the sentence
// is plain text, tied to nothing.
export const ReactAriaDefault: Story = {
  name: "React Aria's default, nothing added",
  render: () => <Asking Dialog={AlertDialogBaseline} />,
};

// The same, with the dialog named by its question and its sentence
// together and described by nothing.
export const NamedByQuestionAndSentence: Story = {
  name: "Named by the question and the sentence",
  render: () => <Asking Dialog={AlertDialogNamedByBoth} />,
};
