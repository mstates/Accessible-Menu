"use client";

import { useEffect, useId, useRef } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { confirmCounts } from "./alert-dialog-guard";
import { Button } from "./Button";

// The branch listen-focus only, round 2, never merged: a candidate to hear
// beside AlertDialog.tsx, which is today's shape and is not touched. On the
// iPhone no dialog said its question as it opened, since the move to Keep a
// tenth of a second later (D-136) cuts the dialog's own reading (Michael,
// December 2, 2026). Here there is no move at all: React Aria focuses the
// dialog and focus stays on it, so its name, the question, and its
// description, the sentence, can be read whole. Keep is the next stop.
// Return on the dialog itself does nothing, since the dialog is not a
// control, so a key held a moment too long still confirms nothing.
//
// With focus left on the dialog, React Aria's own workaround runs: half a
// second after it opens, it blurs the dialog and focuses it again, for
// VoiceOver on iOS. Today's move to Keep means that never happens. It is
// React Aria's, not ours, and it is part of what is heard here. Everything
// else is AlertDialog's, line for line.

type Props = {
  isOpen: boolean;
  title: string;
  description?: string;
  keepLabel: string;
  confirmLabel: string;
  onKeep: () => void;
  onConfirm: () => void;
};

export function AlertDialogKeepsFocus({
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
        <Dialog
          role="alertdialog"
          className="outline-none"
          aria-describedby={description ? descriptionId : undefined}
        >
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
