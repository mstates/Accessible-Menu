"use client";

import { useEffect, useId, useRef } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { confirmCounts } from "./alert-dialog-guard";
import { Button } from "./Button";

// The branch listen-focus only, round 3 (Q-208, Q-216), never merged: a
// candidate to hear beside AlertDialog.tsx, which is today's shape and is
// not touched. Round 2's dialog that keeps focus was clean on the Mac and
// said its question whole on the iPhone, but there it carried the sentence
// on every stop, because the sentence described the dialog (Michael,
// December 2, 2026). Here the dialog is named by its question and its
// sentence together, and described by nothing, so both are read as it
// opens and there is no description left to follow the cursor.
//
// The one thing of ours is that name: the heading and the sentence each
// carry an id of ours, and the dialog names itself by both, the question
// first. With no sentence it is named by the question alone. Focus is
// React Aria's, as in AlertDialogBaseline.tsx: it focuses the dialog as it
// opens, nothing of ours moves it, and half a second later React Aria
// blurs the dialog and focuses it again. Return on the dialog does
// nothing, since the dialog is not a control. Everything else is
// AlertDialog's, line for line.

type Props = {
  isOpen: boolean;
  title: string;
  description?: string;
  keepLabel: string;
  confirmLabel: string;
  onKeep: () => void;
  onConfirm: () => void;
};

export function AlertDialogNamedByBoth({
  isOpen,
  title,
  description,
  keepLabel,
  confirmLabel,
  onKeep,
  onConfirm,
}: Props) {
  const questionId = useId();
  const sentenceId = useId();
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onKeep();
      }}
      className="fixed inset-0 z-50 flex overflow-y-auto bg-background/80 p-2"
    >
      <Modal className="m-auto w-full max-w-md rounded border-2 border-border bg-background p-4">
        <Dialog
          role="alertdialog"
          className="outline-none"
          aria-labelledby={
            description ? `${questionId} ${sentenceId}` : questionId
          }
        >
          <Heading id={questionId} level={2} className="text-xl font-bold">
            {title}
          </Heading>
          {description ? (
            <p id={sentenceId} className="mt-3">
              {description}
            </p>
          ) : null}
          <Answers
            keepLabel={keepLabel}
            confirmLabel={confirmLabel}
            onKeep={onKeep}
            onConfirm={onConfirm}
          />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

type AnswersProps = Pick<
  Props,
  "keepLabel" | "confirmLabel" | "onKeep" | "onConfirm"
>;

// The two answers, with the double-tap guard counting from the moment they
// mount, as in AlertDialog. No first focus is placed.
function Answers({ keepLabel, confirmLabel, onKeep, onConfirm }: AnswersProps) {
  const openedAt = useRef<number | null>(null);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);

  return (
    <div className="mt-6 flex flex-wrap gap-3">
      <Button onPress={onKeep}>{keepLabel}</Button>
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
