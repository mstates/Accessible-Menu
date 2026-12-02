"use client";

import type { FormError } from "./Form";
import { SUMMARY_FROM } from "./form-focus";

// The branch listen-focus only (Q-183), never merged: a candidate to hear
// beside FormErrors in Form.tsx, which is today's shape and is not touched.
// On the iPhone a double tap on a summary's link moved focus to its field
// and VoiceOver said nothing. Here each link is a plain in-page link with
// no handler, so the browser's own jump moves focus to the field: the
// plainest shape, with no code of ours in the press. Everything else is
// FormErrors', line for line.

type Props = {
  id: string;
  heading: string;
  errors: readonly FormError[];
  failure: string | null;
  from?: number;
};

export function FormErrorsOwnJump({
  id,
  heading,
  errors,
  failure,
  from = SUMMARY_FROM,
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
              <a href={`#${error.id}`} className="text-link underline">
                {error.message}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
