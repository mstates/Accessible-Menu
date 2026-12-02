"use client";

import { useEffect, useId, useRef } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { confirmCounts } from "./alert-dialog-guard";
import { Button } from "./Button";
import { useFirstFocus } from "./useFirstFocus";

// The branch listen-focus only (Q-208), never merged: a candidate to hear
// beside AlertDialog.tsx, which is today's shape and is not touched. On the
// iPhone the leave dialog's sentence was read again with each button,
// "Keep editing, description, Your changes on this page are not saved.,
// Button", since the sentence describes the dialog. Here the sentence
// describes the button that takes first focus, Keep, and the dialog is not
// described: it should be heard once, as focus lands on Keep, and not on
// the other button. Everything else is AlertDialog's, line for line.

type Props = {
  isOpen: boolean;
  title: string;
  description?: string;
  keepLabel: string;
  confirmLabel: string;
  onKeep: () => void;
  onConfirm: () => void;
};

export function AlertDialogSentenceOnKeep({
  isOpen,
  title,
  description,
  keepLabel,
  confirmLabel,
  onKeep,
  onConfirm,
}: Props) {
  const descriptionId = useId();
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onKeep();
      }}
      className="fixed inset-0 z-50 flex overflow-y-auto bg-background/80 p-2"
    >
      <Modal className="m-auto w-full max-w-md rounded border-2 border-border bg-background p-4">
        <Dialog role="alertdialog" className="outline-none">
          <Heading slot="title" className="text-xl font-bold">
            {title}
          </Heading>
          {description ? (
            <p id={descriptionId} className="mt-3">
              {description}
            </p>
          ) : null}
          <Answers
            keepLabel={keepLabel}
            confirmLabel={confirmLabel}
            onKeep={onKeep}
            onConfirm={onConfirm}
            describedBy={description ? descriptionId : undefined}
          />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

type AnswersProps = Pick<
  Props,
  "keepLabel" | "confirmLabel" | "onKeep" | "onConfirm"
> & { describedBy: string | undefined };

function Answers({
  keepLabel,
  confirmLabel,
  onKeep,
  onConfirm,
  describedBy,
}: AnswersProps) {
  const keepId = useId();
  const openedAt = useRef<number | null>(null);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  useFirstFocus(keepId);

  return (
    <div className="mt-6 flex flex-wrap gap-3">
      <Button id={keepId} onPress={onKeep} aria-describedby={describedBy}>
        {keepLabel}
      </Button>
      <Button
        onPress={(event) => {
          const now = performance.now();
          if (confirmCounts(event.pointerType, openedAt.current, now)) {
            onConfirm();
          }
        }}
      >
        {confirmLabel}
      </Button>
    </div>
  );
}
