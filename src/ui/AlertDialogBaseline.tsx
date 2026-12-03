"use client";

import { useEffect, useRef } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { confirmCounts } from "./alert-dialog-guard";
import { Button } from "./Button";

// The branch listen-focus only, round 3 (Q-208, Q-216), never merged: a
// candidate to hear beside AlertDialog.tsx, which is today's shape and is
// not touched. This is the baseline: React Aria's dialog with nothing of
// ours added to what is said or to where focus goes. The less we did by
// script, the better rounds 1 and 2 sounded, and the fault heard on the
// iPhone came from our own move to Keep (D-136), not from React Aria
// (Michael, December 2, 2026).
//
// What React Aria does here by itself. It focuses the dialog as it opens,
// and focus stays there, since nothing of ours moves it. Half a second
// later, finding focus still on the dialog, it blurs the dialog and
// focuses it again, its own workaround for VoiceOver on iOS. The dialog is
// named by its question alone, through React Aria's title slot. The
// sentence is plain text between the question and the answers, tied to
// nothing: no id, and no description on the dialog or on a button. Return
// on the dialog does nothing, since the dialog is not a control.
//
// What is still ours: the double-tap guard on the confirming button, which
// changes no word and no focus, and the classes. Everything else is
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

export function AlertDialogBaseline({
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
