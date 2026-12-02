"use client";

import type { FormError } from "./Form";
import { SUMMARY_FROM } from "./form-focus";

// The branch listen-focus only (Q-183), never merged: a candidate to hear
// beside FormErrors in Form.tsx, which is today's shape and is not touched.
// On the iPhone a double tap on a summary's link moved focus to its field
// and VoiceOver said nothing. Here the press stops the browser's own jump,
// as today, and focus moves once the press has finished, in a later task:
// a timer, never an effect of the same turn, which runs before the browser
// has control back and so cannot be told from focus in the handler (the
// correction on Q-183's row, November 21, 2026). afterMs is the timer's
// wait: 0 for the next task, or the dialog's wait (D-136, D-241), the one
// thing heard to make Safari's VoiceOver follow here. Everything else is
// FormErrors', line for line.

type Props = {
  id: string;
  heading: string;
  errors: readonly FormError[];
  failure: string | null;
  from?: number;
  afterMs: number;
};

export function FormErrorsLaterTask({
  id,
  heading,
  errors,
  failure,
  from = SUMMARY_FROM,
  afterMs,
}: Props) {
  if (failure === null && errors.length < from) return null;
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
                onClick={(event) => {
                  const target = document.getElementById(error.id);
                  if (!target) return;
                  event.preventDefault();
                  window.setTimeout(() => target.focus(), afterMs);
                }}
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
