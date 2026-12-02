"use client";

import { useEffect, useId, useRef } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { confirmCounts } from "./alert-dialog-guard";
import { Button } from "./Button";
import { useFirstFocus } from "./useFirstFocus";

// The branch listen-focus only, round 2, never merged: a candidate to hear
// beside AlertDialog.tsx, which is today's shape and is not touched. On the
// iPhone no dialog said its question as it opened: the dialog takes focus
// and begins to speak, and the move to Keep a tenth of a second later
// (D-136) cuts it (Michael, December 2, 2026). Here the question and the
// sentence both describe the button that takes first focus, Keep, so they
// are read with it whatever was cut before. The dialog is still named by
// the question and is described by nothing.
//
// The heading carries an id of ours, and the dialog names itself by that
// id, so Keep can point at the same heading without reading the id React
// Aria gives its title slot. The markup is today's in kind: an h2 with an
// id, and a dialog labelled by it. Everything else is AlertDialog's, line
// for line.

type Props = {
  isOpen: boolean;
  title: string;
  description?: string;
  keepLabel: string;
  confirmLabel: string;
  onKeep: () => void;
  onConfirm: () => void;
};

export function AlertDialogQuestionOnKeep({
  isOpen,
  title,
  description,
  keepLabel,
  confirmLabel,
  onKeep,
  onConfirm,
}: Props) {
  const questionId = useId();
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
        <Dialog
          role="alertdialog"
          className="outline-none"
          aria-labelledby={questionId}
        >
          <Heading id={questionId} level={2} className="text-xl font-bold">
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
            describedBy={
              description ? `${questionId} ${descriptionId}` : questionId
            }
          />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

type AnswersProps = Pick<
  Props,
  "keepLabel" | "confirmLabel" | "onKeep" | "onConfirm"
> & { describedBy: string };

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
