"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { Form as AriaForm, type FormProps } from "react-aria-components";
import { SUMMARY_FROM, SUMMARY_JUMP_WAIT_MS } from "./form-focus";

// A form that saves by one press (D-229, Primer's explicit saving): the
// fields, then one Save at the foot, never disabled. Validation is the
// page's own, run on submit, and shown through each field's isInvalid and
// errorMessage, so aria-invalid and the description come as they do on
// every field; React Aria's own validation stays out of the way. Where
// focus goes after a submit is form-focus.ts's rule.
export function Form(props: Omit<FormProps, "validationBehavior">) {
  return <AriaForm {...props} validationBehavior="aria" />;
}

// One problem a submit found: the id of the field it belongs to, which
// the summary links to and focus goes to, and its words.
export type FormError = { id: string; message: string };

type ErrorsProps = {
  // The heading's id, where focus goes, so no ref rides through the page's
  // state.
  id: string;
  heading: string;
  errors: readonly FormError[];
  // The sentence for a save the server refused, when there is one.
  failure: string | null;
  // How many problems draw the summary with no failure: SUMMARY_FROM on
  // the pages that follow Primer's rule, one on Details, whose summary
  // takes every refused save (D-179).
  from?: number;
};

// The summary of what a submit found (Primer's validation summary, D-229):
// a box under its heading, with the failure sentence when the server
// refused the save, and one link per problem, which leads to the field.
// Drawn only when there are enough problems to need a map, SUMMARY_FROM or
// more unless the caller says otherwise, or a failure to read; with fewer,
// the first invalid field takes focus and says its own problem.
//
// The heading takes focus, not the box (Q-183, Michael's yes, November 15,
// 2026): a box with no role and no name was silent on the Mac and on the
// iPhone, and the heading is read with its words and its level, "Check
// these fields, heading level 2". It takes focus after the dialog's wait,
// through useSummaryFocus (D-241): placed in the instant the box appears,
// Safari with VoiceOver kept its cursor on Save and said nothing (Q-202).
// The next stop is the first link, or the
// failure sentence when there is no link. Focus is the announcement: no
// live region (Primer).
//
// Each entry is a link to its field (Primer's Forms), and with no script it
// is a plain fragment link. Its press stops the browser's own jump and
// waits SUMMARY_JUMP_WAIT_MS; then the page's own address is replaced with
// the same address plus the field's id as its fragment, so the browser
// moves focus to the field itself, and history gains no entry. Nothing
// here calls focus: on the Mac only a move the browser made read the field
// whole, and on the iPhone only a move made after the wait was heard
// (Q-183, VoiceOver, by ear on December 2 and 5, 2026).
//
// Three things keep it safe. The jump is made only if the field is still
// on the page and focus is where the press left it, on what held it at the
// press, on the link, on the body, or on nothing, so it never follows an
// owner who moved on. One jump waits at a time: a second press drops the
// first, and so does the summary leaving the page. And Chromium and
// Firefox drop history's state when an address is replaced with a
// fragment, which would leave Next unable to come Back or Forward to this
// entry, so the state is read first and put back on the same address when
// it was dropped.
export function FormErrors({
  id,
  heading,
  errors,
  failure,
  from = SUMMARY_FROM,
}: ErrorsProps) {
  const waiting = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (waiting.current !== null) window.clearTimeout(waiting.current);
    },
    [],
  );
  if (failure === null && errors.length < from) return null;

  function jumpAfterTheWait(
    event: MouseEvent<HTMLAnchorElement>,
    fieldId: string,
  ) {
    if (!document.getElementById(fieldId)) return;
    event.preventDefault();
    if (waiting.current !== null) window.clearTimeout(waiting.current);
    const link = event.currentTarget;
    const held = document.activeElement;
    waiting.current = window.setTimeout(() => {
      waiting.current = null;
      if (!document.getElementById(fieldId)) return;
      const now = document.activeElement;
      const stayed =
        now === null || now === document.body || now === held || now === link;
      if (!stayed) return;
      const address = new URL(window.location.href);
      address.hash = fieldId;
      const state: unknown = window.history.state;
      window.location.replace(address.href);
      if (state !== null && window.history.state === null) {
        window.history.replaceState(state, "", address.href);
      }
    }, SUMMARY_JUMP_WAIT_MS);
  }

  return (
    <div className="rounded border-2 border-foreground p-4">
      <h2 id={id} tabIndex={-1} className="text-lg font-bold">
        {heading}
      </h2>
      {failure ? <p className="mt-2">{failure}</p> : null}
      {errors.length > 0 ? (
        <ul className="mt-2 list-disc pl-5">
          {errors.map((error, index) => (
            <li key={`${index}-${error.id}`}>
              <a
                href={`#${error.id}`}
                className="text-link underline"
                onClick={(event) => jumpAfterTheWait(event, error.id)}
              >
                {error.message}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
