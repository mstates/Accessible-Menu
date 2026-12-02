"use client";

import { useEffect, useId, useRef } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { confirmCounts } from "./alert-dialog-guard";
import { Button } from "./Button";
import { useFirstFocus } from "./useFirstFocus";

// The branch listen-focus only (Q-208), never merged: a candidate to hear
// beside AlertDialog.tsx, which is today's shape and is not touched. The
// sentence is plain text in the dialog, between the question and the
// answers, tied to nothing: no id, and no description on the dialog or on
// a button. It is Q-208's fallback, for the case where iOS reads a
// description twice wherever it is tied. Everything else is AlertDialog's,
// line for line.

type Props = {
  isOpen: boolean;
  title: string;
  description?: string;
  keepLabel: string;
  confirmLabel: string;
  onKeep: () => void;
  onConfirm: () => void;
};

export function AlertDialogSentencePlain({
  isOpen,
  title,
  description,
  keepLabel,
  confirmLabel,
  onKeep,
  onConfirm,
}: Props) {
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
          {description ? <p className="mt-3">{description}</p> : null}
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

function Answers({ keepLabel, confirmLabel, onKeep, onConfirm }: AnswersProps) {
  const keepId = useId();
  const openedAt = useRef<number | null>(null);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  useFirstFocus(keepId);

  return (
    <div className="mt-6 flex flex-wrap gap-3">
      <Button id={keepId} onPress={onKeep}>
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
